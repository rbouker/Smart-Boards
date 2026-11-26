// Admin editor for the header (headline + logos). Only the layout values (headline
// text/size/position, logo size/position) wait for "Save header"; adding, replacing
// and removing a logo image happen immediately.
(function () {
  const LIMITS = { logoHeight: [16, 200], titleSize: [12, 96], order: [-99, 99] };

  const previewEl = document.getElementById('hdr-preview');
  const listEl = document.getElementById('hdr-logo-list');
  const messageEl = document.getElementById('hdr-message');
  const titleText = document.getElementById('hdr-title-text');
  const titleSize = document.getElementById('hdr-title-size');
  const titleZone = document.getElementById('hdr-title-zone');
  const titleOrder = document.getElementById('hdr-title-order');

  let state = { title: { text: '', size: 28, zone: 'center', order: 10 }, logos: [] };

  function clamp(value, [min, max], fallback) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function showMessage(text, isError) {
    messageEl.textContent = text;
    messageEl.className = isError ? 'form-error' : 'form-success';
    messageEl.hidden = !text;
  }

  // Take the current form values into `state`.
  function readInputs() {
    state.title = {
      text: titleText.value,
      size: clamp(titleSize.value, LIMITS.titleSize, state.title.size),
      zone: titleZone.value,
      order: clamp(titleOrder.value, LIMITS.order, state.title.order),
    };
    listEl.querySelectorAll('.hdr-logo-row').forEach((row) => {
      const logo = state.logos.find((l) => l.id === row.dataset.id);
      if (!logo) return;
      logo.height = clamp(row.querySelector('[data-field="height"]').value, LIMITS.logoHeight, logo.height);
      logo.zone = row.querySelector('[data-field="zone"]').value;
      logo.order = clamp(row.querySelector('[data-field="order"]').value, LIMITS.order, logo.order);
    });
  }

  function renderPreview() {
    window.SmartHeader.render(previewEl, state);
  }

  function zoneSelect(value) {
    const options = [['left', 'Left'], ['center', 'Center'], ['right', 'Right']]
      .map(([v, label]) => `<option value="${v}"${v === value ? ' selected' : ''}>${label}</option>`)
      .join('');
    return `<select data-field="zone">${options}</select>`;
  }

  // Fill the form from `state`.
  function renderEditor() {
    titleText.value = state.title.text;
    titleSize.value = state.title.size;
    titleZone.value = state.title.zone;
    titleOrder.value = state.title.order;

    listEl.textContent = '';
    if (state.logos.length === 0) {
      const p = document.createElement('p');
      p.className = 'field-hint';
      p.textContent = 'No logos. Add one below.';
      listEl.appendChild(p);
    }
    state.logos.forEach((logo) => {
      const row = document.createElement('div');
      row.className = 'hdr-logo-row';
      row.dataset.id = logo.id;
      row.innerHTML = `
        <img class="hdr-thumb" alt="" />
        <div class="hdr-logo-fields">
          <label class="hdr-field">Height (px) <input type="number" data-field="height" min="16" max="200" value="${logo.height}" /></label>
          <label class="hdr-field">Position ${zoneSelect(logo.zone)}</label>
          <label class="hdr-field">Order <input type="number" data-field="order" min="-99" max="99" value="${logo.order}" /></label>
        </div>
        <div class="hdr-logo-actions">
          <label class="secondary-button hdr-file-btn">Replace image
            <input type="file" data-replace accept="image/png,image/jpeg,image/webp,image/gif" hidden />
          </label>
          <button type="button" class="secondary-button hdr-remove">Remove</button>
        </div>`;
      const thumb = row.querySelector('.hdr-thumb');
      thumb.src = logo.src;
      thumb.alt = logo.alt || 'Logo';
      listEl.appendChild(row);
    });
  }

  // Take the server's answer: it decides WHICH logos exist and their images, while
  // layout values typed but not yet saved are kept.
  function adopt(server, { keepLocal }) {
    const local = new Map(state.logos.map((l) => [l.id, l]));
    const keptTitle = state.title;
    state = {
      title: keepLocal ? keptTitle : server.title,
      logos: server.logos.map((l) => {
        const mine = keepLocal ? local.get(l.id) : null;
        return mine ? { ...l, height: mine.height, zone: mine.zone, order: mine.order } : l;
      }),
    };
    renderEditor();
    renderPreview();
  }

  async function api(method, url, body) {
    const options = { method, headers: {} };
    if (body instanceof FormData) {
      options.body = body;
    } else if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error('Please sign in again.');
    if (!res.ok) throw new Error(data.error || 'Request failed.');
    return data;
  }

  async function load() {
    try {
      adopt(await api('GET', '/api/header'), { keepLocal: false });
    } catch (err) {
      showMessage('Could not load the header settings: ' + err.message, true);
    }
  }

  async function uploadLogo(file, url) {
    readInputs();
    const form = new FormData();
    form.append('logo', file);
    showMessage('Uploading...', false);
    try {
      adopt(await api('POST', url, form), { keepLocal: true });
      showMessage('Image saved. Remember to press "Save header" for size/position changes.', false);
    } catch (err) {
      showMessage(err.message, true);
    }
  }

  // live preview while typing / choosing
  [titleText, titleSize, titleZone, titleOrder].forEach((el) => el.addEventListener('input', () => { readInputs(); renderPreview(); }));
  listEl.addEventListener('input', () => { readInputs(); renderPreview(); });

  listEl.addEventListener('change', (e) => {
    if (!e.target.matches('[data-replace]') || !e.target.files[0]) return;
    const id = e.target.closest('.hdr-logo-row').dataset.id;
    uploadLogo(e.target.files[0], `/api/header/logos/${id}/image`);
    e.target.value = '';
  });

  listEl.addEventListener('click', async (e) => {
    if (!e.target.matches('.hdr-remove')) return;
    if (!window.confirm('Remove this logo?')) return;
    const id = e.target.closest('.hdr-logo-row').dataset.id;
    readInputs();
    try {
      adopt(await api('DELETE', `/api/header/logos/${id}`), { keepLocal: true });
      showMessage('Logo removed.', false);
    } catch (err) {
      showMessage(err.message, true);
    }
  });

  document.getElementById('hdr-add-logo').addEventListener('change', (e) => {
    if (!e.target.files[0]) return;
    uploadLogo(e.target.files[0], '/api/header/logos');
    e.target.value = '';
  });

  document.getElementById('hdr-save').addEventListener('click', async () => {
    readInputs();
    try {
      const saved = await api('PUT', '/api/header', {
        title: state.title,
        logos: state.logos.map(({ id, height, zone, order }) => ({ id, height, zone, order })),
      });
      adopt(saved, { keepLocal: false });
      showMessage('Saved. The boards pick it up within 5 minutes.', false);
    } catch (err) {
      showMessage(err.message, true);
    }
  });

  document.getElementById('hdr-reset').addEventListener('click', async () => {
    if (!window.confirm('Reset the header to the original (two default logos, no headline)? Uploaded logos are deleted.')) return;
    try {
      adopt(await api('POST', '/api/header/reset'), { keepLocal: false });
      showMessage('Header reset to default.', false);
    } catch (err) {
      showMessage(err.message, true);
    }
  });

  load();
})();
