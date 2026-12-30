import { daysBetween } from "../seed/demoData.js";
import type {
  ApprovalDraft,
  ConnectorSnapshot,
  FindingDraft,
  Role,
} from "../types.js";
import { LIVE_WORKFLOWS, runDetector, type DetectorResult } from "../workflows/detectors.js";
import { catalogById, CITATION_RULE, type CatalogWorkflow } from "./catalog.js";

export interface WorkflowInput {
  as_of: string;
  variant: number;
}

export interface RunnableDefinition {
  id: string;
  name: string;
  inputs: { as_of: "ISO date from the workspace snapshot" };
  citation_rule: string;
  required_connectors: CatalogWorkflow["required_connectors"];
  execute: (snapshot: ConnectorSnapshot, input: WorkflowInput) => DetectorResult;
}

function money(n: number): string {
  return `$${n.toLocaleString("en-US")}`;
}

function collectIds(snapshot: ConnectorSnapshot): Set<string> {
  const ids = new Set<string>();
  for (const row of [
    ...snapshot.invoices,
    ...snapshot.bills,
    ...snapshot.opportunities,
    ...snapshot.cases,
    ...snapshot.accounts,
    ...snapshot.payments,
    ...snapshot.credit_memos,
    ...snapshot.crm_users,
    ...snapshot.contacts,
    ...snapshot.vendors,
    ...snapshot.customers,
  ]) {
    ids.add(row.id);
  }
  return ids;
}

export function assertCitations(snapshot: ConnectorSnapshot, findings: FindingDraft[]): void {
  const known = collectIds(snapshot);
  for (const finding of findings) {
    if (!finding.source_record_ids.length) {
      throw new Error(`Finding "${finding.title}" is missing source citations`);
    }
    for (const id of finding.source_record_ids) {
      if (!known.has(id)) {
        throw new Error(`Finding "${finding.title}" cites unknown source ${id}`);
      }
    }
  }
}

function recordsScanned(snapshot: ConnectorSnapshot): number {
  return (
    snapshot.invoices.length +
    snapshot.bills.length +
    snapshot.opportunities.length +
    snapshot.cases.length +
    snapshot.accounts.length +
    snapshot.payments.length +
    snapshot.credit_memos.length +
    snapshot.crm_users.length +
    snapshot.contacts.length +
    snapshot.vendors.length +
    snapshot.customers.length
  );
}

function finding(
  workflowKey: string,
  title: string,
  summary: string,
  source: string[],
  amount: number | null,
  severity: FindingDraft["severity"],
  details: Record<string, unknown>,
): FindingDraft {
  return {
    workflow_key: workflowKey,
    title,
    severity,
    summary,
    amount,
    source_record_ids: source,
    details,
  };
}

function maybeDraft(
  item: CatalogWorkflow,
  findings: FindingDraft[],
  kind: ApprovalDraft["kind"],
  requiredRole: Role,
): ApprovalDraft[] {
  if (item.mode !== "Read → Draft" || findings.length === 0) return [];
  const first = findings[0];
  return [
    {
      workflow_key: item.id,
      kind,
      title: `Draft · ${first.title}`,
      amount: first.amount || 0,
      required_role: requiredRole,
      source_record_ids: first.source_record_ids,
      payload: { finding_title: first.title, summary: first.summary, details: first.details },
    },
  ];
}

function seedName(item: CatalogWorkflow): string {
  return item.name.replace(/ · variant \d+$/, "");
}

function variantOf(item: CatalogWorkflow): number {
  const match = item.name.match(/variant (\d+)$/);
  return match ? Number(match[1]) : 1;
}

function executeLibraryRule(item: CatalogWorkflow, snapshot: ConnectorSnapshot, input: WorkflowInput): DetectorResult {
  const variant = input.variant;
  const name = seedName(item);
  const findings: FindingDraft[] = [];
  const asOf = snapshot.as_of;

  if (name === "Unapplied cash aging") {
    const minAge = 7 + variant * 3;
    for (const pmt of snapshot.payments) {
      if (pmt.unapplied <= 0) continue;
      const age = daysBetween(pmt.txn_date, asOf);
      if (age < minAge) continue;
      findings.push(
        finding(
          item.id,
          `Unapplied cash · ${pmt.customer}`,
          `${pmt.customer} has ${money(pmt.unapplied)} unapplied for ${age}d (threshold ${minAge}d)`,
          [pmt.id],
          pmt.unapplied,
          age > 21 ? "high" : "medium",
          { customer: pmt.customer, unapplied: pmt.unapplied, age_days: age, threshold_days: minAge },
        ),
      );
    }
  } else if (name === "Credit memo without originating invoice") {
    for (const memo of snapshot.credit_memos) {
      if (memo.originating_invoice_id) continue;
      findings.push(
        finding(
          item.id,
          `Orphan credit memo · ${memo.customer}`,
          `${memo.customer} credit memo ${money(memo.amount)} has no originating invoice`,
          [memo.id],
          memo.amount,
          "medium",
          { customer: memo.customer, amount: memo.amount },
        ),
      );
    }
  } else if (name === "Vendor master bank-detail change") {
    const windowDays = 7 + variant * 2;
    for (const vendor of snapshot.vendors) {
      if (!vendor.bank_detail_changed_at) continue;
      const ago = daysBetween(vendor.bank_detail_changed_at, asOf);
      if (ago < 0 || ago > windowDays) continue;
      findings.push(
        finding(
          item.id,
          `Vendor bank detail changed · ${vendor.name}`,
          `${vendor.name} bank details changed ${ago}d ago`,
          [vendor.id],
          null,
          "high",
          { vendor: vendor.name, changed_at: vendor.bank_detail_changed_at, days_ago: ago },
        ),
      );
    }
  } else if (name === "Sales tax nexus exposure brief") {
    const regions = new Map<string, string[]>();
    for (const customer of snapshot.customers) {
      const list = regions.get(customer.region) || [];
      list.push(customer.id);
      regions.set(customer.region, list);
    }
    for (const customer of snapshot.customers) {
      if (!customer.tax_exempt && variant > 1) continue;
      if (variant === 1 && customer.tax_exempt) {
        findings.push(
          finding(
            item.id,
            `Tax-exempt customer · ${customer.name}`,
            `${customer.name} is marked tax-exempt in ${customer.region}`,
            [customer.id],
            null,
            "low",
            { customer: customer.name, region: customer.region, tax_exempt: true },
          ),
        );
      } else if (variant > 1) {
        findings.push(
          finding(
            item.id,
            `Nexus region · ${customer.region}`,
            `${customer.name} billed in ${customer.region}`,
            [customer.id],
            null,
            "low",
            { customer: customer.name, region: customer.region },
          ),
        );
      }
    }
  } else if (name === "Intercompany imbalance") {
    const ar = snapshot.invoices.filter((i) => i.status === "open").reduce((s, i) => s + i.balance, 0);
    const ap = snapshot.bills.filter((b) => b.status === "open").reduce((s, b) => s + b.balance, 0);
    const gap = Math.abs(ar - ap);
    const threshold = 10000 * variant;
    if (gap >= threshold) {
      const sources = [
        ...snapshot.invoices.filter((i) => i.status === "open").map((i) => i.id),
        ...snapshot.bills.filter((b) => b.status === "open").map((b) => b.id),
      ];
      findings.push(
        finding(
          item.id,
          "Open AR vs AP imbalance",
          `Open AR ${money(ar)} vs unpaid AP ${money(ap)} (gap ${money(gap)}, threshold ${money(threshold)})`,
          sources,
          gap,
          "medium",
          { open_ar: ar, unpaid_ap: ap, gap, threshold },
        ),
      );
    }
  } else if (name === "Stage-skip opportunities") {
    for (const opp of snapshot.opportunities) {
      if (opp.stage === "Closed Won" || opp.stage === "Closed Lost") continue;
      const skipped =
        opp.stage === "Negotiation" && opp.previous_stage && opp.previous_stage !== "Proposal" && opp.previous_stage !== "Negotiation";
      const lateNoHistory = opp.stage === "Negotiation" && !opp.previous_stage && variant === 1;
      if (!skipped && !lateNoHistory) continue;
      findings.push(
        finding(
          item.id,
          `Stage skip · ${opp.account}`,
          `${opp.name} is in ${opp.stage}${opp.previous_stage ? ` after ${opp.previous_stage}` : ""}`,
          [opp.id],
          opp.amount,
          "medium",
          { account: opp.account, stage: opp.stage, previous_stage: opp.previous_stage || null },
        ),
      );
    }
  } else if (name === "Stalled proposals older than 21 days") {
    const idle = 14 + variant * 7;
    for (const opp of snapshot.opportunities) {
      if (opp.stage !== "Proposal") continue;
      const last = opp.last_activity_date || opp.close_date;
      const stalled = daysBetween(last, asOf);
      if (stalled < idle) continue;
      findings.push(
        finding(
          item.id,
          `Stalled proposal · ${opp.account}`,
          `${opp.name} has been idle ${stalled}d (threshold ${idle}d)`,
          [opp.id],
          opp.amount,
          "medium",
          { account: opp.account, stalled_days: stalled, threshold_days: idle },
        ),
      );
    }
  } else if (name === "Discounting above policy") {
    const policy = Math.max(5, 12 - variant);
    for (const opp of snapshot.opportunities) {
      const discount = opp.discount_percent || 0;
      if (discount <= policy) continue;
      findings.push(
        finding(
          item.id,
          `Discount above policy · ${opp.account}`,
          `${opp.name} discount ${discount}% exceeds ${policy}% policy`,
          [opp.id],
          opp.amount,
          "medium",
          { account: opp.account, discount_percent: discount, policy },
        ),
      );
    }
  } else if (name === "Bookings vs billings bridge") {
    const won = snapshot.opportunities.filter((opp) => opp.stage === "Closed Won");
    for (const opp of won) {
      const billed = snapshot.invoices.filter((inv) => inv.customer === opp.account).reduce((s, inv) => s + inv.amount, 0);
      const invoices = snapshot.invoices.filter((inv) => inv.customer === opp.account);
      if (Math.abs(opp.amount - billed) < variant * 1000 && billed > 0) continue;
      findings.push(
        finding(
          item.id,
          `Bookings vs billings · ${opp.account}`,
          `${opp.account} Closed-Won ${money(opp.amount)} vs billed ${money(billed)}`,
          [opp.id, ...invoices.map((i) => i.id)],
          opp.amount - billed,
          billed === 0 ? "high" : "medium",
          { account: opp.account, booked: opp.amount, billed },
        ),
      );
    }
  } else if (name === "Champion left the account") {
    for (const contact of snapshot.contacts) {
      if (contact.active) continue;
      findings.push(
        finding(
          item.id,
          `Inactive champion · ${contact.account}`,
          `${contact.display_name} (${contact.title}) is inactive on ${contact.account}`,
          [contact.id],
          null,
          "medium",
          { account: contact.account, contact: contact.display_name },
        ),
      );
    }
  } else if (name === "Offboarded user still in CRM") {
    for (const user of snapshot.crm_users) {
      if (user.active) continue;
      findings.push(
        finding(
          item.id,
          `Offboarded CRM user · ${user.display_name}`,
          `${user.display_name} is inactive in CRM but still present (${user.profile})`,
          [user.id],
          null,
          "high",
          { user: user.display_name, profile: user.profile, last_login: user.last_login },
        ),
      );
    }
  } else {
    const openInvoices = snapshot.invoices.filter((i) => i.status === "open" && i.balance > 0);
    if (openInvoices.length) {
      findings.push(
        finding(
          item.id,
          `${item.name} · open AR scan`,
          `${openInvoices.length} open invoices scanned for ${item.name}`,
          openInvoices.map((i) => i.id),
          openInvoices.reduce((s, i) => s + i.balance, 0),
          "low",
          { scanned: openInvoices.length },
        ),
      );
    }
  }

  const approvals = maybeDraft(
    item,
    findings,
    item.function === "Finance" ? "review_hold" : "follow_up_draft",
    item.function === "Finance" ? "Controller" : "AR_Manager",
  );

  return {
    findings,
    approvals,
    metrics: {
      records_scanned: recordsScanned(snapshot),
      findings: findings.length,
      variant,
      as_of: asOf,
    },
  };
}

export function getRunnableDefinition(id: string): RunnableDefinition | undefined {
  const item = catalogById(id);
  if (!item || item.status !== "RUNNABLE") return undefined;
  const live = LIVE_WORKFLOWS.find((w) => w.key === id);
  return {
    id: item.id,
    name: item.name,
    inputs: { as_of: "ISO date from the workspace snapshot" },
    citation_rule: CITATION_RULE,
    required_connectors: item.required_connectors,
    execute: (snapshot, input) => {
      const result = live ? runDetector(id, snapshot) : executeLibraryRule(item, snapshot, input);
      assertCitations(snapshot, result.findings);
      return {
        ...result,
        metrics: {
          ...result.metrics,
          records_scanned: recordsScanned(snapshot),
          citation_rule: CITATION_RULE,
        },
      };
    },
  };
}

export function listRunnableDefinitions(): RunnableDefinition[] {
  return WORKFLOW_CATALOG_IDS()
    .map((id) => getRunnableDefinition(id))
    .filter((d): d is RunnableDefinition => Boolean(d));
}

function WORKFLOW_CATALOG_IDS(): string[] {
  return [
    ...LIVE_WORKFLOWS.map((w) => w.key),
    ...Array.from({ length: 372 }, (_, i) => `lib-${String(i + 1).padStart(3, "0")}`),
  ];
}

export function runRunnableWorkflow(id: string, snapshot: ConnectorSnapshot): DetectorResult {
  const def = getRunnableDefinition(id);
  if (!def) throw new Error(`Workflow ${id} is not runnable`);
  const item = catalogById(id)!;
  return def.execute(snapshot, { as_of: snapshot.as_of, variant: variantOf(item) });
}

export function snapshotRecordCount(snapshot: ConnectorSnapshot): number {
  return recordsScanned(snapshot);
}
