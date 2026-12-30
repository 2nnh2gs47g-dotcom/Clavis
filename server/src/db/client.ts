import Database from "better-sqlite3";
import pg from "pg";
import { config, sqlitePath } from "../config.js";
import { AUDIT_APPEND_ONLY_PG, AUDIT_APPEND_ONLY_SQLITE, PHASE2_SQL, SCHEMA_SQL } from "./schema.js";
import { nowIso } from "../crypto.js";

export type SqlValue = string | number | null;

export interface DbClient {
  dialect: "sqlite" | "postgres";
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<void>;
  get<T>(sql: string, params?: SqlValue[]): Promise<T | undefined>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  close(): Promise<void>;
}

function toPg(sql: string): string {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

class SqliteClient implements DbClient {
  dialect = "sqlite" as const;
  constructor(private db: Database.Database) {}
  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
  }
  async run(sql: string, params: SqlValue[] = []): Promise<void> {
    this.db.prepare(sql).run(...params);
  }
  async get<T>(sql: string, params: SqlValue[] = []): Promise<T | undefined> {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }
  async all<T>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[];
  }
  async close(): Promise<void> {
    this.db.close();
  }
}

class PostgresClient implements DbClient {
  dialect = "postgres" as const;
  constructor(private pool: pg.Pool) {}
  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }
  async run(sql: string, params: SqlValue[] = []): Promise<void> {
    await this.pool.query(toPg(sql), params);
  }
  async get<T>(sql: string, params: SqlValue[] = []): Promise<T | undefined> {
    const res = await this.pool.query(toPg(sql), params);
    return res.rows[0] as T | undefined;
  }
  async all<T>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    const res = await this.pool.query(toPg(sql), params);
    return res.rows as T[];
  }
  async close(): Promise<void> {
    await this.pool.end();
  }
}

let client: DbClient | null = null;

export async function initDb(options?: { sqliteFile?: string; databaseUrl?: string }): Promise<DbClient> {
  if (client) return client;
  const url = options?.databaseUrl ?? config.databaseUrl;
  if (url) {
    const needsSsl = /render\.com|sslmode=require/i.test(url);
    const pool = new pg.Pool({
      connectionString: url,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    });
    client = new PostgresClient(pool);
    await client.exec(SCHEMA_SQL);
    await client.exec(PHASE2_SQL);
    await client.exec(AUDIT_APPEND_ONLY_PG);
  } else {
    const file = options?.sqliteFile ?? sqlitePath();
    const db = new Database(file);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    client = new SqliteClient(db);
    await client.exec(SCHEMA_SQL);
    await client.exec(PHASE2_SQL);
    await client.exec(AUDIT_APPEND_ONLY_SQLITE);
  }
  await recordMigration(client, "phase1_schema");
  await recordMigration(client, "phase2_briefs_billing");
  return client;
}

async function recordMigration(db: DbClient, id: string): Promise<void> {
  const existing = await db.get<{ id: string }>(`SELECT id FROM schema_migrations WHERE id = ?`, [id]);
  if (existing) return;
  await db.run(`INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)`, [id, nowIso()]);
}

export function getDb(): DbClient {
  if (!client) throw new Error("Database not initialized");
  return client;
}

export async function closeDb(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
  }
}

export async function resetDbForTests(sqliteFile = ":memory:"): Promise<DbClient> {
  await closeDb();
  return initDb({ sqliteFile, databaseUrl: "" });
}
