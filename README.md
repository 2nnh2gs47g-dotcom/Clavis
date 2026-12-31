# Clavis by PATNAIQ

Enterprise AI, without the enterprise price tag.

Pick the job. Run it live. Approve every write.  
Clavis drafts. Your team decides.

Clavis is a local multi-tenant workspace: QuickBooks Online + Salesforce live reads when OAuth is configured, synthetic demo adapters for the rest of the library, scheduled weekly briefs, second-person approval, and an append-only audit log.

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

Demo mode works with zero required secrets. Open a demo-ready workspace from the landing picker, or use **Open instant demo workspace**. Demo Mode includes a role switcher so an Operator can stage a write and a Controller or AR Manager can approve it. **Reset demo workspace** restores seeded drafts, findings, and the weekly brief. Audit history stays append-only.

Optional local secrets:

- `SESSION_SECRET`
- `CLAVIS_ENCRYPTION_KEY` (base64-encoded 32-byte key)
- `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_REDIRECT_URI`, `QBO_ENV=sandbox|production`
- `SFDC_CLIENT_ID`, `SFDC_CLIENT_SECRET`, `SFDC_REDIRECT_URI`

## Demo workspaces

Each workspace is synthetic and ready to present: cited findings, staged drafts awaiting second-person approval, prior audit entries, a weekly brief, and the role switcher.

| Workspace | Industry | Systems in the story |
| --- | --- | --- |
| Northline Field Services | Field Services | QuickBooks Online, Salesforce, identity directory, email |
| Harborline Precision Works | Manufacturing | Epicor Kinetic, QuickBooks Enterprise, Salesforce |
| Copper Kettle Restaurant Group | Multi-Unit Restaurants | Toast, QuickBooks Online, Paycom |
| Brightwell Advisory Partners | Professional Services | QuickBooks Online, Salesforce, ADP |
| Cedar & Pine Holdings | Multi-Entity / IT Ops | Identity directory, email, QuickBooks Online, Salesforce |

Every demo workspace attaches the full demo adapter set so all 377 library jobs can run. Industry data is richer for the workflows that workspace is meant to show. The Workflows page features that workspace's flagship jobs, labels demo runs as **Demo data**, and **Run all** plus the weekly brief use that same set. Re-running a job replaces its previous findings instead of duplicating them. **Live** appears only when QuickBooks Online or Salesforce is connected over OAuth.

Pre-seed all demo workspaces into the local database:

```bash
npm run seed:demo
```

## Demo adapters

Read-only synthetic adapters implement the shared connector contract for:

- QuickBooks Online
- Salesforce
- Epicor Kinetic
- Toast
- Paycom
- ADP (read-only)
- QuickBooks Enterprise
- Identity directory (users, groups, access)
- Email (synthetic mailbox)

On the Connectors page these show as **Demo data**. Live connection for Epicor Kinetic, Toast, Paycom, ADP, QuickBooks Enterprise, the identity directory, and email is marked **Design-partner pilot**. Those live integrations are not built, and Clavis does not offer OAuth or credential flows for them.

QuickBooks Online and Salesforce keep the existing OAuth2 path when client keys are configured. Without those keys, demo workspaces use the sandbox demo connectors.

## Workflow library

The library lists 377 jobs. In demo mode every job is runnable. Each job has a defined input (`as_of` from the workspace snapshot), structured findings, and a citation rule: every finding cites the source records it came from.

Library labels show which systems a job uses and whether the run uses live QuickBooks Online / Salesforce connectors or demo data. Live runs are available only for QuickBooks Online and Salesforce when OAuth is configured and those connectors are connected.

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

The suite covers the five original detectors, the shared connector contract, execution of all 377 library jobs with citations, demo workspace seeding and reset, approval RBAC and second-person enforcement, tenant isolation, auth, demo workspace, run-all brief, scheduled brief delivery with mocked SMTP/Slack, Stripe webhook handling with mocked Stripe, live-key refusal, audit export, and `/healthz`.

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
