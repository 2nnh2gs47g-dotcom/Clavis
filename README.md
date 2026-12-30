# Clavis by PATNAIQ

Enterprise AI, without the enterprise price tag.

Pick the job. Run it live. Approve every write.  
Clavis drafts. Your team decides.

Phase 2 is a local multi-tenant workspace: QuickBooks Online + Salesforce reads, a runnable workflow library wherever those connectors are available, scheduled weekly briefs, second-person approval, and an append-only audit log. Gap connectors stay listed and labeled; they are not built in this phase.

## Local run

```bash
npm ci
npm run build
npm start
```

The server listens on `0.0.0.0:$PORT` (default `10000`). Open `http://127.0.0.1:10000`. Session cookies are marked `Secure` on Render (`RENDER=true`). For a local HTTPS terminator, set `COOKIE_SECURE=1`.

For development with hot reload:

```bash
npm ci
npm run dev
```

- API: `http://127.0.0.1:10000`
- Vite UI: `http://127.0.0.1:5173`

If `DATABASE_URL` is unset, Clavis stores data in SQLite at `DATA_DIR/clavis.db` (default `./data/clavis.db`). Set `DATABASE_URL` to use PostgreSQL.

Demo mode works with zero required secrets. Use **Open instant demo workspace** or **Use Sandbox Demo Connector**. Demo Mode includes a role switcher so an Operator can stage a write and a Controller or AR Manager can approve it.

Optional local secrets:

- `SESSION_SECRET`
- `CLAVIS_ENCRYPTION_KEY` (base64-encoded 32-byte key)
- `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_REDIRECT_URI`, `QBO_ENV=sandbox|production`
- `SFDC_CLIENT_ID`, `SFDC_CLIENT_SECRET`, `SFDC_REDIRECT_URI`

## Workflow library

The library still lists 377 jobs. A job is **Runnable** when it only needs QuickBooks Online and/or Salesforce and those connectors are connected for the workspace. Each runnable job has a defined input (`as_of` from the workspace snapshot), structured findings, and a citation rule: every finding cites the source records it came from.

Jobs that need Epicor Kinetic, Toast, Paycom, ADP, QuickBooks Enterprise, an identity directory, or email stay browsable and are labeled **Needs …**. They are not runnable. Those connectors are Phase 3.

Any write a workflow proposes still goes through the second-person approval queue and the audit log.

## Scheduled briefs

Briefs always land in the in-app dashboard. Email and Slack are optional.

SMTP (all optional; if unset, the Briefs page explains that email is not configured):

- `SMTP_HOST`
- `SMTP_PORT` (default `587`)
- `SMTP_USER`
- `SMTP_PASS`
- `SMTP_FROM`

Slack uses a per-workspace incoming webhook URL, stored encrypted the same way as OAuth tokens. Save it on the Briefs page.

The process runs an in-process weekly scheduler (default Monday 08:00 UTC, configurable). Use **Send test brief** to generate a brief immediately. Brief generation and delivery are written to the audit log.

## Billing (test mode scaffolding)

Billing is **off by default**. It never needs to be on for local demo use.

- `BILLING_ENABLED=1` turns the scaffolding on
- `STRIPE_SECRET_KEY` — use a Stripe **test** key (`sk_test_…`)
- `STRIPE_WEBHOOK_SECRET`
- `BILLING_PLAN_STARTER_NAME` / `BILLING_PLAN_GROWTH_NAME` (defaults: Starter, Growth)
- `BILLING_PLAN_STARTER_PRICE_ID` / `BILLING_PLAN_GROWTH_PRICE_ID` — Stripe test price IDs

Clavis refuses to start billing with a live key (`sk_live_`) unless `BILLING_ALLOW_LIVE=1` is also set. **Live billing requires owner approval.** Do not set that flag unless the owner has approved live charges.

The Owner-only Billing page can open a Stripe Checkout session and a customer portal link. The webhook handler syncs subscription status onto the tenant. Placeholder price IDs cannot start checkout.

## Tests

```bash
npm test
npm run typecheck
```

The suite covers the five original detectors, library execution with citations, connector-unavailable labeling, approval RBAC and second-person enforcement, tenant isolation, auth, demo workspace, run-all brief, scheduled brief delivery with mocked SMTP/Slack, Stripe webhook handling with mocked Stripe, live-key refusal, audit export, and `/healthz`.

## Render deploy

1. Push this repository to GitHub.
2. In Render, create a new Blueprint from the repo. `render.yaml` provisions:
   - Web service `clavis` in **Virginia**
   - Managed PostgreSQL `clavis-db` wired to `DATABASE_URL`
   - Generated `SESSION_SECRET` and `CLAVIS_ENCRYPTION_KEY`
   - Optional QuickBooks Online and Salesforce OAuth placeholders (`sync: false`)
   - Custom domain `clavis.patnaiq.com`
3. After the first deploy, add the custom domain DNS record (CNAME `clavis` → the Render hostname) and fill OAuth values if you want live connectors.
4. Health check path: `/healthz`.

Build command: `npm ci && npm run build`  
Start command: `npm start`
