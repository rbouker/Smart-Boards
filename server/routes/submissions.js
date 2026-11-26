const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const rateLimit = require('express-rate-limit');

const db = require('../db');
const { extractGuestFields, validateGuestFields } = require('../guestFields');
const { notifyNewSubmission } = require('../mailer');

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

// Anyone on the campus/ViewBoard network can reach this without logging in,
// so it still gets its own abuse protection on top of the IP allowlist.
const submitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 8, // per IP per hour - generous for a real guest, tight for a bot
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many submissions from this network. Please try again later.' },
});

// POST /api/submissions - public, no login. Creates a *pending* guest entry
// that only appears on the boards once an admin approves it in /admin.
router.post('/', submitLimiter, upload.single('photo'), (req, res) => {
  // Honeypot: a real browser never fills this (it's hidden via CSS), bots often do.
  if (req.body.website) {
    if (req.file) deletePhoto(req.file.filename);
    return res.status(400).json({ error: 'Submission rejected.' });
  }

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
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'pending', datetime('now'))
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
    fields.end_date
  );

  const guest = db.prepare('SELECT * FROM guests WHERE id = ?').get(info.lastInsertRowid);
  const adminUrl = `${req.protocol}://${req.get('host')}/admin`;
  notifyNewSubmission(guest, adminUrl); // fire-and-forget, never blocks the response

  res.status(201).json({ ok: true, message: 'Thank you for submitting your details! Once our team has reviewed them, they will appear on the ViewBoard.' });
});

module.exports = router;
