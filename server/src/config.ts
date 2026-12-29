import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const isProd = process.env.NODE_ENV === "production";

function requiredInProd(name: string, fallback: string): string {
  const value = process.env[name];
  if (value && value.length > 0) return value;
  if (isProd) {
    throw new Error(`${name} must be set in production`);
  }
  return fallback;
}

function encryptionKey(): Buffer {
  const raw = process.env.CLAVIS_ENCRYPTION_KEY;
  if (raw && raw.length > 0) {
    const buf = Buffer.from(raw, "base64");
    if (buf.length === 32) return buf;
    return crypto.createHash("sha256").update(raw).digest();
  }
  if (isProd) {
    throw new Error("CLAVIS_ENCRYPTION_KEY must be set in production");
  }
  return crypto.createHash("sha256").update("clavis-dev-ephemeral-key").digest();
}

export const config = {
  isProd,
  cookieSecure: process.env.COOKIE_SECURE === "1" || process.env.RENDER === "true",
  port: Number(process.env.PORT || 10000),
  host: "0.0.0.0",
  databaseUrl: process.env.DATABASE_URL || "",
  dataDir: process.env.DATA_DIR || path.resolve(process.cwd(), "data"),
  sessionSecret: requiredInProd("SESSION_SECRET", "clavis-dev-session-secret-not-for-prod"),
  encryptionKey: encryptionKey(),
  cookieName: "clavis_session",
  sessionDays: 14,
  demoAsOf: "2026-12-24",
  qbo: {
    clientId: process.env.QBO_CLIENT_ID || "",
    clientSecret: process.env.QBO_CLIENT_SECRET || "",
    redirectUri: process.env.QBO_REDIRECT_URI || "",
    env: process.env.QBO_ENV === "production" ? "production" : "sandbox",
  },
  sfdc: {
    clientId: process.env.SFDC_CLIENT_ID || "",
    clientSecret: process.env.SFDC_CLIENT_SECRET || "",
    redirectUri: process.env.SFDC_REDIRECT_URI || "",
  },
};

export function sqlitePath(): string {
  fs.mkdirSync(config.dataDir, { recursive: true });
  return path.join(config.dataDir, "clavis.db");
}

export function qboConfigured(): boolean {
  return Boolean(config.qbo.clientId && config.qbo.clientSecret && config.qbo.redirectUri);
}

export function sfdcConfigured(): boolean {
  return Boolean(config.sfdc.clientId && config.sfdc.clientSecret && config.sfdc.redirectUri);
}
