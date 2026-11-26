const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const db = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { pruneExpiredGuests } = require('../pruneExpired');
const { extractGuestFields, validateGuestFields } = require('../guestFields');
const { subscribe, broadcastGuestsChanged } = require('../events');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_TYPES.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, or WEBP images are allowed.'));
    }
    cb(null, true);
  },
});

function deletePhoto(filename) {
  if (!filename) return;
  const filePath = path.join(UPLOAD_DIR, filename);
  fs.unlink(filePath, () => {});
}

function toGuestResponse(row) {
  return { ...row, photoUrl: `/uploads/${row.photo}` };
}

// GET /api/guests - public, for the display boards. Only approved, non-expired guests.
router.get('/', (req, res) => {
  pruneExpiredGuests();
  const rows = db
    .prepare("SELECT * FROM guests WHERE status = 'approved' ORDER BY sort_order ASC, id ASC")
    .all();
  res.json(rows.map(toGuestResponse));
});

// GET /api/guests/stream - public, the boards listen here and reload the list when told it changed
router.get('/stream', (req, res) => subscribe(req, res));

// GET /api/guests/pending - admin only, guest self-submissions awaiting review
router.get('/pending', requireAuth, (req, res) => {
  const rows = db.prepare("SELECT * FROM guests WHERE status = 'pending' ORDER BY id ASC").all();
  res.json(rows.map(toGuestResponse));
});

// POST /api/guests/:id/approve - admin only, publishes a pending submission to the boards
router.post('/:id/approve', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM guests WHERE id = ?').get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Guest not found.' });
  }
  db.prepare("UPDATE guests SET status = 'approved', updated_at = datetime('now') WHERE id = ?").run(req.params.id);
  const row = db.prepare('SELECT * FROM guests WHERE id = ?').get(req.params.id);
  broadcastGuestsChanged();
  res.json(toGuestResponse(row));
});

// POST /api/guests - create a new guest (admin), published immediately
router.post('/', requireAuth, upload.single('photo'), (req, res) => {
  const fields = extractGuestFields(req.body);
  const validationError = validateGuestFields(fields);
  if (validationError) {
    if (req.file) deletePhoto(req.file.filename);
    return res.status(400).json({ error: validationError });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Photo is required.' });
  }

  const stmt = db.prepare(`
    INSERT INTO guests (name, photo, thema, ueber_person, ueber_thema, office_number, email, start_date, end_date, sort_order, status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', datetime('now'))
  `);
  const info = stmt.run(
    fields.name.trim(),
    req.file.filename,
    fields.thema,
    fields.ueber_person,
    fields.ueber_thema,
    fields.office_number,
    fields.email,
    fields.start_date,
    fields.end_date,
    Number(fields.sort_order) || 0
  );

  const row = db.prepare('SELECT * FROM guests WHERE id = ?').get(info.lastInsertRowid);
  broadcastGuestsChanged();
  res.status(201).json(toGuestResponse(row));
});

// PUT /api/guests/:id - edit a guest (admin), photo optionally replaced. Status is left untouched.
router.put('/:id', requireAuth, upload.single('photo'), (req, res) => {
  const existing = db.prepare('SELECT * FROM guests WHERE id = ?').get(req.params.id);
  if (!existing) {
    if (req.file) deletePhoto(req.file.filename);
    return res.status(404).json({ error: 'Guest not found.' });
  }

  const fields = extractGuestFields(req.body);
  const validationError = validateGuestFields(fields);
  if (validationError) {
    if (req.file) deletePhoto(req.file.filename);
    return res.status(400).json({ error: validationError });
  }

  const photo = req.file ? req.file.filename : existing.photo;

  db.prepare(`
    UPDATE guests
    SET name = ?, photo = ?, thema = ?, ueber_person = ?, ueber_thema = ?, office_number = ?, email = ?, start_date = ?, end_date = ?, sort_order = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    fields.name.trim(),
    photo,
    fields.thema,
    fields.ueber_person,
    fields.ueber_thema,
    fields.office_number,
    fields.email,
    fields.start_date,
    fields.end_date,
    Number(fields.sort_order) || 0,
    req.params.id
  );

  if (req.file && existing.photo) {
    deletePhoto(existing.photo);
  }

  const row = db.prepare('SELECT * FROM guests WHERE id = ?').get(req.params.id);
  broadcastGuestsChanged();
  res.json(toGuestResponse(row));
});

// DELETE /api/guests/:id - delete a guest (admin) - also used to reject a pending submission
router.delete('/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM guests WHERE id = ?').get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Guest not found.' });
  }

  db.prepare('DELETE FROM guests WHERE id = ?').run(req.params.id);
  deletePhoto(existing.photo);

  broadcastGuestsChanged();
  res.json({ ok: true });
});

module.exports = router;
