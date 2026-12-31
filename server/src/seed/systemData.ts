import type {
  AdpIntegrationError,
  AdpPayrollRun,
  ConnectorSnapshot,
  DemoProfileId,
  EmailMailbox,
  EmailMessage,
  EpicorCostVariance,
  EpicorFillRate,
  EpicorInventory,
  EpicorQuote,
  EpicorScannerAccount,
  EpicorScrapEvent,
  EpicorShipment,
  EpicorShopAccount,
  EpicorWorkOrder,
  IdentityGroup,
  IdentityUser,
  PaycomEmployee,
  PaycomLabor,
  QbeFreightBill,
  ToastCateringOrder,
  ToastDeliveryFee,
  ToastLaborDaypart,
  ToastLocation,
  ToastPosAdmin,
} from "../types.js";

export type SystemRecords = Pick<
  ConnectorSnapshot,
  | "work_orders"
  | "cost_variances"
  | "scrap_events"
  | "shipments"
  | "shop_accounts"
  | "fill_rates"
  | "quotes"
  | "inventory"
  | "scanner_accounts"
  | "toast_locations"
  | "delivery_fees"
  | "labor_dayparts"
  | "catering_orders"
  | "pos_admins"
  | "paycom_labor"
  | "paycom_employees"
  | "adp_errors"
  | "adp_payroll_runs"
  | "qbe_freight"
  | "identity_users"
  | "identity_groups"
  | "mailboxes"
  | "email_messages"
>;

export function emptySystemRecords(): SystemRecords {
  return {
    work_orders: [],
    cost_variances: [],
    scrap_events: [],
    shipments: [],
    shop_accounts: [],
    fill_rates: [],
    quotes: [],
    inventory: [],
    scanner_accounts: [],
    toast_locations: [],
    delivery_fees: [],
    labor_dayparts: [],
    catering_orders: [],
    pos_admins: [],
    paycom_labor: [],
    paycom_employees: [],
    adp_errors: [],
    adp_payroll_runs: [],
    qbe_freight: [],
    identity_users: [],
    identity_groups: [],
    mailboxes: [],
    email_messages: [],
  };
}

function prefix(profile: DemoProfileId): string {
  return profile.replace(/-/g, "").slice(0, 6).toUpperCase();
}

export function systemRecords(profile: DemoProfileId): SystemRecords {
  const p = prefix(profile);
  const plantA = profile === "manufacturing" ? "Harborline Plant A" : "Northline Plant A";
  const plantB = profile === "manufacturing" ? "Harborline Plant B" : "Northline Plant B";
  const locA = profile === "restaurants" ? "Copper Kettle Midtown" : "Harbor Grill Midtown";
  const locB = profile === "restaurants" ? "Copper Kettle Riverside" : "Harbor Grill Riverside";

  const work_orders: EpicorWorkOrder[] = [
    { id: `EP-WO-${p}-104`, plant: plantA, line: "Line 2", sku: "HX-440", promised_ship: "2026-12-12", status: "open" },
    { id: `EP-WO-${p}-118`, plant: plantB, line: "Line 1", sku: "HX-118", promised_ship: "2026-12-28", status: "open" },
    { id: `EP-WO-${p}-090`, plant: plantA, line: "Line 3", sku: "HX-090", promised_ship: "2026-12-20", status: "closed" },
  ];
  const cost_variances: EpicorCostVariance[] = [
    { id: `EP-CV-${p}-A`, plant: plantA, sku: "HX-440", standard_cost: 42, actual_cost: 51 },
    { id: `EP-CV-${p}-B`, plant: plantB, sku: "HX-118", standard_cost: 18, actual_cost: 18.4 },
  ];
  const scrap_events: EpicorScrapEvent[] = [
    { id: `EP-SCR-${p}-2`, line: "Line 2", scrap_qty: 48, produced_qty: 400, txn_date: "2026-12-21" },
    { id: `EP-SCR-${p}-1`, line: "Line 1", scrap_qty: 6, produced_qty: 380, txn_date: "2026-12-21" },
  ];
  const shipments: EpicorShipment[] = [
    {
      id: `EP-SH-${p}-77`,
      customer: "OEM Partner West",
      sku: "HX-440",
      qty: 120,
      rebate_accrued: 2400,
      shipped_value: 18000,
      shipped_at: "2026-12-18",
    },
    {
      id: `EP-SH-${p}-81`,
      customer: "OEM Partner East",
      sku: "HX-118",
      qty: 40,
      rebate_accrued: 400,
      shipped_value: 6200,
      shipped_at: "2026-12-22",
    },
  ];
  const shop_accounts: EpicorShopAccount[] = [
    { id: `EP-ACC-${p}-SHARE`, display_name: "Line 2 shared login", shared: true, last_login: "2026-12-23" },
    { id: `EP-ACC-${p}-OP1`, display_name: "Plant operator", shared: false, last_login: "2026-12-22" },
  ];
  const fill_rates: EpicorFillRate[] = [
    { id: `EP-FR-${p}-A1`, sku: "A-100", warehouse: "Central DC", abc_class: "A", fill_rate: 0.86 },
    { id: `EP-FR-${p}-B2`, sku: "B-220", warehouse: "Central DC", abc_class: "B", fill_rate: 0.97 },
  ];
  const quotes: EpicorQuote[] = [
    { id: `EP-QT-${p}-19`, warehouse: "Central DC", lost_reason: "Lead time", amount: 18400 },
    { id: `EP-QT-${p}-22`, warehouse: "West DC", lost_reason: null, amount: 9200 },
  ];
  const inventory: EpicorInventory[] = [
    { id: `EP-INV-${p}-SLOW`, sku: "C-908", warehouse: "Central DC", on_hand: 640, days_idle: 146, unit_cost: 22 },
    { id: `EP-INV-${p}-FAST`, sku: "A-100", warehouse: "Central DC", on_hand: 80, days_idle: 9, unit_cost: 41 },
  ];
  const scanner_accounts: EpicorScannerAccount[] = [
    { id: `EP-SCN-${p}-OLD`, display_name: "Night scanner 4", warehouse: "Central DC", active: true, last_used: "2026-10-11" },
    { id: `EP-SCN-${p}-OK`, display_name: "Day scanner 1", warehouse: "Central DC", active: true, last_used: "2026-12-23" },
  ];
  const toast_locations: ToastLocation[] = [
    { id: `TS-LOC-${p}-A`, name: locA, food_cost_pct: 34.8, target_food_cost_pct: 29, sales: 48200 },
    { id: `TS-LOC-${p}-B`, name: locB, food_cost_pct: 28.4, target_food_cost_pct: 29, sales: 39100 },
  ];
  const delivery_fees: ToastDeliveryFee[] = [
    { id: `TS-FEE-${p}-DD`, location: locA, platform: "Dashlane Delivery", billed_fee: 1860, contracted_fee: 1420 },
    { id: `TS-FEE-${p}-UE`, location: locB, platform: "Urban Cart", billed_fee: 980, contracted_fee: 980 },
  ];
  const labor_dayparts: ToastLaborDaypart[] = [
    { id: `TS-LAB-${p}-DIN`, location: locA, daypart: "Dinner", sales: 12400, labor_hours: 86 },
    { id: `TS-LAB-${p}-LUN`, location: locA, daypart: "Lunch", sales: 9100, labor_hours: 32 },
  ];
  const catering_orders: ToastCateringOrder[] = [
    {
      id: `TS-CAT-${p}-12`,
      location: locA,
      customer: "Northbridge Credit Union",
      amount: 2400,
      event_date: "2027-01-08",
      status: "open",
      last_activity: "2026-11-28",
    },
    {
      id: `TS-CAT-${p}-15`,
      location: locB,
      customer: "Lakeshore Packaging",
      amount: 860,
      event_date: "2026-12-30",
      status: "confirmed",
      last_activity: "2026-12-22",
    },
  ];
  const pos_admins: ToastPosAdmin[] = [
    { id: `TS-ADM-${p}-1`, display_name: "Shift lead admin", location: locA, privilege: "POS Admin", last_login: "2026-12-20" },
    { id: `TS-ADM-${p}-2`, display_name: "Floor cashier", location: locB, privilege: "Cashier", last_login: "2026-12-23" },
  ];
  const paycom_labor: PaycomLabor[] = [
    { id: `PC-LAB-${p}-DIN`, location: locA, daypart: "Dinner", hours: 86, wage_cost: 2140 },
    { id: `PC-LAB-${p}-LUN`, location: locA, daypart: "Lunch", hours: 32, wage_cost: 780 },
  ];
  const paycom_employees: PaycomEmployee[] = [
    { id: `PC-EMP-${p}-1`, display_name: "Dinner lead", location: locA, status: "active" },
    { id: `PC-EMP-${p}-2`, display_name: "Former prep cook", location: locB, status: "terminated" },
  ];
  const adp_errors: AdpIntegrationError[] = [
    { id: `ADP-ERR-${p}-SYNC`, job_name: "Payroll journal sync", error_count: 18, budget: 8, window_start: "2026-12-17" },
    { id: `ADP-ERR-${p}-OK`, job_name: "Timeclock import", error_count: 1, budget: 8, window_start: "2026-12-17" },
  ];
  const adp_payroll_runs: AdpPayrollRun[] = [
    { id: `ADP-RUN-${p}-1220`, period_end: "2026-12-20", status: "exception", employee_count: 84 },
    { id: `ADP-RUN-${p}-1206`, period_end: "2026-12-06", status: "posted", employee_count: 82 },
  ];
  const qbe_freight: QbeFreightBill[] = [
    { id: `QBE-FRT-${p}-19`, carrier: "Keystone Freight & Drayage", billed_accessorial: 860, recovered: 210, invoice_ref: "KFD-4419" },
    { id: `QBE-FRT-${p}-22`, carrier: "Redcedar Cartage", billed_accessorial: 140, recovered: 140, invoice_ref: "RDC-2201" },
  ];
  const identity_users: IdentityUser[] = [
    {
      id: `ID-USR-${p}-ADM`,
      display_name: "Dormant directory admin",
      mailbox: "admin.dormant@workspace.example",
      groups: ["Directory Admins"],
      admin: true,
      mfa_enabled: true,
      finance_role: false,
      last_login: "2026-09-02",
      active: true,
    },
    {
      id: `ID-USR-${p}-FIN`,
      display_name: "Finance analyst",
      mailbox: "finance.analyst@workspace.example",
      groups: ["Finance"],
      admin: false,
      mfa_enabled: false,
      finance_role: true,
      last_login: "2026-12-22",
      active: true,
    },
    {
      id: `ID-USR-${p}-OK`,
      display_name: "Workspace operator",
      mailbox: "operator@workspace.example",
      groups: ["Operators"],
      admin: false,
      mfa_enabled: true,
      finance_role: false,
      last_login: "2026-12-23",
      active: true,
    },
  ];
  const identity_groups: IdentityGroup[] = [
    { id: `ID-GRP-${p}-ADM`, name: "Directory Admins", member_ids: [`ID-USR-${p}-ADM`] },
    { id: `ID-GRP-${p}-FIN`, name: "Finance", member_ids: [`ID-USR-${p}-FIN`] },
  ];
  const mailboxes: EmailMailbox[] = [
    {
      id: `EM-MBX-${p}-AP`,
      address: "ap-payments@workspace.example",
      shared: true,
      payment_rights: true,
      members: ["Finance analyst", "AP clerk"],
    },
    {
      id: `EM-MBX-${p}-OPS`,
      address: "ops@workspace.example",
      shared: false,
      payment_rights: false,
      members: ["Workspace operator"],
    },
  ];
  const email_messages: EmailMessage[] = [
    {
      id: `EM-MSG-${p}-1`,
      mailbox_id: `EM-MBX-${p}-AP`,
      subject: "Vendor remittance change request",
      received_at: "2026-12-21",
      from_display: "Apex Industrial Hosting",
    },
    {
      id: `EM-MSG-${p}-2`,
      mailbox_id: `EM-MBX-${p}-OPS`,
      subject: "Weekly operations digest",
      received_at: "2026-12-22",
      from_display: "Workspace operator",
    },
  ];

  return {
    work_orders,
    cost_variances,
    scrap_events,
    shipments,
    shop_accounts,
    fill_rates,
    quotes,
    inventory,
    scanner_accounts,
    toast_locations,
    delivery_fees,
    labor_dayparts,
    catering_orders,
    pos_admins,
    paycom_labor,
    paycom_employees,
    adp_errors,
    adp_payroll_runs,
    qbe_freight,
    identity_users,
    identity_groups,
    mailboxes,
    email_messages,
  };
}
