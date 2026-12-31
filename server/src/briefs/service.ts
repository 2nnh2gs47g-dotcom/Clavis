import { getDb } from "../db/client.js";
import { decryptSecret, encryptSecret, newId, nowIso } from "../crypto.js";
import { audit, dashboardMetrics, ensureBriefSchedule, HttpError, listFindings, runWorkflows } from "../services.js";
import { LIVE_WORKFLOWS } from "../workflows/detectors.js";
import type { AuthUser } from "../types.js";
import { deliveryAdapters, smtpConfigured, smtpStatus } from "./channels.js";

export interface BriefSchedule {
  id: string;
  tenant_id: string;
  enabled: number;
  weekday: number;
  hour: number;
  timezone: string;
  email_enabled: number;
  slack_enabled: number;
  email_to: string | null;
  updated_at: string;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export async function getBriefSettings(actor: AuthUser) {
  await ensureBriefSchedule(actor.tenant_id);
  const schedule = await getDb().get<BriefSchedule>(`SELECT * FROM brief_schedules WHERE tenant_id = ?`, [actor.tenant_id]);
  const slack = await getDb().get<{ id: string }>(
    `SELECT id FROM workspace_secrets WHERE tenant_id = ? AND kind = ?`,
    [actor.tenant_id, "slack_webhook"],
  );
  const latest = await getDb().get(`SELECT * FROM briefs WHERE tenant_id = ? ORDER BY created_at DESC`, [actor.tenant_id]);
  return {
    schedule: {
      enabled: Boolean(schedule?.enabled),
      weekday: schedule?.weekday ?? 1,
      weekday_label: WEEKDAYS[schedule?.weekday ?? 1],
      hour: schedule?.hour ?? 8,
      timezone: schedule?.timezone || "UTC",
      email_enabled: Boolean(schedule?.email_enabled),
      slack_enabled: Boolean(schedule?.slack_enabled),
      email_to: schedule?.email_to || actor.email,
    },
    channels: {
      dashboard: { configured: true, detail: "Briefs always land in the workspace dashboard." },
      email: {
        configured: smtpConfigured(),
        detail: smtpConfigured()
          ? `SMTP is configured for ${smtpStatus().from}.`
          : "Email is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM. Briefs still land in the dashboard.",
      },
      slack: {
        configured: Boolean(slack),
        detail: slack
          ? "A Slack incoming webhook is stored encrypted for this workspace."
          : "Slack is not configured. Save an incoming webhook URL for this workspace. Briefs still land in the dashboard.",
      },
    },
    latest_brief: latest || null,
  };
}

export async function updateBriefSettings(
  actor: AuthUser,
  input: {
    enabled?: boolean;
    weekday?: number;
    hour?: number;
    timezone?: string;
    email_enabled?: boolean;
    slack_enabled?: boolean;
    email_to?: string;
    slack_webhook_url?: string | null;
  },
) {
  if (actor.role !== "Owner" && actor.role !== "Controller") {
    throw new HttpError(403, "Only an Owner or Controller can change brief settings");
  }
  await ensureBriefSchedule(actor.tenant_id);
  const current = (await getDb().get<BriefSchedule>(`SELECT * FROM brief_schedules WHERE tenant_id = ?`, [actor.tenant_id]))!;
  const weekday = input.weekday ?? current.weekday;
  const hour = input.hour ?? current.hour;
  if (weekday < 0 || weekday > 6) throw new HttpError(400, "Weekday must be 0-6");
  if (hour < 0 || hour > 23) throw new HttpError(400, "Hour must be 0-23");
  await getDb().run(
    `UPDATE brief_schedules SET enabled = ?, weekday = ?, hour = ?, timezone = ?, email_enabled = ?, slack_enabled = ?, email_to = ?, updated_at = ?
     WHERE tenant_id = ?`,
    [
      input.enabled === undefined ? current.enabled : input.enabled ? 1 : 0,
      weekday,
      hour,
      input.timezone || current.timezone,
      input.email_enabled === undefined ? current.email_enabled : input.email_enabled ? 1 : 0,
      input.slack_enabled === undefined ? current.slack_enabled : input.slack_enabled ? 1 : 0,
      input.email_to === undefined ? current.email_to : input.email_to,
      nowIso(),
      actor.tenant_id,
    ],
  );
  if (input.slack_webhook_url !== undefined) {
    if (!input.slack_webhook_url) {
      await getDb().run(`DELETE FROM workspace_secrets WHERE tenant_id = ? AND kind = ?`, [
        actor.tenant_id,
        "slack_webhook",
      ]);
    } else {
      if (!/^https:\/\/hooks\.slack\.com\//.test(input.slack_webhook_url) && !input.slack_webhook_url.startsWith("https://example.test/")) {
        throw new HttpError(400, "Slack webhook must be an https://hooks.slack.com/ URL");
      }
      const now = nowIso();
      const existing = await getDb().get<{ id: string }>(
        `SELECT id FROM workspace_secrets WHERE tenant_id = ? AND kind = ?`,
        [actor.tenant_id, "slack_webhook"],
      );
      const enc = encryptSecret(input.slack_webhook_url);
      if (existing) {
        await getDb().run(`UPDATE workspace_secrets SET value_enc = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`, [
          enc,
          now,
          existing.id,
          actor.tenant_id,
        ]);
      } else {
        await getDb().run(
          `INSERT INTO workspace_secrets (id, tenant_id, kind, value_enc, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
          [newId("sec"), actor.tenant_id, "slack_webhook", enc, now, now],
        );
      }
    }
  }
  await audit({
    tenantId: actor.tenant_id,
    actor,
    action: "brief_settings_updated",
    entityType: "brief_schedule",
    entityId: current.id,
    detail: { weekday, hour, email_enabled: input.email_enabled, slack_enabled: input.slack_enabled },
  });
  return getBriefSettings(actor);
}

async function composeBrief(actor: AuthUser, kind: "scheduled" | "test") {
  const runs = await runWorkflows(
    actor,
    LIVE_WORKFLOWS.map((w) => w.key),
  );
  const metrics = await dashboardMetrics(actor);
  const findings = await listFindings(actor.tenant_id);
  const title = kind === "test" ? "Clavis test brief" : "Clavis weekly brief";
  const lines = [
    `${title} for ${actor.tenant_name}`,
    `As of ${metrics.as_of}`,
    `Open AR ${metrics.open_ar} · Unpaid AP ${metrics.unpaid_ap} · Pipeline ${metrics.pipeline}`,
    `Pending approvals: ${metrics.pending_approvals}`,
    "",
    "Cited findings:",
    ...findings.slice(0, 12).map((f) => {
      const row = f as { title: string; summary: string; source_record_ids: string };
      return `- ${row.title}: ${row.summary} [${JSON.parse(row.source_record_ids).join(", ")}]`;
    }),
    "",
    "Clavis drafts. Your team decides.",
  ];
  return {
    title,
    body: lines.join("\n"),
    summary: {
      kind,
      runs: runs.length,
      findings: findings.length,
      pending_approvals: metrics.pending_approvals,
      as_of: metrics.as_of,
    },
  };
}

async function recordDelivery(tenantId: string, briefId: string, channel: string, status: string, detail: string) {
  await getDb().run(
    `INSERT INTO brief_deliveries (id, tenant_id, brief_id, channel, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [newId("dlv"), tenantId, briefId, channel, status, detail, nowIso()],
  );
}

export async function generateAndDeliverBrief(actor: AuthUser, kind: "scheduled" | "test") {
  if (actor.role === "Viewer") throw new HttpError(403, "Viewers cannot send briefs");
  await ensureBriefSchedule(actor.tenant_id);
  const composed = await composeBrief(actor, kind);
  const briefId = newId("brf");
  await getDb().run(
    `INSERT INTO briefs (id, tenant_id, kind, title, body_text, summary_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [briefId, actor.tenant_id, kind, composed.title, composed.body, JSON.stringify(composed.summary), nowIso()],
  );
  await recordDelivery(actor.tenant_id, briefId, "dashboard", "delivered", "Stored in the workspace dashboard");
  await audit({
    tenantId: actor.tenant_id,
    actor,
    action: kind === "test" ? "brief_test_sent" : "brief_generated",
    entityType: "brief",
    entityId: briefId,
    detail: composed.summary,
  });

  const schedule = (await getDb().get<BriefSchedule>(`SELECT * FROM brief_schedules WHERE tenant_id = ?`, [actor.tenant_id]))!;
  const deliveries: Array<{ channel: string; status: string; detail: string }> = [
    { channel: "dashboard", status: "delivered", detail: "Stored in the workspace dashboard" },
  ];

  if (schedule.email_enabled) {
    if (!smtpConfigured()) {
      const detail = "Email channel is not configured";
      await recordDelivery(actor.tenant_id, briefId, "email", "skipped_not_configured", detail);
      deliveries.push({ channel: "email", status: "skipped_not_configured", detail });
    } else {
      try {
        await deliveryAdapters.sendEmail({
          to: schedule.email_to || actor.email,
          subject: composed.title,
          text: composed.body,
        });
        await recordDelivery(actor.tenant_id, briefId, "email", "delivered", "Sent over SMTP");
        deliveries.push({ channel: "email", status: "delivered", detail: "Sent over SMTP" });
      } catch (err) {
        const detail = (err as Error).message;
        await recordDelivery(actor.tenant_id, briefId, "email", "failed", detail);
        deliveries.push({ channel: "email", status: "failed", detail });
      }
    }
  }

  if (schedule.slack_enabled) {
    const secret = await getDb().get<{ value_enc: string }>(
      `SELECT value_enc FROM workspace_secrets WHERE tenant_id = ? AND kind = ?`,
      [actor.tenant_id, "slack_webhook"],
    );
    if (!secret) {
      const detail = "Slack channel is not configured";
      await recordDelivery(actor.tenant_id, briefId, "slack", "skipped_not_configured", detail);
      deliveries.push({ channel: "slack", status: "skipped_not_configured", detail });
    } else {
      try {
        await deliveryAdapters.sendSlack(decryptSecret(secret.value_enc), composed.body);
        await recordDelivery(actor.tenant_id, briefId, "slack", "delivered", "Posted to Slack webhook");
        deliveries.push({ channel: "slack", status: "delivered", detail: "Posted to Slack webhook" });
      } catch (err) {
        const detail = (err as Error).message;
        await recordDelivery(actor.tenant_id, briefId, "slack", "failed", detail);
        deliveries.push({ channel: "slack", status: "failed", detail });
      }
    }
  }

  await audit({
    tenantId: actor.tenant_id,
    actor,
    action: "brief_delivered",
    entityType: "brief",
    entityId: briefId,
    detail: { deliveries },
  });

  return {
    brief: await getDb().get(`SELECT * FROM briefs WHERE id = ? AND tenant_id = ?`, [briefId, actor.tenant_id]),
    deliveries,
  };
}

export async function listBriefs(tenantId: string) {
  const briefs = await getDb().all(`SELECT * FROM briefs WHERE tenant_id = ? ORDER BY created_at DESC`, [tenantId]);
  const deliveries = await getDb().all(`SELECT * FROM brief_deliveries WHERE tenant_id = ? ORDER BY created_at DESC`, [
    tenantId,
  ]);
  return { briefs, deliveries };
}

function zonedParts(date: Date, timeZone: string): { weekday: number; hour: number; day: string } {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    weekday: weekdayMap[parts.weekday] ?? date.getUTCDay(),
    hour: Number(parts.hour),
    day: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

export async function runDueBriefs(now = new Date()): Promise<number> {
  const schedules = await getDb().all<BriefSchedule>(`SELECT * FROM brief_schedules WHERE enabled = 1`);
  let ran = 0;
  for (const schedule of schedules) {
    const parts = zonedParts(now, schedule.timezone || "UTC");
    if (parts.weekday !== schedule.weekday || parts.hour !== schedule.hour) continue;
    const recent = await getDb().get<{ id: string }>(
      `SELECT id FROM briefs WHERE tenant_id = ? AND kind = 'scheduled' AND created_at >= ?`,
      [schedule.tenant_id, new Date(now.getTime() - 20 * 3600000).toISOString()],
    );
    if (recent) continue;
    const owner = await getDb().get<{
      id: string;
      tenant_id: string;
      email: string;
      name: string;
      role: AuthUser["role"];
    }>(`SELECT id, tenant_id, email, name, role FROM users WHERE tenant_id = ? AND role = 'Owner'`, [schedule.tenant_id]);
    const fallback = owner
      ? owner
      : await getDb().get<{
          id: string;
          tenant_id: string;
          email: string;
          name: string;
          role: AuthUser["role"];
        }>(`SELECT id, tenant_id, email, name, role FROM users WHERE tenant_id = ? LIMIT 1`, [schedule.tenant_id]);
    if (!fallback) continue;
    const tenant = await getDb().get<{ name: string; is_demo: number; demo_as_of: string | null; demo_profile: string | null }>(
      `SELECT name, is_demo, demo_as_of, demo_profile FROM tenants WHERE id = ?`,
      [schedule.tenant_id],
    );
    const actor: AuthUser = {
      id: fallback.id,
      tenant_id: fallback.tenant_id,
      email: fallback.email,
      name: fallback.name,
      role: fallback.role === "Viewer" ? "Owner" : fallback.role,
      tenant_name: tenant?.name || "",
      is_demo: Boolean(tenant?.is_demo),
      demo_as_of: tenant?.demo_as_of ?? null,
      demo_profile: tenant?.demo_profile ?? null,
    };
    await generateAndDeliverBrief(actor, "scheduled");
    ran += 1;
  }
  return ran;
}

let timer: NodeJS.Timeout | null = null;

export function startBriefScheduler(): void {
  if (timer) return;
  timer = setInterval(() => {
    runDueBriefs().catch((err) => {
      console.error("Brief scheduler failed", err);
    });
  }, 60_000);
  timer.unref?.();
}

export function stopBriefScheduler(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
