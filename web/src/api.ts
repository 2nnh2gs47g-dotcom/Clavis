export type Role = "Owner" | "Controller" | "AR_Manager" | "Operator" | "Viewer";

export interface User {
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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { ...(init?.headers as Record<string, string> | undefined) };
  if (init?.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  const res = await fetch(path, {
    credentials: "include",
    ...init,
    headers,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  me: () => request<{ user: User }>("/api/auth/me"),
  signup: (body: { company: string; name: string; email: string; password: string }) =>
    request<{ user: User }>("/api/auth/signup", { method: "POST", body: JSON.stringify(body) }),
  signin: (body: { email: string; password: string }) =>
    request<{ user: User }>("/api/auth/signin", { method: "POST", body: JSON.stringify(body) }),
  signout: () => request("/api/auth/signout", { method: "POST" }),
  demoWorkspaces: () => request<{ workspaces: Array<{ id: string; name: string; industry: string; summary: string; systems: string[] }> }>("/api/demo/workspaces"),
  demo: (profile?: string) =>
    request<{ user: User }>("/api/demo/start", { method: "POST", body: JSON.stringify({ profile: profile || "field-services" }) }),
  resetDemo: () => request<{ ok: boolean; user: User }>("/api/demo/reset", { method: "POST" }),
  switchRole: (role: Role) =>
    request<{ user: User }>("/api/demo/switch-role", { method: "POST", body: JSON.stringify({ role }) }),
  dashboard: () => request<Record<string, number | string>>("/api/dashboard"),
  connections: () => request<any>("/api/connections"),
  attachDemoConnectors: () => request("/api/connections/demo", { method: "POST" }),
  workflows: () =>
    request<{
      heading: string;
      run_all_label: string;
      live: Array<{ key: string; name: string; systems: string; mode: string; status: string; status_label: string }>;
      items: Array<{ key: string; name: string; systems: string; mode: string; status: string; status_label: string }>;
    }>("/api/workflows"),
  run: (key: string) => request<any>(`/api/workflows/${key}/run`, { method: "POST" }),
  runAll: () => request<any>("/api/workflows/run-all", { method: "POST" }),
  findings: () => request<{ findings: any[] }>("/api/findings"),
  library: (params: URLSearchParams) => request<any>(`/api/library?${params.toString()}`),
  approvals: () => request<{ items: any[] }>("/api/approvals"),
  approve: (id: string, note: string) =>
    request(`/api/approvals/${id}/approve`, { method: "POST", body: JSON.stringify({ note }) }),
  reject: (id: string, note: string) =>
    request(`/api/approvals/${id}/reject`, { method: "POST", body: JSON.stringify({ note }) }),
  execute: (id: string) => request(`/api/approvals/${id}/execute`, { method: "POST" }),
  audit: (action?: string) => request<{ events: any[] }>(`/api/audit${action ? `?action=${encodeURIComponent(action)}` : ""}`),
  briefSettings: () => request<any>("/api/briefs/settings"),
  saveBriefSettings: (body: Record<string, unknown>) =>
    request<any>("/api/briefs/settings", { method: "POST", body: JSON.stringify(body) }),
  briefs: () => request<{ briefs: any[]; deliveries: any[] }>("/api/briefs"),
  sendTestBrief: () => request<any>("/api/briefs/test", { method: "POST" }),
  billing: () => request<any>("/api/billing"),
  checkout: (plan_id: string) =>
    request<{ url: string | null }>("/api/billing/checkout", { method: "POST", body: JSON.stringify({ plan_id }) }),
  portal: () => request<{ url: string }>("/api/billing/portal", { method: "POST" }),
};

export function money(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export function roleLabel(role: Role): string {
  return role === "AR_Manager" ? "AR Manager" : role;
}
