(function () {
  const loginView = document.getElementById('login-view');
  const adminView = document.getElementById('admin-view');
  const loginForm = document.getElementById('login-form');
  const loginPassword = document.getElementById('login-password');
  const loginError = document.getElementById('login-error');
  const logoutBtn = document.getElementById('logout-btn');

  const guestForm = document.getElementById('guest-form');
  const guestIdField = document.getElementById('guest-id');
  const formTitle = document.getElementById('form-title');
  const submitBtn = document.getElementById('submit-btn');
  const cancelEditBtn = document.getElementById('cancel-edit-btn');
  const formError = document.getElementById('form-error');
  const photoInput = document.getElementById('field-photo');
  const photoPreview = document.getElementById('photo-preview');
  const photoRequiredHint = document.getElementById('photo-required-hint');

  const guestList = document.getElementById('guest-list');
  const guestCount = document.getElementById('guest-count');
  const pendingSection = document.getElementById('pending-section');
  const pendingList = document.getElementById('pending-list');
  const pendingCount = document.getElementById('pending-count');

  const fields = {
    name: document.getElementById('field-name'),
    start_date: document.getElementById('field-start-date'),
    end_date: document.getElementById('field-end-date'),
    office_number: document.getElementById('field-office-number'),
    email: document.getElementById('field-email'),
    thema: document.getElementById('field-thema'),
    ueber_person: document.getElementById('field-ueber-person'),
    ueber_thema: document.getElementById('field-ueber-thema'),
    sort_order: document.getElementById('field-sort-order'),
  };

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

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

  // The password is asked every time this page is opened or reloaded: an old login is
  // ended first. (The server also ends a login after a few idle minutes, see index.js.)
  async function checkSession() {
    try {
      await fetch('/api/logout', { method: 'POST' });
    } catch (err) {
      // server not reachable: the login form is shown anyway
    }
    showLogin();
  }

  // If the server says "not logged in" (login expired while the page was open), go back
  // to the password form instead of showing an error for every button.
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const res = await originalFetch(...args);
    const url = String(args[0] && args[0].url ? args[0].url : args[0]);
    if (res.status === 401 && url.startsWith('/api/') && !url.startsWith('/api/login')) {
      loginError.textContent = 'You were signed out. Please enter the password again.';
      loginError.hidden = false;
      showLogin();
    }
    return res;
  };

  function showLogin() {
    loginView.hidden = false;
    adminView.hidden = true;
  }

  function showAdmin() {
    loginView.hidden = true;
    adminView.hidden = false;
    loadGuests();
    loadPending();
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.hidden = true;
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: loginPassword.value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sign-in failed.');
      loginPassword.value = '';
      showAdmin();
    } catch (err) {
      loginError.textContent = err.message;
      loginError.hidden = false;
    }
  });

  logoutBtn.addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST' });
    showLogin();
  });

  function resetForm() {
    guestForm.reset();
    guestIdField.value = '';
    fields.sort_order.value = 0;
    formTitle.textContent = 'Add New Guest';
    submitBtn.textContent = 'Add';
    cancelEditBtn.hidden = true;
    photoPreview.hidden = true;
    photoRequiredHint.hidden = false;
    formError.hidden = true;
  }

  cancelEditBtn.addEventListener('click', resetForm);

  function fillFormForEdit(guest) {
    guestIdField.value = guest.id;
    fields.name.value = guest.name;
    fields.start_date.value = guest.start_date;
    fields.end_date.value = guest.end_date;
    fields.office_number.value = guest.office_number;
    fields.email.value = guest.email;
    fields.thema.value = guest.thema;
    fields.ueber_person.value = guest.ueber_person;
    fields.ueber_thema.value = guest.ueber_thema;
    fields.sort_order.value = guest.sort_order;
    photoInput.value = '';
    photoPreview.src = guest.photoUrl;
    photoPreview.hidden = false;
    photoRequiredHint.hidden = true;
    formTitle.textContent = `Edit "${guest.name}"`;
    submitBtn.textContent = 'Save';
    cancelEditBtn.hidden = false;
    formError.hidden = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  guestForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.hidden = true;

    const id = guestIdField.value;
    const formData = new FormData(guestForm);
    formData.delete('photo');
    if (photoInput.files[0]) {
      formData.set('photo', photoInput.files[0]);
    }

    const url = id ? `/api/guests/${id}` : '/api/guests';
    const method = id ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, { method, body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed.');
      resetForm();
      loadGuests();
      loadPending();
    } catch (err) {
      formError.textContent = err.message;
      formError.hidden = false;
    }
  });

  async function loadGuests() {
    const res = await fetch('/api/guests');
    const guests = await res.json();
    guestCount.textContent = guests.length;
    guestList.innerHTML = '';

    guests.forEach((guest) => {
      const row = document.createElement('div');
      row.className = 'guest-row';
      row.innerHTML = `
        <img src="${guest.photoUrl}" alt="${escapeHtml(guest.name)}" />
        <div class="guest-row-info">
          <strong>${escapeHtml(guest.name)}</strong>
          <span>${escapeHtml(formatDateRange(guest.start_date, guest.end_date))} · ${escapeHtml(guest.thema)}</span>
        </div>
        <div class="guest-row-actions">
          <button type="button" class="edit">Edit</button>
          <button type="button" class="delete">Delete</button>
        </div>
      `;
      row.querySelector('.edit').addEventListener('click', () => fillFormForEdit(guest));
      row.querySelector('.delete').addEventListener('click', () => deleteGuest(guest));
      guestList.appendChild(row);
    });
  }

  async function deleteGuest(guest) {
    if (!window.confirm(`Really delete "${guest.name}"?`)) return;
    const res = await fetch(`/api/guests/${guest.id}`, { method: 'DELETE' });
    if (res.ok) {
      loadGuests();
    } else {
      const data = await res.json().catch(() => ({}));
      window.alert(data.error || 'Delete failed.');
    }
  }

  async function loadPending() {
    const res = await fetch('/api/guests/pending');
    const pending = await res.json();
    pendingCount.textContent = pending.length;
    pendingSection.hidden = pending.length === 0;
    pendingList.innerHTML = '';

    pending.forEach((guest) => {
      const row = document.createElement('div');
      row.className = 'guest-row';
      row.innerHTML = `
        <img src="${guest.photoUrl}" alt="${escapeHtml(guest.name)}" />
        <div class="guest-row-info">
          <strong>${escapeHtml(guest.name)}</strong>
          <span>${escapeHtml(formatDateRange(guest.start_date, guest.end_date))} · ${escapeHtml(guest.thema)}</span>
        </div>
        <div class="guest-row-actions">
          <button type="button" class="edit">Edit</button>
          <button type="button" class="approve">Approve</button>
          <button type="button" class="delete">Reject</button>
        </div>
      `;
      row.querySelector('.edit').addEventListener('click', () => fillFormForEdit(guest));
      row.querySelector('.approve').addEventListener('click', () => approveGuest(guest));
      row.querySelector('.delete').addEventListener('click', () => rejectGuest(guest));
      pendingList.appendChild(row);
    });
  }

  async function approveGuest(guest) {
    const res = await fetch(`/api/guests/${guest.id}/approve`, { method: 'POST' });
    if (res.ok) {
      loadPending();
      loadGuests();
    } else {
      const data = await res.json().catch(() => ({}));
      window.alert(data.error || 'Approve failed.');
    }
  }

  async function rejectGuest(guest) {
    if (!window.confirm(`Really reject the submission from "${guest.name}"? This cannot be undone.`)) return;
    const res = await fetch(`/api/guests/${guest.id}`, { method: 'DELETE' });
    if (res.ok) {
      loadPending();
    } else {
      const data = await res.json().catch(() => ({}));
      window.alert(data.error || 'Reject failed.');
    }
  }

  checkSession();
})();
