import { afterEach, describe, expect, it } from "vitest";
import { closeDb } from "../src/db/client.js";
import { resetDeliveryAdapters, setDeliveryAdapters } from "../src/briefs/channels.js";
import { runDueBriefs } from "../src/briefs/service.js";
import { demoSession, makeApp, switchRole } from "./helpers.js";

describe("scheduled briefs", () => {
  afterEach(async () => {
    resetDeliveryAdapters();
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_FROM;
    await closeDb();
  });

  it("lands briefs in the dashboard when SMTP and Slack are not configured", async () => {
    const app = await makeApp();
    const demo = await demoSession(app);
    const settings = await app.inject({ method: "GET", url: "/api/briefs/settings", headers: { cookie: demo.cookie } });
    expect(settings.json().channels.email.configured).toBe(false);
    expect(settings.json().channels.email.detail).toMatch(/not configured/i);
    expect(settings.json().channels.slack.configured).toBe(false);

    const sent = await app.inject({ method: "POST", url: "/api/briefs/test", headers: { cookie: demo.cookie } });
    expect(sent.statusCode).toBe(200);
    expect(sent.json().deliveries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ channel: "dashboard", status: "delivered" }),
        expect.objectContaining({ channel: "email", status: "skipped_not_configured" }),
        expect.objectContaining({ channel: "slack", status: "skipped_not_configured" }),
      ]),
    );
    const briefs = await app.inject({ method: "GET", url: "/api/briefs", headers: { cookie: demo.cookie } });
    expect(briefs.json().briefs.length).toBeGreaterThanOrEqual(2);
    const audit = await app.inject({ method: "GET", url: "/api/audit", headers: { cookie: demo.cookie } });
    const actions = audit.json().events.map((e: { action: string }) => e.action);
    expect(actions).toEqual(expect.arrayContaining(["brief_test_sent", "brief_delivered"]));
    await app.close();
  });

  it("delivers a test brief over mocked SMTP and Slack", async () => {
    process.env.SMTP_HOST = "smtp.example.test";
    process.env.SMTP_FROM = "briefs@example.test";
    const emails: Array<{ to: string; subject: string }> = [];
    const slacks: string[] = [];
    setDeliveryAdapters({
      sendEmail: async (message) => {
        emails.push({ to: message.to, subject: message.subject });
      },
      sendSlack: async (_url, text) => {
        slacks.push(text);
      },
    });

    const app = await makeApp();
    const demo = await demoSession(app);
    const owner = await switchRole(app, demo.cookie, "Owner");
    const saved = await app.inject({
      method: "POST",
      url: "/api/briefs/settings",
      headers: { cookie: owner.cookie, "content-type": "application/json" },
      payload: {
        weekday: 1,
        hour: 8,
        slack_webhook_url: "https://example.test/slack-webhook",
        email_to: "briefs@example.test",
      },
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().channels.slack.configured).toBe(true);

    const sent = await app.inject({ method: "POST", url: "/api/briefs/test", headers: { cookie: owner.cookie } });
    expect(sent.statusCode).toBe(200);
    expect(emails).toHaveLength(1);
    expect(emails[0].to).toBe("briefs@example.test");
    expect(slacks).toHaveLength(1);
    expect(sent.json().deliveries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ channel: "email", status: "delivered" }),
        expect.objectContaining({ channel: "slack", status: "delivered" }),
      ]),
    );
    await app.close();
  });

  it("runs a due weekly brief from the in-process scheduler", async () => {
    const app = await makeApp();
    const demo = await demoSession(app);
    const owner = await switchRole(app, demo.cookie, "Owner");
    const due = new Date("2026-12-28T08:15:00Z"); // Monday
    await app.inject({
      method: "POST",
      url: "/api/briefs/settings",
      headers: { cookie: owner.cookie, "content-type": "application/json" },
      payload: { enabled: true, weekday: 1, hour: 8, timezone: "UTC" },
    });
    const ran = await runDueBriefs(due);
    expect(ran).toBe(1);
    const again = await runDueBriefs(due);
    expect(again).toBe(0);
    const briefs = await app.inject({ method: "GET", url: "/api/briefs", headers: { cookie: owner.cookie } });
    expect(briefs.json().briefs.some((b: { kind: string }) => b.kind === "scheduled")).toBe(true);
    await app.close();
  });
});
