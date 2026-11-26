const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const db = new DatabaseSync(path.join(__dirname, 'data.sqlite'));

db.exec('PRAGMA journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS guests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    photo TEXT NOT NULL,
    thema TEXT NOT NULL DEFAULT '',
    ueber_person TEXT NOT NULL DEFAULT '',
    ueber_thema TEXT NOT NULL DEFAULT '',
    office_number TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    start_date TEXT NOT NULL DEFAULT '',
    end_date TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'approved',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);

// Small key/value store for site settings (e.g. the header: headline + logos).
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )
`);

// --- migrations for databases created before office hours / exact dates were added ---
const columns = db.prepare('PRAGMA table_info(guests)').all().map((c) => c.name);

if (!columns.includes('office_number')) {
  db.exec("ALTER TABLE guests ADD COLUMN office_number TEXT NOT NULL DEFAULT ''");
}
if (!columns.includes('email')) {
  db.exec("ALTER TABLE guests ADD COLUMN email TEXT NOT NULL DEFAULT ''");
}
if (!columns.includes('start_date')) {
  db.exec("ALTER TABLE guests ADD COLUMN start_date TEXT NOT NULL DEFAULT ''");
}
if (!columns.includes('end_date')) {
  db.exec("ALTER TABLE guests ADD COLUMN end_date TEXT NOT NULL DEFAULT ''");
}
if (columns.includes('zeitraum')) {
  db.exec('ALTER TABLE guests DROP COLUMN zeitraum');
}
if (!columns.includes('status')) {
  db.exec("ALTER TABLE guests ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'");
}

module.exports = db;
