import { getDb } from "../db/client.js";
import { newId, nowIso } from "../crypto.js";
import { profileSnapshot } from "./profiles.js";
import { runRunnableWorkflow } from "../library/engine.js";
import type { AuthUser, DemoProfileId } from "../types.js";

const STARTER_JOBS: Record<DemoProfileId, string[]> = {
  "field-services": ["uc2-closed-won-invoice-check", "uc3-duplicate-vendor-bill", "lib-016"],
  manufacturing: ["lib-001", "lib-012", "uc2-closed-won-invoice-check"],
  restaurants: ["lib-006", "lib-007", "uc3-duplicate-vendor-bill"],
  "professional-services": ["uc1-renewal-collections-risk", "lib-027", "uc2-closed-won-invoice-check"],
  "it-ops": ["lib-024", "lib-025", "lib-026"],
};

export async function clearDemoOperationalData(tenantId: string): Promise<void> {
  const db = getDb();
  await db.run(`DELETE FROM findings WHERE tenant_id = ?`, [tenantId]);
  await db.run(`DELETE FROM workflow_runs WHERE tenant_id = ?`, [tenantId]);
  await db.run(`DELETE FROM approval_items WHERE tenant_id = ?`, [tenantId]);
  await db.run(`DELETE FROM brief_deliveries WHERE tenant_id = ?`, [tenantId]);
  await db.run(`DELETE FROM briefs WHERE tenant_id = ?`, [tenantId]);
}

export async function seedDemoReadyState(actor: AuthUser, profile: DemoProfileId): Promise<void> {
  const snapshot = profileSnapshot(profile, actor.demo_as_of || "2026-12-24");
  const jobs = STARTER_JOBS[profile];
  for (const key of jobs) {
    const result = runRunnableWorkflow(key, snapshot);
    const runId = newId("run");
    const created = nowIso();
    await getDb().run(
      `INSERT INTO workflow_runs (id, tenant_id, workflow_key, status, triggered_by_user_id, summary_json, created_at, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        runId,
        actor.tenant_id,
        key,
        "completed",
        actor.id,
        JSON.stringify({ findings: result.findings.length, approvals: result.approvals.length, metrics: result.metrics }),
        created,
        created,
      ],
    );
    for (const finding of result.findings.slice(0, 3)) {
      await getDb().run(
        `INSERT INTO findings (id, tenant_id, run_id, workflow_key, title, severity, summary, amount, source_record_ids, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newId("fnd"),
          actor.tenant_id,
          runId,
          finding.workflow_key,
          finding.title,
          finding.severity,
          finding.summary,
          finding.amount,
          JSON.stringify(finding.source_record_ids),
          JSON.stringify(finding.details),
          nowIso(),
        ],
      );
    }
    for (const draft of result.approvals.slice(0, 2)) {
      await getDb().run(
        `INSERT INTO approval_items (id, tenant_id, run_id, workflow_key, kind, title, amount, status, required_role, created_by_user_id, decided_by_user_id, decision_note, source_record_ids, payload_json, created_at, decided_at, executed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, NULL, NULL)`,
        [
          newId("apr"),
          actor.tenant_id,
          runId,
          draft.workflow_key,
          draft.kind,
          draft.title,
          draft.amount,
          "PENDING_APPROVAL",
          draft.required_role,
          actor.id,
          JSON.stringify(draft.source_record_ids),
          JSON.stringify(draft.payload),
          nowIso(),
        ],
      );
    }
  }

  const pending = await getDb().get<{ c: number }>(
    `SELECT COUNT(*) as c FROM approval_items WHERE tenant_id = ? AND status = 'PENDING_APPROVAL'`,
    [actor.tenant_id],
  );
  if (Number(pending?.c || 0) === 0) {
    const fallback = runRunnableWorkflow("uc3-duplicate-vendor-bill", snapshot);
    const draft = fallback.approvals[0];
    if (draft) {
      await getDb().run(
        `INSERT INTO approval_items (id, tenant_id, run_id, workflow_key, kind, title, amount, status, required_role, created_by_user_id, decided_by_user_id, decision_note, source_record_ids, payload_json, created_at, decided_at, executed_at)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, NULL, NULL)`,
        [
          newId("apr"),
          actor.tenant_id,
          draft.workflow_key,
          draft.kind,
          draft.title,
          draft.amount,
          "PENDING_APPROVAL",
          draft.required_role,
          actor.id,
          JSON.stringify(draft.source_record_ids),
          JSON.stringify(draft.payload),
          nowIso(),
        ],
      );
    }
  }

  const briefId = newId("brf");
  const seededAt = "2026-12-21T08:00:00.000Z";
  const findings = await getDb().all<{ title: string; summary: string; source_record_ids: string }>(
    `SELECT title, summary, source_record_ids FROM findings WHERE tenant_id = ? ORDER BY created_at DESC`,
    [actor.tenant_id],
  );
  const body = [
    `Clavis weekly brief for ${actor.tenant_name}`,
    `As of ${snapshot.as_of}`,
    `Demo workspace seeded for presentation.`,
    "",
    "Cited findings:",
    ...findings.slice(0, 8).map((f) => `- ${f.title}: ${f.summary} [${JSON.parse(f.source_record_ids).join(", ")}]`),
    "",
    "Clavis drafts. Your team decides.",
  ].join("\n");
  await getDb().run(
    `INSERT INTO briefs (id, tenant_id, kind, title, body_text, summary_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      briefId,
      actor.tenant_id,
      "scheduled",
      "Clavis weekly brief",
      body,
      JSON.stringify({ kind: "scheduled", seeded: true, findings: findings.length, as_of: snapshot.as_of }),
      seededAt,
    ],
  );
  await getDb().run(
    `INSERT INTO brief_deliveries (id, tenant_id, brief_id, channel, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [newId("dlv"), actor.tenant_id, briefId, "dashboard", "delivered", "Seeded weekly brief", seededAt],
  );

  const prior = [
    { action: "connection_change", entityType: "connection", detail: { mode: "sandbox_demo", seeded: true } },
    { action: "workflow_run", entityType: "workflow_run", detail: { seeded: true, profile } },
    { action: "brief_generated", entityType: "brief", detail: { seeded: true, brief_id: briefId } },
  ];
  for (const event of prior) {
    await getDb().run(
      `INSERT INTO audit_events (id, tenant_id, actor_user_id, actor_role, action, entity_type, entity_id, source_record_ids, detail_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId("aud"),
        actor.tenant_id,
        actor.id,
        actor.role,
        event.action,
        event.entityType,
        actor.tenant_id,
        null,
        JSON.stringify(event.detail),
        nowIso(),
      ],
    );
  }
}
