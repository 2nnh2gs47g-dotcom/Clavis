import Fastify from "fastify";
import cookie from "@fastify/cookie";
import fastifyStatic from "@fastify/static";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config, qboConfigured, sfdcConfigured } from "./config.js";
import { CATALOG_FUNCTIONS, CATALOG_INDUSTRIES, CONNECTOR_NAMES, WORKFLOW_CATALOG } from "./library/catalog.js";
import { getRunnableDefinition } from "./library/engine.js";
import {
  generateAndDeliverBrief,
  getBriefSettings,
  listBriefs,
  updateBriefSettings,
} from "./briefs/service.js";
import { billingOverview, createCheckout, createPortal, handleStripeWebhook } from "./billing/service.js";
import {
  exchangeQboCode,
  exchangeSfdcCode,
  qboAuthorizeUrl,
  sfdcAuthorizeUrl,
} from "./connectors/oauth.js";
import {
  attachDemoConnections,
  audit,
  connectedProviders,
  connectorRunSource,
  createSession,
  dashboardMetrics,
  decideApproval,
  executeApproval,
  HttpError,
  listApprovals,
  listAudit,
  listConnections,
  listDemoWorkspaces,
  listFindings,
  listRuns,
  loadAuthUser,
  missingConnectors,
  resetDemoWorkspace,
  runWorkflows,
  saveOauthConnection,
  signin,
  signup,
  startDemoWorkspace,
  switchDemoRole,
} from "./services.js";
import { LIVE_CONNECTOR_IDS } from "./types.js";
import { flagshipKeysFor, flagshipWorkflowsFor, workflowStatusLabel } from "./library/flagship.js";
import type { AuthUser, Role } from "./types.js";
import { ROLES } from "./types.js";
import { newId } from "./crypto.js";

const DEMO_ONLY_CONNECTORS = [
  { provider: "epicor", name: "Epicor Kinetic" },
  { provider: "toast", name: "Toast" },
  { provider: "paycom", name: "Paycom" },
  { provider: "adp", name: "ADP" },
  { provider: "qbe", name: "QuickBooks Enterprise" },
  { provider: "identity", name: "Identity directory" },
  { provider: "email", name: "Email" },
];

declare module "fastify" {
  interface FastifyRequest {
    authUser: AuthUser | null;
  }
}

function webDist(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), "web/dist"),
    path.resolve(here, "../../web/dist"),
    path.resolve(here, "../../../web/dist"),
  ];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

export async function buildApp() {
  const app = Fastify({ logger: false });
  await app.register(cookie, { secret: config.sessionSecret });
  app.addContentTypeParser("application/json", { parseAs: "buffer" }, (req, body, done) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body || ""));
    (req as { rawBody?: Buffer }).rawBody = buf;
    if (!buf.length) {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(buf.toString("utf8")));
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  app.decorateRequest("authUser", null);
  app.addHook("preHandler", async (req) => {
    const raw = req.cookies[config.cookieName];
    const unsigned = raw ? req.unsignCookie(raw) : { valid: false, value: null };
    req.authUser = unsigned.valid ? await loadAuthUser(unsigned.value || undefined) : null;
  });

  const setSession = (reply: { setCookie: Function }, sessionId: string) => {
    reply.setCookie(config.cookieName, sessionId, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      signed: true,
      secure: config.cookieSecure,
      maxAge: config.sessionDays * 86400,
    });
  };

  const requireUser = (req: { authUser: AuthUser | null }) => {
    if (!req.authUser) throw new HttpError(401, "Sign in required");
    return req.authUser;
  };

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) {
      return reply.code(err.status).send({ error: err.message });
    }
    const typed = err as { statusCode?: number; message?: string };
    const status = typed.statusCode || 500;
    return reply.code(status).send({ error: typed.message || "Server error" });
  });

  app.get("/healthz", async () => ({ ok: true }));

  app.post("/api/auth/signup", async (req, reply) => {
    const body = req.body as { company?: string; name?: string; email?: string; password?: string };
    const user = await signup({
      company: body.company || "",
      name: body.name || "",
      email: body.email || "",
      password: body.password || "",
    });
    const sessionId = await createSession(user);
    setSession(reply, sessionId);
    return { user: await loadAuthUser(sessionId) };
  });

  app.post("/api/auth/signin", async (req, reply) => {
    const body = req.body as { email?: string; password?: string };
    const user = await signin(body.email || "", body.password || "");
    const sessionId = await createSession(user);
    setSession(reply, sessionId);
    return { user: await loadAuthUser(sessionId) };
  });

  app.post("/api/auth/signout", async (req, reply) => {
    reply.clearCookie(config.cookieName, { path: "/" });
    return { ok: true };
  });

  app.get("/api/auth/me", async (req) => {
    if (!req.authUser) throw new HttpError(401, "Sign in required");
    return { user: req.authUser };
  });

  app.get("/api/demo/workspaces", async () => {
    return { workspaces: listDemoWorkspaces() };
  });

  app.post("/api/demo/start", async (req, reply) => {
    const profile = (req.body as { profile?: string } | undefined)?.profile;
    const { sessionId } = await startDemoWorkspace(profile);
    setSession(reply, sessionId);
    return { user: await loadAuthUser(sessionId) };
  });

  app.post("/api/demo/reset", async (req) => {
    const user = requireUser(req);
    await resetDemoWorkspace(user);
    return { ok: true, user };
  });

  app.post("/api/demo/switch-role", async (req, reply) => {
    const user = requireUser(req);
    const role = (req.body as { role?: Role }).role;
    if (!role || !ROLES.includes(role)) throw new HttpError(400, "Unknown role");
    const raw = req.cookies[config.cookieName];
    const unsigned = raw ? req.unsignCookie(raw) : { valid: false, value: null };
    const { sessionId } = await switchDemoRole(user, role, unsigned.value || "");
    setSession(reply, sessionId);
    return { user: await loadAuthUser(sessionId) };
  });

  app.get("/api/dashboard", async (req) => {
    const user = requireUser(req);
    return dashboardMetrics(user);
  });

  app.get("/api/connections", async (req) => {
    const user = requireUser(req);
    const live = await listConnections(user.tenant_id);
    return {
      qbo_oauth_ready: qboConfigured(),
      sfdc_oauth_ready: sfdcConfigured(),
      live: [
        {
          provider: "quickbooks",
          name: "QuickBooks Online",
          kind: "live",
          oauth: qboConfigured(),
          connection: live.find((c) => c.provider === "quickbooks") || null,
        },
        {
          provider: "salesforce",
          name: "Salesforce",
          kind: "live",
          oauth: sfdcConfigured(),
          connection: live.find((c) => c.provider === "salesforce") || null,
        },
      ],
      demo_adapters: DEMO_ONLY_CONNECTORS.map((p) => ({
        ...p,
        label: "Demo data",
        live_label: "Design-partner pilot",
        status: live.find((c) => c.provider === p.provider)?.status || "available",
        connection: live.find((c) => c.provider === p.provider) || null,
        live_supported: false,
      })),
      pilots: DEMO_ONLY_CONNECTORS.map((p) => ({
        ...p,
        label: "Demo data",
        live_label: "Design-partner pilot",
        status: "preview",
      })),
    };
  });

  app.post("/api/connections/demo", async (req) => {
    const user = requireUser(req);
    if (user.role === "Viewer") throw new HttpError(403, "Viewers cannot change connections");
    await attachDemoConnections(user.tenant_id);
    await audit({
      tenantId: user.tenant_id,
      actor: user,
      action: "connection_change",
      entityType: "connection",
      detail: { mode: "sandbox_demo" },
    });
    return { ok: true };
  });

  app.get("/api/connections/qbo/authorize", async (req, reply) => {
    const user = requireUser(req);
    if (!qboConfigured()) throw new HttpError(400, "QuickBooks Online OAuth is not configured; use the Sandbox Demo Connector");
    const state = `${user.tenant_id}.${newId("st")}`;
    return reply.redirect(qboAuthorizeUrl(state));
  });

  app.get("/api/connections/qbo/callback", async (req, reply) => {
    const user = requireUser(req);
    const query = req.query as { code?: string; realmId?: string; state?: string };
    if (!query.code) throw new HttpError(400, "Missing code");
    const tokens = await exchangeQboCode(query.code);
    await saveOauthConnection({
      tenantId: user.tenant_id,
      provider: "quickbooks",
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
      realmId: query.realmId || null,
    });
    await audit({
      tenantId: user.tenant_id,
      actor: user,
      action: "connection_change",
      entityType: "connection",
      detail: { provider: "quickbooks", mode: "live_oauth" },
    });
    return reply.redirect("/app/connectors");
  });

  app.get("/api/connections/sfdc/authorize", async (req, reply) => {
    const user = requireUser(req);
    if (!sfdcConfigured()) throw new HttpError(400, "Salesforce OAuth is not configured; use the Sandbox Demo Connector");
    const state = `${user.tenant_id}.${newId("st")}`;
    return reply.redirect(sfdcAuthorizeUrl(state));
  });

  app.get("/api/connections/sfdc/callback", async (req, reply) => {
    const user = requireUser(req);
    const query = req.query as { code?: string };
    if (!query.code) throw new HttpError(400, "Missing code");
    const tokens = await exchangeSfdcCode(query.code);
    await saveOauthConnection({
      tenantId: user.tenant_id,
      provider: "salesforce",
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: null,
      metadata: { instance_url: tokens.instance_url },
    });
    await audit({
      tenantId: user.tenant_id,
      actor: user,
      action: "connection_change",
      entityType: "connection",
      detail: { provider: "salesforce", mode: "live_oauth" },
    });
    return reply.redirect("/app/connectors");
  });

  app.get("/api/workflows", async (req) => {
    const user = requireUser(req);
    const connections = await listConnections(user.tenant_id);
    const items = flagshipWorkflowsFor(user).map((w) => {
      const status = workflowStatusLabel(w.required_connectors, connections);
      return {
        key: w.key,
        name: w.name,
        systems: w.systems,
        mode: w.mode,
        status,
        status_label: status === "LIVE" ? "Live" : "Demo data",
      };
    });
    const allLive = items.every((item) => item.status === "LIVE");
    return {
      heading: allLive ? "Live workflows" : "Demo workflows",
      run_all_label: `Run all ${items.length} · Weekly Executive Brief`,
      live: items,
      items,
    };
  });

  app.post("/api/workflows/run-all", async (req) => {
    const user = requireUser(req);
    const runs = await runWorkflows(user, flagshipKeysFor(user));
    return { brief: "Weekly Executive Brief", runs };
  });

  app.post("/api/workflows/:key/run", async (req) => {
    const user = requireUser(req);
    const key = (req.params as { key: string }).key;
    const runs = await runWorkflows(user, [key]);
    return { run: runs[0] };
  });

  app.get("/api/runs", async (req) => {
    const user = requireUser(req);
    return { runs: await listRuns(user.tenant_id) };
  });

  app.get("/api/findings", async (req) => {
    const user = requireUser(req);
    const runId = (req.query as { run_id?: string }).run_id;
    return { findings: await listFindings(user.tenant_id, runId) };
  });

  app.get("/api/library", async (req) => {
    const user = requireUser(req);
    const connected = await connectedProviders(user.tenant_id);
    const connections = await listConnections(user.tenant_id);
    const q = ((req.query as { q?: string; industry?: string; status?: string }).q || "").toLowerCase();
    const industry = (req.query as { industry?: string }).industry || "";
    const status = (req.query as { status?: string }).status || "";
    const items = WORKFLOW_CATALOG.filter((item) => {
      if (industry && item.industry !== industry) return false;
      if (status && item.status !== status) return false;
      if (!q) return true;
      return `${item.name} ${item.summary} ${item.industry} ${item.function}`.toLowerCase().includes(q);
    }).map((item) => {
      const missing = missingConnectors(item.required_connectors, connected);
      const runnable = item.status === "RUNNABLE" && missing.length === 0;
      const run_source = connectorRunSource(item.required_connectors, connections);
      const live_capable = item.required_connectors.every((c) => LIVE_CONNECTOR_IDS.includes(c));
      const availability_label = runnable
        ? run_source === "live"
          ? "Runnable · live connectors"
          : run_source === "mixed"
            ? "Runnable · live + demo data"
            : "Runnable · demo data"
        : `Needs ${missing.map((c) => CONNECTOR_NAMES[c]).join(" + ")}`;
      return {
        ...item,
        runnable,
        availability: runnable ? "runnable" : "needs_connector",
        availability_label,
        missing_connectors: missing,
        run_source,
        live_capable,
        systems: item.systems,
        definition: runnable
          ? {
              inputs: getRunnableDefinition(item.id)?.inputs,
              citation_rule: item.citation_rule,
            }
          : null,
      };
    });
    const runnableNow = WORKFLOW_CATALOG.filter((item) => missingConnectors(item.required_connectors, connected).length === 0).length;
    return {
      total: WORKFLOW_CATALOG.length,
      runnable: runnableNow,
      catalog_runnable: WORKFLOW_CATALOG.filter((item) => item.status === "RUNNABLE").length,
      needs_connector: WORKFLOW_CATALOG.length - runnableNow,
      industries: CATALOG_INDUSTRIES,
      functions: CATALOG_FUNCTIONS,
      items,
    };
  });

  app.get("/api/library/:id", async (req) => {
    const user = requireUser(req);
    const id = (req.params as { id: string }).id;
    const item = WORKFLOW_CATALOG.find((w) => w.id === id);
    if (!item) throw new HttpError(404, "Unknown workflow");
    const connected = await connectedProviders(user.tenant_id);
    const connections = await listConnections(user.tenant_id);
    const missing = missingConnectors(item.required_connectors, connected);
    const runnable = item.status === "RUNNABLE" && missing.length === 0;
    const run_source = connectorRunSource(item.required_connectors, connections);
    return {
      item: {
        ...item,
        runnable,
        availability: runnable ? "runnable" : "needs_connector",
        availability_label: runnable ? `Runnable · ${run_source === "live" ? "live connectors" : "demo data"}` : item.connector_label,
        missing_connectors: missing,
        run_source,
      },
      definition: getRunnableDefinition(id) || null,
    };
  });

  app.get("/api/approvals", async (req) => {
    const user = requireUser(req);
    return { items: await listApprovals(user.tenant_id) };
  });

  app.post("/api/approvals/:id/approve", async (req) => {
    const user = requireUser(req);
    const id = (req.params as { id: string }).id;
    const note = ((req.body as { note?: string })?.note || "").trim();
    return { item: await decideApproval(user, id, "APPROVED", note) };
  });

  app.post("/api/approvals/:id/reject", async (req) => {
    const user = requireUser(req);
    const id = (req.params as { id: string }).id;
    const note = ((req.body as { note?: string })?.note || "").trim();
    return { item: await decideApproval(user, id, "REJECTED", note) };
  });

  app.post("/api/approvals/:id/execute", async (req) => {
    const user = requireUser(req);
    const id = (req.params as { id: string }).id;
    return { item: await executeApproval(user, id) };
  });

  app.get("/api/briefs/settings", async (req) => {
    const user = requireUser(req);
    return getBriefSettings(user);
  });

  app.post("/api/briefs/settings", async (req) => {
    const user = requireUser(req);
    return updateBriefSettings(user, (req.body || {}) as Parameters<typeof updateBriefSettings>[1]);
  });

  app.get("/api/briefs", async (req) => {
    const user = requireUser(req);
    return listBriefs(user.tenant_id);
  });

  app.post("/api/briefs/test", async (req) => {
    const user = requireUser(req);
    return generateAndDeliverBrief(user, "test");
  });

  app.get("/api/billing", async (req) => {
    const user = requireUser(req);
    return billingOverview(user);
  });

  app.post("/api/billing/checkout", async (req) => {
    const user = requireUser(req);
    const planId = ((req.body as { plan_id?: string })?.plan_id || "").trim();
    const origin = `${req.protocol}://${req.headers.host || `127.0.0.1:${config.port}`}`;
    return createCheckout(user, planId, origin);
  });

  app.post("/api/billing/portal", async (req) => {
    const user = requireUser(req);
    const origin = `${req.protocol}://${req.headers.host || `127.0.0.1:${config.port}`}`;
    return createPortal(user, origin);
  });

  app.post("/api/billing/webhook", async (req) => {
    const raw = (req as { rawBody?: Buffer }).rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const signature = req.headers["stripe-signature"];
    return handleStripeWebhook(raw, typeof signature === "string" ? signature : undefined);
  });

  app.get("/api/audit", async (req) => {
    const user = requireUser(req);
    const action = (req.query as { action?: string }).action;
    return { events: await listAudit(user.tenant_id, action) };
  });

  app.get("/api/audit/export", async (req, reply) => {
    const user = requireUser(req);
    const format = ((req.query as { format?: string }).format || "json").toLowerCase();
    const events = await listAudit(user.tenant_id);
    if (format === "csv") {
      const header = "id,created_at,actor_user_id,actor_role,action,entity_type,entity_id,source_record_ids,detail_json";
      const lines = events.map((e) => {
        const row = e as Record<string, unknown>;
        return [
          row.id,
          row.created_at,
          row.actor_user_id,
          row.actor_role,
          row.action,
          row.entity_type,
          row.entity_id,
          row.source_record_ids,
          row.detail_json,
        ]
          .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
          .join(",");
      });
      reply.header("Content-Type", "text/csv");
      reply.header("Content-Disposition", "attachment; filename=clavis-audit.csv");
      return `${header}\n${lines.join("\n")}`;
    }
    reply.header("Content-Type", "application/json");
    return { events };
  });

  const dist = webDist();
  if (fs.existsSync(dist)) {
    await app.register(fastifyStatic, { root: dist, wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api") || req.url.startsWith("/healthz") || req.url.startsWith("/assets/")) {
        return reply.code(404).send({ error: "Not found" });
      }
      return reply.sendFile("index.html");
    });
  }

  return app;
}
