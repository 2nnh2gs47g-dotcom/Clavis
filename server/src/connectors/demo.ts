import { CONNECTOR_NAMES } from "../library/catalog.js";
import { profileSnapshot } from "../seed/profiles.js";
import type { ConnectorId, ConnectorSnapshot, DemoProfileId } from "../types.js";
import { DEMO_CONNECTOR_IDS, LIVE_CONNECTOR_IDS } from "../types.js";
import type { ConnectorAdapter, ConnectorReadContext, ConnectorReadResult, ConnectorRecord } from "./contract.js";

const COLLECTIONS: Record<ConnectorId, Array<keyof ConnectorSnapshot>> = {
  quickbooks: ["invoices", "bills", "payments", "credit_memos", "vendors", "customers"],
  salesforce: ["opportunities", "cases", "accounts", "crm_users", "contacts"],
  epicor: [
    "work_orders",
    "cost_variances",
    "scrap_events",
    "shipments",
    "shop_accounts",
    "fill_rates",
    "quotes",
    "inventory",
    "scanner_accounts",
  ],
  toast: ["toast_locations", "delivery_fees", "labor_dayparts", "catering_orders", "pos_admins"],
  paycom: ["paycom_labor", "paycom_employees"],
  adp: ["adp_errors", "adp_payroll_runs"],
  qbe: ["qbe_freight"],
  identity: ["identity_users", "identity_groups"],
  email: ["mailboxes", "email_messages"],
};

function collectionsFor(snapshot: ConnectorSnapshot, provider: ConnectorId): Record<string, ConnectorRecord[]> {
  const out: Record<string, ConnectorRecord[]> = {};
  for (const key of COLLECTIONS[provider]) {
    out[key] = snapshot[key] as ConnectorRecord[];
  }
  return out;
}

export function createDemoAdapter(provider: ConnectorId): ConnectorAdapter {
  return {
    id: provider,
    name: CONNECTOR_NAMES[provider],
    readOnly: true,
    liveSupported: LIVE_CONNECTOR_IDS.includes(provider),
    mode: "demo",
    read(ctx: ConnectorReadContext): ConnectorReadResult {
      const snapshot = profileSnapshot(ctx.profile, ctx.asOf);
      return {
        provider,
        as_of: ctx.asOf,
        mode: "demo",
        read_only: true,
        collections: collectionsFor(snapshot, provider),
      };
    },
  };
}

export const DEMO_ADAPTERS: ConnectorAdapter[] = DEMO_CONNECTOR_IDS.map((id) => createDemoAdapter(id));

export function demoAdapterById(id: ConnectorId): ConnectorAdapter {
  const adapter = DEMO_ADAPTERS.find((item) => item.id === id);
  if (!adapter) throw new Error(`Unknown demo adapter ${id}`);
  return adapter;
}

export function readDemoCollections(provider: ConnectorId, profile: DemoProfileId, asOf: string): ConnectorReadResult {
  return demoAdapterById(provider).read({ profile, asOf });
}
