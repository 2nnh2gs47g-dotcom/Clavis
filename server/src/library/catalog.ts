export interface CatalogWorkflow {
  id: string;
  name: string;
  industry: string;
  function: string;
  systems: string;
  mode: string;
  status: "LIVE" | "PHASE_2";
  summary: string;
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

const LIVE: CatalogWorkflow[] = [
  {
    id: "uc1-renewal-collections-risk",
    name: "Renewal & Collections Risk Brief",
    industry: "RevOps",
    function: "RevOps",
    systems: "Salesforce + QuickBooks Online",
    mode: "Read",
    status: "LIVE",
    summary: "Flags renewals closing inside 21 days that also carry overdue AR or an open P1 case.",
  },
  {
    id: "uc2-closed-won-invoice-check",
    name: "Closed-Won to Invoice Check",
    industry: "Finance",
    function: "Finance",
    systems: "Salesforce + QuickBooks Online",
    mode: "Read → Draft",
    status: "LIVE",
    summary: "Finds Closed-Won deals with $0 invoiced and stages an invoice draft for second-person approval.",
  },
  {
    id: "uc3-duplicate-vendor-bill",
    name: "Duplicate Vendor Bill Check",
    industry: "Finance",
    function: "Finance",
    systems: "QuickBooks Online",
    mode: "Read → Draft",
    status: "LIVE",
    summary: "Detects duplicate vendor bills and stages a hold draft for Controller sign-off.",
  },
  {
    id: "uc4-early-payment-discounts",
    name: "Early-Payment Discounts Expiring",
    industry: "Finance",
    function: "Finance",
    systems: "QuickBooks Online",
    mode: "Read",
    status: "LIVE",
    summary: "Surfaces unpaid bills whose early-payment discount window closes within seven days.",
  },
  {
    id: "uc5-open-ap-aging",
    name: "Open AP Aging",
    industry: "Finance",
    function: "Finance",
    systems: "QuickBooks Online",
    mode: "Read",
    status: "LIVE",
    summary: "Summarizes unpaid AP, overdue balances, and amounts due this week.",
  },
];

const PHASE2_SEEDS: Array<[string, string, string]> = [
  ["Manufacturing", "Operations", "Work-order backlog vs promised ship date"],
  ["Manufacturing", "Finance", "Standard cost variance by plant"],
  ["Manufacturing", "Operations", "Scrap rate spike by line"],
  ["Manufacturing", "RevOps", "OEM rebate accrual vs shipments"],
  ["Manufacturing", "IT/Security", "Shop-floor account sharing review"],
  ["Multi-Unit Restaurants", "Operations", "Food cost variance by location"],
  ["Multi-Unit Restaurants", "Finance", "Third-party delivery fee leakage"],
  ["Multi-Unit Restaurants", "Operations", "Labor vs sales by daypart"],
  ["Multi-Unit Restaurants", "RevOps", "Catering pipeline aging"],
  ["Multi-Unit Restaurants", "IT/Security", "POS admin privilege review"],
  ["Distribution", "Operations", "Fill-rate misses on A items"],
  ["Distribution", "Finance", "Freight recovery vs billed accessorials"],
  ["Distribution", "RevOps", "Lost quote reasons by warehouse"],
  ["Distribution", "Operations", "Slow-moving SKU cash trap"],
  ["Distribution", "IT/Security", "Warehouse scanner account review"],
  ["Finance", "Finance", "Unapplied cash aging"],
  ["Finance", "Finance", "Credit memo without originating invoice"],
  ["Finance", "Finance", "Vendor master bank-detail change"],
  ["Finance", "Finance", "Sales tax nexus exposure brief"],
  ["Finance", "Finance", "Intercompany imbalance"],
  ["RevOps", "RevOps", "Stage-skip opportunities"],
  ["RevOps", "RevOps", "Stalled proposals older than 21 days"],
  ["RevOps", "RevOps", "Discounting above policy"],
  ["RevOps", "Finance", "Bookings vs billings bridge"],
  ["RevOps", "RevOps", "Champion left the account"],
  ["IT/Security", "IT/Security", "Dormant admin accounts"],
  ["IT/Security", "IT/Security", "MFA gap on finance roles"],
  ["IT/Security", "IT/Security", "Shared mailbox with payment rights"],
  ["IT/Security", "Operations", "Integration error budget burn"],
  ["IT/Security", "IT/Security", "Offboarded user still in CRM"],
];

function buildCatalog(): CatalogWorkflow[] {
  const items = [...LIVE];
  let n = 1;
  while (items.length < 377) {
    const seed = PHASE2_SEEDS[(n - 1) % PHASE2_SEEDS.length];
    const cycle = Math.floor((n - 1) / PHASE2_SEEDS.length) + 1;
    const industry = seed[0];
    const fn = seed[1];
    const base = seed[2];
    items.push({
      id: `lib-${String(n).padStart(3, "0")}`,
      name: cycle === 1 ? base : `${base} · variant ${cycle}`,
      industry,
      function: fn,
      systems: industry === "Finance" || industry === "RevOps" ? "Salesforce + QuickBooks Online" : "Design-partner sources",
      mode: n % 3 === 0 ? "Read → Draft" : "Read",
      status: "PHASE_2",
      summary: `${base} for ${industry.toLowerCase()} teams. Ready to activate in Phase 2.`,
    });
    n += 1;
  }
  return items;
}

export const WORKFLOW_CATALOG: CatalogWorkflow[] = buildCatalog();

export const CATALOG_INDUSTRIES = [...INDUSTRIES];
export const CATALOG_FUNCTIONS = [...FUNCTIONS];
