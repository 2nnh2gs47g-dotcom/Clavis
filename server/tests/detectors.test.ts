import { describe, expect, it } from "vitest";
import { demoSnapshot } from "../src/seed/demoData.js";
import {
  detectClosedWonInvoiceGap,
  detectDuplicateVendorBills,
  detectEarlyPaymentDiscounts,
  detectOpenApAging,
  detectRenewalCollectionsRisk,
} from "../src/workflows/detectors.js";
import { WORKFLOW_CATALOG } from "../src/library/catalog.js";

const snap = demoSnapshot("2026-12-24");

describe("Phase 1 detectors", () => {
  it("UC1 flags the three renewals at risk with exact dollars and citations", () => {
    const result = detectRenewalCollectionsRisk(snap);
    expect(result.findings).toHaveLength(3);
    expect(result.metrics.renewals_at_risk).toBe(590000);
    expect(result.metrics.overdue_ar).toBe(117600);
    const midwest = result.findings.find((f) => f.title.includes("Midwest Precision Tooling"));
    const sunbelt = result.findings.find((f) => f.title.includes("Sunbelt Senior Living"));
    const summit = result.findings.find((f) => f.title.includes("Summit Commercial HVAC"));
    expect(midwest?.summary).toContain("$240,000 renewal 18d");
    expect(midwest?.summary).toContain("$48,500 overdue 42d");
    expect(midwest?.source_record_ids).toEqual(expect.arrayContaining(["SFDC-OPP-MPT-240", "SFDC-CASE-P1-441", "QBO-INV-MPT-1042"]));
    expect(sunbelt?.summary).toContain("$215,000 renewal 15d");
    expect(sunbelt?.summary).toContain("$54,300 overdue across 2 invoices");
    expect(sunbelt?.source_record_ids).toEqual(expect.arrayContaining(["SFDC-OPP-SSL-215", "QBO-INV-SSL-2201", "QBO-INV-SSL-2208"]));
    expect(summit?.summary).toContain("$135,000 renewal 12d");
    expect(summit?.summary).toContain("$14,800 overdue 19d");
    expect(summit?.source_record_ids).toContain("QBO-INV-SCH-0881");
  });

  it("UC2 detects BlueRidge Closed-Won with $0 invoiced and stages a $160,000 draft", () => {
    const result = detectClosedWonInvoiceGap(snap);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].summary).toContain("BlueRidge Orthopedic Clinics");
    expect(result.findings[0].summary).toContain("$160,000");
    expect(result.findings[0].summary).toContain("14d ago");
    expect(result.findings[0].source_record_ids).toEqual(["SFDC-OPP-BRO-160"]);
    expect(result.approvals[0].amount).toBe(160000);
    expect(result.approvals[0].required_role).toBe("AR_Manager");
  });

  it("UC3 detects the Apex duplicate bill and stages an $8,450 hold", () => {
    const result = detectDuplicateVendorBills(snap);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].summary).toContain("Apex Industrial Hosting");
    expect(result.findings[0].summary).toContain("#APX-9921");
    expect(result.findings[0].summary).toContain("$8,450 × 2");
    expect(result.findings[0].source_record_ids).toEqual(["QBO-BILL-APX-9921-A", "QBO-BILL-APX-9921-B"]);
    expect(result.approvals[0].amount).toBe(8450);
    expect(result.approvals[0].required_role).toBe("Controller");
  });

  it("UC4 flags Keystone Freight discount of $252 expiring Dec 26", () => {
    const result = detectEarlyPaymentDiscounts(snap);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].summary).toContain("Keystone Freight & Drayage");
    expect(result.findings[0].summary).toContain("#KFD-3310");
    expect(result.findings[0].summary).toContain("$12,600");
    expect(result.findings[0].summary).toContain("$252");
    expect(result.findings[0].summary).toContain("Dec 26");
    expect(result.findings[0].source_record_ids).toEqual(["QBO-BILL-KFD-3310"]);
  });

  it("UC5 summarizes $36,400 unpaid AP with Meridian overdue and $29,500 due this week", () => {
    const result = detectOpenApAging(snap);
    expect(result.metrics.unpaid_ap).toBe(36400);
    expect(result.metrics.overdue_ap).toBe(6900);
    expect(result.metrics.due_this_week).toBe(29500);
    expect(result.findings[0].summary).toContain("$36,400 unpaid AP");
    expect(result.findings[0].summary).toContain("Meridian Compliance Advisors #MCA-774 13d overdue");
    expect(result.findings[0].summary).toContain("$29,500 due this week");
    expect(result.findings[0].source_record_ids).toContain("QBO-BILL-MCA-774");
  });

  it("does not flag a Closed-Won deal that already has an invoice", () => {
    const copy = demoSnapshot("2026-12-24");
    copy.invoices.push({
      id: "QBO-INV-BRO-1",
      customer: "BlueRidge Orthopedic Clinics",
      amount: 160000,
      balance: 160000,
      due_date: "2027-01-10",
      txn_date: "2026-12-11",
      status: "open",
    });
    expect(detectClosedWonInvoiceGap(copy).findings).toHaveLength(0);
  });

  it("catalog contains exactly 377 workflows with the original five still runnable", () => {
    expect(WORKFLOW_CATALOG).toHaveLength(377);
    expect(WORKFLOW_CATALOG.filter((w) => w.id.startsWith("uc") && w.status === "RUNNABLE")).toHaveLength(5);
    expect(WORKFLOW_CATALOG.filter((w) => w.status === "RUNNABLE").length).toBeGreaterThan(5);
    expect(WORKFLOW_CATALOG.filter((w) => w.status === "NEEDS_CONNECTOR").length).toBeGreaterThan(0);
  });
});
