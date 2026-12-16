const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

const settingsFields = [
  { key: 'pharmacyName', label: 'Pharmacy name', type: 'text', required: true, max: 100 },
  { key: 'phone', label: 'Contact phone', type: 'tel', max: 20 },
  { key: 'address', label: 'Business address', type: 'text', max: 300 },
  { key: 'kraPin', label: 'KRA PIN', type: 'text', max: 20 },
  { key: 'ppbLicenceNo', label: 'PPB licence number', type: 'text', max: 50 },
  { key: 'vatRate', label: 'VAT rate (%)', type: 'number', min: 0, max: 100, step: '0.01' },
  { key: 'maxCashierDiscountPercent', label: 'Maximum cashier discount (%)', type: 'number', min: 0, max: 100, step: '0.01' },
  { key: 'expiryAlertDays', label: 'Expiry alert window (days)', type: 'number', min: 1, max: 730, step: 1 },
  { key: 'receiptFooter', label: 'Receipt footer message', type: 'textarea', max: 300 },
];

function renderSettings() {
  return `<div class="special-page settings-page">
    <div class="special-page-intro"><div><span class="eyebrow">PHARMACY CONFIGURATION</span><h2>Make Aegisflow yours</h2><p>Manage the business details used across checkout, stock alerts and customer receipts.</p></div><span class="settings-state" id="settingsState" role="status">Loading settings…</span></div>
    <form id="settingsForm" class="settings-layout">
      <section class="settings-card"><header><span class="settings-index">01</span><div><h3>Business identity</h3><p>These details identify your pharmacy on reports and receipts.</p></div></header><div class="settings-fields">${settingsFields.slice(0, 5).map((field) => `<label class="settings-field"><span>${field.label}${field.required ? ' <b aria-hidden="true">*</b>' : ''}</span><input name="${field.key}" type="${field.type}" maxlength="${field.max}" ${field.required ? 'required' : ''} autocomplete="off"></label>`).join('')}</div></section>
      <section class="settings-card"><header><span class="settings-index">02</span><div><h3>Checkout and stock controls</h3><p>Set the tax, discount and expiry rules applied at the counter.</p></div></header><div class="settings-fields settings-fields-two">${settingsFields.slice(5, 8).map((field) => `<label class="settings-field"><span>${field.label}</span><input name="${field.key}" type="${field.type}" min="${field.min}" max="${field.max}" step="${field.step}"></label>`).join('')}<label class="settings-switch"><span><b>eTIMS enabled</b><small>Mark sales for electronic tax invoicing.</small></span><input name="etimsEnabled" type="checkbox"><i aria-hidden="true"></i></label></div></section>
      <section class="settings-card settings-receipt"><header><span class="settings-index">03</span><div><h3>Receipt message</h3><p>A short note printed at the bottom of each customer receipt.</p></div></header><label class="settings-field"><span>Footer message</span><textarea name="receiptFooter" maxlength="300" rows="3" placeholder="Thank you. Get well soon."></textarea></label></section>
      <div class="settings-actions"><p id="settingsNotice" role="status" aria-live="polite"></p><button class="form-submit" id="saveSettings" type="submit">Save settings</button></div>
    </form>
    <p class="settings-permission" id="settingsPermission" hidden>Only an administrator can change pharmacy settings. Contact your administrator if these details need updating.</p>
  </div>`;
}

function renderFaq() {
  const questions = [
    ['How do I start a sale?', 'Open Point of sale, search for a medicine or scan its registered barcode, then add it to the sale. Confirm the quantity and payment before completing the transaction.'],
    ['How can I use a USB barcode scanner?', 'Connect a keyboard-style USB or Bluetooth scanner, click the medicine search box and scan. The scanner types the barcode and sends Enter; the barcode must be registered to a product first.'],
    ['Why is camera scanning unavailable?', 'Camera scanning needs a secure HTTPS page, a browser with camera support, and permission to use the camera. Allow camera access in the browser, then choose Scan with camera again.'],
    ['How do I pair a phone as a scanner?', 'In the POS scanner window choose Use a phone as scanner. Once the pairing code appears, scan it with the phone and allow camera access on the phone. Keep the POS window open while scanning.'],
    ['Why does a scanned barcode say it is unknown?', 'The barcode needs to be saved against the correct product and selling unit in the product catalogue. Ask an administrator or pharmacist to register it, then scan again.'],
    ['Where do stock and expiry alerts come from?', 'Stock views use recorded inventory and batch data. Record received purchases and stock adjustments promptly; expiry alerts use the alert window configured in Settings.'],
    ['Who can change pharmacy settings?', 'Settings are administrator-only. Other staff can view the page, while only an administrator can save changes.'],
    ['What should I do if the POS cannot connect?', 'Check that the internet connection is available and sign in again if your session expired. If the POS still cannot load products or pair a phone scanner, contact your system administrator to check the backend deployment.'],
  ];
  return `<div class="special-page faq-page"><div class="special-page-intro"><div><span class="eyebrow">HELP CENTRE</span><h2>Frequently asked questions</h2><p>Quick answers for everyday pharmacy workflows.</p></div><a class="special-contact" href="users.html">View team <span aria-hidden="true">↗</span></a></div><div class="faq-layout"><section class="faq-list" aria-label="Frequently asked questions">${questions.map(([question, answer], index) => `<details class="faq-item" ${index === 0 ? 'open' : ''}><summary><span>${escapeHtml(question)}</span><b aria-hidden="true">+</b></summary><p>${escapeHtml(answer)}</p></details>`).join('')}</section><aside class="faq-help-card"><span class="faq-help-icon" aria-hidden="true">?</span><h3>Need a hand?</h3><p>Your pharmacy administrator can help with account access, device pairing and setup questions.</p><a href="users.html">Go to team</a></aside></div></div>`;
}

function renderAbout() {
  return `<div class="special-page about-page"><section class="about-hero"><div class="about-mark"><img src="../assets/images/aegisflow-brand.jpeg" alt="Aegisflow Systems logo"></div><div><span class="eyebrow">ABOUT AEGISFLOW</span><h2>Pharmacy operations, brought together.</h2><p>Aegisflow is a pharmacy management workspace for running counter sales and keeping daily stock operations organized in one place.</p></div></section><div class="about-feature-grid"><article class="about-feature"><span>01</span><h3>Serve customers</h3><p>Search medicines, scan registered barcodes, manage a sale and record its payment at the counter.</p></article><article class="about-feature"><span>02</span><h3>Keep stock visible</h3><p>Review products, batches, expiry dates, purchases, stock counts and adjustments from connected workspace pages.</p></article><article class="about-feature"><span>03</span><h3>Coordinate the team</h3><p>Manage customer and supplier records, prescriptions, shifts, reports and staff access according to assigned roles.</p></article></div><section class="about-note"><div><span class="eyebrow">BUILT FOR THE COUNTER</span><h3>Clear records. Confident service.</h3><p>Aegisflow helps pharmacy teams follow their day from receiving stock through dispensing and closing a shift. Keep product, batch and payment records up to date for reliable operations.</p></div><a class="form-submit about-pos-link" href="../pos.html">Open the POS</a></section><p class="about-version">Aegisflow Pharmacy · Operations workspace</p></div>`;
}

function isAdministrator(user) {
  const roles = Array.isArray(user.roles) ? user.roles : [user.role];
  return roles.some((role) => String(typeof role === 'object' ? role.name || role.role : role || '').toLowerCase() === 'admin');
}

async function initSettings(user, api) {
  const form = document.querySelector('#settingsForm');
  const state = document.querySelector('#settingsState');
  const notice = document.querySelector('#settingsNotice');
  const admin = isAdministrator(user);
  const controls = [...form.querySelectorAll('input,textarea')];
  controls.forEach((control) => { control.disabled = !admin; });
  document.querySelector('#saveSettings').hidden = !admin;
  document.querySelector('#settingsPermission').hidden = admin;

  const setStatus = (text, type = '') => {
    state.textContent = text;
    state.dataset.state = type;
  };
  try {
    const response = await api('/settings');
    const settings = response.settings || {};
    for (const field of settingsFields) {
      const input = form.elements.namedItem(field.key);
      if (input) input.value = settings[field.key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)] ?? '';
    }
    form.elements.etimsEnabled.checked = Boolean(settings.etims_enabled);
    setStatus('Settings loaded', 'success');
  } catch (error) {
    setStatus('Could not load settings', 'error');
    notice.textContent = error.message;
    notice.dataset.state = 'error';
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!admin) return;
    const body = Object.fromEntries(settingsFields.slice(0, 8).map((field) => {
      const raw = form.elements.namedItem(field.key).value;
      return [field.key, field.type === 'number' ? Number(raw) : raw.trim()];
    }));
    body.receiptFooter = form.elements.receiptFooter.value.trim();
    body.etimsEnabled = form.elements.etimsEnabled.checked;
    const button = document.querySelector('#saveSettings');
    button.disabled = true;
    button.textContent = 'Saving…';
    notice.textContent = '';
    try {
      const response = await api('/settings', { method: 'PATCH', body });
      const updated = response.settings || {};
      if (updated.updated_at) setStatus(`Saved ${new Date(updated.updated_at).toLocaleString()}`, 'success');
      else setStatus('Settings saved', 'success');
      notice.textContent = 'Your pharmacy settings have been saved.';
      notice.dataset.state = 'success';
    } catch (error) {
      setStatus('Save failed', 'error');
      notice.textContent = error.message;
      notice.dataset.state = 'error';
    } finally {
      button.disabled = false;
      button.textContent = 'Save settings';
    }
  });
}

export function mountSpecialPage(page, user, api) {
  const content = document.querySelector('.page-content');
  if (!content) return false;
  if (page === 'settings') {
    content.innerHTML = renderSettings();
    initSettings(user, api);
    return true;
  }
  if (page === 'faq') {
    content.innerHTML = renderFaq();
    return true;
  }
  if (page === 'about') {
    content.innerHTML = renderAbout();
    return true;
  }
  return false;
}
