const path = require('path');

// Load .env by absolute path, not by process.cwd() - a Windows Service can
// start with an unexpected working directory (e.g. System32).
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const session = require('express-session');

const authRoutes = require('./routes/auth');
const guestsRoutes = require('./routes/guests');
const submissionsRoutes = require('./routes/submissions');
const { submitQr, wifiQr } = require('./routes/qrcode');
const headerRoutes = require('./routes/header');
const backupRoutes = require('./routes/backup');
const { LOGO_DIR } = require('./headerSettings');
const { createIpAllowlist } = require('./middleware/ipAllowlist');
const { pruneExpiredGuests } = require('./pruneExpired');

const app = express();
const PORT = process.env.PORT || 5500;

if (!process.env.SESSION_SECRET) {
  console.warn('WARNING: SESSION_SECRET is not set. Please create a .env file (see .env.example).');
}
if (!process.env.ADMIN_PASSWORD_HASH) {
  console.warn('WARNING: ADMIN_PASSWORD_HASH is not set. Sign-in will fail until "npm run hash-password" has been run.');
}

// return multer/validation errors as JSON instead of an HTML stack trace
function jsonErrorHandler(err, req, res, next) {
  if (err) {
    console.error(err);
    return res.status(400).json({ error: err.message || 'Unknown error.' });
  }
  next();
}

// Restrict every request (display, admin, API, guest submission form) to the
// university/ViewBoard network. Configure via ALLOWED_IP_RANGES in .env -
// see README "University-Only Access". Clients in GUEST_IP_RANGES (the guest
// WiFi) may only use the submission form.
app.use(createIpAllowlist(process.env.ALLOWED_IP_RANGES, process.env.GUEST_IP_RANGES));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-only-insecure-secret',
    resave: false,
    saveUninitialized: false,
    // No maxAge: a "session cookie" that the browser drops when it is closed.
    // The idle limit below ends the admin login after a few minutes without activity.
    cookie: {},
  })
);

// Admin login expires after ADMIN_IDLE_MINUTES (default 10) without any request.
const ADMIN_IDLE_MS = (Number(process.env.ADMIN_IDLE_MINUTES) || 10) * 60 * 1000;
app.use((req, res, next) => {
  const s = req.session;
  if (s && s.isAdmin) {
    const now = Date.now();
    if (s.lastActive && now - s.lastActive > ADMIN_IDLE_MS) {
      s.isAdmin = false;
      delete s.lastActive;
    } else if (req.path !== '/api/session') {
      s.lastActive = now; // just asking "am I logged in?" does not count as activity
    }
  }
  next();
});

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
// Logos uploaded in the admin (before the public folder, which holds the built-in ones).
app.use('/images/custom', express.static(LOGO_DIR));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'admin.html'));
});

app.get('/submit', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'submit.html'));
});

app.use('/api', authRoutes);
app.use('/api/guests', guestsRoutes);
app.use('/api/submissions', submissionsRoutes);
app.use('/api/header', headerRoutes);
app.use('/api/backup.zip', backupRoutes);
app.use('/api/qrcode.svg', submitQr);
app.use('/api/wifi-qrcode.svg', wifiQr);

app.use(jsonErrorHandler);

pruneExpiredGuests();
setInterval(pruneExpiredGuests, 60 * 60 * 1000); // hourly safety net, in case nobody polls /api/guests

app.listen(PORT, () => {
  console.log(`Smart Boards server running at http://localhost:${PORT}`);
});
