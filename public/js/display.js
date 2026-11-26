(function () {
  const POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
  const NIGHTLY_RELOAD_HOUR = 3; // full reload at 3am (kiosk robustness)

  const PLACEHOLDER_COUNT = 8; // purely visual, not a hard cap on real guests

  const gallery = document.getElementById('gallery');
  const overlay = document.getElementById('overlay');
  const overlayClose = document.getElementById('overlay-close');
  const overlayPhoto = document.getElementById('overlay-photo');
  const overlayName = document.getElementById('overlay-name');
  const overlayZeitraum = document.getElementById('overlay-zeitraum');
  const overlayThema = document.getElementById('overlay-thema');
  const overlayPersonText = document.getElementById('overlay-person-text');
  const overlayThemaText = document.getElementById('overlay-thema-text');
  const overlayOffice = document.getElementById('overlay-office');
  const overlayOfficeValue = document.getElementById('overlay-office-value');

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function formatDate(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return '';
    return `${d} ${MONTHS[m - 1]} ${y}`;
  }

  function formatDateRange(start, end) {
    if (start && end) return `${formatDate(start)} – ${formatDate(end)}`;
    return formatDate(start || end);
  }

  function buildContactHtml(officeNumber, email) {
    const parts = [];
    if (officeNumber) parts.push(`Office ${escapeHtml(officeNumber)}`);
    if (email) parts.push(`<a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>`);
    return parts.join(' &middot; ');
  }

  let lastSignature = null; // forces the very first render even when the guest list is empty
  let guests = [];

  function signatureOf(list) {
    return list.map((g) => `${g.id}:${g.updated_at}`).join('|');
  }

  // ----- Fit-to-screen layout -----
  // Picks rows x columns so that all guests fill the free screen area (below the header,
  // above the QR codes): few guests -> big cards, many guests -> small cards. Photos always
  // keep the same shape (PHOTO_ASPECT) - never stretched, never squeezed into odd boxes.
  // Two card shapes, whichever shows the photos biggest: "tall" (photo on top, text below)
  // and "wide" (photo left, text right). Sets --card-w/--card-h/--f/--row-gap/--col-gap.
  const PHOTO_ASPECT = 0.8; // photo width / height: 0.8 = 4:5 portrait, 1 = square
  const TALL_INFO_PX = 80; // approx. height of the text block under a photo at text scale 1
  const WIDE_TEXT_MIN_PX = 110; // least width for the text beside a photo
  const WIDE_INFO_PX = 100; // approx. height of the text block beside a photo at text scale 1
  const MAX_FIT_GUESTS = 120; // beyond this the cards would be unreadable -> plain scrolling grid
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const tallTextScale = (photoW) => clamp(photoW / 115, 0.85, 2.4);

  function bestLayout(n, width, height, gap) {
    let best = null;
    for (let rows = 1; rows <= n; rows++) {
      const cols = Math.ceil(n / rows);
      if (Math.ceil(n / cols) !== rows) continue; // would leave an empty row

      const cellW = Math.floor((width - (cols - 1) * gap) / cols);
      const cellH = Math.floor((height - (rows - 1) * gap) / rows);
      if (cellW < 60 || cellH < 80) continue;

      // tall card: widest photo whose card (photo + text) still fits into the cell
      const tallHeight = (s) => s / PHOTO_ASPECT + TALL_INFO_PX * tallTextScale(s);
      let s = cellW;
      if (tallHeight(s) > cellH) {
        let lo = 0;
        let hi = cellW;
        for (let i = 0; i < 24; i++) {
          const mid = (lo + hi) / 2;
          if (tallHeight(mid) <= cellH) lo = mid;
          else hi = mid;
        }
        s = Math.floor(lo);
      }
      if (s >= 40) {
        const score = (s * s) / PHOTO_ASPECT;
        if (!best || score > best.score) {
          best = { score, mode: 'tall', cols, rows, cardW: s, cardH: 0, f: tallTextScale(s) };
        }
      }

      // wide card: tallest photo whose card (photo + text column) still fits into the cell;
      // the text column must be wide enough for the text size that belongs to that photo
      const wideTextScale = (h) => clamp(h / 260, 0.85, 2.4);
      const wideWidth = (h) => h * PHOTO_ASPECT + 2 + WIDE_TEXT_MIN_PX * wideTextScale(h);
      let photoH = cellH - 2;
      if (wideWidth(photoH) > cellW) {
        let lo = 0;
        let hi = cellH - 2;
        for (let i = 0; i < 24; i++) {
          const mid = (lo + hi) / 2;
          if (wideWidth(mid) <= cellW) lo = mid;
          else hi = mid;
        }
        photoH = lo;
      }
      photoH = Math.floor(photoH);
      if (photoH >= 60) {
        const photoW = photoH * PHOTO_ASPECT;
        const textW = cellW - photoW - 2;
        const f = Math.min(2.4, textW / WIDE_TEXT_MIN_PX, photoH / WIDE_INFO_PX);
        if (f >= 0.8) {
          const score = photoW * photoH;
          if (!best || score > best.score) {
            best = { score, mode: 'wide', cols, rows, cardW: cellW, cardH: photoH + 2, f };
          }
        }
      }
    }
    return best;
  }

  function markTruncatedText() {
    gallery.querySelectorAll('.card-thema').forEach((el) => {
      el.classList.remove('is-truncated');
      if (el.scrollHeight > el.clientHeight + 1) {
        el.classList.add('is-truncated');
      }
    });
  }

  function layoutGallery() {
    const count = guests.length;
    const resetLayout = () => {
      gallery.classList.remove('is-fit');
      gallery.style.height = '';
      gallery.style.marginTop = '';
      gallery.removeAttribute('data-mode');
    };
    if (count === 0 || count > MAX_FIT_GUESTS) {
      resetLayout();
      return;
    }

    const gap = clamp(Math.round(window.innerWidth * 0.007), 6, 16);
    gallery.style.marginTop = `${gap}px`; // set before measuring, so "top" already includes it

    // free area: from the top of the gallery down to the QR code box (which floats bottom right)
    const top = gallery.getBoundingClientRect().top + window.scrollY;
    const qr = document.getElementById('submit-qr');
    const qrTop = qr ? qr.getBoundingClientRect().top : window.innerHeight;
    const bottom = Math.min(window.innerHeight, qrTop) - gap;
    const height = Math.floor(bottom - top - gap);
    const width = Math.floor(window.innerWidth - 2 * gap);

    const layout = height > 100 ? bestLayout(count, width, height, gap) : null;
    if (!layout) {
      resetLayout();
      return;
    }

    gallery.classList.add('is-fit');
    gallery.dataset.mode = layout.mode;
    gallery.style.height = `${height}px`;
    gallery.style.setProperty('--photo-aspect', String(PHOTO_ASPECT));

    // The text height is only estimated, so measure the real cards and shrink a little
    // if they do not fit; then spread the remaining space evenly between rows and columns.
    let shrink = 1;
    for (let attempt = 0; attempt < 10; attempt++) {
      gallery.style.setProperty('--card-w', `${Math.floor(layout.cardW * shrink)}px`);
      gallery.style.setProperty('--card-h', `${Math.floor(layout.cardH * shrink)}px`);
      gallery.style.setProperty('--f', Math.max(0.8, layout.f * shrink).toFixed(3));
      gallery.style.setProperty('--row-gap', `${gap}px`);
      gallery.style.setProperty('--col-gap', `${gap}px`);

      const cards = Array.from(gallery.querySelectorAll('.card'));
      const cardW = Math.max(...cards.map((c) => c.offsetWidth));
      const cardH = Math.max(...cards.map((c) => c.offsetHeight));
      const usedH = layout.rows * cardH + (layout.rows - 1) * gap;
      if (usedH <= height + 1) {
        const rowGap = Math.max(gap, Math.floor((height - layout.rows * cardH) / (layout.rows + 1)));
        const colGap = Math.max(gap, Math.floor((window.innerWidth - layout.cols * cardW) / (layout.cols + 1)));
        gallery.style.setProperty('--row-gap', `${rowGap}px`);
        gallery.style.setProperty('--col-gap', `${colGap}px`);
        break;
      }
      shrink *= 0.94;
    }
    markTruncatedText();
  }

  let layoutQueued = false;
  function queueLayout() {
    if (layoutQueued) return;
    layoutQueued = true;
    // setTimeout, not requestAnimationFrame: browsers pause animation frames in
    // background/hidden tabs, and a kiosk page must always end up laid out.
    setTimeout(() => {
      layoutQueued = false;
      layoutGallery();
    }, 30);
  }

  function renderGallery(list) {
    gallery.innerHTML = '';

    if (list.length === 0) {
      for (let i = 0; i < PLACEHOLDER_COUNT; i++) {
        const placeholder = document.createElement('div');
        placeholder.className = 'card card-placeholder';
        placeholder.innerHTML = `
          <div class="card-placeholder-photo">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2v10h14V7H5zm2 8 3.5-4.5 2.5 3L16 9l4 6H7z"/></svg>
          </div>
          <div class="card-info">
            <span class="placeholder-line placeholder-line-name"></span>
            <span class="placeholder-line placeholder-line-thema"></span>
          </div>
        `;
        gallery.appendChild(placeholder);
      }
      queueLayout(); // empty list: back to the plain grid of placeholders
      return;
    }

    list.forEach((guest, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card';
      card.style.animationDelay = `${Math.min(index * 40, 400)}ms`;
      card.setAttribute('aria-label', `Show ${guest.name}`);
      card.innerHTML = `
        <img class="card-photo" src="${guest.photoUrl}" alt="${escapeHtml(guest.name)}" loading="lazy" />
        <div class="card-info">
          <h2 class="card-name">${escapeHtml(guest.name)}</h2>
          <p class="card-zeitraum">${escapeHtml(formatDateRange(guest.start_date, guest.end_date))}</p>
          <p class="card-thema">${escapeHtml(guest.thema)}</p>
        </div>
      `;
      card.addEventListener('click', () => openOverlay(guest));
      gallery.appendChild(card);
    });

    markTruncatedText();
    queueLayout();
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  const OVERLAY_TRANSITION_MS = 220;
  let closeTimer = null;

  function openOverlay(guest) {
    clearTimeout(closeTimer);
    overlayPhoto.src = guest.photoUrl;
    overlayPhoto.alt = guest.name;
    overlayName.textContent = guest.name;
    overlayZeitraum.textContent = formatDateRange(guest.start_date, guest.end_date);
    overlayThema.textContent = guest.thema;
    overlayPersonText.textContent = guest.ueber_person;
    overlayThemaText.textContent = guest.ueber_thema;
    const contactHtml = buildContactHtml(guest.office_number, guest.email);
    if (contactHtml) {
      overlayOfficeValue.innerHTML = contactHtml;
      overlayOffice.hidden = false;
    } else {
      overlayOffice.hidden = true;
    }
    overlay.hidden = false;
    document.body.classList.add('overlay-open');
    setTimeout(() => overlay.classList.add('is-visible'), 0);
  }

  function closeOverlay() {
    overlay.classList.remove('is-visible');
    document.body.classList.remove('overlay-open');
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      overlay.hidden = true;
    }, OVERLAY_TRANSITION_MS);
  }

  overlayClose.addEventListener('click', closeOverlay);
  // A tap anywhere closes the detail view (the X is far away on a big board) - except on links
  overlay.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    closeOverlay();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeOverlay();
  });

  async function loadGuests() {
    try {
      const res = await fetch('/api/guests', { cache: 'no-store' });
      if (!res.ok) throw new Error('Network error');
      const data = await res.json();
      const signature = signatureOf(data);
      if (signature !== lastSignature) {
        lastSignature = signature;
        guests = data;
        renderGallery(guests);
      }
    } catch (err) {
      console.error('Could not load guests:', err);
    }
  }

  function scheduleNightlyReload() {
    const now = new Date();
    const next = new Date(now);
    next.setHours(NIGHTLY_RELOAD_HOUR, 0, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    const msUntil = next.getTime() - now.getTime();
    setTimeout(() => window.location.reload(), msUntil);
  }

  function enableFullscreenOnFirstTouch() {
    const requestFullscreen =
      document.documentElement.requestFullscreen ||
      document.documentElement.webkitRequestFullscreen ||
      document.documentElement.msRequestFullscreen;

    if (!requestFullscreen) return;

    function goFullscreen() {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        try {
          const result = requestFullscreen.call(document.documentElement);
          if (result && typeof result.catch === 'function') {
            result.catch(() => {});
          }
        } catch (err) {
          // Fullscreen was denied by the browser - not a problem, page stays usable normally
        }
      }
      document.removeEventListener('click', goFullscreen);
      document.removeEventListener('touchstart', goFullscreen);
    }

    document.addEventListener('click', goFullscreen);
    document.addEventListener('touchstart', goFullscreen);
  }

  // The "join the WiFi" QR code only exists when WIFI_SSID is set on the server
  // (the endpoint 404s otherwise, so the image never loads and stays hidden).
  const wifiQr = document.getElementById('wifi-qr');
  const wifiQrImg = document.getElementById('wifi-qr-img');
  wifiQrImg.addEventListener('load', () => {
    wifiQr.hidden = false;
    document.getElementById('submit-qr-label').innerHTML = '<strong>2.</strong> Scan to submit<br />your profile';
  });
  wifiQrImg.src = '/api/wifi-qrcode.svg';

  // re-fit when the window changes, when the header changes height (logos loading, new
  // headline) or when the QR box changes size (WiFi QR code appearing)
  window.addEventListener('resize', queueLayout);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(queueLayout);
    observer.observe(document.getElementById('site-header'));
    observer.observe(document.getElementById('submit-qr'));
  }

  // Live updates: the server announces every change to the guest list (e.g. an approval
  // in /admin), so new guests show up within a second. EventSource reconnects by itself;
  // after a reconnect we reload once to catch up on anything missed meanwhile.
  function listenForGuestChanges() {
    if (typeof EventSource !== 'function') return; // very old browser: the poll below still works
    const source = new EventSource('/api/guests/stream');
    let wasDisconnected = false;
    source.addEventListener('guests', loadGuests);
    source.addEventListener('open', () => {
      if (wasDisconnected) loadGuests();
      wasDisconnected = false;
    });
    source.addEventListener('error', () => {
      wasDisconnected = true;
    });
  }

  loadGuests();
  listenForGuestChanges();
  setInterval(loadGuests, POLL_INTERVAL_MS); // safety net in case the live connection is blocked
  scheduleNightlyReload();
  enableFullscreenOnFirstTouch();
})();
