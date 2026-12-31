import { afterEach, describe, expect, it } from "vitest";
import { closeDb } from "../src/db/client.js";
import { cookieFrom, demoSession, makeApp, switchRole } from "./helpers.js";

describe("API integration", () => {
  afterEach(async () => {
    await closeDb();
  });

  it("returns healthz", async () => {
    const app = await makeApp();
    const res = await app.inject({ method: "GET", url: "/healthz" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
    await app.close();
  });

  it("signs up, signs in, and starts a demo workspace", async () => {
    const app = await makeApp();
    const signup = await app.inject({
      method: "POST",
      url: "/api/auth/signup",
      payload: { company: "Northline Field Services", name: "Casey Brooks", email: "casey@example.com", password: "password1" },
    });
    expect(signup.statusCode).toBe(200);
    const cookie = cookieFrom(signup);
    const me = await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });
    expect(me.json().user.role).toBe("Owner");

    const demo = await demoSession(app);
    expect(demo.user.is_demo).toBe(true);
    expect(demo.user.role).toBe("Operator");
    const dash = await app.inject({ method: "GET", url: "/api/dashboard", headers: { cookie: demo.cookie } });
    expect(dash.json().open_ar).toBe(147350);
    expect(dash.json().unpaid_ap).toBe(36400);
    expect(dash.json().pipeline).toBe(1920000);
    expect(dash.json().accounts).toBe(8);
    expect(dash.json().open_cases).toBe(4);
    expect(dash.json().p1_cases).toBe(2);
    await app.close();
  });

  it("runs the weekly executive brief and stages approvals", async () => {
    const app = await makeApp();
    const demo = await demoSession(app);
    const brief = await app.inject({
      method: "POST",
      url: "/api/workflows/run-all",
      headers: { cookie: demo.cookie },
    });
    expect(brief.statusCode).toBe(200);
    expect(brief.json().runs).toHaveLength(5);
    const findings = await app.inject({ method: "GET", url: "/api/findings", headers: { cookie: demo.cookie } });
    const titles = findings.json().findings.map((f: { title: string }) => f.title).join(" | ");
    expect(titles).toContain("Midwest Precision Tooling");
    expect(titles).toContain("BlueRidge Orthopedic Clinics");
    const approvals = await app.inject({ method: "GET", url: "/api/approvals", headers: { cookie: demo.cookie } });
    expect(approvals.json().items.length).toBeGreaterThanOrEqual(2);
    await app.close();
  });

  it("enforces second-person approval, role checks, execution, and audit export", async () => {
    const app = await makeApp();
    const demo = await demoSession(app);
    await app.inject({ method: "POST", url: "/api/workflows/uc2-closed-won-invoice-check/run", headers: { cookie: demo.cookie } });
    await app.inject({ method: "POST", url: "/api/workflows/uc3-duplicate-vendor-bill/run", headers: { cookie: demo.cookie } });
    const approvals = await app.inject({ method: "GET", url: "/api/approvals", headers: { cookie: demo.cookie } });
    const invoice = approvals.json().items.find((i: { kind: string }) => i.kind === "invoice_draft");
    const hold = approvals.json().items.find((i: { kind: string }) => i.kind === "vendor_bill_hold");

    const self = await app.inject({
      method: "POST",
      url: `/api/approvals/${invoice.id}/approve`,
      headers: { cookie: demo.cookie, "content-type": "application/json" },
      payload: { note: "self" },
    });
    expect(self.statusCode).toBe(403);

    const wrong = await switchRole(app, demo.cookie, "AR_Manager");
    const wrongRole = await app.inject({
      method: "POST",
      url: `/api/approvals/${hold.id}/approve`,
      headers: { cookie: wrong.cookie, "content-type": "application/json" },
      payload: { note: "wrong role" },
    });
    expect(wrongRole.statusCode).toBe(403);

    const ar = await app.inject({
      method: "POST",
      url: `/api/approvals/${invoice.id}/approve`,
      headers: { cookie: wrong.cookie, "content-type": "application/json" },
      payload: { note: "Invoice matches Closed-Won." },
    });
    expect(ar.statusCode).toBe(200);
    expect(ar.json().item.status).toBe("APPROVED");

    const controller = await switchRole(app, wrong.cookie, "Controller");
    const ctrl = await app.inject({
      method: "POST",
      url: `/api/approvals/${hold.id}/approve`,
      headers: { cookie: controller.cookie, "content-type": "application/json" },
      payload: { note: "Hold the duplicate." },
    });
    expect(ctrl.statusCode).toBe(200);

    const executed = await app.inject({
      method: "POST",
      url: `/api/approvals/${invoice.id}/execute`,
      headers: { cookie: controller.cookie },
    });
    expect(executed.statusCode).toBe(200);
    expect(executed.json().item.status).toBe("EXECUTED");

    const audit = await app.inject({ method: "GET", url: "/api/audit", headers: { cookie: controller.cookie } });
    const actions = audit.json().events.map((e: { action: string }) => e.action);
    expect(actions).toEqual(expect.arrayContaining(["login", "workflow_run", "finding_generated", "draft_staged", "approval_decision", "execution"]));

    const csv = await app.inject({ method: "GET", url: "/api/audit/export?format=csv", headers: { cookie: controller.cookie } });
    expect(csv.statusCode).toBe(200);
    expect(csv.body).toContain("approval_decision");
    const json = await app.inject({ method: "GET", url: "/api/audit/export?format=json", headers: { cookie: controller.cookie } });
    expect(json.json().events.length).toBeGreaterThan(0);
    await app.close();
  });

  it("isolates tenants from each other's runs, findings, and approvals", async () => {
    const app = await makeApp();
    const a = await demoSession(app);
    await app.inject({ method: "POST", url: "/api/workflows/run-all", headers: { cookie: a.cookie } });
    const aApprovals = await app.inject({ method: "GET", url: "/api/approvals", headers: { cookie: a.cookie } });
    const stolenId = aApprovals.json().items[0].id;

    const b = await demoSession(app);
    const aFindings = await app.inject({ method: "GET", url: "/api/findings", headers: { cookie: a.cookie } });
    const aIds = new Set(aFindings.json().findings.map((f: { id: string }) => f.id));
    const bFindings = await app.inject({ method: "GET", url: "/api/findings", headers: { cookie: b.cookie } });
    const bRuns = await app.inject({ method: "GET", url: "/api/runs", headers: { cookie: b.cookie } });
    const bApprovals = await app.inject({ method: "GET", url: "/api/approvals", headers: { cookie: b.cookie } });
    expect(bFindings.json().findings.every((f: { id: string }) => !aIds.has(f.id))).toBe(true);
    expect(bRuns.json().runs.every((r: { id: string }) => r.id !== stolenId)).toBe(true);
    expect(bApprovals.json().items.every((item: { id: string }) => item.id !== stolenId)).toBe(true);

    const switched = await switchRole(app, b.cookie, "Controller");
    const steal = await app.inject({
      method: "POST",
      url: `/api/approvals/${stolenId}/approve`,
      headers: { cookie: switched.cookie, "content-type": "application/json" },
      payload: { note: "cross tenant" },
    });
    expect(steal.statusCode).toBe(404);
    await app.close();
  });

  it("lists sandbox demo metrics on the connector hub and 377 library items", async () => {
    const app = await makeApp();
    const demo = await demoSession(app);
    const cons = await app.inject({ method: "GET", url: "/api/connections", headers: { cookie: demo.cookie } });
    expect(cons.json().demo_adapters.every((p: { label: string; live_label: string }) => p.label === "Demo data" && p.live_label === "Design-partner pilot")).toBe(true);
    const lib = await app.inject({ method: "GET", url: "/api/library", headers: { cookie: demo.cookie } });
    expect(lib.json().total).toBe(377);
    expect(lib.json().runnable).toBe(377);
    await app.close();
  });

  it("replaces findings when the same workflow is run again", async () => {
    const app = await makeApp();
    const started = await app.inject({
      method: "POST",
      url: "/api/demo/start",
      payload: { profile: "restaurants" },
    });
    const cookie = cookieFrom(started);
    await app.inject({ method: "POST", url: "/api/workflows/lib-006/run", headers: { cookie } });
    await app.inject({ method: "POST", url: "/api/workflows/lib-006/run", headers: { cookie } });
    const findings = await app.inject({ method: "GET", url: "/api/findings", headers: { cookie } });
    const food = findings.json().findings.filter((f: { workflow_key: string; title: string }) => f.workflow_key === "lib-006");
    const titles = food.map((f: { title: string }) => f.title);
    expect(food.length).toBeGreaterThan(0);
    expect(new Set(titles).size).toBe(titles.length);
    await app.close();
  });

  it("features industry flagship workflows and labels demo runs as demo data", async () => {
    const app = await makeApp();
    const restaurant = await app.inject({ method: "POST", url: "/api/demo/start", payload: { profile: "restaurants" } });
    const restaurantCookie = cookieFrom(restaurant);
    const restaurantWf = await app.inject({ method: "GET", url: "/api/workflows", headers: { cookie: restaurantCookie } });
    expect(restaurantWf.json().heading).toBe("Demo workflows");
    expect(restaurantWf.json().items.every((w: { status: string; status_label: string }) => w.status === "DEMO" && w.status_label === "Demo data")).toBe(true);
    const restaurantNames = restaurantWf.json().items.map((w: { name: string }) => w.name).join(" | ");
    expect(restaurantNames).toContain("Food cost variance");
    expect(restaurantNames).toContain("Third-party delivery fee leakage");
    expect(restaurantNames).toContain("Duplicate Vendor Bill");
    expect(restaurantNames).not.toContain("Renewal & Collections Risk Brief");

    const manufacturing = await app.inject({ method: "POST", url: "/api/demo/start", payload: { profile: "manufacturing" } });
    const manufacturingWf = await app.inject({
      method: "GET",
      url: "/api/workflows",
      headers: { cookie: cookieFrom(manufacturing) },
    });
    const manufacturingNames = manufacturingWf.json().items.map((w: { name: string }) => w.name).join(" | ");
    expect(manufacturingNames).toContain("Work-order backlog");
    expect(manufacturingNames).toContain("Freight recovery");
    expect(manufacturingNames).not.toContain("Renewal & Collections Risk Brief");
    await app.close();
  });
});
