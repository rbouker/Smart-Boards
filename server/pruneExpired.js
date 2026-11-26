const fs = require('fs');
const path = require('path');

const db = require('./db');
const { broadcastGuestsChanged } = require('./events');

const UPLOAD_DIR = path.join(__dirname, 'uploads');

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Guests whose end_date has passed are removed automatically (data + photo).
// Guests without an end_date are left alone (nothing to expire).
function pruneExpiredGuests() {
  const today = todayIso();
  const expired = db.prepare("SELECT * FROM guests WHERE end_date != '' AND end_date < ?").all(today);

  if (expired.length === 0) return;

  const del = db.prepare('DELETE FROM guests WHERE id = ?');
  for (const guest of expired) {
    del.run(guest.id);
    if (guest.photo) {
      fs.unlink(path.join(UPLOAD_DIR, guest.photo), () => {});
    }
    console.log(`Auto-removed expired guest: ${guest.name} (end date ${guest.end_date})`);
  }
  broadcastGuestsChanged();
}

module.exports = { pruneExpiredGuests };
