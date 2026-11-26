// Header settings: one headline plus any number of logos, each with a size and a
// position (left / center / right zone + order inside the zone). Stored as JSON in
// the settings table; uploaded logo images live in server/logos.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const db = require('./db');

const LOGO_DIR = path.join(__dirname, 'logos');
fs.mkdirSync(LOGO_DIR, { recursive: true });

const ZONES = ['left', 'center', 'right'];
const LIMITS = {
  logoHeight: { min: 16, max: 200 },
  titleSize: { min: 12, max: 96 },
  order: { min: -99, max: 99 },
  titleLength: 120,
};

function defaultHeader() {
  return {
    title: { text: '', size: 28, zone: 'center', order: 10 },
    logos: [
      { id: 'him', file: 'builtin/logo-him.jpg', alt: 'Hausdorff Research Institute for Mathematics', height: 34, zone: 'center', order: 1 },
      { id: 'bonn', file: 'builtin/logo-bonn.png', alt: 'Universität Bonn', height: 34, zone: 'center', order: 2 },
    ],
  };
}

function clampInt(value, { min, max }, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function cleanZone(value, fallback) {
  return ZONES.includes(value) ? value : fallback;
}

function load() {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'header'").get();
  if (!row) return defaultHeader();
  try {
    return JSON.parse(row.value);
  } catch {
    return defaultHeader();
  }
}

function save(header) {
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('header', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(JSON.stringify(header));
}

function isCustom(file) {
  return typeof file === 'string' && file.startsWith('custom/');
}

function unlinkCustom(file) {
  if (!isCustom(file)) return;
  fs.unlink(path.join(LOGO_DIR, path.basename(file)), () => {});
}

// What the browser gets: file reference turned into a URL.
function toPublic(header) {
  return {
    title: header.title,
    logos: header.logos.map((l) => ({
      id: l.id,
      src: isCustom(l.file) ? '/images/custom/' + path.basename(l.file) : '/images/' + path.basename(l.file),
      alt: l.alt,
      height: l.height,
      zone: l.zone,
      order: l.order,
    })),
  };
}

// Layout values (headline text/size/position, logo size/position) from the admin form.
// Logos can't be added or given a new image here - only their layout changes.
function applyLayout(input) {
  const current = load();
  const t = (input && input.title) || {};
  current.title = {
    text: String(t.text == null ? current.title.text : t.text).trim().slice(0, LIMITS.titleLength),
    size: clampInt(t.size, LIMITS.titleSize, current.title.size),
    zone: cleanZone(t.zone, current.title.zone),
    order: clampInt(t.order, LIMITS.order, current.title.order),
  };
  const byId = new Map(((input && input.logos) || []).map((l) => [l.id, l]));
  current.logos = current.logos.map((logo) => {
    const l = byId.get(logo.id);
    if (!l) return logo;
    return {
      ...logo,
      height: clampInt(l.height, LIMITS.logoHeight, logo.height),
      zone: cleanZone(l.zone, logo.zone),
      order: clampInt(l.order, LIMITS.order, logo.order),
    };
  });
  save(current);
  return current;
}

function newLogoId() {
  return crypto.randomBytes(5).toString('hex');
}

function addLogo(filename, originalName) {
  const current = load();
  const nextOrder = current.logos.reduce((m, l) => Math.max(m, l.order), 0) + 1;
  const alt = path.basename(String(originalName || 'Logo'), path.extname(String(originalName || ''))).slice(0, 80) || 'Logo';
  const logo = { id: newLogoId(), file: 'custom/' + filename, alt, height: 34, zone: 'center', order: Math.min(nextOrder, LIMITS.order.max) };
  current.logos.push(logo);
  save(current);
  return { header: current, logo };
}

// Returns false if the logo id is unknown.
function replaceLogoImage(id, filename) {
  const current = load();
  const logo = current.logos.find((l) => l.id === id);
  if (!logo) return false;
  unlinkCustom(logo.file);
  logo.file = 'custom/' + filename;
  save(current);
  return current;
}

function removeLogo(id) {
  const current = load();
  const logo = current.logos.find((l) => l.id === id);
  if (!logo) return false;
  unlinkCustom(logo.file);
  current.logos = current.logos.filter((l) => l.id !== id);
  save(current);
  return current;
}

function reset() {
  const current = load();
  current.logos.forEach((l) => unlinkCustom(l.file));
  const fresh = defaultHeader();
  save(fresh);
  return fresh;
}

module.exports = { LOGO_DIR, LIMITS, load, toPublic, applyLayout, addLogo, replaceLogoImage, removeLogo, reset, unlinkCustom };
