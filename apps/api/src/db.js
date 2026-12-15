import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Open or create a SQLite database and ensure schema tables/indexes exist.
 * Uses Node 24's built-in node:sqlite (zero native build steps required).
 */
export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  initializeSchema(db);
  return db;
}

export function initializeSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS districts (
      district_id TEXT PRIMARY KEY,
      official_name_en TEXT NOT NULL,
      official_name_te TEXT,
      headquarters_en TEXT NOT NULL,
      headquarters_te TEXT,
      official_website TEXT,
      key_contacts_json TEXT NOT NULL DEFAULT '{}',
      administrative_profile_json TEXT NOT NULL DEFAULT '{}',
      disclaimer_note TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mandals (
      mandal_id TEXT PRIMARY KEY,
      district_id TEXT NOT NULL REFERENCES districts(district_id),
      official_mandal_code TEXT,
      official_name_en TEXT NOT NULL,
      official_name_te TEXT,
      headquarters_en TEXT,
      headquarters_te TEXT,
      pincode TEXT,
      latitude REAL,
      longitude REAL,
      source_url TEXT,
      boundary_status TEXT NOT NULL DEFAULT 'draft_pending_go_confirmation',
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gram_panchayats (
      gram_panchayat_id TEXT PRIMARY KEY,
      mandal_id TEXT NOT NULL REFERENCES mandals(mandal_id),
      official_gp_code TEXT,
      official_name_en TEXT NOT NULL,
      official_name_te TEXT,
      village_coverage TEXT,
      office_address TEXT,
      public_phone TEXT,
      source_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS villages (
      village_id TEXT PRIMARY KEY,
      mandal_id TEXT NOT NULL REFERENCES mandals(mandal_id),
      gram_panchayat_id TEXT REFERENCES gram_panchayats(gram_panchayat_id),
      official_village_code TEXT,
      official_name_en TEXT NOT NULL,
      official_name_te TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('administrator', 'reviewer', 'data_entry')),
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS app_accounts (
      account_id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT,
      phone TEXT,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      otp_id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES app_accounts(account_id) ON DELETE CASCADE,
      identifier TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS institutions (
      institution_id TEXT PRIMARY KEY,
      official_code TEXT,
      official_name_en TEXT NOT NULL,
      official_name_te TEXT,
      category TEXT NOT NULL CHECK (category IN (
        'mandal_office',
        'police_station',
        'hospital',
        'school',
        'degree_college',
        'intermediate_college',
        'gram_panchayat'
      )),
      subcategory TEXT,
      district_id TEXT NOT NULL REFERENCES districts(district_id),
      mandal_id TEXT NOT NULL REFERENCES mandals(mandal_id),
      village_name_en TEXT,
      village_id TEXT REFERENCES villages(village_id),
      gram_panchayat_id TEXT REFERENCES gram_panchayats(gram_panchayat_id),
      address TEXT NOT NULL DEFAULT 'Not published',
      public_phone TEXT NOT NULL DEFAULT 'Not published',
      office_hours TEXT NOT NULL DEFAULT 'Not yet verified',
      services TEXT,
      extra_metadata_json TEXT NOT NULL DEFAULT '{}',
      latitude REAL,
      longitude REAL,
      website TEXT,
      source_url TEXT,
      verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (
        verification_status IN ('unverified', 'submitted', 'verified', 'needs_review', 'inactive')
      ),
      last_verified_at TEXT,
      verified_by TEXT REFERENCES users(user_id),
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_institutions_mandal_cat ON institutions (mandal_id, category);
    CREATE INDEX IF NOT EXISTS idx_institutions_status ON institutions (verification_status, is_active);

    CREATE TABLE IF NOT EXISTS correction_reports (
      report_id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL REFERENCES institutions(institution_id),
      field_name TEXT NOT NULL,
      current_value TEXT,
      suggested_value TEXT NOT NULL,
      evidence_note TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'needs_follow_up')),
      reviewed_by TEXT REFERENCES users(user_id),
      resolution_note TEXT,
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS public_notices (
      notice_id TEXT PRIMARY KEY,
      title_en TEXT NOT NULL,
      title_te TEXT,
      body_en TEXT NOT NULL,
      body_te TEXT,
      source_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      published_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      log_id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      reason TEXT,
      before_json TEXT,
      after_json TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Safe lightweight column migrations for existing local SQLite databases
  const mandalCols = db.prepare('PRAGMA table_info(mandals)').all();
  if (!mandalCols.some((c) => c.name === 'pincode')) {
    db.exec('ALTER TABLE mandals ADD COLUMN pincode TEXT;');
  }
}
