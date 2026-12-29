import { config, qboConfigured, sfdcConfigured } from "../config.js";

export function qboAuthorizeUrl(state: string): string {
  const base = "https://appcenter.intuit.com/connect/oauth2";
  const params = new URLSearchParams({
    client_id: config.qbo.clientId,
    redirect_uri: config.qbo.redirectUri,
    response_type: "code",
    scope: "com.intuit.quickbooks.accounting",
    state,
  });
  return `${base}?${params.toString()}`;
}

export function sfdcAuthorizeUrl(state: string): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.sfdc.clientId,
    redirect_uri: config.sfdc.redirectUri,
    state,
  });
  return `https://login.salesforce.com/services/oauth2/authorize?${params.toString()}`;
}

export async function exchangeQboCode(code: string): Promise<{
  access_token: string;
  refresh_token: string;
  expires_in: number;
  realmId?: string;
}> {
  const basic = Buffer.from(`${config.qbo.clientId}:${config.qbo.clientSecret}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: config.qbo.redirectUri,
  });
  const res = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!res.ok) throw new Error(`QuickBooks token exchange failed (${res.status})`);
  return (await res.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };
}

export async function refreshQboToken(refreshToken: string): Promise<{
  access_token: string;
  refresh_token: string;
  expires_in: number;
}> {
  const basic = Buffer.from(`${config.qbo.clientId}:${config.qbo.clientSecret}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  const res = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!res.ok) throw new Error(`QuickBooks token refresh failed (${res.status})`);
  return (await res.json()) as { access_token: string; refresh_token: string; expires_in: number };
}

export async function exchangeSfdcCode(code: string): Promise<{
  access_token: string;
  refresh_token: string;
  instance_url: string;
  issued_at?: string;
}> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id: config.sfdc.clientId,
    client_secret: config.sfdc.clientSecret,
    redirect_uri: config.sfdc.redirectUri,
  });
  const res = await fetch("https://login.salesforce.com/services/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`Salesforce token exchange failed (${res.status})`);
  return (await res.json()) as {
    access_token: string;
    refresh_token: string;
    instance_url: string;
  };
}

export async function refreshSfdcToken(refreshToken: string): Promise<{
  access_token: string;
  instance_url: string;
}> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: config.sfdc.clientId,
    client_secret: config.sfdc.clientSecret,
  });
  const res = await fetch("https://login.salesforce.com/services/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`Salesforce token refresh failed (${res.status})`);
  return (await res.json()) as { access_token: string; instance_url: string };
}

export function qboApiBase(): string {
  return config.qbo.env === "production"
    ? "https://quickbooks.api.intuit.com"
    : "https://sandbox-quickbooks.api.intuit.com";
}

export async function fetchQboInvoicesAndBills(accessToken: string, realmId: string) {
  const headers = { Authorization: `Bearer ${accessToken}`, Accept: "application/json" };
  const q = async (query: string) => {
    const url = `${qboApiBase()}/v3/company/${realmId}/query?query=${encodeURIComponent(query)}`;
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`QuickBooks query failed (${res.status})`);
    return res.json();
  };
  const invoices = await q("select * from Invoice where Balance > '0' maxresults 1000");
  const bills = await q("select * from Bill where Balance > '0' maxresults 1000");
  return { invoices, bills };
}

export async function fetchSfdcOpportunitiesAndCases(accessToken: string, instanceUrl: string) {
  const headers = { Authorization: `Bearer ${accessToken}`, Accept: "application/json" };
  const q = async (soql: string) => {
    const url = `${instanceUrl}/services/data/v59.0/query?q=${encodeURIComponent(soql)}`;
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`Salesforce query failed (${res.status})`);
    return res.json();
  };
  const opportunities = await q(
    "SELECT Id, Name, Amount, StageName, CloseDate, Account.Name, Type FROM Opportunity LIMIT 500",
  );
  const cases = await q("SELECT Id, Subject, Priority, Status, Account.Name FROM Case WHERE IsClosed = false LIMIT 500");
  return { opportunities, cases };
}

export { qboConfigured, sfdcConfigured };
