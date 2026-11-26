const express = require('express');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const requireAuth = require('../middleware/requireAuth');
const header = require('../headerSettings');

const router = express.Router();

// No SVG on purpose: an SVG opened directly can run scripts.
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' };

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, header.LOGO_DIR),
    filename: (req, file, cb) =>
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${EXT[file.mimetype]}`),
  }),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!EXT[file.mimetype]) return cb(new Error('Only PNG, JPG, WEBP or GIF images are allowed for logos.'));
    cb(null, true);
  },
});

// The declared content type is only what the browser claims - check the file's own first bytes too.
function looksLikeImage(filePath) {
  const buf = Buffer.alloc(12);
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, buf, 0, 12, 0);
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  const isPng = buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isGif = buf.subarray(0, 4).toString('latin1') === 'GIF8';
  const isWebp = buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP';
  return isPng || isJpeg || isGif || isWebp;
}

// Returns true when a valid image was uploaded; otherwise answers the request and cleans up.
function acceptUpload(req, res) {
  if (!req.file) {
    res.status(400).json({ error: 'Please choose an image file.' });
    return false;
  }
  if (!looksLikeImage(req.file.path)) {
    fs.unlink(req.file.path, () => {});
    res.status(400).json({ error: 'That file is not a valid PNG, JPG, WEBP or GIF image.' });
    return false;
  }
  return true;
}

// GET /api/header - public (the display and the guest form render their header from it)
router.get('/', (req, res) => {
  res.set('Cache-Control', 'no-store').json(header.toPublic(header.load()));
});

// PUT /api/header - headline text/size/position and logo size/position (admin)
router.put('/', requireAuth, (req, res) => {
  res.json(header.toPublic(header.applyLayout(req.body)));
});

// POST /api/header/logos - add a new logo (admin)
router.post('/logos', requireAuth, upload.single('logo'), (req, res) => {
  if (!acceptUpload(req, res)) return;
  const { header: updated, logo } = header.addLogo(req.file.filename, req.file.originalname);
  res.status(201).json({ ...header.toPublic(updated), added: logo.id });
});

// POST /api/header/logos/:id/image - replace the image of an existing logo (admin)
router.post('/logos/:id/image', requireAuth, upload.single('logo'), (req, res) => {
  if (!acceptUpload(req, res)) return;
  const updated = header.replaceLogoImage(req.params.id, req.file.filename);
  if (!updated) {
    fs.unlink(req.file.path, () => {});
    return res.status(404).json({ error: 'Logo not found.' });
  }
  res.json(header.toPublic(updated));
});

// DELETE /api/header/logos/:id (admin)
router.delete('/logos/:id', requireAuth, (req, res) => {
  const updated = header.removeLogo(req.params.id);
  if (!updated) return res.status(404).json({ error: 'Logo not found.' });
  res.json(header.toPublic(updated));
});

// POST /api/header/reset - back to the original headline-less header with the two default logos (admin)
router.post('/reset', requireAuth, (req, res) => {
  res.json(header.toPublic(header.reset()));
});

module.exports = router;
