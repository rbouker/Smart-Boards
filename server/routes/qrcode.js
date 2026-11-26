const express = require('express');
const QRCode = require('qrcode');

// Base address guests should use. PUBLIC_URL in .env wins (needed when the
// display is opened via "localhost", which would be useless inside a QR code);
// otherwise the host the browser used to reach this server.
function publicBase(req) {
  const configured = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
  return configured || `${req.protocol}://${req.get('host')}`;
}

async function sendQr(res, text) {
  try {
    const svg = await QRCode.toString(text, { type: 'svg', margin: 1, width: 256 });
    res.set('Cache-Control', 'no-store').type('image/svg+xml').send(svg);
  } catch (err) {
    console.error('Failed to generate QR code:', err);
    res.status(500).type('text/plain').send('Could not generate QR code.');
  }
}

// GET /api/qrcode.svg - QR code pointing at /submit
const submitQr = express.Router();
submitQr.get('/', (req, res) => sendQr(res, `${publicBase(req)}/submit`));

// Standard "join this WiFi" QR code (phones offer to connect when scanned).
// Special characters \ ; , : " must be backslash-escaped.
function wifiPayload(ssid, password, security) {
  const esc = (s) => String(s).replace(/([\\;,:"])/g, '\\$1');
  const type = password ? security || 'WPA' : 'nopass';
  let out = `WIFI:T:${type};S:${esc(ssid)};`;
  if (password) out += `P:${esc(password)};`;
  return `${out};`;
}

// GET /api/wifi-qrcode.svg - 404 unless WIFI_SSID is configured in .env
const wifiQr = express.Router();
wifiQr.get('/', (req, res) => {
  const ssid = process.env.WIFI_SSID;
  if (!ssid) return res.status(404).type('text/plain').send('No WiFi configured.');
  sendQr(res, wifiPayload(ssid, process.env.WIFI_PASSWORD, process.env.WIFI_SECURITY));
});

module.exports = { submitQr, wifiQr, wifiPayload };
