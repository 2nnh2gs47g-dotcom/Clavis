import type { ConnectorSnapshot, DemoProfileId } from "../types.js";
import { emptySystemRecords, systemRecords } from "./systemData.js";

export const DEMO_AS_OF = "2026-12-24";
export const DEMO_COMPANY = "Northline Field Services";

export const DEMO_USERS = [
  { email: "owner@demo.clavis.patnaiq.com", name: "Quinn Adler", role: "Owner" as const },
  { email: "controller@demo.clavis.patnaiq.com", name: "Riley Okonkwo", role: "Controller" as const },
  { email: "ar@demo.clavis.patnaiq.com", name: "Morgan Hale", role: "AR_Manager" as const },
  { email: "operator@demo.clavis.patnaiq.com", name: "Avery Chen", role: "Operator" as const },
  { email: "viewer@demo.clavis.patnaiq.com", name: "Samira Voss", role: "Viewer" as const },
];

export const DEMO_PASSWORD = "DemoWorkspace!2026";

export function demoSnapshot(asOf = DEMO_AS_OF): ConnectorSnapshot {
  return {
    as_of: asOf,
    accounts: [
      { id: "SFDC-ACC-MPT", name: "Midwest Precision Tooling" },
      { id: "SFDC-ACC-SSL", name: "Sunbelt Senior Living" },
      { id: "SFDC-ACC-SCH", name: "Summit Commercial HVAC" },
      { id: "SFDC-ACC-BRO", name: "BlueRidge Orthopedic Clinics" },
      { id: "SFDC-ACC-LSP", name: "Lakeshore Packaging" },
      { id: "SFDC-ACC-RHG", name: "Redcedar Hospitality Group" },
      { id: "SFDC-ACC-PGC", name: "Pioneer Grain Cooperative" },
      { id: "SFDC-ACC-AMS", name: "Atlas Municipal Supply" },
    ],
    opportunities: [
      {
        id: "SFDC-OPP-MPT-240",
        account: "Midwest Precision Tooling",
        name: "Midwest Precision Tooling annual renewal",
        amount: 240000,
        stage: "Negotiation",
        close_date: "2027-01-11",
        type: "renewal",
        discount_percent: 8,
        last_activity_date: "2026-12-20",
        previous_stage: "Qualification",
      },
      {
        id: "SFDC-OPP-SSL-215",
        account: "Sunbelt Senior Living",
        name: "Sunbelt Senior Living annual renewal",
        amount: 215000,
        stage: "Proposal",
        close_date: "2027-01-08",
        type: "renewal",
      },
      {
        id: "SFDC-OPP-SCH-135",
        account: "Summit Commercial HVAC",
        name: "Summit Commercial HVAC annual renewal",
        amount: 135000,
        stage: "Negotiation",
        close_date: "2027-01-05",
        type: "renewal",
      },
      {
        id: "SFDC-OPP-BRO-160",
        account: "BlueRidge Orthopedic Clinics",
        name: "BlueRidge Orthopedic Clinics expansion",
        amount: 160000,
        stage: "Closed Won",
        close_date: "2026-12-10",
        type: "expansion",
      },
      {
        id: "SFDC-OPP-LSP-420",
        account: "Lakeshore Packaging",
        name: "Lakeshore Packaging plant rollout",
        amount: 420000,
        stage: "Qualification",
        close_date: "2027-03-18",
        type: "new",
      },
      {
        id: "SFDC-OPP-RHG-380",
        account: "Redcedar Hospitality Group",
        name: "Redcedar Hospitality Group multi-site",
        amount: 380000,
        stage: "Proposal",
        close_date: "2027-02-26",
        type: "new",
        discount_percent: 18,
        last_activity_date: "2026-11-20",
        previous_stage: "Discovery",
      },
      {
        id: "SFDC-OPP-PGC-050",
        account: "Pioneer Grain Cooperative",
        name: "Pioneer Grain Cooperative retrofit",
        amount: 50000,
        stage: "Closed Won",
        close_date: "2026-12-12",
        type: "new",
        discount_percent: 0,
        last_activity_date: "2026-12-12",
        previous_stage: "Negotiation",
      },
      {
        id: "SFDC-OPP-PGC-310",
        account: "Pioneer Grain Cooperative",
        name: "Pioneer Grain Cooperative operations suite",
        amount: 310000,
        stage: "Discovery",
        close_date: "2027-04-09",
        type: "new",
      },
      {
        id: "SFDC-OPP-AMS-220",
        account: "Atlas Municipal Supply",
        name: "Atlas Municipal Supply renewal conversation",
        amount: 220000,
        stage: "Qualification",
        close_date: "2027-05-14",
        type: "renewal",
      },
    ],
    cases: [
      {
        id: "SFDC-CASE-P1-441",
        account: "Midwest Precision Tooling",
        subject: "P1 ERP sync failure blocking order release",
        priority: "P1",
        status: "open",
      },
      {
        id: "SFDC-CASE-P1-442",
        account: "Sunbelt Senior Living",
        subject: "P1 billing export case — invoices not landing",
        priority: "P1",
        status: "open",
      },
      {
        id: "SFDC-CASE-P2-510",
        account: "Lakeshore Packaging",
        subject: "User provisioning delay for night shift",
        priority: "P2",
        status: "open",
      },
      {
        id: "SFDC-CASE-P3-511",
        account: "Atlas Municipal Supply",
        subject: "Report column request for AP aging",
        priority: "P3",
        status: "open",
      },
    ],
    invoices: [
      {
        id: "QBO-INV-MPT-1042",
        customer: "Midwest Precision Tooling",
        amount: 48500,
        balance: 48500,
        due_date: "2026-11-12",
        txn_date: "2026-10-13",
        status: "open",
      },
      {
        id: "QBO-INV-SSL-2201",
        customer: "Sunbelt Senior Living",
        amount: 31200,
        balance: 31200,
        due_date: "2026-11-20",
        txn_date: "2026-10-21",
        status: "open",
      },
      {
        id: "QBO-INV-SSL-2208",
        customer: "Sunbelt Senior Living",
        amount: 23100,
        balance: 23100,
        due_date: "2026-11-28",
        txn_date: "2026-10-29",
        status: "open",
      },
      {
        id: "QBO-INV-SCH-0881",
        customer: "Summit Commercial HVAC",
        amount: 14800,
        balance: 14800,
        due_date: "2026-12-05",
        txn_date: "2026-11-05",
        status: "open",
      },
      {
        id: "QBO-INV-LSP-3001",
        customer: "Lakeshore Packaging",
        amount: 18250,
        balance: 18250,
        due_date: "2027-01-12",
        txn_date: "2026-12-13",
        status: "open",
      },
      {
        id: "QBO-INV-RHG-3002",
        customer: "Redcedar Hospitality Group",
        amount: 11500,
        balance: 11500,
        due_date: "2027-01-18",
        txn_date: "2026-12-19",
        status: "open",
      },
      {
        id: "QBO-INV-PGC-4100",
        customer: "Pioneer Grain Cooperative",
        amount: 50000,
        balance: 0,
        due_date: "2027-01-11",
        txn_date: "2026-12-13",
        status: "paid",
      },
    ],
    bills: [
      {
        id: "QBO-BILL-MCA-774",
        vendor: "Meridian Compliance Advisors",
        doc_number: "MCA-774",
        amount: 6900,
        balance: 6900,
        due_date: "2026-12-11",
        txn_date: "2026-11-11",
        terms: "Net 30",
        discount_percent: null,
        discount_days: null,
        discount_expires: null,
        status: "open",
      },
      {
        id: "QBO-BILL-APX-9921-A",
        vendor: "Apex Industrial Hosting",
        doc_number: "APX-9921",
        amount: 8450,
        balance: 8450,
        due_date: "2026-12-28",
        txn_date: "2026-11-28",
        terms: "Net 30",
        discount_percent: null,
        discount_days: null,
        discount_expires: null,
        status: "open",
      },
      {
        id: "QBO-BILL-APX-9921-B",
        vendor: "Apex Industrial Hosting",
        doc_number: "APX-9921",
        amount: 8450,
        balance: 8450,
        due_date: "2026-12-28",
        txn_date: "2026-11-29",
        terms: "Net 30",
        discount_percent: null,
        discount_days: null,
        discount_expires: null,
        status: "open",
      },
      {
        id: "QBO-BILL-KFD-3310",
        vendor: "Keystone Freight & Drayage",
        doc_number: "KFD-3310",
        amount: 12600,
        balance: 12600,
        due_date: "2026-12-30",
        txn_date: "2026-12-16",
        terms: "2/10 Net 30",
        discount_percent: 2,
        discount_days: 10,
        discount_expires: "2026-12-26",
        status: "open",
      },
    ],
    payments: [
      {
        id: "QBO-PMT-UNAPP-17",
        customer: "Lakeshore Packaging",
        amount: 4200,
        unapplied: 4200,
        txn_date: "2026-12-02",
      },
      {
        id: "QBO-PMT-UNAPP-18",
        customer: "Redcedar Hospitality Group",
        amount: 1750,
        unapplied: 900,
        txn_date: "2026-12-18",
      },
    ],
    credit_memos: [
      {
        id: "QBO-CM-ORPHAN-9",
        customer: "Atlas Municipal Supply",
        amount: 640,
        originating_invoice_id: null,
        txn_date: "2026-12-08",
      },
      {
        id: "QBO-CM-LINKED-4",
        customer: "Lakeshore Packaging",
        amount: 250,
        originating_invoice_id: "QBO-INV-LSP-3001",
        txn_date: "2026-12-15",
      },
    ],
    crm_users: [
      {
        id: "SFDC-USER-ACTIVE-1",
        display_name: "Workspace Operator",
        active: true,
        last_login: "2026-12-23",
        profile: "Standard User",
      },
      {
        id: "SFDC-USER-OFFBOARD-7",
        display_name: "Former Account Owner",
        active: false,
        last_login: "2026-10-02",
        profile: "Sales User",
      },
    ],
    contacts: [
      {
        id: "SFDC-CON-MPT-1",
        account: "Midwest Precision Tooling",
        display_name: "Account Champion",
        title: "VP Operations",
        active: false,
      },
      {
        id: "SFDC-CON-SSL-1",
        account: "Sunbelt Senior Living",
        display_name: "Billing Contact",
        title: "Controller",
        active: true,
      },
    ],
    vendors: [
      {
        id: "QBO-VEND-APX",
        name: "Apex Industrial Hosting",
        bank_detail_changed_at: "2026-12-21",
      },
      {
        id: "QBO-VEND-MCA",
        name: "Meridian Compliance Advisors",
        bank_detail_changed_at: null,
      },
    ],
    customers: [
      {
        id: "QBO-CUST-MPT",
        name: "Midwest Precision Tooling",
        credit_hold: false,
        tax_exempt: false,
        region: "US-MW",
      },
      {
        id: "QBO-CUST-HOLD-1",
        name: "Summit Commercial HVAC",
        credit_hold: true,
        tax_exempt: false,
        region: "US-SE",
      },
      {
        id: "QBO-CUST-TAX-1",
        name: "Atlas Municipal Supply",
        credit_hold: false,
        tax_exempt: true,
        region: "US-W",
      },
    ],
    ...systemRecords("field-services"),
  };
}

export function emptySnapshotExtras(): Omit<ConnectorSnapshot, "as_of" | "invoices" | "bills" | "opportunities" | "cases" | "accounts"> {
  return {
    payments: [],
    credit_memos: [],
    crm_users: [],
    contacts: [],
    vendors: [],
    customers: [],
    ...emptySystemRecords(),
  };
}

export function emptySnapshot(asOf: string): ConnectorSnapshot {
  return {
    as_of: asOf,
    invoices: [],
    bills: [],
    opportunities: [],
    cases: [],
    accounts: [],
    ...emptySnapshotExtras(),
  };
}

export function isDemoProfile(value: string | null | undefined): value is DemoProfileId {
  return (
    value === "field-services" ||
    value === "manufacturing" ||
    value === "restaurants" ||
    value === "professional-services" ||
    value === "it-ops"
  );
}

export function money(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}
