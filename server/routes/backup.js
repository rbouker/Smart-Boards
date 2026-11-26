const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const db = require('../db');
const { LOGO_DIR } = require('../headerSettings');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
// tar.exe ships with Windows 10/11 and can write zip files (-a picks the format by name).
const TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');

function run(file, args) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(new Error(stderr || err.message));
      else resolve();
    });
  });
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`;
}

// GET /api/backup.zip - admin only. Consistent snapshot of the database (safe while the
// server runs) + all photos + uploaded logos, as one zip file for the admin's own PC.
router.get('/', requireAuth, async (req, res) => {
  let work = null;
  try {
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'smartboards-backup-'));
    const content = path.join(work, 'content');
    fs.mkdirSync(content);

    db.exec(`VACUUM INTO '${path.join(content, 'data.sqlite').replace(/'/g, "''")}'`);
    if (fs.existsSync(UPLOAD_DIR)) {
      fs.cpSync(UPLOAD_DIR, path.join(content, 'uploads'), { recursive: true });
    }
    if (fs.existsSync(LOGO_DIR)) {
      fs.cpSync(LOGO_DIR, path.join(content, 'logos'), { recursive: true });
    }

    const zipPath = path.join(work, 'backup.zip');
    await run(TAR, ['-a', '-c', '-f', zipPath, '-C', content, '.']);

    res.download(zipPath, `smartboards-backup-${stamp()}.zip`, (err) => {
      if (err && !res.headersSent) res.status(500).json({ error: 'Download failed.' });
      fs.rm(work, { recursive: true, force: true }, () => {});
    });
  } catch (err) {
    console.error('Backup download failed:', err.message);
    if (work) fs.rm(work, { recursive: true, force: true }, () => {});
    if (!res.headersSent) res.status(500).json({ error: 'Could not create the backup.' });
  }
});

module.exports = router;
