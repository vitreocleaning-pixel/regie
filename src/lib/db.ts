import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const dataDir = path.join(process.cwd(), "data");
// Le fichier historique reste `regie.sqlite` pour conserver les données déjà créées.
const dbPath = path.join(dataDir, "regie.sqlite");

type GlobalDb = typeof globalThis & { __pubnevoDb?: DatabaseSync };

function openDb() {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  migrate(db);
  return db;
}

function columns(db: DatabaseSync, table: string) {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return new Set(rows.map((row) => row.name));
}

function addColumn(db: DatabaseSync, table: string, definition: string) {
  const name = definition.split(" ")[0];
  if (!columns(db, table).has(name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
  }
}

function migrate(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      activity TEXT NOT NULL,
      audience TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'actif',
      automation_suspended INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS memberships (
      user_id TEXT NOT NULL REFERENCES users(id),
      client_id TEXT NOT NULL REFERENCES clients(id),
      role TEXT NOT NULL,
      PRIMARY KEY (user_id, client_id)
    );
    CREATE TABLE IF NOT EXISTS social_accounts (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      network TEXT NOT NULL,
      status TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      external_id TEXT NOT NULL DEFAULT '',
      token_ciphertext TEXT,
      token_iv TEXT,
      token_tag TEXT,
      last_error TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE (client_id, network)
    );
    CREATE TABLE IF NOT EXISTS strategies (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      body TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS contents (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      network TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      hashtags TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS publications (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      content_id TEXT NOT NULL REFERENCES contents(id),
      network TEXT NOT NULL,
      scheduled_at TEXT,
      status TEXT NOT NULL,
      last_error TEXT NOT NULL DEFAULT '',
      external_post_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS approvals (
      id TEXT PRIMARY KEY,
      publication_id TEXT NOT NULL REFERENCES publications(id),
      client_id TEXT NOT NULL REFERENCES clients(id),
      decision TEXT NOT NULL,
      comment TEXT NOT NULL DEFAULT '',
      actor_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stats_reports (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      body TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agent_runs (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      agent TEXT NOT NULL,
      status TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      client_id TEXT,
      action TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS connector_apps (
      network TEXT PRIMARY KEY,
      app_id TEXT NOT NULL,
      secret_ciphertext TEXT NOT NULL,
      secret_iv TEXT NOT NULL,
      secret_tag TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS oauth_states (
      state TEXT PRIMARY KEY,
      client_id TEXT NOT NULL,
      network TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS media_files (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime TEXT NOT NULL,
      size INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  addColumn(db, "social_accounts", "token_expires_at TEXT");
  addColumn(db, "social_accounts", "refresh_ciphertext TEXT");
  addColumn(db, "social_accounts", "refresh_iv TEXT");
  addColumn(db, "social_accounts", "refresh_tag TEXT");
  addColumn(db, "social_accounts", "scopes TEXT NOT NULL DEFAULT ''");
  addColumn(db, "social_accounts", "pending_json TEXT NOT NULL DEFAULT ''");
  addColumn(db, "contents", "media_id TEXT");
  addColumn(db, "contents", "media_url TEXT NOT NULL DEFAULT ''");
  addColumn(db, "contents", "instagram_format TEXT NOT NULL DEFAULT ''");
  addColumn(db, "media_files", "cloudinary_public_id TEXT NOT NULL DEFAULT ''");
  addColumn(db, "media_files", "cloudinary_url TEXT NOT NULL DEFAULT ''");
  addColumn(db, "media_files", "cloudinary_resource_type TEXT NOT NULL DEFAULT ''");
  addColumn(db, "media_files", "cloudinary_deleted_at TEXT");

  const defaults: [string, string][] = [
    ["human_approval_required", "1"],
    ["automations_paused", "0"],
    ["delete_cloudinary_after_publish", "1"],
  ];
  for (const [key, value] of defaults) {
    const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
    if (!row) db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(key, value);
  }
}

export function getDb() {
  const globalDb = globalThis as GlobalDb;
  if (!globalDb.__pubnevoDb) {
    globalDb.__pubnevoDb = openDb();
  }
  return globalDb.__pubnevoDb;
}

export function nowIso() {
  return new Date().toISOString();
}

export function newId() {
  return crypto.randomUUID();
}

export function getSetting(key: string) {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string) {
  getDb()
    .prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    )
    .run(key, value);
}
