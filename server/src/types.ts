export type Role = "Owner" | "Controller" | "AR_Manager" | "Operator" | "Viewer";

export const ROLES: Role[] = ["Owner", "Controller", "AR_Manager", "Operator", "Viewer"];

export const APPROVER_ROLES: Role[] = ["Owner", "Controller", "AR_Manager"];

export type ApprovalStatus =
  | "DRAFT_STAGED"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "EXECUTED";

export type ConnectionProvider =
  | "quickbooks"
  | "salesforce"
  | "epicor"
  | "toast"
  | "paycom"
  | "adp"
  | "qbe"
  | "identity"
  | "email";

export interface Tenant {
  id: string;
  name: string;
  is_demo: number;
  demo_as_of: string | null;
  demo_profile: string | null;
  created_at: string;
}

export interface User {
  id: string;
  tenant_id: string;
  email: string;
  name: string;
  password_hash: string;
  role: Role;
  created_at: string;
}

export interface Session {
  id: string;
  tenant_id: string;
  user_id: string;
  expires_at: string;
  created_at: string;
}

export interface AuthUser {
  id: string;
  tenant_id: string;
  email: string;
  name: string;
  role: Role;
  tenant_name: string;
  is_demo: boolean;
  demo_as_of: string | null;
  demo_profile: string | null;
}

export type DemoProfileId =
  | "field-services"
  | "manufacturing"
  | "restaurants"
  | "professional-services"
  | "it-ops";

export interface Invoice {
  id: string;
  customer: string;
  amount: number;
  balance: number;
  due_date: string;
  txn_date: string;
  status: "open" | "paid";
}

export interface Bill {
  id: string;
  vendor: string;
  doc_number: string;
  amount: number;
  balance: number;
  due_date: string;
  txn_date: string;
  terms: string;
  discount_percent: number | null;
  discount_days: number | null;
  discount_expires: string | null;
  status: "open" | "paid";
}

export interface Opportunity {
  id: string;
  account: string;
  name: string;
  amount: number;
  stage: string;
  close_date: string;
  type: "renewal" | "new" | "expansion";
  discount_percent?: number | null;
  last_activity_date?: string | null;
  previous_stage?: string | null;
}

export interface CaseRecord {
  id: string;
  account: string;
  subject: string;
  priority: "P1" | "P2" | "P3";
  status: "open" | "closed";
}

export interface AccountRecord {
  id: string;
  name: string;
}

export interface Payment {
  id: string;
  customer: string;
  amount: number;
  unapplied: number;
  txn_date: string;
}

export interface CreditMemo {
  id: string;
  customer: string;
  amount: number;
  originating_invoice_id: string | null;
  txn_date: string;
}

export interface CrmUser {
  id: string;
  display_name: string;
  active: boolean;
  last_login: string | null;
  profile: string;
}

export interface ContactRecord {
  id: string;
  account: string;
  display_name: string;
  title: string;
  active: boolean;
}

export interface VendorRecord {
  id: string;
  name: string;
  bank_detail_changed_at: string | null;
}

export interface CustomerRecord {
  id: string;
  name: string;
  credit_hold: boolean;
  tax_exempt: boolean;
  region: string;
}

export interface EpicorWorkOrder {
  id: string;
  plant: string;
  line: string;
  sku: string;
  promised_ship: string;
  status: "open" | "closed";
}

export interface EpicorCostVariance {
  id: string;
  plant: string;
  sku: string;
  standard_cost: number;
  actual_cost: number;
}

export interface EpicorScrapEvent {
  id: string;
  line: string;
  scrap_qty: number;
  produced_qty: number;
  txn_date: string;
}

export interface EpicorShipment {
  id: string;
  customer: string;
  sku: string;
  qty: number;
  rebate_accrued: number;
  shipped_value: number;
  shipped_at: string;
}

export interface EpicorShopAccount {
  id: string;
  display_name: string;
  shared: boolean;
  last_login: string | null;
}

export interface EpicorFillRate {
  id: string;
  sku: string;
  warehouse: string;
  abc_class: "A" | "B" | "C";
  fill_rate: number;
}

export interface EpicorQuote {
  id: string;
  warehouse: string;
  lost_reason: string | null;
  amount: number;
}

export interface EpicorInventory {
  id: string;
  sku: string;
  warehouse: string;
  on_hand: number;
  days_idle: number;
  unit_cost: number;
}

export interface EpicorScannerAccount {
  id: string;
  display_name: string;
  warehouse: string;
  active: boolean;
  last_used: string | null;
}

export interface ToastLocation {
  id: string;
  name: string;
  food_cost_pct: number;
  target_food_cost_pct: number;
  sales: number;
}

export interface ToastDeliveryFee {
  id: string;
  location: string;
  platform: string;
  billed_fee: number;
  contracted_fee: number;
}

export interface ToastLaborDaypart {
  id: string;
  location: string;
  daypart: string;
  sales: number;
  labor_hours: number;
}

export interface ToastCateringOrder {
  id: string;
  location: string;
  customer: string;
  amount: number;
  event_date: string;
  status: "open" | "confirmed" | "lost";
  last_activity: string;
}

export interface ToastPosAdmin {
  id: string;
  display_name: string;
  location: string;
  privilege: string;
  last_login: string | null;
}

export interface PaycomLabor {
  id: string;
  location: string;
  daypart: string;
  hours: number;
  wage_cost: number;
}

export interface PaycomEmployee {
  id: string;
  display_name: string;
  location: string;
  status: "active" | "terminated";
}

export interface AdpIntegrationError {
  id: string;
  job_name: string;
  error_count: number;
  budget: number;
  window_start: string;
}

export interface AdpPayrollRun {
  id: string;
  period_end: string;
  status: "posted" | "exception";
  employee_count: number;
}

export interface QbeFreightBill {
  id: string;
  carrier: string;
  billed_accessorial: number;
  recovered: number;
  invoice_ref: string;
}

export interface IdentityUser {
  id: string;
  display_name: string;
  mailbox: string;
  groups: string[];
  admin: boolean;
  mfa_enabled: boolean;
  finance_role: boolean;
  last_login: string | null;
  active: boolean;
}

export interface IdentityGroup {
  id: string;
  name: string;
  member_ids: string[];
}

export interface EmailMailbox {
  id: string;
  address: string;
  shared: boolean;
  payment_rights: boolean;
  members: string[];
}

export interface EmailMessage {
  id: string;
  mailbox_id: string;
  subject: string;
  received_at: string;
  from_display: string;
}

export interface ConnectorSnapshot {
  as_of: string;
  invoices: Invoice[];
  bills: Bill[];
  opportunities: Opportunity[];
  cases: CaseRecord[];
  accounts: AccountRecord[];
  payments: Payment[];
  credit_memos: CreditMemo[];
  crm_users: CrmUser[];
  contacts: ContactRecord[];
  vendors: VendorRecord[];
  customers: CustomerRecord[];
  work_orders: EpicorWorkOrder[];
  cost_variances: EpicorCostVariance[];
  scrap_events: EpicorScrapEvent[];
  shipments: EpicorShipment[];
  shop_accounts: EpicorShopAccount[];
  fill_rates: EpicorFillRate[];
  quotes: EpicorQuote[];
  inventory: EpicorInventory[];
  scanner_accounts: EpicorScannerAccount[];
  toast_locations: ToastLocation[];
  delivery_fees: ToastDeliveryFee[];
  labor_dayparts: ToastLaborDaypart[];
  catering_orders: ToastCateringOrder[];
  pos_admins: ToastPosAdmin[];
  paycom_labor: PaycomLabor[];
  paycom_employees: PaycomEmployee[];
  adp_errors: AdpIntegrationError[];
  adp_payroll_runs: AdpPayrollRun[];
  qbe_freight: QbeFreightBill[];
  identity_users: IdentityUser[];
  identity_groups: IdentityGroup[];
  mailboxes: EmailMailbox[];
  email_messages: EmailMessage[];
}

export interface FindingDraft {
  workflow_key: string;
  title: string;
  severity: "high" | "medium" | "low";
  summary: string;
  amount: number | null;
  source_record_ids: string[];
  details: Record<string, unknown>;
}

export type ApprovalKind =
  | "invoice_draft"
  | "vendor_bill_hold"
  | "collection_draft"
  | "follow_up_draft"
  | "review_hold";

export interface ApprovalDraft {
  workflow_key: string;
  kind: ApprovalKind;
  title: string;
  amount: number;
  required_role: Role;
  source_record_ids: string[];
  payload: Record<string, unknown>;
}

export type ConnectorId =
  | "quickbooks"
  | "salesforce"
  | "epicor"
  | "toast"
  | "paycom"
  | "adp"
  | "qbe"
  | "identity"
  | "email";

export type CatalogStatus = "RUNNABLE" | "NEEDS_CONNECTOR";

export const DEMO_CONNECTOR_IDS: ConnectorId[] = [
  "quickbooks",
  "salesforce",
  "epicor",
  "toast",
  "paycom",
  "adp",
  "qbe",
  "identity",
  "email",
];

export const LIVE_CONNECTOR_IDS: ConnectorId[] = ["quickbooks", "salesforce"];
