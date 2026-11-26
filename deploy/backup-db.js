// Helper for deploy/backup.ps1: makes a consistent snapshot of the live
// SQLite database, safe to run even while the server has it open.
// Usage: node backup-db.js <source-db-path> <dest-db-path>

const { DatabaseSync } = require('node:sqlite');

const [, , src, dest] = process.argv;
if (!src || !dest) {
  console.error('Usage: node backup-db.js <source-db-path> <dest-db-path>');
  process.exit(1);
}

const db = new DatabaseSync(src);
db.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);
console.log('Database snapshot written to', dest);
