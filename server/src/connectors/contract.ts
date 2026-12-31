import type { ConnectorId, ConnectorSnapshot, DemoProfileId } from "../types.js";

export type ConnectorMode = "demo" | "live";

export interface ConnectorReadContext {
  asOf: string;
  profile: DemoProfileId;
}

export interface ConnectorRecord {
  id: string;
}

export interface ConnectorReadResult {
  provider: ConnectorId;
  as_of: string;
  mode: ConnectorMode;
  read_only: true;
  collections: Record<string, ConnectorRecord[]>;
}

export interface ConnectorAdapter {
  id: ConnectorId;
  name: string;
  readOnly: true;
  liveSupported: boolean;
  mode: ConnectorMode;
  read(ctx: ConnectorReadContext): ConnectorReadResult;
}

export const SNAPSHOT_COLLECTIONS: Array<keyof ConnectorSnapshot> = [
  "invoices",
  "bills",
  "opportunities",
  "cases",
  "accounts",
  "payments",
  "credit_memos",
  "crm_users",
  "contacts",
  "vendors",
  "customers",
  "work_orders",
  "cost_variances",
  "scrap_events",
  "shipments",
  "shop_accounts",
  "fill_rates",
  "quotes",
  "inventory",
  "scanner_accounts",
  "toast_locations",
  "delivery_fees",
  "labor_dayparts",
  "catering_orders",
  "pos_admins",
  "paycom_labor",
  "paycom_employees",
  "adp_errors",
  "adp_payroll_runs",
  "qbe_freight",
  "identity_users",
  "identity_groups",
  "mailboxes",
  "email_messages",
];

export function snapshotRecords(snapshot: ConnectorSnapshot): ConnectorRecord[] {
  const rows: ConnectorRecord[] = [];
  for (const key of SNAPSHOT_COLLECTIONS) {
    const value = snapshot[key];
    if (Array.isArray(value)) rows.push(...(value as ConnectorRecord[]));
  }
  return rows;
}

export function applyCollections(snapshot: ConnectorSnapshot, collections: Record<string, ConnectorRecord[]>): void {
  for (const [key, rows] of Object.entries(collections)) {
    if ((SNAPSHOT_COLLECTIONS as string[]).includes(key)) {
      (snapshot as unknown as Record<string, ConnectorRecord[]>)[key] = rows;
    }
  }
}
