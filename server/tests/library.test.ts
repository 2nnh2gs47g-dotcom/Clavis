import { afterEach, describe, expect, it } from "vitest";
import { closeDb } from "../src/db/client.js";
import { demoSnapshot } from "../src/seed/demoData.js";
import { profileSnapshot } from "../src/seed/profiles.js";
import { WORKFLOW_CATALOG } from "../src/library/catalog.js";
import { getRunnableDefinition, runRunnableWorkflow } from "../src/library/engine.js";
import { cookieFrom, demoSession, makeApp } from "./helpers.js";

const snap = demoSnapshot("2026-12-24");
const runnable = WORKFLOW_CATALOG.filter((w) => w.status === "RUNNABLE");

describe("workflow library", () => {
  afterEach(async () => {
    await closeDb();
  });

  it("defines input, citation rules, and structured output for every library workflow", () => {
    expect(WORKFLOW_CATALOG).toHaveLength(377);
    expect(runnable).toHaveLength(377);
    for (const item of runnable) {
      const def = getRunnableDefinition(item.id);
      expect(def, item.id).toBeTruthy();
      expect(def?.citation_rule).toMatch(/cites the source records/i);
      expect(def?.inputs.as_of).toBeTruthy();
      expect(def?.required_connectors.length).toBeGreaterThan(0);
    }
  });

  it.each(WORKFLOW_CATALOG.map((item) => [item.id, item.name]))(
    "executes %s against demo connector data with citations",
    (id) => {
      const result = runRunnableWorkflow(id, snap);
      expect(result.metrics.records_scanned).toBeGreaterThan(0);
      expect(Array.isArray(result.findings)).toBe(true);
      for (const finding of result.findings) {
        expect(finding.source_record_ids.length).toBeGreaterThan(0);
        expect(finding.workflow_key).toBe(id);
      }
      for (const approval of result.approvals) {
        expect(approval.source_record_ids.length).toBeGreaterThan(0);
      }
    },
  );

  it("executes every job against each industry demo snapshot", () => {
    for (const profile of ["manufacturing", "restaurants", "professional-services", "it-ops"] as const) {
      const industrySnap = profileSnapshot(profile, "2026-12-24");
      for (const item of WORKFLOW_CATALOG) {
        const result = runRunnableWorkflow(item.id, industrySnap);
        for (const finding of result.findings) {
          expect(finding.source_record_ids.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("labels all 377 jobs runnable on demo data in a demo workspace", async () => {
    const app = await makeApp();
    const demo = await demoSession(app);
    const lib = await app.inject({ method: "GET", url: "/api/library", headers: { cookie: demo.cookie } });
    expect(lib.statusCode).toBe(200);
    expect(lib.json().total).toBe(377);
    expect(lib.json().runnable).toBe(377);
    expect(lib.json().items.every((item: { runnable: boolean }) => item.runnable)).toBe(true);
    expect(lib.json().items.some((item: { systems: string }) => item.systems.includes("Toast"))).toBe(true);
    expect(lib.json().items.some((item: { availability_label: string }) => item.availability_label.includes("demo data"))).toBe(true);

    const toastJob = lib.json().items.find((item: { systems: string; name: string }) => item.systems === "Toast" && item.name.startsWith("Food cost"));
    const run = await app.inject({
      method: "POST",
      url: `/api/workflows/${toastJob.id}/run`,
      headers: { cookie: demo.cookie },
    });
    expect(run.statusCode).toBe(200);
    expect(run.json().run.findings.length).toBeGreaterThan(0);
    expect(run.json().run.findings[0].source_record_ids.length).toBeGreaterThan(0);
    await app.close();
  });

  it("runs a library workflow through the API and stages drafts for approval", async () => {
    const app = await makeApp();
    const demo = await demoSession(app);
    const draftJob = runnable.find((w) => w.id.startsWith("lib-") && w.mode === "Read → Draft");
    expect(draftJob).toBeTruthy();
    const run = await app.inject({
      method: "POST",
      url: `/api/workflows/${draftJob!.id}/run`,
      headers: { cookie: demo.cookie },
    });
    expect(run.statusCode).toBe(200);
    expect(run.json().run.findings.length).toBeGreaterThan(0);
    expect(run.json().run.findings[0].source_record_ids.length).toBeGreaterThan(0);
    if (run.json().run.approvals.length) {
      const approvals = await app.inject({ method: "GET", url: "/api/approvals", headers: { cookie: demo.cookie } });
      expect(approvals.json().items.length).toBeGreaterThan(0);
    }
    await app.close();
  });

  it("marks jobs as needing a connection when connectors are absent", async () => {
    const app = await makeApp();
    const signup = await app.inject({
      method: "POST",
      url: "/api/auth/signup",
      payload: { company: "Northline Field Services", name: "Workspace Owner", email: "owner@example.com", password: "password1" },
    });
    const cookie = cookieFrom(signup);
    const lib = await app.inject({ method: "GET", url: "/api/library?q=Unapplied", headers: { cookie } });
    const item = lib.json().items.find((row: { name: string }) => row.name.startsWith("Unapplied cash aging") && !row.name.includes("variant"));
    expect(item.runnable).toBe(false);
    expect(item.availability_label).toMatch(/QuickBooks Online/);
    const run = await app.inject({
      method: "POST",
      url: `/api/workflows/${item.id}/run`,
      headers: { cookie },
    });
    expect(run.statusCode).toBe(409);
    await app.close();
  });
});
