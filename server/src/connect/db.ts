// SQLite storage for real district data. One database file per district
// install keeps each district's data separate (put DATA_DIR on an encrypted disk).
// Uses Node's built-in SQLite (Node 22.5+), so there is nothing native to compile.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export type Sql = DatabaseSync;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS schools (
  id TEXT PRIMARY KEY,
  source_id TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'school'
);

CREATE TABLE IF NOT EXISTS staff (
  id TEXT PRIMARY KEY,
  source_id TEXT UNIQUE,
  email TEXT UNIQUE COLLATE NOCASE,
  given_name TEXT NOT NULL DEFAULT '',
  family_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('teacher', 'school_admin', 'district_admin')),
  school_ids TEXT NOT NULL DEFAULT '[]',
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  source_id TEXT UNIQUE NOT NULL,
  state_id TEXT,
  local_id TEXT,
  given_name TEXT NOT NULL,
  family_name TEXT NOT NULL,
  birth_date TEXT,
  grade TEXT NOT NULL DEFAULT '',
  school_id TEXT,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS students_state ON students(state_id);
CREATE INDEX IF NOT EXISTS students_local ON students(local_id);

CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  source_id TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  grade TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  school_id TEXT
);

CREATE TABLE IF NOT EXISTS class_staff (class_id TEXT NOT NULL, staff_id TEXT NOT NULL, PRIMARY KEY (class_id, staff_id));
CREATE TABLE IF NOT EXISTS enrollments (class_id TEXT NOT NULL, student_id TEXT NOT NULL, PRIMARY KEY (class_id, student_id));
CREATE INDEX IF NOT EXISTS enrollments_student ON enrollments(student_id);

-- IDs a vendor uses for a student, learned from manual matches.
CREATE TABLE IF NOT EXISTS student_ids (
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  student_id TEXT NOT NULL,
  PRIMARY KEY (kind, value)
);

CREATE TABLE IF NOT EXISTS imports (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  filename TEXT NOT NULL,
  status TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  committed_at TEXT,
  headers TEXT NOT NULL DEFAULT '[]',
  mapping TEXT NOT NULL DEFAULT '{}',
  stats TEXT NOT NULL DEFAULT '{}',
  warnings TEXT NOT NULL DEFAULT '[]',
  payload TEXT
);

CREATE TABLE IF NOT EXISTS import_rows (
  import_id TEXT NOT NULL,
  row_num INTEGER NOT NULL,
  data TEXT NOT NULL,
  student_id TEXT,
  match TEXT NOT NULL,
  error TEXT,
  PRIMARY KEY (import_id, row_num)
);

CREATE TABLE IF NOT EXISTS assessments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  source TEXT NOT NULL,
  subject TEXT NOT NULL,
  test_date TEXT NOT NULL,
  term TEXT,
  scale_score REAL,
  percentile INTEGER,
  level TEXT,
  vendor_level TEXT,
  growth TEXT,
  domains TEXT NOT NULL DEFAULT '[]',
  import_id TEXT,
  UNIQUE (student_id, source, subject, test_date)
);
CREATE INDEX IF NOT EXISTS assessments_student ON assessments(student_id);

CREATE TABLE IF NOT EXISTS mappings (source TEXT PRIMARY KEY, mapping TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  provider TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  staff_id TEXT,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT
);
`;

export function openDb(file = process.env.DATA_DIR ? path.join(process.env.DATA_DIR, 'district.db') : ':memory:'): Sql {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  return db;
}

export const nowIso = () => new Date().toISOString();
export const newId = (prefix: string) => `${prefix}_${crypto.randomBytes(9).toString('base64url')}`;

export function tx<T>(db: Sql, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function audit(db: Sql, staffId: string | null, action: string, target: string | null = null, detail: string | null = null) {
  db.prepare('INSERT INTO audit (at, staff_id, action, target, detail) VALUES (?, ?, ?, ?, ?)').run(nowIso(), staffId, action, target, detail);
}

/** Admin emails from the environment become district admins, so a fresh install can be signed into. */
export function ensureBootstrapAdmins(db: Sql, emails: string[]) {
  for (const raw of emails) {
    const email = raw.trim().toLowerCase();
    if (!email) continue;
    const existing = db.prepare('SELECT id FROM staff WHERE email = ?').get(email) as { id: string } | undefined;
    if (existing) db.prepare("UPDATE staff SET role = 'district_admin', active = 1 WHERE id = ?").run(existing.id);
    else
      db.prepare("INSERT INTO staff (id, email, given_name, family_name, role) VALUES (?, ?, ?, '', 'district_admin')").run(
        newId('stf'),
        email,
        email.split('@')[0],
      );
  }
}
