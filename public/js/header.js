// Draws the page header (logos + optional headline) from /api/header.
// The HTML ships with the two default logos as a fallback, so the header is never
// empty while loading or if the server can't be reached.
(function () {
  const POLL_INTERVAL_MS = 5 * 60 * 1000;
  const ZONES = ['left', 'center', 'right'];

  // settings: { title: {text,size,zone,order}, logos: [{src,alt,height,zone,order}] }
  function render(headerEl, settings) {
    headerEl.textContent = '';
    const zones = {};
    ZONES.forEach((zone) => {
      const div = document.createElement('div');
      div.className = 'hdr-zone hdr-' + zone;
      headerEl.appendChild(div);
      zones[zone] = [];
    });

    (settings.logos || []).forEach((logo, idx) => {
      const img = document.createElement('img');
      img.className = 'logo';
      img.src = logo.src;
      img.alt = logo.alt || 'Logo';
      img.style.height = logo.height + 'px';
      zones[ZONES.includes(logo.zone) ? logo.zone : 'center'].push({ order: logo.order, idx, node: img });
    });

    const title = settings.title;
    if (title && title.text) {
      const node = document.createElement('div');
      node.className = 'site-title';
      node.setAttribute('role', 'heading');
      node.setAttribute('aria-level', '1');
      node.textContent = title.text;
      node.style.fontSize = title.size + 'px';
      zones[ZONES.includes(title.zone) ? title.zone : 'center'].push({ order: title.order, idx: -1, node });
    }

    ZONES.forEach((zone) => {
      zones[zone]
        .sort((a, b) => a.order - b.order || a.idx - b.idx)
        .forEach((item) => headerEl.querySelector('.hdr-' + zone).appendChild(item.node));
    });
  }

  let lastSignature = null;

  async function load() {
    const headerEl = document.getElementById('site-header');
    if (!headerEl) return;
    try {
      const res = await fetch('/api/header', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const settings = await res.json();
      const signature = JSON.stringify(settings);
      if (signature !== lastSignature) {
        lastSignature = signature;
        render(headerEl, settings);
      }
    } catch (err) {
      console.error('Could not load header settings:', err);
    }
  }

  window.SmartHeader = { render, load };

  load();
  setInterval(load, POLL_INTERVAL_MS);
})();
