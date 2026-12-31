import type { CatalogStatus, ConnectorId } from "../types.js";

export interface CatalogWorkflow {
  id: string;
  name: string;
  industry: string;
  function: string;
  systems: string;
  mode: string;
  status: CatalogStatus;
  summary: string;
  required_connectors: ConnectorId[];
  connector_label: string;
  citation_rule: string;
}

const INDUSTRIES = [
  "Manufacturing",
  "Multi-Unit Restaurants",
  "Distribution",
  "Finance",
  "RevOps",
  "IT/Security",
] as const;

const FUNCTIONS = ["Finance", "RevOps", "Operations", "IT/Security"] as const;

export const CITATION_RULE = "Every finding cites the source records it came from.";

export const CONNECTOR_NAMES: Record<ConnectorId, string> = {
  quickbooks: "QuickBooks Online",
  salesforce: "Salesforce",
  epicor: "Epicor Kinetic",
  toast: "Toast",
  paycom: "Paycom",
  adp: "ADP",
  qbe: "QuickBooks Enterprise",
  identity: "an identity directory",
  email: "email",
};

const LIVE: CatalogWorkflow[] = [
  {
    id: "uc1-renewal-collections-risk",
    name: "Renewal & Collections Risk Brief",
    industry: "RevOps",
    function: "RevOps",
    systems: "Salesforce + QuickBooks Online",
    mode: "Read",
    status: "RUNNABLE",
    summary: "Flags renewals closing inside 21 days that also carry overdue AR or an open P1 case.",
    required_connectors: ["salesforce", "quickbooks"],
    connector_label: "Salesforce + QuickBooks Online",
    citation_rule: CITATION_RULE,
  },
  {
    id: "uc2-closed-won-invoice-check",
    name: "Closed-Won to Invoice Check",
    industry: "Finance",
    function: "Finance",
    systems: "Salesforce + QuickBooks Online",
    mode: "Read → Draft",
    status: "RUNNABLE",
    summary: "Finds Closed-Won deals with $0 invoiced and stages an invoice draft for second-person approval.",
    required_connectors: ["salesforce", "quickbooks"],
    connector_label: "Salesforce + QuickBooks Online",
    citation_rule: CITATION_RULE,
  },
  {
    id: "uc3-duplicate-vendor-bill",
    name: "Duplicate Vendor Bill Check",
    industry: "Finance",
    function: "Finance",
    systems: "QuickBooks Online",
    mode: "Read → Draft",
    status: "RUNNABLE",
    summary: "Detects duplicate vendor bills and stages a hold draft for Controller sign-off.",
    required_connectors: ["quickbooks"],
    connector_label: "QuickBooks Online",
    citation_rule: CITATION_RULE,
  },
  {
    id: "uc4-early-payment-discounts",
    name: "Early-Payment Discounts Expiring",
    industry: "Finance",
    function: "Finance",
    systems: "QuickBooks Online",
    mode: "Read",
    status: "RUNNABLE",
    summary: "Surfaces unpaid bills whose early-payment discount window closes within seven days.",
    required_connectors: ["quickbooks"],
    connector_label: "QuickBooks Online",
    citation_rule: CITATION_RULE,
  },
  {
    id: "uc5-open-ap-aging",
    name: "Open AP Aging",
    industry: "Finance",
    function: "Finance",
    systems: "QuickBooks Online",
    mode: "Read",
    status: "RUNNABLE",
    summary: "Summarizes unpaid AP, overdue balances, and amounts due this week.",
    required_connectors: ["quickbooks"],
    connector_label: "QuickBooks Online",
    citation_rule: CITATION_RULE,
  },
];

type Seed = {
  industry: string;
  fn: string;
  name: string;
  required: ConnectorId[];
};

const PHASE2_SEEDS: Seed[] = [
  { industry: "Manufacturing", fn: "Operations", name: "Work-order backlog vs promised ship date", required: ["epicor"] },
  { industry: "Manufacturing", fn: "Finance", name: "Standard cost variance by plant", required: ["epicor"] },
  { industry: "Manufacturing", fn: "Operations", name: "Scrap rate spike by line", required: ["epicor"] },
  { industry: "Manufacturing", fn: "RevOps", name: "OEM rebate accrual vs shipments", required: ["epicor"] },
  { industry: "Manufacturing", fn: "IT/Security", name: "Shop-floor account sharing review", required: ["epicor"] },
  { industry: "Multi-Unit Restaurants", fn: "Operations", name: "Food cost variance by location", required: ["toast"] },
  { industry: "Multi-Unit Restaurants", fn: "Finance", name: "Third-party delivery fee leakage", required: ["toast"] },
  { industry: "Multi-Unit Restaurants", fn: "Operations", name: "Labor vs sales by daypart", required: ["toast", "paycom"] },
  { industry: "Multi-Unit Restaurants", fn: "RevOps", name: "Catering pipeline aging", required: ["toast"] },
  { industry: "Multi-Unit Restaurants", fn: "IT/Security", name: "POS admin privilege review", required: ["toast"] },
  { industry: "Distribution", fn: "Operations", name: "Fill-rate misses on A items", required: ["epicor"] },
  { industry: "Distribution", fn: "Finance", name: "Freight recovery vs billed accessorials", required: ["qbe"] },
  { industry: "Distribution", fn: "RevOps", name: "Lost quote reasons by warehouse", required: ["epicor"] },
  { industry: "Distribution", fn: "Operations", name: "Slow-moving SKU cash trap", required: ["epicor"] },
  { industry: "Distribution", fn: "IT/Security", name: "Warehouse scanner account review", required: ["epicor"] },
  { industry: "Finance", fn: "Finance", name: "Unapplied cash aging", required: ["quickbooks"] },
  { industry: "Finance", fn: "Finance", name: "Credit memo without originating invoice", required: ["quickbooks"] },
  { industry: "Finance", fn: "Finance", name: "Vendor master bank-detail change", required: ["quickbooks"] },
  { industry: "Finance", fn: "Finance", name: "Sales tax nexus exposure brief", required: ["quickbooks"] },
  { industry: "Finance", fn: "Finance", name: "Intercompany imbalance", required: ["quickbooks"] },
  { industry: "RevOps", fn: "RevOps", name: "Stage-skip opportunities", required: ["salesforce"] },
  { industry: "RevOps", fn: "RevOps", name: "Stalled proposals older than 21 days", required: ["salesforce"] },
  { industry: "RevOps", fn: "RevOps", name: "Discounting above policy", required: ["salesforce"] },
  { industry: "RevOps", fn: "Finance", name: "Bookings vs billings bridge", required: ["salesforce", "quickbooks"] },
  { industry: "RevOps", fn: "RevOps", name: "Champion left the account", required: ["salesforce"] },
  { industry: "IT/Security", fn: "IT/Security", name: "Dormant admin accounts", required: ["identity"] },
  { industry: "IT/Security", fn: "IT/Security", name: "MFA gap on finance roles", required: ["identity"] },
  { industry: "IT/Security", fn: "IT/Security", name: "Shared mailbox with payment rights", required: ["email"] },
  { industry: "IT/Security", fn: "Operations", name: "Integration error budget burn", required: ["adp"] },
  { industry: "IT/Security", fn: "IT/Security", name: "Offboarded user still in CRM", required: ["salesforce"] },
];

const LIVE_CONNECTORS = new Set<ConnectorId>(["quickbooks", "salesforce"]);
const DEMO_CONNECTORS = new Set<ConnectorId>([
  "quickbooks",
  "salesforce",
  "epicor",
  "toast",
  "paycom",
  "adp",
  "qbe",
  "identity",
  "email",
]);

export function connectorsAreBuilt(required: ConnectorId[]): boolean {
  return required.every((c) => DEMO_CONNECTORS.has(c));
}

export function connectorsHaveLivePath(required: ConnectorId[]): boolean {
  return required.every((c) => LIVE_CONNECTORS.has(c));
}

export function connectorLabel(required: ConnectorId[]): string {
  return required.map((c) => CONNECTOR_NAMES[c]).join(" + ");
}

export function needsConnectorLabel(required: ConnectorId[]): string {
  const missing = required.filter((c) => !LIVE_CONNECTORS.has(c));
  if (missing.length === 0) return connectorLabel(required);
  return `Needs ${missing.map((c) => CONNECTOR_NAMES[c]).join(" + ")}`;
}

function buildCatalog(): CatalogWorkflow[] {
  const items = [...LIVE];
  let n = 1;
  while (items.length < 377) {
    const seed = PHASE2_SEEDS[(n - 1) % PHASE2_SEEDS.length];
    const cycle = Math.floor((n - 1) / PHASE2_SEEDS.length) + 1;
    const runnable = connectorsAreBuilt(seed.required);
    const name = cycle === 1 ? seed.name : `${seed.name} · variant ${cycle}`;
    const livePath = connectorsHaveLivePath(seed.required);
    items.push({
      id: `lib-${String(n).padStart(3, "0")}`,
      name,
      industry: seed.industry,
      function: seed.fn,
      systems: connectorLabel(seed.required),
      mode: n % 3 === 0 ? "Read → Draft" : "Read",
      status: runnable ? "RUNNABLE" : "NEEDS_CONNECTOR",
      summary: `${seed.name} for ${seed.industry.toLowerCase()} teams. Runs against ${connectorLabel(seed.required)} records and cites every source.${
        livePath ? " Live connectors are available when QuickBooks Online or Salesforce OAuth is configured." : " Demo data is used for this job."
      }`,
      required_connectors: seed.required,
      connector_label: connectorLabel(seed.required),
      citation_rule: CITATION_RULE,
    });
    n += 1;
  }
  return items;
}

export const WORKFLOW_CATALOG: CatalogWorkflow[] = buildCatalog();

export const CATALOG_INDUSTRIES = [...INDUSTRIES];
export const CATALOG_FUNCTIONS = [...FUNCTIONS];

export function catalogById(id: string): CatalogWorkflow | undefined {
  return WORKFLOW_CATALOG.find((item) => item.id === id);
}

export const PHASE2_SEED_NAMES = PHASE2_SEEDS.map((s) => s.name);
