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

export interface ConnectorSnapshot {
  as_of: string;
  invoices: Invoice[];
  bills: Bill[];
  opportunities: Opportunity[];
  cases: CaseRecord[];
  accounts: AccountRecord[];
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

export interface ApprovalDraft {
  workflow_key: string;
  kind: "invoice_draft" | "vendor_bill_hold";
  title: string;
  amount: number;
  required_role: Role;
  source_record_ids: string[];
  payload: Record<string, unknown>;
}
