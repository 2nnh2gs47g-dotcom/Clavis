import { snapshotRecords } from "../connectors/contract.js";
import { daysBetween } from "../seed/demoData.js";
import type {
  ApprovalDraft,
  ConnectorSnapshot,
  FindingDraft,
  Role,
} from "../types.js";
import { LIVE_WORKFLOWS, runDetector, type DetectorResult } from "../workflows/detectors.js";
import { catalogById, CITATION_RULE, WORKFLOW_CATALOG, type CatalogWorkflow } from "./catalog.js";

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
  return new Set(snapshotRecords(snapshot).map((row) => row.id));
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
  return snapshotRecords(snapshot).length;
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
  } else if (name === "Work-order backlog vs promised ship date") {
    for (const wo of snapshot.work_orders) {
      if (wo.status !== "open") continue;
      const late = daysBetween(wo.promised_ship, asOf);
      if (late < variant) continue;
      findings.push(
        finding(
          item.id,
          `Late work order · ${wo.sku}`,
          `${wo.sku} at ${wo.plant} is ${late}d past promised ship ${wo.promised_ship}`,
          [wo.id],
          null,
          late > 7 ? "high" : "medium",
          { plant: wo.plant, sku: wo.sku, days_late: late, line: wo.line },
        ),
      );
    }
  } else if (name === "Standard cost variance by plant") {
    const threshold = 0.08 + variant * 0.01;
    for (const row of snapshot.cost_variances) {
      if (row.standard_cost <= 0) continue;
      const variance = (row.actual_cost - row.standard_cost) / row.standard_cost;
      if (variance < threshold) continue;
      findings.push(
        finding(
          item.id,
          `Cost variance · ${row.plant}`,
          `${row.sku} at ${row.plant} actual ${money(row.actual_cost)} vs standard ${money(row.standard_cost)}`,
          [row.id],
          row.actual_cost - row.standard_cost,
          "medium",
          { plant: row.plant, sku: row.sku, variance, threshold },
        ),
      );
    }
  } else if (name === "Scrap rate spike by line") {
    const threshold = 0.04 + variant * 0.005;
    for (const row of snapshot.scrap_events) {
      if (row.produced_qty <= 0) continue;
      const rate = row.scrap_qty / row.produced_qty;
      if (rate < threshold) continue;
      findings.push(
        finding(
          item.id,
          `Scrap spike · ${row.line}`,
          `${row.line} scrap rate ${(rate * 100).toFixed(1)}% exceeds ${(threshold * 100).toFixed(1)}%`,
          [row.id],
          null,
          "high",
          { line: row.line, scrap_rate: rate, threshold },
        ),
      );
    }
  } else if (name === "OEM rebate accrual vs shipments") {
    for (const row of snapshot.shipments) {
      const expected = Math.round(row.shipped_value * 0.05);
      const gap = Math.abs(row.rebate_accrued - expected);
      if (gap < variant * 50) continue;
      findings.push(
        finding(
          item.id,
          `Rebate gap · ${row.customer}`,
          `${row.customer} rebate accrued ${money(row.rebate_accrued)} vs expected ${money(expected)} on shipment ${row.sku}`,
          [row.id],
          gap,
          "medium",
          { customer: row.customer, accrued: row.rebate_accrued, expected, gap },
        ),
      );
    }
  } else if (name === "Shop-floor account sharing review") {
    for (const row of snapshot.shop_accounts) {
      if (!row.shared) continue;
      findings.push(
        finding(
          item.id,
          `Shared shop-floor account · ${row.display_name}`,
          `${row.display_name} is a shared shop-floor login`,
          [row.id],
          null,
          "high",
          { account: row.display_name, last_login: row.last_login },
        ),
      );
    }
  } else if (name === "Food cost variance by location") {
    const threshold = 1.5 + variant * 0.4;
    for (const row of snapshot.toast_locations) {
      const gap = row.food_cost_pct - row.target_food_cost_pct;
      if (gap < threshold) continue;
      findings.push(
        finding(
          item.id,
          `Food cost variance · ${row.name}`,
          `${row.name} food cost ${row.food_cost_pct}% vs target ${row.target_food_cost_pct}%`,
          [row.id],
          Math.round(row.sales * (gap / 100)),
          "medium",
          { location: row.name, food_cost_pct: row.food_cost_pct, target: row.target_food_cost_pct, gap },
        ),
      );
    }
  } else if (name === "Third-party delivery fee leakage") {
    for (const row of snapshot.delivery_fees) {
      const leak = row.billed_fee - row.contracted_fee;
      if (leak < variant * 20) continue;
      findings.push(
        finding(
          item.id,
          `Delivery fee leakage · ${row.location}`,
          `${row.platform} billed ${money(row.billed_fee)} vs contracted ${money(row.contracted_fee)} at ${row.location}`,
          [row.id],
          leak,
          "medium",
          { location: row.location, platform: row.platform, leak },
        ),
      );
    }
  } else if (name === "Labor vs sales by daypart") {
    const threshold = 0.16 + variant * 0.01;
    for (const row of snapshot.labor_dayparts) {
      const pay = snapshot.paycom_labor.find((p) => p.location === row.location && p.daypart === row.daypart);
      if (!pay || row.sales <= 0) continue;
      const ratio = pay.wage_cost / row.sales;
      if (ratio < threshold) continue;
      findings.push(
        finding(
          item.id,
          `Labor vs sales · ${row.location} ${row.daypart}`,
          `${row.location} ${row.daypart} labor ${money(pay.wage_cost)} is ${(ratio * 100).toFixed(1)}% of sales ${money(row.sales)}`,
          [row.id, pay.id],
          pay.wage_cost,
          "medium",
          { location: row.location, daypart: row.daypart, labor_ratio: ratio, threshold },
        ),
      );
    }
  } else if (name === "Catering pipeline aging") {
    const idle = 10 + variant * 4;
    for (const row of snapshot.catering_orders) {
      if (row.status !== "open") continue;
      const stalled = daysBetween(row.last_activity, asOf);
      if (stalled < idle) continue;
      findings.push(
        finding(
          item.id,
          `Aging catering order · ${row.customer}`,
          `${row.customer} catering ${money(row.amount)} idle ${stalled}d at ${row.location}`,
          [row.id],
          row.amount,
          "medium",
          { customer: row.customer, stalled_days: stalled, location: row.location },
        ),
      );
    }
  } else if (name === "POS admin privilege review") {
    for (const row of snapshot.pos_admins) {
      if (row.privilege !== "POS Admin") continue;
      findings.push(
        finding(
          item.id,
          `POS admin · ${row.display_name}`,
          `${row.display_name} holds POS Admin at ${row.location}`,
          [row.id],
          null,
          "high",
          { user: row.display_name, location: row.location, last_login: row.last_login },
        ),
      );
    }
  } else if (name === "Fill-rate misses on A items") {
    const floor = 0.95 - variant * 0.005;
    for (const row of snapshot.fill_rates) {
      if (row.abc_class !== "A" || row.fill_rate >= floor) continue;
      findings.push(
        finding(
          item.id,
          `Fill-rate miss · ${row.sku}`,
          `${row.sku} fill rate ${(row.fill_rate * 100).toFixed(1)}% at ${row.warehouse}`,
          [row.id],
          null,
          "high",
          { sku: row.sku, warehouse: row.warehouse, fill_rate: row.fill_rate, floor },
        ),
      );
    }
  } else if (name === "Freight recovery vs billed accessorials") {
    for (const row of snapshot.qbe_freight) {
      const gap = row.billed_accessorial - row.recovered;
      if (gap < variant * 25) continue;
      findings.push(
        finding(
          item.id,
          `Unrecovered freight · ${row.carrier}`,
          `${row.carrier} billed ${money(row.billed_accessorial)} accessorials, recovered ${money(row.recovered)}`,
          [row.id],
          gap,
          "medium",
          { carrier: row.carrier, billed: row.billed_accessorial, recovered: row.recovered, invoice_ref: row.invoice_ref },
        ),
      );
    }
  } else if (name === "Lost quote reasons by warehouse") {
    for (const row of snapshot.quotes) {
      if (!row.lost_reason) continue;
      findings.push(
        finding(
          item.id,
          `Lost quote · ${row.warehouse}`,
          `${row.warehouse} lost ${money(row.amount)} quote: ${row.lost_reason}`,
          [row.id],
          row.amount,
          "low",
          { warehouse: row.warehouse, reason: row.lost_reason },
        ),
      );
    }
  } else if (name === "Slow-moving SKU cash trap") {
    const idle = 60 + variant * 10;
    for (const row of snapshot.inventory) {
      if (row.days_idle < idle) continue;
      const cash = row.on_hand * row.unit_cost;
      findings.push(
        finding(
          item.id,
          `Slow SKU · ${row.sku}`,
          `${row.sku} idle ${row.days_idle}d with ${money(cash)} on hand at ${row.warehouse}`,
          [row.id],
          cash,
          "medium",
          { sku: row.sku, days_idle: row.days_idle, cash, warehouse: row.warehouse },
        ),
      );
    }
  } else if (name === "Warehouse scanner account review") {
    const stale = 30 + variant * 5;
    for (const row of snapshot.scanner_accounts) {
      if (!row.active || !row.last_used) continue;
      const ago = daysBetween(row.last_used, asOf);
      if (ago < stale) continue;
      findings.push(
        finding(
          item.id,
          `Stale scanner account · ${row.display_name}`,
          `${row.display_name} at ${row.warehouse} last used ${ago}d ago`,
          [row.id],
          null,
          "medium",
          { account: row.display_name, warehouse: row.warehouse, days_idle: ago },
        ),
      );
    }
  } else if (name === "Dormant admin accounts") {
    const idle = 45 + variant * 5;
    for (const row of snapshot.identity_users) {
      if (!row.admin || !row.active || !row.last_login) continue;
      const ago = daysBetween(row.last_login, asOf);
      if (ago < idle) continue;
      findings.push(
        finding(
          item.id,
          `Dormant admin · ${row.display_name}`,
          `${row.display_name} admin last login ${ago}d ago`,
          [row.id],
          null,
          "high",
          { user: row.display_name, days_idle: ago, groups: row.groups },
        ),
      );
    }
  } else if (name === "MFA gap on finance roles") {
    for (const row of snapshot.identity_users) {
      if (!row.finance_role || row.mfa_enabled || !row.active) continue;
      findings.push(
        finding(
          item.id,
          `MFA gap · ${row.display_name}`,
          `${row.display_name} has a finance role without MFA`,
          [row.id],
          null,
          "high",
          { user: row.display_name, mailbox: row.mailbox },
        ),
      );
    }
  } else if (name === "Shared mailbox with payment rights") {
    for (const row of snapshot.mailboxes) {
      if (!row.shared || !row.payment_rights) continue;
      const messages = snapshot.email_messages.filter((m) => m.mailbox_id === row.id);
      findings.push(
        finding(
          item.id,
          `Shared mailbox with payment rights · ${row.address}`,
          `${row.address} is shared and can initiate payments (${row.members.join(", ")})`,
          [row.id, ...messages.map((m) => m.id)],
          null,
          "high",
          { mailbox: row.address, members: row.members, messages: messages.map((m) => m.id) },
        ),
      );
    }
  } else if (name === "Integration error budget burn") {
    for (const row of snapshot.adp_errors) {
      if (row.error_count <= row.budget + variant - 1) continue;
      const related = snapshot.adp_payroll_runs.filter((run) => run.status === "exception").map((run) => run.id);
      findings.push(
        finding(
          item.id,
          `Error budget burn · ${row.job_name}`,
          `${row.job_name} recorded ${row.error_count} errors vs budget ${row.budget}`,
          [row.id, ...related],
          null,
          "high",
          { job: row.job_name, error_count: row.error_count, budget: row.budget },
        ),
      );
    }
  } else {
    throw new Error(`No execution rule for library job ${item.id} (${name})`);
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
  return WORKFLOW_CATALOG.map((item) => item.id);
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
