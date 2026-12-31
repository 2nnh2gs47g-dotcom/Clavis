import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { api, money, roleLabel, type Role, type User } from "./api";
import { KeyMark } from "./KeyMark";

const ROLES: Role[] = ["Owner", "Controller", "AR_Manager", "Operator", "Viewer"];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api.me().then((r) => setUser(r.user)).catch(() => setUser(null)).finally(() => setReady(true));
  }, []);

  if (!ready) return <div className="wrap">Loading workspace…</div>;

  return (
    <Routes>
      <Route path="/" element={user ? <Navigate to="/app" /> : <Landing onUser={setUser} />} />
      <Route path="/signin" element={<AuthPage mode="signin" onUser={setUser} />} />
      <Route path="/signup" element={<AuthPage mode="signup" onUser={setUser} />} />
      <Route
        path="/app/*"
        element={user ? <Workspace user={user} onUser={setUser} /> : <Navigate to="/" />}
      />
    </Routes>
  );
}

function Landing({ onUser }: { onUser: (u: User) => void }) {
  const nav = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [workspaces, setWorkspaces] = useState<Array<{ id: string; name: string; industry: string; summary: string; systems: string[] }>>([]);
  useEffect(() => {
    api.demoWorkspaces().then((r) => setWorkspaces(r.workspaces)).catch(() => setWorkspaces([]));
  }, []);
  async function demo(profile: string) {
    setBusy(profile);
    setError("");
    try {
      const res = await api.demo(profile);
      onUser(res.user);
      nav("/app");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          <KeyMark />
          <div>
            <div className="brand-name">Clavis</div>
            <div className="brand-sub">by PATNAIQ</div>
          </div>
        </Link>
        <nav className="nav">
          <Link to="/signin">Sign in</Link>
          <Link to="/signup">Create workspace</Link>
        </nav>
      </header>
      <section className="hero">
        <div className="kicker">Clavis by PATNAIQ</div>
        <h1>Enterprise AI, without the enterprise price tag.</h1>
        <p>Pick the job. Run it live. Approve every write.</p>
        <p>Clavis drafts. Your team decides.</p>
        <div className="row" style={{ marginTop: 24 }}>
          <button className="btn" disabled={!!busy} onClick={() => demo("field-services")}>Open instant demo workspace</button>
          <Link className="btn secondary" to="/signup">Start with your company</Link>
        </div>
        {error && <div className="error">{error}</div>}
      </section>
      <div className="wrap">
        <div className="section-title"><h2>Demo-ready workspaces</h2><span>One click. Synthetic data. Role switcher included.</span></div>
        <div className="grid picker">
          {workspaces.map((ws, idx) => (
            <button
              key={ws.id}
              className={`block picker-card ${["ink", "vermilion", "yellow", "amber", ""][idx % 5]}`}
              disabled={!!busy}
              onClick={() => demo(ws.id)}
            >
              <div className="metric-label">{ws.industry}</div>
              <h3>{ws.name}</h3>
              <p>{ws.summary}</p>
              <div className="muted">{ws.systems.join(" · ")}</div>
              <div className="row" style={{ marginTop: 12 }}>
                <span className="btn secondary">{busy === ws.id ? "Opening…" : "Open workspace"}</span>
              </div>
            </button>
          ))}
        </div>
      </div>
      <div className="wrap grid metrics">
        <div className="block ink"><div className="metric-label">Read first</div><div className="metric-value">Demo + live</div></div>
        <div className="block vermilion"><div className="metric-label">Writes</div><div className="metric-value">Second person</div></div>
        <div className="block yellow"><div className="metric-label">Runnable jobs</div><div className="metric-value">377 demo</div></div>
        <div className="block amber"><div className="metric-label">Library</div><div className="metric-value">377</div></div>
      </div>
      <div className="footer-note">Clavis drafts. Your team decides.</div>
    </>
  );
}

function AuthPage({ mode, onUser }: { mode: "signin" | "signup"; onUser: (u: User) => void }) {
  const nav = useNavigate();
  const [error, setError] = useState("");
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const res =
        mode === "signup"
          ? await api.signup({
              company: String(fd.get("company") || ""),
              name: String(fd.get("name") || ""),
              email: String(fd.get("email") || ""),
              password: String(fd.get("password") || ""),
            })
          : await api.signin({
              email: String(fd.get("email") || ""),
              password: String(fd.get("password") || ""),
            });
      onUser(res.user);
      nav("/app");
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          <KeyMark />
          <div>
            <div className="brand-name">Clavis</div>
            <div className="brand-sub">by PATNAIQ</div>
          </div>
        </Link>
      </header>
      <div className="wrap">
        <h2>{mode === "signup" ? "Create workspace" : "Sign in"}</h2>
        <form className="form" onSubmit={onSubmit}>
          {mode === "signup" && (
            <>
              <label>Company<input name="company" required /></label>
              <label>Your name<input name="name" required /></label>
            </>
          )}
          <label>Email<input name="email" type="email" required /></label>
          <label>Password<input name="password" type="password" minLength={8} required /></label>
          {error && <div className="error">{error}</div>}
          <button className="btn" type="submit">{mode === "signup" ? "Create workspace" : "Sign in"}</button>
        </form>
      </div>
    </>
  );
}

function Workspace({ user, onUser }: { user: User; onUser: (u: User | null) => void }) {
  const loc = useLocation();
  const nav = useNavigate();
  async function signout() {
    await api.signout();
    onUser(null);
    nav("/");
  }
  async function switchRole(role: Role) {
    const res = await api.switchRole(role);
    onUser(res.user);
  }
  async function resetDemo() {
    await api.resetDemo();
    nav("/app");
    window.location.reload();
  }
  return (
    <>
      <header className="topbar">
        <Link to="/app" className="brand">
          <KeyMark />
          <div>
            <div className="brand-name">Clavis</div>
            <div className="brand-sub">by PATNAIQ</div>
          </div>
        </Link>
        <nav className="nav">
          <Link className={loc.pathname === "/app" ? "active" : ""} to="/app">Dashboard</Link>
          <Link className={loc.pathname.includes("/connectors") ? "active" : ""} to="/app/connectors">Connectors</Link>
          <Link className={loc.pathname.includes("/workflows") ? "active" : ""} to="/app/workflows">Workflows</Link>
          <Link className={loc.pathname.includes("/library") ? "active" : ""} to="/app/library">Library</Link>
          <Link className={loc.pathname.includes("/briefs") ? "active" : ""} to="/app/briefs">Briefs</Link>
          <Link className={loc.pathname.includes("/approvals") ? "active" : ""} to="/app/approvals">Approvals</Link>
          <Link className={loc.pathname.includes("/audit") ? "active" : ""} to="/app/audit">Audit log</Link>
          {user.role === "Owner" && (
            <Link className={loc.pathname.includes("/billing") ? "active" : ""} to="/app/billing">Billing</Link>
          )}
          <button className="linkish" onClick={signout}>Sign out</button>
        </nav>
      </header>
      {user.is_demo && (
        <div className="rolebar">
          <strong>Demo Mode</strong>
          <span>{user.tenant_name} · signed in as {user.name} · {roleLabel(user.role)}</span>
          <span>Switch role to test second-person approval:</span>
          {ROLES.map((role) => (
            <button key={role} className="btn secondary" onClick={() => switchRole(role)}>
              {roleLabel(role)}
            </button>
          ))}
          <button className="btn dark" onClick={resetDemo}>Reset demo workspace</button>
        </div>
      )}
      <Routes>
        <Route path="/" element={<Dashboard user={user} />} />
        <Route path="/connectors" element={<Connectors />} />
        <Route path="/workflows" element={<Workflows user={user} />} />
        <Route path="/library" element={<Library user={user} />} />
        <Route path="/briefs" element={<Briefs user={user} />} />
        <Route path="/approvals" element={<Approvals user={user} />} />
        <Route path="/audit" element={<AuditLog />} />
        <Route path="/billing" element={user.role === "Owner" ? <Billing /> : <Navigate to="/app" />} />
      </Routes>
    </>
  );
}

function Dashboard({ user }: { user: User }) {
  const [metrics, setMetrics] = useState<Record<string, number | string> | null>(null);
  const [findings, setFindings] = useState<any[]>([]);
  const [brief, setBrief] = useState<any>(null);
  useEffect(() => {
    api.dashboard().then(setMetrics).catch(() => setMetrics(null));
    api.findings().then((r) => setFindings(r.findings.slice(0, 6))).catch(() => setFindings([]));
    api.briefs().then((r) => setBrief(r.briefs[0] || null)).catch(() => setBrief(null));
  }, [user.role, user.id]);
  return (
    <div className="wrap">
      <div className="section-title">
        <h2>{user.tenant_name}</h2>
        <div className="muted">As of {String(metrics?.as_of || user.demo_as_of || "today")}</div>
      </div>
      <div className="grid metrics">
        <div className="block ink"><div className="metric-label">Open AR</div><div className="metric-value">{money(Number(metrics?.open_ar || 0))}</div></div>
        <div className="block vermilion"><div className="metric-label">Unpaid AP</div><div className="metric-value">{money(Number(metrics?.unpaid_ap || 0))}</div></div>
        <div className="block yellow"><div className="metric-label">Pipeline</div><div className="metric-value">{money(Number(metrics?.pipeline || 0))}</div></div>
        <div className="block amber"><div className="metric-label">Pending approvals</div><div className="metric-value">{Number(metrics?.pending_approvals || 0)}</div></div>
      </div>
      <div className="section-title"><h2>Latest brief</h2><Link className="btn secondary" to="/app/briefs">Brief settings</Link></div>
      {brief ? (
        <article className="finding">
          <span className="badge live">{brief.kind}</span>
          <h3>{brief.title}</h3>
          <pre className="brief-body">{brief.body_text}</pre>
        </article>
      ) : (
        <div className="block">No brief yet. Send a test brief from Briefs. Email and Slack stay optional.</div>
      )}
      <div className="section-title"><h2>Latest findings</h2><Link className="btn" to="/app/workflows">Run workflows</Link></div>
      {findings.length === 0 && <div className="block">Run a live workflow to generate cited findings.</div>}
      {findings.map((f) => (
        <article className="finding" key={f.id}>
          <span className="badge live">{f.severity}</span>
          <h3>{f.title}</h3>
          <p>{f.summary}</p>
          <div className="muted">Sources: {JSON.parse(f.source_record_ids).join(", ")}</div>
        </article>
      ))}
    </div>
  );
}

function Connectors() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  async function load() {
    setData(await api.connections());
  }
  useEffect(() => { load().catch((e) => setError(e.message)); }, []);
  async function attachDemo() {
    await api.attachDemoConnectors();
    await load();
  }
  if (!data) return <div className="wrap">{error || "Loading connectors…"}</div>;
  return (
    <div className="wrap">
      <div className="section-title"><h2>Connector hub</h2><span className="badge">Read-only by default</span></div>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        {data.live.map((c: any) => (
          <div className="block" key={c.provider}>
            <div className="metric-label">{c.name}</div>
            <h3>{c.connection ? (c.connection.mode === "sandbox_demo" ? "Demo data" : c.connection.mode.replace("_", " ")) : "Not connected"}</h3>
            <p>OAuth2 authorize, callback, and token refresh are wired. Live keys are optional for the demo dataset.</p>
            <div className="row">
              {c.oauth ? (
                <a className="btn" href={`/api/connections/${c.provider === "quickbooks" ? "qbo" : "sfdc"}/authorize`}>Connect live</a>
              ) : (
                <span className="badge warn">OAuth keys not set</span>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="row" style={{ margin: "16px 0" }}>
        <button className="btn" onClick={attachDemo}>Use Sandbox Demo Connector</button>
      </div>
      <div className="section-title"><h2>Demo adapters</h2></div>
      <p>These systems run on synthetic demo data. Live connections are a design-partner pilot and are not built in this release.</p>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        {(data.demo_adapters || data.pilots).map((p: any) => (
          <div className="block yellow" key={p.provider}>
            <h3>{p.name}</h3>
            <div className="row">
              <span className="badge">{p.connection ? "Demo data" : p.label || "Demo data"}</span>
              <span className="badge amber">{p.live_label || "Design-partner pilot"}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Workflows({ user }: { user: User }) {
  const [live, setLive] = useState<any[]>([]);
  const [heading, setHeading] = useState("Demo workflows");
  const [runAllLabel, setRunAllLabel] = useState("Run all · Weekly Executive Brief");
  const [findings, setFindings] = useState<any[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function refresh() {
    const [w, f] = await Promise.all([api.workflows(), api.findings()]);
    setLive(w.items || w.live);
    setHeading(w.heading || "Demo workflows");
    setRunAllLabel(w.run_all_label || "Run all · Weekly Executive Brief");
    setFindings(f.findings);
  }
  useEffect(() => { refresh().catch((e) => setError(e.message)); }, [user.id]);
  async function run(key?: string) {
    setBusy(key || "all");
    setError("");
    try {
      if (key) await api.run(key);
      else await api.runAll();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="wrap">
      <div className="section-title">
        <h2>{heading}</h2>
        <button className="btn" disabled={!!busy || user.role === "Viewer"} onClick={() => run()}>
          {busy === "all" ? "Running brief…" : runAllLabel}
        </button>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        {live.map((w) => (
          <div className="block" key={w.key}>
            <span className={`badge ${w.status === "LIVE" ? "live" : "amber"}`}>{w.status_label || (w.status === "LIVE" ? "Live" : "Demo data")}</span>
            <h3>{w.name}</h3>
            <p>{w.systems} · {w.mode}</p>
            <button className="btn secondary" disabled={!!busy || user.role === "Viewer"} onClick={() => run(w.key)}>
              {busy === w.key ? "Running…" : "Run"}
            </button>
          </div>
        ))}
      </div>
      <div className="section-title"><h2>Cited findings</h2></div>
      {findings.map((f) => (
        <article className="finding" key={f.id}>
          <span className="badge live">{f.workflow_key}</span>
          <h3>{f.title}</h3>
          <p>{f.summary}</p>
          <div className="muted">Sources: {JSON.parse(f.source_record_ids).join(", ")}</div>
        </article>
      ))}
    </div>
  );
}

function Library({ user }: { user: User }) {
  const [q, setQ] = useState("");
  const [industry, setIndustry] = useState("");
  const [status, setStatus] = useState("");
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const params = useMemo(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (industry) p.set("industry", industry);
    if (status) p.set("status", status);
    return p;
  }, [q, industry, status]);
  async function load() {
    setData(await api.library(params));
  }
  useEffect(() => { load().catch((e) => setError(e.message)); }, [params]);
  async function run(id: string) {
    setBusy(id);
    setError("");
    setNotice("");
    try {
      const res = await api.run(id);
      setNotice(`${res.run.name} finished with ${res.run.summary.findings} cited findings.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  if (!data) return <div className="wrap">{error || "Loading library…"}</div>;
  return (
    <div className="wrap">
      <div className="section-title">
        <h2>Workflow library · {data.total}</h2>
        <span>{data.runnable} runnable · {data.needs_connector} need a connector</span>
      </div>
      <p>Every library job has a defined input, structured findings, and a citation rule. Labels show the systems used and whether the run uses live QuickBooks Online or Salesforce connectors, or demo data. Writes still go to the approval queue.</p>
      <div className="row" style={{ marginBottom: 16 }}>
        <input placeholder="Search workflows" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={industry} onChange={(e) => setIndustry(e.target.value)}>
          <option value="">All industries</option>
          {data.industries.map((i: string) => <option key={i}>{i}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="RUNNABLE">Runnable</option>
        </select>
      </div>
      {error && <div className="error">{error}</div>}
      {notice && <div className="block yellow">{notice}</div>}
      <table>
        <thead><tr><th>Workflow</th><th>Industry</th><th>Mode</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {data.items.map((item: any) => (
            <tr key={item.id}>
              <td><strong>{item.name}</strong><div className="muted">{item.summary}</div><div className="muted">{item.systems}</div></td>
              <td>{item.industry}</td>
              <td>{item.mode}</td>
              <td>
                <span className={`badge ${item.runnable ? "live" : "amber"}`}>
                  {item.availability_label}
                </span>
              </td>
              <td>
                {item.runnable ? (
                  <button className="btn secondary" disabled={!!busy || user.role === "Viewer"} onClick={() => run(item.id)}>
                    {busy === item.id ? "Running…" : "Run"}
                  </button>
                ) : (
                  <span className="muted">Not runnable</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Briefs({ user }: { user: User }) {
  const [data, setData] = useState<any>(null);
  const [history, setHistory] = useState<any>(null);
  const [error, setError] = useState("");
  const [webhook, setWebhook] = useState("");
  const canEdit = user.role === "Owner" || user.role === "Controller";
  async function load() {
    const [settings, briefs] = await Promise.all([api.briefSettings(), api.briefs()]);
    setData(settings);
    setHistory(briefs);
  }
  useEffect(() => { load().catch((e) => setError(e.message)); }, [user.id, user.role]);
  async function save(patch: Record<string, unknown>) {
    setError("");
    try {
      setData(await api.saveBriefSettings(patch));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function sendTest() {
    setError("");
    try {
      await api.sendTestBrief();
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (!data) return <div className="wrap">{error || "Loading briefs…"}</div>;
  const schedule = data.schedule;
  return (
    <div className="wrap">
      <div className="section-title">
        <h2>Scheduled briefs</h2>
        <button className="btn" disabled={user.role === "Viewer"} onClick={sendTest}>Send test brief</button>
      </div>
      <p>Weekly briefs always land in the dashboard. Email and Slack deliver only when those channels are configured.</p>
      {error && <div className="error">{error}</div>}
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <div className="block ink">
          <div className="metric-label">Dashboard</div>
          <p>{data.channels.dashboard.detail}</p>
        </div>
        <div className={`block ${data.channels.email.configured ? "yellow" : "amber"}`}>
          <div className="metric-label">Email</div>
          <p>{data.channels.email.detail}</p>
        </div>
        <div className={`block ${data.channels.slack.configured ? "yellow" : "amber"}`}>
          <div className="metric-label">Slack</div>
          <p>{data.channels.slack.detail}</p>
        </div>
      </div>
      <div className="section-title"><h2>Schedule</h2></div>
      <div className="form">
        <label>Enabled
          <select disabled={!canEdit} value={schedule.enabled ? "1" : "0"} onChange={(e) => save({ enabled: e.target.value === "1" })}>
            <option value="1">On</option>
            <option value="0">Off</option>
          </select>
        </label>
        <label>Weekday
          <select disabled={!canEdit} value={schedule.weekday} onChange={(e) => save({ weekday: Number(e.target.value) })}>
            {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => (
              <option key={d} value={i}>{d}</option>
            ))}
          </select>
        </label>
        <label>Hour (UTC)
          <input disabled={!canEdit} type="number" min={0} max={23} value={schedule.hour} onChange={(e) => save({ hour: Number(e.target.value) })} />
        </label>
        <label>Email recipient
          <input disabled={!canEdit} defaultValue={schedule.email_to} onBlur={(e) => save({ email_to: e.target.value })} />
        </label>
        <label>Slack incoming webhook
          <input disabled={!canEdit} value={webhook} placeholder="https://hooks.slack.com/services/..." onChange={(e) => setWebhook(e.target.value)} />
        </label>
        {canEdit && (
          <button className="btn secondary" onClick={() => save({ slack_webhook_url: webhook || null })}>Save Slack webhook</button>
        )}
        {!canEdit && <div className="muted">Owner or Controller can change the schedule and Slack webhook.</div>}
      </div>
      <div className="section-title"><h2>Brief history</h2></div>
      {(history?.briefs || []).length === 0 && <div className="block">No briefs yet.</div>}
      {(history?.briefs || []).map((brief: any) => (
        <article className="finding" key={brief.id}>
          <span className="badge live">{brief.kind}</span>
          <h3>{brief.title}</h3>
          <pre className="brief-body">{brief.body_text}</pre>
          <div className="muted">
            {(history.deliveries || [])
              .filter((d: any) => d.brief_id === brief.id)
              .map((d: any) => `${d.channel}: ${d.status}`)
              .join(" · ")}
          </div>
        </article>
      ))}
    </div>
  );
}

function Billing() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => { api.billing().then(setData).catch((e) => setError(e.message)); }, []);
  async function checkout(planId: string) {
    setError("");
    try {
      const res = await api.checkout(planId);
      if (res.url) window.location.href = res.url;
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function portal() {
    setError("");
    try {
      const res = await api.portal();
      if (res.url) window.location.href = res.url;
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (!data) return <div className="wrap">{error || "Loading billing…"}</div>;
  return (
    <div className="wrap">
      <div className="section-title"><h2>Billing</h2><span className="badge warn">{data.mode}</span></div>
      <p>{data.note}</p>
      {!data.enabled && <div className="block yellow">Billing is off. Set BILLING_ENABLED=1 and Stripe test keys to open checkout. Live billing requires owner approval.</div>}
      {data.live_key_blocked && <div className="error">{data.key_error}</div>}
      {error && <div className="error">{error}</div>}
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        {data.plans.map((plan: any) => (
          <div className="block" key={plan.id}>
            <div className="metric-label">{plan.placeholder ? "Placeholder plan" : "Configured plan"}</div>
            <h3>{plan.name}</h3>
            <p>Price ID: {plan.price_id}</p>
            <button className="btn" disabled={!data.enabled || plan.placeholder} onClick={() => checkout(plan.id)}>
              Start test checkout
            </button>
          </div>
        ))}
      </div>
      <div className="section-title"><h2>Subscription</h2></div>
      <div className="block">
        <p>Status: {data.account?.status || "none"}</p>
        <p>Plan: {data.account?.plan_id || "none"}</p>
        <button className="btn secondary" disabled={!data.enabled || !data.account?.stripe_customer_id} onClick={portal}>
          Open customer portal
        </button>
      </div>
    </div>
  );
}

function Approvals({ user }: { user: User }) {
  const [items, setItems] = useState<any[]>([]);
  const [note, setNote] = useState("Reviewed source records.");
  const [error, setError] = useState("");
  async function load() { setItems((await api.approvals()).items); }
  useEffect(() => { load().catch((e) => setError(e.message)); }, [user.id, user.role]);
  async function act(id: string, kind: "approve" | "reject" | "execute") {
    setError("");
    try {
      if (kind === "approve") await api.approve(id, note);
      if (kind === "reject") await api.reject(id, note);
      if (kind === "execute") await api.execute(id);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="wrap">
      <div className="section-title"><h2>Approval queue</h2><span>Creator cannot approve. Controller / AR Manager / Owner decide.</span></div>
      <label>Decision note<textarea value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {error && <div className="error">{error}</div>}
      {items.length === 0 && <div className="block">No staged writes yet. Run Closed-Won or Duplicate Bill checks.</div>}
      {items.map((item) => (
        <article className="finding" key={item.id}>
          <span className="badge live">{item.status}</span>
          <h3>{item.title}</h3>
          <p>{money(Number(item.amount))} · requires {roleLabel(item.required_role)} · sources {JSON.parse(item.source_record_ids).join(", ")}</p>
          <div className="row">
            <button className="btn" onClick={() => act(item.id, "approve")}>Approve</button>
            <button className="btn yellow" onClick={() => act(item.id, "reject")}>Reject</button>
            <button className="btn dark" onClick={() => act(item.id, "execute")}>Record execution</button>
          </div>
        </article>
      ))}
    </div>
  );
}

function AuditLog() {
  const [events, setEvents] = useState<any[]>([]);
  const [action, setAction] = useState("");
  useEffect(() => { api.audit(action || undefined).then((r) => setEvents(r.events)); }, [action]);
  return (
    <div className="wrap">
      <div className="section-title">
        <h2>Audit log</h2>
        <div className="row">
          <a className="btn secondary" href="/api/audit/export?format=csv">Export CSV</a>
          <a className="btn secondary" href="/api/audit/export?format=json">Export JSON</a>
        </div>
      </div>
      <select value={action} onChange={(e) => setAction(e.target.value)}>
        <option value="">All actions</option>
        {["login", "connection_change", "workflow_run", "finding_generated", "draft_staged", "approval_decision", "rejection_decision", "execution", "brief_settings_updated", "brief_generated", "brief_test_sent", "brief_delivered", "billing_checkout_started", "billing_portal_opened", "billing_subscription_synced"].map((a) => (
          <option key={a}>{a}</option>
        ))}
      </select>
      <table>
        <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Sources</th></tr></thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id}>
              <td>{e.created_at}</td>
              <td>{e.actor_role || "system"}</td>
              <td>{e.action}</td>
              <td>{e.entity_type} {e.entity_id}</td>
              <td>{e.source_record_ids || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
