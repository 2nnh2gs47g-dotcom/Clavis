# Clavis by PATNAIQ

Enterprise AI, without the enterprise price tag.

Pick the job. Run it live. Approve every write.  
Clavis drafts. Your team decides.

Phase 1 is a ready-to-use multi-tenant workspace: QuickBooks Online + Salesforce reads, five live workflows, a 377-workflow library, second-person approval, and an append-only audit log.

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

Optional local secrets:

- `SESSION_SECRET`
- `CLAVIS_ENCRYPTION_KEY` (base64-encoded 32-byte key)
- `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_REDIRECT_URI`, `QBO_ENV=sandbox|production`
- `SFDC_CLIENT_ID`, `SFDC_CLIENT_SECRET`, `SFDC_REDIRECT_URI`

Without OAuth keys, use **Open instant demo workspace** or **Use Sandbox Demo Connector**. Demo Mode includes a role switcher so an Operator can stage a write and a Controller or AR Manager can approve it.

## Tests

```bash
npm test
```

The suite covers the five detectors, approval RBAC and second-person enforcement, tenant isolation, auth, demo workspace, run-all brief, audit export, and `/healthz`.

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
