import { getDb } from "./db/client.js";
import { decryptSecret, encryptSecret, hashPassword, newId, nowIso, verifyPassword } from "./crypto.js";
import { config } from "./config.js";
import { DEMO_PASSWORD, DEMO_USERS, emptySnapshot, isDemoProfile } from "./seed/demoData.js";
import { DEMO_WORKSPACES, profileSnapshot, workspaceById } from "./seed/profiles.js";
import { clearDemoOperationalData, seedDemoReadyState } from "./seed/readyState.js";
import { applyCollections } from "./connectors/contract.js";
import { readDemoCollections } from "./connectors/demo.js";
import { LIVE_WORKFLOWS } from "./workflows/detectors.js";
import { catalogById, CONNECTOR_NAMES, WORKFLOW_CATALOG } from "./library/catalog.js";
import { runRunnableWorkflow } from "./library/engine.js";
import type { ConnectorId, DemoProfileId } from "./types.js";
import { DEMO_CONNECTOR_IDS } from "./types.js";
import {
  fetchQboInvoicesAndBills,
  fetchSfdcOpportunitiesAndCases,
  refreshQboToken,
  refreshSfdcToken,
} from "./connectors/oauth.js";
import type {
  ApprovalStatus,
  AuthUser,
  ConnectorSnapshot,
  Role,
  User,
} from "./types.js";
import { APPROVER_ROLES } from "./types.js";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function audit(opts: {
  tenantId: string;
  actor?: AuthUser | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  sourceRecordIds?: string[];
  detail?: Record<string, unknown>;
}): Promise<void> {
  await getDb().run(
    `INSERT INTO audit_events (id, tenant_id, actor_user_id, actor_role, action, entity_type, entity_id, source_record_ids, detail_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId("aud"),
      opts.tenantId,
      opts.actor?.id ?? null,
      opts.actor?.role ?? null,
      opts.action,
      opts.entityType,
      opts.entityId ?? null,
      opts.sourceRecordIds ? JSON.stringify(opts.sourceRecordIds) : null,
      JSON.stringify(opts.detail ?? {}),
      nowIso(),
    ],
  );
}

export async function createSession(user: User): Promise<string> {
  const id = newId("ses");
  const expires = new Date(Date.now() + config.sessionDays * 86400000).toISOString();
  await getDb().run(
    `INSERT INTO sessions (id, tenant_id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
    [id, user.tenant_id, user.id, expires, nowIso()],
  );
  return id;
}

export async function loadAuthUser(sessionId: string | undefined): Promise<AuthUser | null> {
  if (!sessionId) return null;
  const db = getDb();
  const session = await db.get<{ id: string; user_id: string; tenant_id: string; expires_at: string }>(
    `SELECT * FROM sessions WHERE id = ?`,
    [sessionId],
  );
  if (!session) return null;
  if (Date.parse(session.expires_at) < Date.now()) return null;
  const user = await db.get<User>(`SELECT * FROM users WHERE id = ? AND tenant_id = ?`, [
    session.user_id,
    session.tenant_id,
  ]);
  if (!user) return null;
  const tenant = await db.get<{ name: string; is_demo: number; demo_as_of: string | null; demo_profile: string | null }>(
    `SELECT name, is_demo, demo_as_of, demo_profile FROM tenants WHERE id = ?`,
    [user.tenant_id],
  );
  if (!tenant) return null;
  return {
    id: user.id,
    tenant_id: user.tenant_id,
    email: user.email,
    name: user.name,
    role: user.role,
    tenant_name: tenant.name,
    is_demo: Boolean(tenant.is_demo),
    demo_as_of: tenant.demo_as_of,
    demo_profile: tenant.demo_profile,
  };
}

export async function signup(input: {
  company: string;
  name: string;
  email: string;
  password: string;
}): Promise<User> {
  const email = input.email.trim().toLowerCase();
  if (!email.includes("@") || input.password.length < 8) {
    throw new HttpError(400, "Valid email and password of at least 8 characters are required");
  }
  const db = getDb();
  const existing = await db.get(`SELECT id FROM users WHERE email = ?`, [email]);
  if (existing) throw new HttpError(409, "An account with that email already exists");
  const tenantId = newId("ten");
  const userId = newId("usr");
  const created = nowIso();
  await db.run(`INSERT INTO tenants (id, name, is_demo, demo_as_of, demo_profile, created_at) VALUES (?, ?, 0, NULL, NULL, ?)`, [
    tenantId,
    input.company.trim() || "Workspace",
    created,
  ]);
  await db.run(
    `INSERT INTO users (id, tenant_id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, tenantId, email, input.name.trim() || "Owner", hashPassword(input.password), "Owner", created],
  );
  await seedTenantWorkflows(tenantId);
  const user = (await db.get<User>(`SELECT * FROM users WHERE id = ?`, [userId]))!;
  await audit({
    tenantId,
    actor: {
      id: user.id,
      tenant_id: tenantId,
      email: user.email,
      name: user.name,
      role: user.role,
      tenant_name: input.company,
      is_demo: false,
      demo_as_of: null,
      demo_profile: null,
    },
    action: "signup",
    entityType: "user",
    entityId: user.id,
  });
  return user;
}

export async function signin(emailRaw: string, password: string): Promise<User> {
  const email = emailRaw.trim().toLowerCase();
  const user = await getDb().get<User>(`SELECT * FROM users WHERE email = ?`, [email]);
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new HttpError(401, "Invalid email or password");
  }
  const auth = await loadAuthUserFromUser(user);
  await audit({ tenantId: user.tenant_id, actor: auth, action: "login", entityType: "session", entityId: user.id });
  return user;
}

async function loadAuthUserFromUser(user: User): Promise<AuthUser> {
  const tenant = await getDb().get<{ name: string; is_demo: number; demo_as_of: string | null; demo_profile: string | null }>(
    `SELECT name, is_demo, demo_as_of, demo_profile FROM tenants WHERE id = ?`,
    [user.tenant_id],
  );
  return {
    id: user.id,
    tenant_id: user.tenant_id,
    email: user.email,
    name: user.name,
    role: user.role,
    tenant_name: tenant?.name || "",
    is_demo: Boolean(tenant?.is_demo),
    demo_as_of: tenant?.demo_as_of ?? null,
    demo_profile: tenant?.demo_profile ?? null,
  };
}

export function listDemoWorkspaces() {
  return DEMO_WORKSPACES;
}

export async function startDemoWorkspace(profileRaw?: string): Promise<{ user: User; sessionId: string }> {
  const profile: DemoProfileId = isDemoProfile(profileRaw) ? profileRaw : "field-services";
  const template = workspaceById(profile)!;
  const db = getDb();
  const tenantId = newId("ten");
  const created = nowIso();
  await db.run(`INSERT INTO tenants (id, name, is_demo, demo_as_of, demo_profile, created_at) VALUES (?, ?, 1, ?, ?, ?)`, [
    tenantId,
    template.name,
    config.demoAsOf,
    profile,
    created,
  ]);
  const passwordHash = hashPassword(DEMO_PASSWORD);
  let operator: User | null = null;
  for (const demo of DEMO_USERS) {
    const id = newId("usr");
    await db.run(
      `INSERT INTO users (id, tenant_id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, tenantId, `${tenantId}.${demo.email}`, demo.name, passwordHash, demo.role, created],
    );
    if (demo.role === "Operator") {
      operator = (await db.get<User>(`SELECT * FROM users WHERE id = ?`, [id]))!;
    }
  }
  await seedTenantWorkflows(tenantId);
  await attachDemoConnections(tenantId);
  const user = operator!;
  const sessionId = await createSession(user);
  const auth = await loadAuthUserFromUser(user);
  await seedDemoReadyState(auth, profile);
  await audit({
    tenantId,
    actor: auth,
    action: "login",
    entityType: "demo_workspace",
    entityId: tenantId,
    detail: { mode: "instant_demo", profile },
  });
  return { user, sessionId };
}

export async function resetDemoWorkspace(actor: AuthUser): Promise<void> {
  if (!actor.is_demo) throw new HttpError(403, "Reset is available in Demo Mode only");
  const profile: DemoProfileId = isDemoProfile(actor.demo_profile) ? actor.demo_profile : "field-services";
  await clearDemoOperationalData(actor.tenant_id);
  await attachDemoConnections(actor.tenant_id);
  await seedDemoReadyState(actor, profile);
  await audit({
    tenantId: actor.tenant_id,
    actor,
    action: "demo_workspace_reset",
    entityType: "demo_workspace",
    entityId: actor.tenant_id,
    detail: { profile },
  });
}

export async function switchDemoRole(actor: AuthUser, role: Role, currentSessionId: string): Promise<{ user: User; sessionId: string }> {
  if (!actor.is_demo) throw new HttpError(403, "Role switching is available in Demo Mode only");
  const user = await getDb().get<User>(`SELECT * FROM users WHERE tenant_id = ? AND role = ?`, [actor.tenant_id, role]);
  if (!user) throw new HttpError(404, "Demo role not found");
  await getDb().run(`DELETE FROM sessions WHERE id = ? AND tenant_id = ?`, [currentSessionId, actor.tenant_id]);
  const sessionId = await createSession(user);
  const next = await loadAuthUserFromUser(user);
  await audit({
    tenantId: actor.tenant_id,
    actor: next,
    action: "login",
    entityType: "demo_role_switch",
    entityId: user.id,
    detail: { from_role: actor.role, to_role: role },
  });
  return { user, sessionId };
}

async function seedTenantWorkflows(tenantId: string): Promise<void> {
  const created = nowIso();
  for (const wf of WORKFLOW_CATALOG) {
    await getDb().run(
      `INSERT INTO workflows (id, tenant_id, key, name, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [newId("wf"), tenantId, wf.id, wf.name, "RUNNABLE", created],
    );
  }
  await ensureBriefSchedule(tenantId);
}

export async function ensureBriefSchedule(tenantId: string): Promise<void> {
  const existing = await getDb().get(`SELECT id FROM brief_schedules WHERE tenant_id = ?`, [tenantId]);
  if (existing) return;
  await getDb().run(
    `INSERT INTO brief_schedules (id, tenant_id, enabled, weekday, hour, timezone, email_enabled, slack_enabled, email_to, updated_at)
     VALUES (?, ?, 1, 1, 8, 'UTC', 1, 1, NULL, ?)`,
    [newId("sch"), tenantId, nowIso()],
  );
}

export async function attachDemoConnections(tenantId: string): Promise<void> {
  const now = nowIso();
  for (const provider of DEMO_CONNECTOR_IDS) {
    const existing = await getDb().get(`SELECT id FROM connections WHERE tenant_id = ? AND provider = ?`, [
      tenantId,
      provider,
    ]);
    if (existing) {
      await getDb().run(
        `UPDATE connections SET status = ?, mode = ?, updated_at = ? WHERE tenant_id = ? AND provider = ?`,
        ["connected", "sandbox_demo", now, tenantId, provider],
      );
    } else {
      await getDb().run(
        `INSERT INTO connections (id, tenant_id, provider, status, mode, realm_id, access_token_enc, refresh_token_enc, token_expires_at, metadata_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [newId("con"), tenantId, provider, "connected", "sandbox_demo", null, null, null, null, JSON.stringify({}), now, now],
      );
    }
  }
}

export async function listConnections(tenantId: string) {
  const rows = await getDb().all<{
    id: string;
    provider: string;
    status: string;
    mode: string;
    realm_id: string | null;
    updated_at: string;
  }>(`SELECT id, provider, status, mode, realm_id, updated_at FROM connections WHERE tenant_id = ?`, [tenantId]);
  return rows;
}

export async function saveOauthConnection(opts: {
  tenantId: string;
  provider: "quickbooks" | "salesforce";
  accessToken: string;
  refreshToken: string;
  expiresAt: string | null;
  realmId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const now = nowIso();
  const existing = await getDb().get<{ id: string }>(
    `SELECT id FROM connections WHERE tenant_id = ? AND provider = ?`,
    [opts.tenantId, opts.provider],
  );
  const access = encryptSecret(opts.accessToken);
  const refresh = encryptSecret(opts.refreshToken);
  const meta = JSON.stringify(opts.metadata ?? {});
  if (existing) {
    await getDb().run(
      `UPDATE connections SET status = ?, mode = ?, realm_id = ?, access_token_enc = ?, refresh_token_enc = ?, token_expires_at = ?, metadata_json = ?, updated_at = ?
       WHERE tenant_id = ? AND provider = ?`,
      ["connected", "live_oauth", opts.realmId ?? null, access, refresh, opts.expiresAt, meta, now, opts.tenantId, opts.provider],
    );
  } else {
    await getDb().run(
      `INSERT INTO connections (id, tenant_id, provider, status, mode, realm_id, access_token_enc, refresh_token_enc, token_expires_at, metadata_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId("con"),
        opts.tenantId,
        opts.provider,
        "connected",
        "live_oauth",
        opts.realmId ?? null,
        access,
        refresh,
        opts.expiresAt,
        meta,
        now,
        now,
      ],
    );
  }
}

async function getConnection(tenantId: string, provider: string) {
  return getDb().get<{
    mode: string;
    realm_id: string | null;
    access_token_enc: string | null;
    refresh_token_enc: string | null;
    token_expires_at: string | null;
    metadata_json: string | null;
  }>(`SELECT * FROM connections WHERE tenant_id = ? AND provider = ?`, [tenantId, provider]);
}

export async function loadSnapshot(actor: AuthUser): Promise<ConnectorSnapshot> {
  const asOf = actor.demo_as_of || new Date().toISOString().slice(0, 10);
  const profile: DemoProfileId = isDemoProfile(actor.demo_profile) ? actor.demo_profile : "field-services";
  const qbo = await getConnection(actor.tenant_id, "quickbooks");
  const sfdc = await getConnection(actor.tenant_id, "salesforce");
  const demo = profileSnapshot(profile, asOf);
  const connected = await connectedProviders(actor.tenant_id);

  const fillDemo = (snapshot: ConnectorSnapshot, provider: ConnectorId) => {
    if (!connected.has(provider) && !actor.is_demo) return;
    const read = readDemoCollections(provider, profile, asOf);
    applyCollections(snapshot, read.collections);
  };

  if ((!qbo || qbo.mode === "sandbox_demo") && (!sfdc || sfdc.mode === "sandbox_demo")) {
    if (actor.is_demo || qbo?.mode === "sandbox_demo" || sfdc?.mode === "sandbox_demo") {
      const snapshot = emptySnapshot(asOf);
      for (const provider of DEMO_CONNECTOR_IDS) fillDemo(snapshot, provider);
      if (actor.is_demo) return demo;
      return snapshot;
    }
  }

  const snapshot: ConnectorSnapshot = emptySnapshot(asOf);

  if (!qbo || qbo.mode === "sandbox_demo") {
    if (connected.has("quickbooks") || actor.is_demo) {
      snapshot.invoices = demo.invoices;
      snapshot.bills = demo.bills;
      snapshot.payments = demo.payments;
      snapshot.credit_memos = demo.credit_memos;
      snapshot.vendors = demo.vendors;
      snapshot.customers = demo.customers;
    }
  } else if (qbo.access_token_enc && qbo.realm_id) {
    let token = decryptSecret(qbo.access_token_enc);
    if (qbo.token_expires_at && Date.parse(qbo.token_expires_at) < Date.now() + 60000 && qbo.refresh_token_enc) {
      const refreshed = await refreshQboToken(decryptSecret(qbo.refresh_token_enc));
      token = refreshed.access_token;
      await saveOauthConnection({
        tenantId: actor.tenant_id,
        provider: "quickbooks",
        accessToken: refreshed.access_token,
        refreshToken: refreshed.refresh_token,
        expiresAt: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
        realmId: qbo.realm_id,
      });
    }
    const live = await fetchQboInvoicesAndBills(token, qbo.realm_id);
    snapshot.invoices = mapQboInvoices(live.invoices);
    snapshot.bills = mapQboBills(live.bills);
  }

  if (!sfdc || sfdc.mode === "sandbox_demo") {
    if (connected.has("salesforce") || actor.is_demo) {
      snapshot.opportunities = demo.opportunities;
      snapshot.cases = demo.cases;
      snapshot.accounts = demo.accounts;
      snapshot.crm_users = demo.crm_users;
      snapshot.contacts = demo.contacts;
    }
  } else if (sfdc.access_token_enc) {
    let token = decryptSecret(sfdc.access_token_enc);
    const meta = sfdc.metadata_json ? (JSON.parse(sfdc.metadata_json) as { instance_url?: string }) : {};
    if (sfdc.refresh_token_enc) {
      try {
        const refreshed = await refreshSfdcToken(decryptSecret(sfdc.refresh_token_enc));
        token = refreshed.access_token;
        meta.instance_url = refreshed.instance_url || meta.instance_url;
      } catch {
        // keep existing token if refresh is unnecessary or fails transiently
      }
    }
    if (meta.instance_url) {
      const live = await fetchSfdcOpportunitiesAndCases(token, meta.instance_url);
      snapshot.opportunities = mapSfdcOpps(live.opportunities);
      snapshot.cases = mapSfdcCases(live.cases);
    }
  }

  for (const provider of DEMO_CONNECTOR_IDS) {
    if (provider === "quickbooks" || provider === "salesforce") continue;
    fillDemo(snapshot, provider);
  }

  return snapshot;
}

function mapQboInvoices(payload: unknown): ConnectorSnapshot["invoices"] {
  const list = (payload as { QueryResponse?: { Invoice?: Array<Record<string, unknown>> } })?.QueryResponse?.Invoice || [];
  return list.map((inv) => ({
    id: `QBO-INV-${String(inv.Id)}`,
    customer: String((inv.CustomerRef as { name?: string } | undefined)?.name || "Customer"),
    amount: Number(inv.TotalAmt || 0),
    balance: Number(inv.Balance || 0),
    due_date: String(inv.DueDate || inv.TxnDate || ""),
    txn_date: String(inv.TxnDate || ""),
    status: Number(inv.Balance || 0) > 0 ? "open" : "paid",
  }));
}

function mapQboBills(payload: unknown): ConnectorSnapshot["bills"] {
  const list = (payload as { QueryResponse?: { Bill?: Array<Record<string, unknown>> } })?.QueryResponse?.Bill || [];
  return list.map((bill) => ({
    id: `QBO-BILL-${String(bill.Id)}`,
    vendor: String((bill.VendorRef as { name?: string } | undefined)?.name || "Vendor"),
    doc_number: String(bill.DocNumber || bill.Id),
    amount: Number(bill.TotalAmt || 0),
    balance: Number(bill.Balance || 0),
    due_date: String(bill.DueDate || bill.TxnDate || ""),
    txn_date: String(bill.TxnDate || ""),
    terms: String((bill.SalesTermRef as { name?: string } | undefined)?.name || ""),
    discount_percent: null,
    discount_days: null,
    discount_expires: null,
    status: Number(bill.Balance || 0) > 0 ? "open" : "paid",
  }));
}

function mapSfdcOpps(payload: unknown): ConnectorSnapshot["opportunities"] {
  const list = (payload as { records?: Array<Record<string, unknown>> })?.records || [];
  return list.map((opp) => ({
    id: `SFDC-OPP-${String(opp.Id)}`,
    account: String((opp.Account as { Name?: string } | undefined)?.Name || "Account"),
    name: String(opp.Name || ""),
    amount: Number(opp.Amount || 0),
    stage: String(opp.StageName || ""),
    close_date: String(opp.CloseDate || ""),
    type: String(opp.Type || "").toLowerCase().includes("renew") ? "renewal" : "new",
  }));
}

function mapSfdcCases(payload: unknown): ConnectorSnapshot["cases"] {
  const list = (payload as { records?: Array<Record<string, unknown>> })?.records || [];
  return list.map((c) => {
    const priorityRaw = String(c.Priority || "P3");
    const priority = priorityRaw.includes("1") || priorityRaw.toLowerCase() === "high" ? "P1" : priorityRaw.includes("2") ? "P2" : "P3";
    return {
      id: `SFDC-CASE-${String(c.Id)}`,
      account: String((c.Account as { Name?: string } | undefined)?.Name || "Account"),
      subject: String(c.Subject || ""),
      priority: priority as "P1" | "P2" | "P3",
      status: String(c.Status || "").toLowerCase().includes("closed") ? "closed" : "open",
    };
  });
}

export async function connectedProviders(tenantId: string): Promise<Set<string>> {
  const rows = await listConnections(tenantId);
  return new Set(rows.filter((r) => r.status === "connected").map((r) => r.provider));
}

export function missingConnectors(required: ConnectorId[], connected: Set<string>): ConnectorId[] {
  return required.filter((c) => !connected.has(c));
}

export function connectorRunSource(
  required: ConnectorId[],
  connections: Array<{ provider: string; mode: string; status: string }>,
): "live" | "demo" | "mixed" {
  const modes = required.map((provider) => {
    const row = connections.find((c) => c.provider === provider && c.status === "connected");
    if (row?.mode === "live_oauth") return "live";
    return "demo";
  });
  if (modes.every((m) => m === "live")) return "live";
  if (modes.every((m) => m === "demo")) return "demo";
  return "mixed";
}

export { CONNECTOR_NAMES };

export async function runWorkflows(actor: AuthUser, keys: string[]) {
  if (actor.role === "Viewer") throw new HttpError(403, "Viewers cannot run workflows");
  const snapshot = await loadSnapshot(actor);
  const connected = await connectedProviders(actor.tenant_id);
  const runs = [];
  for (const key of keys) {
    const item = catalogById(key);
    const live = LIVE_WORKFLOWS.find((w) => w.key === key);
    if (!item && !live) throw new HttpError(404, `Unknown workflow ${key}`);
    const required = item?.required_connectors || [];
    const missing = missingConnectors(required, connected);
    if (missing.length) {
      throw new HttpError(409, `${item?.name || key} needs ${missing.map((c) => CONNECTOR_NAMES[c]).join(" + ")} connected.`);
    }
    const name = item?.name || live!.name;
    const runId = newId("run");
    const created = nowIso();
    await getDb().run(
      `INSERT INTO workflow_runs (id, tenant_id, workflow_key, status, triggered_by_user_id, summary_json, created_at, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [runId, actor.tenant_id, key, "running", actor.id, null, created, null],
    );
    const result = runRunnableWorkflow(key, snapshot);
    await getDb().run(`DELETE FROM findings WHERE tenant_id = ? AND workflow_key = ?`, [actor.tenant_id, key]);
    await getDb().run(
      `DELETE FROM approval_items WHERE tenant_id = ? AND workflow_key = ? AND status IN ('DRAFT_STAGED', 'PENDING_APPROVAL')`,
      [actor.tenant_id, key],
    );
    for (const finding of result.findings) {
      const findingId = newId("fnd");
      await getDb().run(
        `INSERT INTO findings (id, tenant_id, run_id, workflow_key, title, severity, summary, amount, source_record_ids, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          findingId,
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
      await audit({
        tenantId: actor.tenant_id,
        actor,
        action: "finding_generated",
        entityType: "finding",
        entityId: findingId,
        sourceRecordIds: finding.source_record_ids,
        detail: { workflow_key: key, title: finding.title },
      });
    }
    for (const draft of result.approvals) {
      const approvalId = newId("apr");
      await getDb().run(
        `INSERT INTO approval_items (id, tenant_id, run_id, workflow_key, kind, title, amount, status, required_role, created_by_user_id, decided_by_user_id, decision_note, source_record_ids, payload_json, created_at, decided_at, executed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, NULL, NULL)`,
        [
          approvalId,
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
      await audit({
        tenantId: actor.tenant_id,
        actor,
        action: "draft_staged",
        entityType: "approval_item",
        entityId: approvalId,
        sourceRecordIds: draft.source_record_ids,
        detail: { status: "DRAFT_STAGED", then: "PENDING_APPROVAL", kind: draft.kind },
      });
    }
    const summary = { findings: result.findings.length, approvals: result.approvals.length, metrics: result.metrics };
    await getDb().run(
      `UPDATE workflow_runs SET status = ?, summary_json = ?, finished_at = ? WHERE id = ? AND tenant_id = ?`,
      ["completed", JSON.stringify(summary), nowIso(), runId, actor.tenant_id],
    );
    await audit({
      tenantId: actor.tenant_id,
      actor,
      action: "workflow_run",
      entityType: "workflow_run",
      entityId: runId,
      detail: { workflow_key: key, ...summary },
    });
    runs.push({ id: runId, workflow_key: key, name, summary, findings: result.findings, approvals: result.approvals });
  }
  return runs;
}

export async function listRuns(tenantId: string) {
  return getDb().all(`SELECT * FROM workflow_runs WHERE tenant_id = ? ORDER BY created_at DESC`, [tenantId]);
}

export async function listFindings(tenantId: string, runId?: string) {
  if (runId) {
    return getDb().all(`SELECT * FROM findings WHERE tenant_id = ? AND run_id = ? ORDER BY created_at DESC`, [
      tenantId,
      runId,
    ]);
  }
  return getDb().all(`SELECT * FROM findings WHERE tenant_id = ? ORDER BY created_at DESC`, [tenantId]);
}

export async function listApprovals(tenantId: string) {
  return getDb().all(`SELECT * FROM approval_items WHERE tenant_id = ? ORDER BY created_at DESC`, [tenantId]);
}

export async function decideApproval(
  actor: AuthUser,
  approvalId: string,
  decision: "APPROVED" | "REJECTED",
  note: string,
) {
  const item = await getDb().get<{
    id: string;
    tenant_id: string;
    status: ApprovalStatus;
    required_role: Role;
    created_by_user_id: string;
    source_record_ids: string;
  }>(`SELECT * FROM approval_items WHERE id = ? AND tenant_id = ?`, [approvalId, actor.tenant_id]);
  if (!item) throw new HttpError(404, "Approval item not found");
  if (item.status !== "PENDING_APPROVAL" && item.status !== "DRAFT_STAGED") {
    throw new HttpError(409, "Approval item is not pending");
  }
  if (item.created_by_user_id === actor.id) {
    throw new HttpError(403, "Second-person approval required: the creator cannot approve or reject this item");
  }
  if (!APPROVER_ROLES.includes(actor.role)) {
    throw new HttpError(403, "This role cannot decide approvals");
  }
  if (actor.role !== "Owner" && actor.role !== item.required_role) {
    throw new HttpError(403, `This item requires ${item.required_role.replace("_", " ")} approval`);
  }
  try {
    await getDb().run(
      `UPDATE approval_items SET status = ?, decided_by_user_id = ?, decision_note = ?, decided_at = ? WHERE id = ? AND tenant_id = ?`,
      [decision, actor.id, note || null, nowIso(), approvalId, actor.tenant_id],
    );
  } catch (err) {
    throw new HttpError(403, "Second-person approval required");
  }
  await audit({
    tenantId: actor.tenant_id,
    actor,
    action: decision === "APPROVED" ? "approval_decision" : "rejection_decision",
    entityType: "approval_item",
    entityId: approvalId,
    sourceRecordIds: JSON.parse(item.source_record_ids) as string[],
    detail: { decision, note },
  });
  return getDb().get(`SELECT * FROM approval_items WHERE id = ? AND tenant_id = ?`, [approvalId, actor.tenant_id]);
}

export async function executeApproval(actor: AuthUser, approvalId: string) {
  if (actor.role === "Viewer") throw new HttpError(403, "Viewers cannot execute writes");
  const item = await getDb().get<{
    id: string;
    status: ApprovalStatus;
    source_record_ids: string;
  }>(`SELECT * FROM approval_items WHERE id = ? AND tenant_id = ?`, [approvalId, actor.tenant_id]);
  if (!item) throw new HttpError(404, "Approval item not found");
  if (item.status !== "APPROVED") throw new HttpError(409, "Only approved items can be executed");
  await getDb().run(
    `UPDATE approval_items SET status = ?, executed_at = ? WHERE id = ? AND tenant_id = ?`,
    ["EXECUTED", nowIso(), approvalId, actor.tenant_id],
  );
  await audit({
    tenantId: actor.tenant_id,
    actor,
    action: "execution",
    entityType: "approval_item",
    entityId: approvalId,
    sourceRecordIds: JSON.parse(item.source_record_ids) as string[],
    detail: { status: "EXECUTED", write_mode: "recorded_after_approval" },
  });
  return getDb().get(`SELECT * FROM approval_items WHERE id = ? AND tenant_id = ?`, [approvalId, actor.tenant_id]);
}

export async function listAudit(tenantId: string, action?: string) {
  if (action) {
    return getDb().all(`SELECT * FROM audit_events WHERE tenant_id = ? AND action = ? ORDER BY created_at DESC`, [
      tenantId,
      action,
    ]);
  }
  return getDb().all(`SELECT * FROM audit_events WHERE tenant_id = ? ORDER BY created_at DESC`, [tenantId]);
}

export async function dashboardMetrics(actor: AuthUser) {
  const snapshot = await loadSnapshot(actor);
  const openAr = snapshot.invoices.filter((i) => i.status === "open").reduce((s, i) => s + i.balance, 0);
  const unpaidAp = snapshot.bills.filter((b) => b.status === "open").reduce((s, b) => s + b.balance, 0);
  const pipeline = snapshot.opportunities
    .filter((o) => o.stage !== "Closed Won" && o.stage !== "Closed Lost")
    .reduce((s, o) => s + o.amount, 0);
  const openCases = snapshot.cases.filter((c) => c.status === "open");
  const pending = await getDb().get<{ c: number }>(
    `SELECT COUNT(*) as c FROM approval_items WHERE tenant_id = ? AND status IN ('DRAFT_STAGED','PENDING_APPROVAL')`,
    [actor.tenant_id],
  );
  return {
    as_of: snapshot.as_of,
    open_ar: openAr,
    unpaid_ap: unpaidAp,
    pipeline,
    accounts: snapshot.accounts.length,
    open_cases: openCases.length,
    p1_cases: openCases.filter((c) => c.priority === "P1").length,
    pending_approvals: Number(pending?.c || 0),
  };
}
