import type { ConnectorSnapshot, DemoProfileId } from "../types.js";
import { DEMO_AS_OF, demoSnapshot } from "./demoData.js";
import { systemRecords } from "./systemData.js";

export interface DemoWorkspaceTemplate {
  id: DemoProfileId;
  name: string;
  industry: string;
  summary: string;
  systems: string[];
}

export const DEMO_WORKSPACES: DemoWorkspaceTemplate[] = [
  {
    id: "field-services",
    name: "Northline Field Services",
    industry: "Field Services",
    summary: "Existing Northline demo with QuickBooks Online, Salesforce, and the full demo adapter set.",
    systems: ["QuickBooks Online", "Salesforce", "Identity directory", "Email"],
  },
  {
    id: "manufacturing",
    name: "Harborline Precision Works",
    industry: "Manufacturing",
    summary: "Plant operations on Epicor Kinetic, freight on QuickBooks Enterprise, and OEM pipeline in Salesforce.",
    systems: ["Epicor Kinetic", "QuickBooks Enterprise", "Salesforce"],
  },
  {
    id: "restaurants",
    name: "Copper Kettle Restaurant Group",
    industry: "Multi-Unit Restaurants",
    summary: "Location sales and labor from Toast and Paycom, with restaurant books in QuickBooks Online.",
    systems: ["Toast", "QuickBooks Online", "Paycom"],
  },
  {
    id: "professional-services",
    name: "Brightwell Advisory Partners",
    industry: "Professional Services",
    summary: "Engagement pipeline in Salesforce, client billing in QuickBooks Online, and payroll exceptions in ADP.",
    systems: ["QuickBooks Online", "Salesforce", "ADP"],
  },
  {
    id: "it-ops",
    name: "Cedar & Pine Holdings",
    industry: "Multi-Entity / IT Ops",
    summary: "Multi-entity finance plus identity directory and a synthetic mailbox for access and payment-rights reviews.",
    systems: ["Identity directory", "Email", "QuickBooks Online", "Salesforce"],
  },
];

export function workspaceById(id: string): DemoWorkspaceTemplate | undefined {
  return DEMO_WORKSPACES.find((item) => item.id === id);
}

function manufacturingBooks(asOf: string): ConnectorSnapshot {
  return {
    as_of: asOf,
    accounts: [
      { id: "SFDC-ACC-HL-OEM", name: "OEM Partner West" },
      { id: "SFDC-ACC-HL-EAST", name: "OEM Partner East" },
      { id: "SFDC-ACC-HL-DIST", name: "Central DC Wholesale" },
    ],
    opportunities: [
      {
        id: "SFDC-OPP-HL-OEM-180",
        account: "OEM Partner West",
        name: "OEM Partner West annual supply",
        amount: 180000,
        stage: "Negotiation",
        close_date: "2027-01-09",
        type: "renewal",
        discount_percent: 14,
        last_activity_date: "2026-12-18",
        previous_stage: "Qualification",
      },
      {
        id: "SFDC-OPP-HL-EAST-90",
        account: "OEM Partner East",
        name: "OEM Partner East expansion",
        amount: 90000,
        stage: "Closed Won",
        close_date: "2026-12-11",
        type: "expansion",
      },
      {
        id: "SFDC-OPP-HL-DIST-40",
        account: "Central DC Wholesale",
        name: "Central DC Wholesale proposal",
        amount: 40000,
        stage: "Proposal",
        close_date: "2027-02-02",
        type: "new",
        last_activity_date: "2026-11-18",
        previous_stage: "Discovery",
      },
    ],
    cases: [
      {
        id: "SFDC-CASE-HL-P1",
        account: "OEM Partner West",
        subject: "P1 shipment hold on HX-440",
        priority: "P1",
        status: "open",
      },
    ],
    invoices: [
      {
        id: "QBO-INV-HL-OEM-19",
        customer: "OEM Partner West",
        amount: 22000,
        balance: 22000,
        due_date: "2026-11-18",
        txn_date: "2026-10-19",
        status: "open",
      },
    ],
    bills: [
      {
        id: "QBE-BILL-HL-FRT",
        vendor: "Keystone Freight & Drayage",
        doc_number: "KFD-4419",
        amount: 860,
        balance: 860,
        due_date: "2026-12-29",
        txn_date: "2026-12-15",
        terms: "Net 15",
        discount_percent: null,
        discount_days: null,
        discount_expires: null,
        status: "open",
      },
    ],
    payments: [
      { id: "QBO-PMT-HL-UNAPP", customer: "Central DC Wholesale", amount: 3100, unapplied: 3100, txn_date: "2026-12-01" },
    ],
    credit_memos: [
      { id: "QBO-CM-HL-ORPHAN", customer: "OEM Partner East", amount: 420, originating_invoice_id: null, txn_date: "2026-12-09" },
    ],
    crm_users: [
      { id: "SFDC-USER-HL-OFF", display_name: "Former plant seller", active: false, last_login: "2026-09-14", profile: "Sales User" },
    ],
    contacts: [
      { id: "SFDC-CON-HL-OEM", account: "OEM Partner West", display_name: "Plant champion", title: "Materials Manager", active: false },
    ],
    vendors: [{ id: "QBO-VEND-HL-KFD", name: "Keystone Freight & Drayage", bank_detail_changed_at: "2026-12-20" }],
    customers: [{ id: "QBO-CUST-HL-OEM", name: "OEM Partner West", credit_hold: false, tax_exempt: false, region: "US-MW" }],
    ...systemRecords("manufacturing"),
  };
}

function restaurantBooks(asOf: string): ConnectorSnapshot {
  return {
    as_of: asOf,
    accounts: [
      { id: "SFDC-ACC-CK-NB", name: "Northbridge Credit Union" },
      { id: "SFDC-ACC-CK-LS", name: "Lakeshore Packaging" },
    ],
    opportunities: [
      {
        id: "SFDC-OPP-CK-NB-12",
        account: "Northbridge Credit Union",
        name: "Northbridge Credit Union catering renewal",
        amount: 24000,
        stage: "Proposal",
        close_date: "2027-01-16",
        type: "renewal",
        last_activity_date: "2026-11-22",
      },
    ],
    cases: [
      { id: "SFDC-CASE-CK-P2", account: "Lakeshore Packaging", subject: "Catering invoice copy request", priority: "P2", status: "open" },
    ],
    invoices: [
      {
        id: "QBO-INV-CK-NB-08",
        customer: "Northbridge Credit Union",
        amount: 6400,
        balance: 6400,
        due_date: "2026-12-02",
        txn_date: "2026-11-02",
        status: "open",
      },
      {
        id: "QBO-INV-CK-LS-11",
        customer: "Lakeshore Packaging",
        amount: 1800,
        balance: 1800,
        due_date: "2026-12-20",
        txn_date: "2026-11-20",
        status: "open",
      },
    ],
    bills: [
      {
        id: "QBO-BILL-CK-FOOD-A",
        vendor: "Riverside Produce Co",
        doc_number: "RPC-118",
        amount: 4200,
        balance: 4200,
        due_date: "2026-12-27",
        txn_date: "2026-12-12",
        terms: "2/10 Net 30",
        discount_percent: 2,
        discount_days: 10,
        discount_expires: "2026-12-22",
        status: "open",
      },
      {
        id: "QBO-BILL-CK-FOOD-B",
        vendor: "Riverside Produce Co",
        doc_number: "RPC-118",
        amount: 4200,
        balance: 4200,
        due_date: "2026-12-27",
        txn_date: "2026-12-13",
        terms: "2/10 Net 30",
        discount_percent: 2,
        discount_days: 10,
        discount_expires: "2026-12-22",
        status: "open",
      },
    ],
    payments: [{ id: "QBO-PMT-CK-UNAPP", customer: "Lakeshore Packaging", amount: 500, unapplied: 500, txn_date: "2026-12-04" }],
    credit_memos: [
      { id: "QBO-CM-CK-ORPHAN", customer: "Northbridge Credit Union", amount: 180, originating_invoice_id: null, txn_date: "2026-12-10" },
    ],
    crm_users: [
      { id: "SFDC-USER-CK-OFF", display_name: "Former catering manager", active: false, last_login: "2026-08-30", profile: "Sales User" },
    ],
    contacts: [
      { id: "SFDC-CON-CK-NB", account: "Northbridge Credit Union", display_name: "Catering champion", title: "Office Manager", active: false },
    ],
    vendors: [{ id: "QBO-VEND-CK-RPC", name: "Riverside Produce Co", bank_detail_changed_at: "2026-12-19" }],
    customers: [{ id: "QBO-CUST-CK-NB", name: "Northbridge Credit Union", credit_hold: false, tax_exempt: true, region: "US-NE" }],
    ...systemRecords("restaurants"),
  };
}

function professionalBooks(asOf: string): ConnectorSnapshot {
  return {
    as_of: asOf,
    accounts: [
      { id: "SFDC-ACC-BW-HL", name: "Harborline Precision Works" },
      { id: "SFDC-ACC-BW-CK", name: "Copper Kettle Restaurant Group" },
    ],
    opportunities: [
      {
        id: "SFDC-OPP-BW-HL-75",
        account: "Harborline Precision Works",
        name: "Harborline Precision Works advisory renewal",
        amount: 75000,
        stage: "Negotiation",
        close_date: "2027-01-06",
        type: "renewal",
        discount_percent: 6,
        previous_stage: "Qualification",
      },
      {
        id: "SFDC-OPP-BW-CK-48",
        account: "Copper Kettle Restaurant Group",
        name: "Copper Kettle Restaurant Group close support",
        amount: 48000,
        stage: "Closed Won",
        close_date: "2026-12-08",
        type: "new",
      },
    ],
    cases: [
      { id: "SFDC-CASE-BW-P1", account: "Harborline Precision Works", subject: "P1 workpaper access delay", priority: "P1", status: "open" },
    ],
    invoices: [
      {
        id: "QBO-INV-BW-HL-04",
        customer: "Harborline Precision Works",
        amount: 12500,
        balance: 12500,
        due_date: "2026-11-22",
        txn_date: "2026-10-23",
        status: "open",
      },
    ],
    bills: [
      {
        id: "QBO-BILL-BW-ADP",
        vendor: "Payroll clearing vendor",
        doc_number: "ADP-EX-12",
        amount: 2100,
        balance: 2100,
        due_date: "2026-12-26",
        txn_date: "2026-12-12",
        terms: "Net 15",
        discount_percent: null,
        discount_days: null,
        discount_expires: null,
        status: "open",
      },
    ],
    payments: [{ id: "QBO-PMT-BW-UNAPP", customer: "Harborline Precision Works", amount: 2500, unapplied: 2500, txn_date: "2026-11-29" }],
    credit_memos: [
      { id: "QBO-CM-BW-ORPHAN", customer: "Copper Kettle Restaurant Group", amount: 300, originating_invoice_id: null, txn_date: "2026-12-07" },
    ],
    crm_users: [
      { id: "SFDC-USER-BW-OFF", display_name: "Former engagement lead", active: false, last_login: "2026-09-19", profile: "Sales User" },
    ],
    contacts: [
      { id: "SFDC-CON-BW-HL", account: "Harborline Precision Works", display_name: "Engagement champion", title: "Controller", active: false },
    ],
    vendors: [{ id: "QBO-VEND-BW-PAY", name: "Payroll clearing vendor", bank_detail_changed_at: "2026-12-18" }],
    customers: [{ id: "QBO-CUST-BW-HL", name: "Harborline Precision Works", credit_hold: false, tax_exempt: false, region: "US-MW" }],
    ...systemRecords("professional-services"),
  };
}

function itOpsBooks(asOf: string): ConnectorSnapshot {
  return {
    as_of: asOf,
    accounts: [
      { id: "SFDC-ACC-CP-HOLD", name: "Cedar Holdings" },
      { id: "SFDC-ACC-CP-PINE", name: "Pine Operating Co" },
    ],
    opportunities: [
      {
        id: "SFDC-OPP-CP-HOLD-60",
        account: "Cedar Holdings",
        name: "Cedar Holdings shared-services renewal",
        amount: 60000,
        stage: "Proposal",
        close_date: "2027-01-20",
        type: "renewal",
        last_activity_date: "2026-11-15",
      },
      {
        id: "SFDC-OPP-CP-PINE-33",
        account: "Pine Operating Co",
        name: "Pine Operating Co identity rollout",
        amount: 33000,
        stage: "Closed Won",
        close_date: "2026-12-14",
        type: "expansion",
      },
    ],
    cases: [
      { id: "SFDC-CASE-CP-P1", account: "Cedar Holdings", subject: "P1 mailbox permission incident", priority: "P1", status: "open" },
    ],
    invoices: [
      {
        id: "QBO-INV-CP-HOLD-02",
        customer: "Cedar Holdings",
        amount: 9800,
        balance: 9800,
        due_date: "2026-11-30",
        txn_date: "2026-10-31",
        status: "open",
      },
      {
        id: "QBO-INV-CP-PINE-03",
        customer: "Pine Operating Co",
        amount: 4100,
        balance: 4100,
        due_date: "2026-12-08",
        txn_date: "2026-11-08",
        status: "open",
      },
    ],
    bills: [
      {
        id: "QBO-BILL-CP-IDP",
        vendor: "Directory hosting vendor",
        doc_number: "IDP-330",
        amount: 1750,
        balance: 1750,
        due_date: "2026-12-28",
        txn_date: "2026-11-28",
        terms: "Net 30",
        discount_percent: null,
        discount_days: null,
        discount_expires: null,
        status: "open",
      },
    ],
    payments: [{ id: "QBO-PMT-CP-UNAPP", customer: "Pine Operating Co", amount: 900, unapplied: 900, txn_date: "2026-12-03" }],
    credit_memos: [
      { id: "QBO-CM-CP-ORPHAN", customer: "Cedar Holdings", amount: 220, originating_invoice_id: null, txn_date: "2026-12-06" },
    ],
    crm_users: [
      { id: "SFDC-USER-CP-OFF", display_name: "Former IT coordinator", active: false, last_login: "2026-10-01", profile: "Standard User" },
    ],
    contacts: [
      { id: "SFDC-CON-CP-HOLD", account: "Cedar Holdings", display_name: "IT champion", title: "IT Manager", active: false },
    ],
    vendors: [{ id: "QBO-VEND-CP-IDP", name: "Directory hosting vendor", bank_detail_changed_at: "2026-12-17" }],
    customers: [
      { id: "QBO-CUST-CP-HOLD", name: "Cedar Holdings", credit_hold: false, tax_exempt: false, region: "US-MW" },
      { id: "QBO-CUST-CP-PINE", name: "Pine Operating Co", credit_hold: true, tax_exempt: false, region: "US-SE" },
    ],
    ...systemRecords("it-ops"),
  };
}

export function profileSnapshot(profile: DemoProfileId, asOf = DEMO_AS_OF): ConnectorSnapshot {
  if (profile === "manufacturing") return manufacturingBooks(asOf);
  if (profile === "restaurants") return restaurantBooks(asOf);
  if (profile === "professional-services") return professionalBooks(asOf);
  if (profile === "it-ops") return itOpsBooks(asOf);
  return demoSnapshot(asOf);
}
