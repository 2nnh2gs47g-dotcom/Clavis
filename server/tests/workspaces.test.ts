import { afterEach, describe, expect, it } from "vitest";
import { closeDb } from "../src/db/client.js";
import { DEMO_WORKSPACES } from "../src/seed/profiles.js";
import { demoSession, makeApp } from "./helpers.js";

describe("demo workspaces", () => {
  afterEach(async () => {
    await closeDb();
  });

  it("lists industry demo workspaces", async () => {
    const app = await makeApp();
    const res = await app.inject({ method: "GET", url: "/api/demo/workspaces" });
    expect(res.statusCode).toBe(200);
    expect(res.json().workspaces).toHaveLength(DEMO_WORKSPACES.length);
    expect(res.json().workspaces.map((w: { id: string }) => w.id)).toEqual(
      expect.arrayContaining(["field-services", "manufacturing", "restaurants", "professional-services", "it-ops"]),
    );
    await app.close();
  });

  it.each(DEMO_WORKSPACES.map((w) => [w.id, w.name]))("seeds %s with drafts, audit, and a weekly brief", async (id, name) => {
    const app = await makeApp();
    const started = await app.inject({
      method: "POST",
      url: "/api/demo/start",
      payload: { profile: id },
    });
    expect(started.statusCode).toBe(200);
    expect(started.json().user.tenant_name).toBe(name);
    expect(started.json().user.is_demo).toBe(true);
    const cookie = String(started.headers["set-cookie"]).split(";")[0];
    const approvals = await app.inject({ method: "GET", url: "/api/approvals", headers: { cookie } });
    expect(approvals.json().items.length).toBeGreaterThan(0);
    const briefs = await app.inject({ method: "GET", url: "/api/briefs", headers: { cookie } });
    expect(briefs.json().briefs.length).toBeGreaterThan(0);
    const audit = await app.inject({ method: "GET", url: "/api/audit", headers: { cookie } });
    expect(audit.json().events.length).toBeGreaterThan(0);
    const lib = await app.inject({ method: "GET", url: "/api/library", headers: { cookie } });
    expect(lib.json().runnable).toBe(377);
    const findings = await app.inject({ method: "GET", url: "/api/findings", headers: { cookie } });
    const titles = findings.json().findings.map((f: { title: string; workflow_key: string }) => `${f.workflow_key}::${f.title}`);
    expect(new Set(titles).size).toBe(titles.length);
    const workflows = await app.inject({ method: "GET", url: "/api/workflows", headers: { cookie } });
    expect(workflows.json().heading).toBe("Demo workflows");
    expect(workflows.json().items.every((w: { status_label: string }) => w.status_label === "Demo data")).toBe(true);
    await app.close();
  });

  it("resets a demo workspace back to seeded drafts and briefs", async () => {
    const app = await makeApp();
    const demo = await demoSession(app);
    await app.inject({
      method: "POST",
      url: "/api/workflows/uc5-open-ap-aging/run",
      headers: { cookie: demo.cookie },
    });
    const before = await app.inject({ method: "GET", url: "/api/runs", headers: { cookie: demo.cookie } });
    expect(before.json().runs.length).toBeGreaterThan(0);
    const reset = await app.inject({ method: "POST", url: "/api/demo/reset", headers: { cookie: demo.cookie } });
    expect(reset.statusCode).toBe(200);
    const approvals = await app.inject({ method: "GET", url: "/api/approvals", headers: { cookie: demo.cookie } });
    expect(approvals.json().items.length).toBeGreaterThan(0);
    const briefs = await app.inject({ method: "GET", url: "/api/briefs", headers: { cookie: demo.cookie } });
    expect(briefs.json().briefs.length).toBeGreaterThan(0);
    const audit = await app.inject({ method: "GET", url: "/api/audit", headers: { cookie: demo.cookie } });
    expect(audit.json().events.some((e: { action: string }) => e.action === "demo_workspace_reset")).toBe(true);
    await app.close();
  });
});
