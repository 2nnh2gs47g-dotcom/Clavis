import { daysBetween } from "../seed/demoData.js";
import type { ApprovalDraft, ConnectorSnapshot, FindingDraft } from "../types.js";

export interface DetectorResult {
  findings: FindingDraft[];
  approvals: ApprovalDraft[];
  metrics: Record<string, number | string>;
}

function overdueInvoices(snapshot: ConnectorSnapshot, customer?: string) {
  return snapshot.invoices.filter((inv) => {
    if (inv.status !== "open" || inv.balance <= 0) return false;
    if (customer && inv.customer !== customer) return false;
    return daysBetween(inv.due_date, snapshot.as_of) > 0;
  });
}

export function detectRenewalCollectionsRisk(snapshot: ConnectorSnapshot): DetectorResult {
  const findings: FindingDraft[] = [];
  const renewals = snapshot.opportunities.filter((opp) => {
    if (opp.type !== "renewal") return false;
    if (opp.stage === "Closed Won" || opp.stage === "Closed Lost") return false;
    const days = daysBetween(snapshot.as_of, opp.close_date);
    return days >= 0 && days <= 21;
  });

  for (const opp of renewals) {
    const overdue = overdueInvoices(snapshot, opp.account);
    const p1 = snapshot.cases.filter((c) => c.account === opp.account && c.priority === "P1" && c.status === "open");
    if (overdue.length === 0 && p1.length === 0) continue;
    const overdueTotal = overdue.reduce((s, i) => s + i.balance, 0);
    const days = daysBetween(snapshot.as_of, opp.close_date);
    const overdueDays = overdue.length
      ? Math.max(...overdue.map((i) => daysBetween(i.due_date, snapshot.as_of)))
      : 0;
    const source = [opp.id, ...p1.map((c) => c.id), ...overdue.map((i) => i.id)];
    const bits = [
      `$${opp.amount.toLocaleString("en-US")} renewal ${days}d`,
      p1[0] ? p1[0].subject.replace(/^P1 /, "P1 ") : null,
      overdueTotal
        ? `$${overdueTotal.toLocaleString("en-US")} overdue${overdue.length > 1 ? ` across ${overdue.length} invoices` : ` ${overdueDays}d`}`
        : null,
    ].filter(Boolean);
    findings.push({
      workflow_key: "uc1-renewal-collections-risk",
      title: `${opp.account} renewal and collections risk`,
      severity: "high",
      summary: bits.join(" · "),
      amount: opp.amount,
      source_record_ids: source,
      details: {
        account: opp.account,
        renewal_amount: opp.amount,
        renewal_days: days,
        overdue_amount: overdueTotal,
        overdue_days: overdueDays,
        p1_cases: p1.map((c) => c.id),
        invoices: overdue.map((i) => i.id),
      },
    });
  }

  const renewalTotal = findings.reduce((s, f) => s + (f.amount || 0), 0);
  const overdueTotal = findings.reduce((s, f) => s + Number(f.details.overdue_amount || 0), 0);
  return {
    findings,
    approvals: [],
    metrics: {
      renewals_at_risk: renewalTotal,
      overdue_ar: overdueTotal,
      accounts_flagged: findings.length,
    },
  };
}

export function detectClosedWonInvoiceGap(snapshot: ConnectorSnapshot): DetectorResult {
  const findings: FindingDraft[] = [];
  const approvals: ApprovalDraft[] = [];
  const won = snapshot.opportunities.filter((opp) => {
    if (opp.stage !== "Closed Won") return false;
    const ago = daysBetween(opp.close_date, snapshot.as_of);
    return ago >= 0 && ago <= 45;
  });

  for (const opp of won) {
    const invoiced = snapshot.invoices
      .filter((inv) => inv.customer === opp.account)
      .reduce((s, inv) => s + inv.amount, 0);
    if (invoiced > 0) continue;
    const ago = daysBetween(opp.close_date, snapshot.as_of);
    findings.push({
      workflow_key: "uc2-closed-won-invoice-check",
      title: `${opp.account} Closed-Won with no invoice`,
      severity: "high",
      summary: `${opp.account} ($${opp.amount.toLocaleString("en-US")} Closed-Won ${ago}d ago, $0 invoiced in QuickBooks Online)`,
      amount: opp.amount,
      source_record_ids: [opp.id],
      details: { account: opp.account, closed_won_amount: opp.amount, days_ago: ago, invoiced },
    });
    approvals.push({
      workflow_key: "uc2-closed-won-invoice-check",
      kind: "invoice_draft",
      title: `Invoice draft · ${opp.account} · $${opp.amount.toLocaleString("en-US")}`,
      amount: opp.amount,
      required_role: "AR_Manager",
      source_record_ids: [opp.id],
      payload: {
        customer: opp.account,
        amount: opp.amount,
        memo: `Draft invoice for Closed-Won opportunity ${opp.id}`,
        opportunity_id: opp.id,
      },
    });
  }

  return {
    findings,
    approvals,
    metrics: { uninvoiced_closed_won: findings.reduce((s, f) => s + (f.amount || 0), 0) },
  };
}

export function detectDuplicateVendorBills(snapshot: ConnectorSnapshot): DetectorResult {
  const findings: FindingDraft[] = [];
  const approvals: ApprovalDraft[] = [];
  const open = snapshot.bills.filter((b) => b.status === "open" && b.balance > 0);
  const groups = new Map<string, typeof open>();
  for (const bill of open) {
    const key = `${bill.vendor}::${bill.doc_number}::${bill.amount}`;
    const list = groups.get(key) || [];
    list.push(bill);
    groups.set(key, list);
  }

  for (const bills of groups.values()) {
    if (bills.length < 2) continue;
    const first = bills[0];
    const ids = bills.map((b) => b.id);
    findings.push({
      workflow_key: "uc3-duplicate-vendor-bill",
      title: `Duplicate vendor bill ${first.doc_number}`,
      severity: "high",
      summary: `${first.vendor} duplicate #${first.doc_number} ($${first.amount.toLocaleString("en-US")} × ${bills.length}, due ${formatDay(first.due_date)})`,
      amount: first.amount,
      source_record_ids: ids,
      details: {
        vendor: first.vendor,
        doc_number: first.doc_number,
        amount: first.amount,
        copies: bills.length,
        due_date: first.due_date,
      },
    });
    approvals.push({
      workflow_key: "uc3-duplicate-vendor-bill",
      kind: "vendor_bill_hold",
      title: `Vendor bill hold · ${first.vendor} #${first.doc_number} · $${first.amount.toLocaleString("en-US")}`,
      amount: first.amount,
      required_role: "Controller",
      source_record_ids: ids,
      payload: {
        vendor: first.vendor,
        doc_number: first.doc_number,
        amount: first.amount,
        hold_bill_id: bills[1].id,
        duplicate_of: bills[0].id,
      },
    });
  }

  return {
    findings,
    approvals,
    metrics: { duplicate_groups: findings.length },
  };
}

export function detectEarlyPaymentDiscounts(snapshot: ConnectorSnapshot): DetectorResult {
  const findings: FindingDraft[] = [];
  for (const bill of snapshot.bills) {
    if (bill.status !== "open" || !bill.discount_expires || !bill.discount_percent) continue;
    const days = daysBetween(snapshot.as_of, bill.discount_expires);
    if (days < 0 || days > 7) continue;
    const discount = Math.round(bill.amount * (bill.discount_percent / 100));
    findings.push({
      workflow_key: "uc4-early-payment-discounts",
      title: `Early-payment discount expiring · ${bill.vendor}`,
      severity: "medium",
      summary: `${bill.vendor} #${bill.doc_number} ($${bill.amount.toLocaleString("en-US")}, ${bill.terms} = $${discount.toLocaleString("en-US")} discount expiring ${formatDay(bill.discount_expires)})`,
      amount: discount,
      source_record_ids: [bill.id],
      details: {
        vendor: bill.vendor,
        doc_number: bill.doc_number,
        bill_amount: bill.amount,
        discount_amount: discount,
        discount_expires: bill.discount_expires,
        days_remaining: days,
      },
    });
  }
  return {
    findings,
    approvals: [],
    metrics: { discounts_expiring: findings.reduce((s, f) => s + (f.amount || 0), 0) },
  };
}

export function detectOpenApAging(snapshot: ConnectorSnapshot): DetectorResult {
  const open = snapshot.bills.filter((b) => b.status === "open" && b.balance > 0);
  const unpaid = open.reduce((s, b) => s + b.balance, 0);
  const overdue = open.filter((b) => daysBetween(b.due_date, snapshot.as_of) > 0);
  const dueThisWeek = open.filter((b) => {
    const d = daysBetween(snapshot.as_of, b.due_date);
    return d >= 0 && d <= 7;
  });
  const overdueTotal = overdue.reduce((s, b) => s + b.balance, 0);
  const weekTotal = dueThisWeek.reduce((s, b) => s + b.balance, 0);
  const overdueBits = overdue.map((b) => {
    const days = daysBetween(b.due_date, snapshot.as_of);
    return `$${b.balance.toLocaleString("en-US")} overdue ${b.vendor} #${b.doc_number} ${days}d overdue`;
  });
  const findings: FindingDraft[] = [
    {
      workflow_key: "uc5-open-ap-aging",
      title: "Open AP aging summary",
      severity: overdueTotal > 0 ? "medium" : "low",
      summary: `$${unpaid.toLocaleString("en-US")} unpaid AP (${overdueBits.join("; ")}${overdueBits.length ? " + " : ""}$${weekTotal.toLocaleString("en-US")} due this week)`,
      amount: unpaid,
      source_record_ids: open.map((b) => b.id),
      details: {
        unpaid_ap: unpaid,
        overdue_ap: overdueTotal,
        due_this_week: weekTotal,
        overdue_bills: overdue.map((b) => b.id),
        due_this_week_bills: dueThisWeek.map((b) => b.id),
      },
    },
  ];
  return {
    findings,
    approvals: [],
    metrics: { unpaid_ap: unpaid, overdue_ap: overdueTotal, due_this_week: weekTotal },
  };
}

function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export const LIVE_WORKFLOWS = [
  {
    key: "uc1-renewal-collections-risk",
    name: "Renewal & Collections Risk Brief",
    systems: "Salesforce + QuickBooks",
    mode: "Read",
    detect: detectRenewalCollectionsRisk,
  },
  {
    key: "uc2-closed-won-invoice-check",
    name: "Closed-Won to Invoice Check",
    systems: "Salesforce + QuickBooks",
    mode: "Read → Draft",
    detect: detectClosedWonInvoiceGap,
  },
  {
    key: "uc3-duplicate-vendor-bill",
    name: "Duplicate Vendor Bill Check",
    systems: "QuickBooks",
    mode: "Read → Draft",
    detect: detectDuplicateVendorBills,
  },
  {
    key: "uc4-early-payment-discounts",
    name: "Early-Payment Discounts Expiring",
    systems: "QuickBooks",
    mode: "Read",
    detect: detectEarlyPaymentDiscounts,
  },
  {
    key: "uc5-open-ap-aging",
    name: "Open AP Aging",
    systems: "QuickBooks",
    mode: "Read",
    detect: detectOpenApAging,
  },
] as const;

export function runDetector(key: string, snapshot: ConnectorSnapshot): DetectorResult {
  const wf = LIVE_WORKFLOWS.find((w) => w.key === key);
  if (!wf) throw new Error(`Unknown workflow ${key}`);
  return wf.detect(snapshot);
}
