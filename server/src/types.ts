export type Role = "Owner" | "Controller" | "AR_Manager" | "Operator" | "Viewer";

export const ROLES: Role[] = ["Owner", "Controller", "AR_Manager", "Operator", "Viewer"];

export const APPROVER_ROLES: Role[] = ["Owner", "Controller", "AR_Manager"];

export type ApprovalStatus =
  | "DRAFT_STAGED"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "EXECUTED";

export type ConnectionProvider = "quickbooks" | "salesforce" | "epicor" | "toast" | "paycom" | "adp" | "qbe";

export interface Tenant {
  id: string;
  name: string;
  is_demo: number;
  demo_as_of: string | null;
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
}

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
