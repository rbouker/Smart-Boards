// Restricts access to clients whose IP falls inside the configured network
// range(s) (ALLOWED_IP_RANGES in .env). Clients inside GUEST_IP_RANGES (e.g.
// people who joined the guest WiFi) may only use the self-submission form.
// This is a defense-in-depth check - the primary restriction should be a
// firewall rule on the host (see README "University-Only Access").

const os = require('os');

function ipToInt(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    result = (result << 8) | n;
  }
  return result >>> 0;
}

function normalizeIp(ip) {
  if (!ip) return '';
  // IPv4-mapped IPv6 addresses look like "::ffff:192.0.2.10"
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  return ip;
}

// Every address this machine currently has (re-read per request: WiFi/DHCP
// addresses can change while the server is running).
function ownAddresses() {
  const addrs = new Set();
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) addrs.add(a.address);
  }
  return addrs;
}

function isOwnAddress(ip) {
  // IPv6 link-local addresses may carry a zone suffix ("fe80::1%12")
  return ownAddresses().has(ip.split('%')[0]);
}

function ipInCidr(ip, cidr) {
  const [rangeIp, bitsStr] = cidr.split('/');
  const bits = bitsStr === undefined ? 32 : Number(bitsStr);
  if (Number.isNaN(bits) || bits < 0 || bits > 32) return false;

  const ipInt = ipToInt(ip);
  const rangeInt = ipToInt(rangeIp);
  if (ipInt === null || rangeInt === null) return false;

  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ipInt & mask) === (rangeInt & mask);
}

function parseRanges(envValue) {
  return (envValue || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

// The only things a guest-network client may fetch: the submission page, the
// assets it needs, and the endpoint that accepts a new submission.
function isGuestPath(req) {
  const p = req.path;
  if (p.includes('..')) return false; // "/css/../admin" must not slip through the prefix check
  if (req.method === 'POST') return p.replace(/\/+$/, '') === '/api/submissions';
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  // /api/header + /js/header.js: the form page shows the same header as the display
  // (its logos live under /images/, already covered below).
  return (
    p === '/submit' ||
    p === '/favicon.png' ||
    p === '/js/submit.js' ||
    p === '/js/header.js' ||
    p.replace(/\/+$/, '') === '/api/header' ||
    p.startsWith('/css/') ||
    p.startsWith('/images/')
  );
}

function createIpAllowlist(envValue, guestEnvValue) {
  const ranges = parseRanges(envValue);
  const guestRanges = parseRanges(guestEnvValue);

  if (ranges.length === 0) {
    console.warn(
      'WARNING: ALLOWED_IP_RANGES is not set - the IP allowlist is disabled, the app is reachable from anywhere.'
    );
  }

  return function ipAllowlist(req, res, next) {
    if (ranges.length === 0) return next(); // not configured -> don't lock everyone out

    const ip = normalizeIp(req.ip);

    // Always allow the loopback address (e.g. local testing directly on the server).
    if (ip === '127.0.0.1' || req.ip === '::1') return next();

    // Requests coming from one of this machine's own addresses (e.g. the board
    // opening its own page via its network IP instead of "localhost").
    if (isOwnAddress(ip)) return next();

    if (ranges.some((range) => ipInCidr(ip, range))) return next();

    // Guest network: submission form only. Checked after the full-access
    // ranges, so a staff PC listed there (e.g. 192.168.50.50/32) keeps full access.
    if (guestRanges.some((range) => ipInCidr(ip, range))) {
      if (isGuestPath(req)) return next();
      console.warn(`Blocked guest-network request: ${ip} -> ${req.method} ${req.originalUrl}`);
      return res.status(403).type('text/plain').send('Guests may only use the submission form.');
    }

    console.warn(`Blocked request from outside the allowed network: ${ip} -> ${req.method} ${req.originalUrl}`);
    res
      .status(403)
      .type('text/plain')
      .send('Access restricted to the University of Bonn network.');
  };
}

module.exports = { createIpAllowlist, ipInCidr, normalizeIp };
