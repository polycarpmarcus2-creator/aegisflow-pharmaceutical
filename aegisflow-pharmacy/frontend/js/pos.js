import { api, getApiBase, getUser, logout } from './api.js';
import { attachProfilePicture } from './profile-picture.js';
import { mountThemeToggle } from './theme-toggle.js';
import { mountNavigation } from './navigation.js';

const user = getUser();
if (!user) location.href = 'index.html';

const $ = (selector) => {
  if (selector.startsWith('#') || selector.startsWith('.') || selector.startsWith('[')) {
    return document.querySelector(selector);
  }
  return document.getElementById(selector);
};
let scannerStatusTimer = null;
function setScannerLive(message, state = 'ready', resetAfter = 0) {
  const status = $('scannerLiveStatus');
  if (!status) return;
  status.dataset.state = state;
  $('scannerLiveText').textContent = message;
  clearTimeout(scannerStatusTimer);
  if (resetAfter) scannerStatusTimer = window.setTimeout(() => setScannerLive('Scanner input ready', 'ready'), resetAfter);
}
function setInventoryStatus(message, state) {
  const status = $('inventoryStatus');
  if (!status) return;
  status.dataset.state = state;
  $('inventoryStatusText').textContent = message;
}
const money = (n) => Number(n || 0).toFixed(2);
const round = (n) => Math.round(n * 100) / 100;
const modal = (id) => bootstrap.Modal.getOrCreateInstance($(id));

let cart = []; // { productId, name, units, unitId, qty }
let payments = [{ method: 'cash', amount: '', reference: '' }];
let heldId = null;

$('who').textContent = `${user.full_name || user.name || ''} (${user.role})`;
$('greetingName').textContent = user.full_name?.split(' ')[0] || user.name?.split(' ')[0] || 'team';
$('avatarInitials').textContent = (user.full_name || user.name || 'AF').split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
$('railName').textContent = user.full_name || user.username || 'Aegisflow';
$('railInitials').textContent = (user.full_name || user.name || 'AF').split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
attachProfilePicture();
mountNavigation();
mountThemeToggle($('.top-actions'));
$('logoutBtn').onclick = logout;

function show(text, type = 'danger') {
  $('msg').className = `alert alert-${type}`;
  $('msg').textContent = text;
  if (type === 'success') setTimeout(() => $('msg').classList.add('d-none'), 4000);
}

const unitOf = (line) => line.units.find((u) => u.id === line.unitId);
const lineTotal = (line) => round(line.qty * Number(unitOf(line)?.selling_price || 0));
const subtotal = () => round(cart.reduce((s, l) => s + lineTotal(l), 0));

function discount() {
  const type = $('discType').value;
  const value = Number($('discValue').value) || 0;
  if (!type || value <= 0) return null;
  return { type, value };
}

function discountAmount() {
  const d = discount();
  if (!d) return 0;
  return d.type === 'percent' ? round((subtotal() * d.value) / 100) : d.value;
}

const total = () => round(subtotal() - discountAmount());

async function checkShift() {
  const { shifts } = await api('/shifts');
  const open = shifts.find((s) => s.status === 'open' && Number(s.user_id) === Number(user.id));
  if (!open) modal('shiftModal').show();
}

$('openShiftBtn').onclick = async () => {
  try {
    await api('/shifts/open', { method: 'POST', body: { openingCash: Number($('openingCash').value) } });
    modal('shiftModal').hide();
  } catch (e) {
    $('shiftError').textContent = e.message;
  }
};

$('closeShiftBtn').onclick = () => { $('closeResult').innerHTML = ''; modal('closeModal').show(); };

$('closeShiftGo').onclick = async () => {
  try {
    const { shift } = await api('/shifts/close', {
      method: 'POST',
      body: { countedCash: Number($('countedCash').value), notes: $('shiftNotes').value },
    });
    $('closeResult').innerHTML =
      `<div class="alert alert-info">Expected: ${money(shift.expected_cash)}<br>Counted: ${money(shift.counted_cash)}<br>
       <b>Difference: ${money(shift.difference)}</b></div>
       <button class="btn btn-sm btn-dark" onclick="location.reload()">Start a new shift</button>`;
  } catch (e) {
    $('closeResult').innerHTML = `<div class="alert alert-danger">${e.message}</div>`;
  }
};


let timer;
let searchSequence = 0;
let catalogItems = [];
let activeCategory = 'All medicines';
let scannerBurst = 0;
let lastScannerKeyAt = 0;
let scannerIdleTimer = null;
let globalScannerBuffer = '';
let globalScannerLastKeyAt = 0;
let globalScannerKeyCount = 0;
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function renderCategoryFilters() {
  const categories = ['All medicines', ...new Set(catalogItems.map((item) => item.category_name).filter(Boolean))];
  if (activeCategory !== 'All medicines' && !categories.includes(activeCategory)) activeCategory = 'All medicines';
  $('#categoryFilters').innerHTML = categories.map((category) => `<button type="button" class="category-pill ${activeCategory === category ? 'active' : ''}" data-category="${escapeHtml(category)}">${escapeHtml(category)}</button>`).join('');
}

function renderCatalog(items = catalogItems) {
  const query = $('#search').value.trim().toLowerCase();
  const visible = items.filter((item) => (activeCategory === 'All medicines' || item.category_name === activeCategory) && (!query || `${item.name} ${item.generic_name || ''} ${item.category_name || ''}`.toLowerCase().includes(query)));
  $('#catalogCount').textContent = `· ${visible.length} available`;
  $('#catalogHint').textContent = query ? `Search results for “${$('#search').value.trim()}”` : 'Click a medicine card to add it to the current sale';
  $('#results').classList.add('medicine-grid');
  if (!visible.length) {
    $('#results').innerHTML = `<div class="empty-state"><b>${query ? 'No matching medicines' : 'No medicines in this category'}</b>Try another category or check the product catalogue.</div>`;
    return;
  }
  $('#results').innerHTML = visible.map((item, index) => {
    const units = item.units || [];
    const unit = units.find((entry) => entry.is_default || entry.isDefault) || units[0];
    const qty = Number(item.sellable_qty || 0);
    const lowAt = Number(item.reorder_level || 0);
    const status = qty <= 0 ? 'out' : lowAt > 0 && qty <= lowAt ? 'low' : 'good';
    const colors = ['mint', 'peach', 'lilac', 'sky'];
    return `<article class="medicine-card" style="--card-delay:${Math.min(index * 18, 180)}ms"><div class="medicine-card-top"><span class="medicine-art ${colors[index % colors.length]}"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M20 14h24l4 8v30H16V22l4-8Z"/><path d="M20 14h24l4 8H16l4-8Z"/><path d="M23 31h18M23 36h13"/><path d="M32 26v11m-5.5-5.5h11"/></svg></span>${item.requires_prescription ? '<span class="rx-badge">Rx</span>' : ''}</div><div class="medicine-info"><div class="medicine-category">${escapeHtml(item.category_name || 'General')}</div><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.generic_name || item.dosage_form || 'Pharmacy medicine')}${item.strength ? ` · ${escapeHtml(item.strength)}` : ''}</p></div><div class="medicine-stock ${status}"><span></span>${status === 'out' ? 'Out of stock' : status === 'low' ? `${qty} units · Low stock` : `${qty} units · In stock`}</div><div class="medicine-card-bottom"><b>KES ${money(unit?.selling_price || 0)}</b><span>per ${escapeHtml(unit?.unit_name || item.base_unit || 'unit')}</span></div><button class="add-medicine" type="button" data-add-product="${item.id}" ${status === 'out' ? 'disabled' : ''}>＋ &nbsp;Add to sale</button></article>`;
  }).join('');
}

async function loadCatalog(search = '') {
  const requestId = ++searchSequence;
  if (!search) setInventoryStatus('Checking inventory…', 'pending');
  $('#results').classList.add('medicine-grid');
  $('#results').innerHTML = '<div class="results-loading">Loading medicines and current stock…</div>';
  try {
    const query = search ? `?search=${encodeURIComponent(search)}&limit=80` : '?limit=120';
    const stockQuery = search ? `?search=${encodeURIComponent(search)}&limit=80` : '?limit=120';
    const [productData, stockData] = await Promise.all([api(`/products${query}`), api(`/inventory/stock${stockQuery}`)]);
    if (requestId !== searchSequence || $('#search').value.trim() !== search) return;
    const products = productData.products || [];
    const stock = new Map((stockData.stock || []).map((row) => [Number(row.id), row]));
    catalogItems = products.map((product) => ({ ...product, ...(stock.get(Number(product.id)) || {}) }));
    if (!search) setInventoryStatus('Inventory connected', 'live');
    renderCategoryFilters();
    renderCatalog();
  } catch (error) {
    if (requestId !== searchSequence) return;
    $('#catalogHint').textContent = 'Could not load current inventory';
    if (!search) setInventoryStatus('Inventory unavailable', 'error');
    $('#results').innerHTML = `<div class="empty-state"><b>Inventory could not load</b>${escapeHtml(error.message)}<br><button class="quiet-button" type="button" id="retryCatalog">Try again</button></div>`;
  }
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('#categoryFilters [data-category]');
  if (!button) return;
  activeCategory = button.dataset.category;
  renderCategoryFilters();
  renderCatalog();
});
$('#results').addEventListener('click', (event) => {
  if (event.target.closest('#retryCatalog')) return loadCatalog($('#search').value.trim());
  const button = event.target.closest('[data-add-product]');
  if (button) addProduct(Number(button.dataset.addProduct));
});

$('search').oninput = () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const text = $('search').value.trim();
    loadCatalog(text);
  }, 220);
};

async function addScannedBarcode(barcode) {
  clearTimeout(timer);
  searchSequence += 1;
  const code = String(barcode || '').trim();
  if (code.length < 4) {
    setScannerLive('Barcode is too short', 'error', 6000);
    return;
  }
  setScannerLive('Barcode received · looking it up', 'active');
  try {
    const data = await api(`/barcodes/${encodeURIComponent(code)}?enrich=1`);
    if (data.unknown) {
      return showBarcodeLookup(code, data.onlineLookup);
    }
    if (!data.product) throw new Error(data.message || 'This barcode is not registered to a medicine.');
    if (!await addProduct(data.product.id, 1, data.scannedUnit?.id || null)) throw new Error('Medicine could not be added to this sale.');
    $('results').innerHTML = `<div class="scan-success"><span>✓</span><div><b>${data.product.name}</b><small>Barcode ${code} added to this sale</small></div></div>`;
    $('search').value = '';
    setScannerLive('Barcode scanned · added to sale', 'live', 6000);
    return { status: 'added', productName: data.product.name };
  } catch (error) {
    setScannerLive('Scan failed · check barcode or connection', 'error', 8000);
    show(error.message);
    $('search').value = code;
    $('search').focus();
    return { status: 'error', message: error.message };
  }
}

function showBarcodeLookup(code, lookup) {
  const product = lookup?.product;
  const classification = lookup?.classification;
  const labels = {
    medicine: 'Possible medicine',
    health_related: 'Health related',
    non_health: 'Not medicine or health related',
    unknown: 'Could not classify',
  };
  $('search').value = code;
  if (!product) {
    const message = lookup?.status === 'unavailable'
      ? 'Online product lookup is unavailable right now.'
      : lookup?.status === 'rate_limited'
        ? 'Online lookup is briefly paused. Try again shortly.'
        : 'No matching product details were found in the online catalog.';
    $('#results').innerHTML = `<div class="online-lookup-result"><span class="online-lookup-kicker">BARCODE NOT IN YOUR CATALOG</span><h3>${escapeHtml(code)}</h3><p>${escapeHtml(message)} Check the package or register this barcode to a product.</p></div>`;
    setScannerLive(lookup?.status === 'not_found' ? 'No online product match' : 'Online lookup unavailable', 'error', 8000);
    return { status: lookup?.status === 'not_found' ? 'not_found' : 'error', message };
  }

  const isHealthRelated = ['medicine', 'health_related'].includes(classification?.type);
  const detail = [product.brand, product.genericName, product.quantity].filter(Boolean).join(' · ');
  const category = classification?.type ? labels[classification.type] || labels.unknown : labels.unknown;
  const classificationMethod = classification?.aiEnabled
    ? classification.aiFallback ? 'AI unavailable · catalog fallback' : 'AI classification'
    : 'AI not configured · catalog fallback';
  const sourceUrl = /^https:\/\/[a-z0-9.-]+\.org\//i.test(product.sourceUrl || '') ? product.sourceUrl : '';
  const sourceLink = sourceUrl ? `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">View ${escapeHtml(product.sourceName || 'catalog')} record ↗</a>` : '';
  const ppbLink = isHealthRelated ? '<a href="https://ppb.go.ke/products" target="_blank" rel="noopener noreferrer">Check Kenya PPB register ↗</a>' : '';
  const summary = classification?.summary || 'Online catalog details found. Verify the package before use.';
  const confidence = classification?.confidence || 'low';
  $('#results').innerHTML = `<article class="online-lookup-result"><span class="online-lookup-kicker">ONLINE MATCH · NOT IN YOUR CATALOG</span><div class="online-lookup-heading"><h3>${escapeHtml(product.name || 'Unnamed product')}</h3><span class="online-lookup-classification ${isHealthRelated ? 'health' : 'retail'}">${escapeHtml(category)}</span></div>${detail ? `<p class="online-lookup-detail">${escapeHtml(detail)}</p>` : ''}<p>${escapeHtml(summary)}</p><small>${escapeHtml(classificationMethod)} · ${escapeHtml(confidence)} confidence</small><div class="online-lookup-links">${sourceLink}${ppbLink}</div><p class="online-lookup-note">Online data can be incomplete. Check the physical label and verify health products with the official register. This item was not added to the sale.</p></article>`;
  setScannerLive(isHealthRelated ? 'Health product found · verify before sale' : 'Product identified · not added to sale', 'active', 8000);
  return { status: 'identified', productName: product.name || 'Online product', message: category };
}

// Most USB/Bluetooth scanners act like a keyboard and finish each code with Enter.
$('search').addEventListener('keydown', (event) => {
  if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
    const now = performance.now();
    scannerBurst = now - lastScannerKeyAt < 90 ? scannerBurst + 1 : 1;
    lastScannerKeyAt = now;
    if (scannerBurst >= 4) setScannerLive('USB scanner active', 'live', 6000);
    // Some keyboard-wedge scanners do not have Enter configured as a suffix.
    // A short, rapid burst followed by a pause is still a complete scan.
    clearTimeout(scannerIdleTimer);
    scannerIdleTimer = window.setTimeout(() => {
      const code = $('search').value.trim();
      if (scannerBurst >= 4 && code.length >= 4) {
        scannerBurst = 0;
        setScannerLive('Barcode received · looking it up', 'active');
        addScannedBarcode(code);
      }
    }, 180);
  }
  if (event.key === 'Enter' || (event.key === 'Tab' && scannerBurst >= 4)) {
    clearTimeout(scannerIdleTimer);
    scannerBurst = 0;
    event.preventDefault();
    const code = $('search').value.trim();
    if (code) {
      setScannerLive('Barcode received · looking it up', 'active');
      addScannedBarcode(code);
    }
  }
});

// Keyboard wedge scanners send a fast stream of key events. Capture it even
// when the cashier has clicked a non-input control, while leaving normal
// typing in form fields untouched.
document.addEventListener('keydown', (event) => {
  if (event.target === $('search') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target?.tagName) || event.target?.isContentEditable) {
    globalScannerBuffer = '';
    globalScannerKeyCount = 0;
    return;
  }
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  const now = performance.now();
  if (now - globalScannerLastKeyAt > 120) {
    globalScannerBuffer = '';
    globalScannerKeyCount = 0;
  }
  globalScannerLastKeyAt = now;

  if (event.key === 'Enter') {
    const code = globalScannerBuffer.trim();
    const isScannerBurst = globalScannerKeyCount >= 4 && code.length >= 4;
    globalScannerBuffer = '';
    globalScannerKeyCount = 0;
    if (isScannerBurst) {
      event.preventDefault();
      setScannerLive('Barcode received · looking it up', 'active');
      addScannedBarcode(code);
    }
    return;
  }
  if (event.key.length === 1) {
    globalScannerBuffer += event.key;
    globalScannerKeyCount += 1;
    if (globalScannerKeyCount === 4) setScannerLive('USB scanner active', 'live');
  }
});

let cameraStream = null;
let scannerFrame = null;
let scannerActive = false;
let fallbackCameraReader = null;
async function stopCameraScanner() {
  scannerActive = false;
  if (scannerFrame) cancelAnimationFrame(scannerFrame);
  scannerFrame = null;
  fallbackCameraReader?.reset();
  fallbackCameraReader = null;
  cameraStream?.getTracks().forEach((track) => track.stop());
  cameraStream = null;
  $('#scannerVideo').srcObject = null;
}
let pairingRequested = false;
let pairingSessionCode = null;
let pairingPollTimer = null;
let pairingPollBusy = false;
function setPairStatus(message) { $('#pairStatus').textContent = message; }
async function pollPhoneScanner() {
  if (!pairingSessionCode || pairingPollBusy) return;
  pairingPollBusy = true;
  const sessionCode = pairingSessionCode;
  try {
    const result = await api(`/scanners/sessions/${encodeURIComponent(sessionCode)}/poll`);
    if (pairingSessionCode !== sessionCode) return;
    if (result.phoneConnected) {
      setPairStatus('Phone connected. Scan a medicine barcode.');
      setScannerLive('Phone scanner live', 'live');
    }
    for (const scan of result.scans || []) {
      setPairStatus(`Received barcode ${scan.barcode}. Looking it up…`);
      setScannerLive('Barcode received · looking it up', 'active');
      const outcome = await addScannedBarcode(scan.barcode);
      if (scan.scanId) {
        try {
          await api(`/scanners/sessions/${encodeURIComponent(sessionCode)}/scans/${encodeURIComponent(scan.scanId)}/result`, {
            method: 'POST',
            body: outcome || { status: 'error', message: 'The POS could not confirm this scan.' },
          });
          if (outcome?.status === 'added') setPairStatus(`✓ ${outcome.productName} added to this sale.`);
          else if (outcome?.status === 'identified') setPairStatus(`✓ ${outcome.productName} identified online; verify it on the POS.`);
          else if (outcome?.status === 'not_found') setPairStatus('Barcode read, but no product match was found.');
          else if (outcome?.status === 'error') setPairStatus(outcome.message || 'Barcode read, but the POS could not add it.');
        } catch (error) {
          setPairStatus(`Barcode received, but confirmation failed: ${error.message}`);
        }
      }
    }
  } catch (error) {
    if (pairingSessionCode !== sessionCode) return;
    setPairStatus(error.message || 'Could not reach the scanner service.');
    setScannerLive('Phone scanner service unavailable', 'error');
  } finally {
    if (pairingSessionCode === sessionCode) pairingPollBusy = false;
  }
}
async function connectPhoneScanner() {
  if (pairingSessionCode) return;
  const apiOrigin = new URL(getApiBase(), window.location.href);
  setScannerLive('Connecting phone scanner…', 'pending');
  setPairStatus('Creating a secure pairing code…');
  try {
    const session = await api('/scanners/sessions', { method: 'POST', body: {} });
    pairingSessionCode = session.code;
    const phoneUrl = `${apiOrigin.origin}/scan?code=${encodeURIComponent(session.code)}`;
    $('#pairQr').innerHTML = '';
    if (window.QRCode) new QRCode($('#pairQr'), { text: phoneUrl, width: 176, height: 176 });
    else $('#pairQr').innerHTML = `<a href="${escapeHtml(phoneUrl)}" target="_blank" rel="noopener">Open phone scanner</a>`;
    $('#pairQr').dataset.phoneUrl = phoneUrl;
    setPairStatus('Ready to pair. Scan with the phone camera.');
    setScannerLive('Phone scanner ready to pair', 'pending');
    await pollPhoneScanner();
    pairingPollTimer = window.setInterval(pollPhoneScanner, 700);
  } catch (error) {
    setPairStatus(error.message || 'Could not create a scanner pairing code.');
    setScannerLive('Phone scanner setup failed', 'error');
  }
}
async function startCameraScanner() {
  setScannerLive('Starting camera scanner…', 'pending');
  if (!navigator.mediaDevices?.getUserMedia) {
    $('#scannerStatus').textContent = 'Camera access needs a secure HTTPS page and a supported browser. Use a USB scanner or type a barcode and press Enter.';
    setScannerLive('Camera unavailable · HTTPS required', 'error');
    return;
  }
  if (!('BarcodeDetector' in window) && !window.ZXing?.BrowserMultiFormatReader) {
    $('#scannerStatus').textContent = 'Camera scanning is unavailable because this browser could not load a barcode reader. Use a USB scanner or type a barcode and press Enter.';
    setScannerLive('Camera reader unavailable', 'error');
    return;
  }
  try {
    await stopCameraScanner();
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    const video = $('#scannerVideo');
    video.srcObject = cameraStream;
    await video.play();
    scannerActive = true;
    $('#scannerStatus').textContent = 'Camera ready. Hold the barcode inside the frame.';
    setScannerLive('Camera live · aim at a barcode', 'live');
    if (!('BarcodeDetector' in window)) {
      fallbackCameraReader = new ZXing.BrowserMultiFormatReader();
      await fallbackCameraReader.decodeFromStream(cameraStream, video, async (result) => {
        if (!result || !scannerActive) return;
        const barcode = result.getText();
        await stopCameraScanner();
        $('#scannerOverlay').hidden = true;
        await addScannedBarcode(barcode);
      });
      return;
    }
    let detector;
    if (typeof BarcodeDetector.getSupportedFormats === 'function') {
      const supported = await BarcodeDetector.getSupportedFormats();
      const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'].filter((format) => supported.includes(format));
      detector = new BarcodeDetector({ formats });
    } else {
      detector = new BarcodeDetector();
    }
    const detect = async () => {
      if (!scannerActive) return;
      try {
        const codes = await detector.detect(video);
        if (codes.length && codes[0].rawValue) {
          const barcode = codes[0].rawValue;
          await stopCameraScanner();
          $('#scannerOverlay').hidden = true;
          await addScannedBarcode(barcode);
          return;
        }
      } catch {}
      scannerFrame = requestAnimationFrame(detect);
    };
    detect();
  } catch (error) {
    $('#scannerStatus').textContent = error.name === 'NotAllowedError' ? 'Camera permission was blocked. Allow camera access and try again.' : 'Could not start the camera. Try a USB scanner or enter the barcode in search.';
    setScannerLive(error.name === 'NotAllowedError' ? 'Camera permission blocked' : 'Camera could not start', 'error');
  }
}
$('#openScanner').onclick = () => {
  $('#scannerOverlay').hidden = false;
  $('#scannerOverlay').classList.add('phone-pairing-mode');
  $('#phoneScannerPanel').hidden = false;
  if (!pairingRequested) {
    pairingRequested = true;
    connectPhoneScanner();
  }
};
$('#useDeviceCamera').onclick = async () => {
  if (pairingPollTimer) window.clearInterval(pairingPollTimer);
  pairingPollTimer = null;
  const code = pairingSessionCode;
  pairingSessionCode = null;
  pairingPollBusy = false;
  if (code) api(`/scanners/sessions/${encodeURIComponent(code)}`, { method: 'DELETE' }).catch(() => {});
  pairingRequested = false;
  $('#phoneScannerPanel').hidden = true;
  $('#scannerOverlay').classList.remove('phone-pairing-mode');
  $('#scannerTitle').textContent = 'Scan a barcode';
  $('#scannerOverlay').querySelector('.scanner-card > p').textContent = 'Point your camera at a medicine barcode to add it to the sale.';
  startCameraScanner();
};
$('#retryScanner').onclick = startCameraScanner;
$('#closeScanner').onclick = async () => {
  await stopCameraScanner();
  if (pairingPollTimer) window.clearInterval(pairingPollTimer);
  pairingPollTimer = null;
  const code = pairingSessionCode;
  pairingSessionCode = null;
  pairingPollBusy = false;
  if (code) api(`/scanners/sessions/${encodeURIComponent(code)}`, { method: 'DELETE' }).catch(() => {});
  $('#pairQr').innerHTML = '';
  $('#pairQr').dataset.phoneUrl = '';
  $('#phoneScannerPanel').hidden = true;
  pairingRequested = false;
  $('#scannerOverlay').classList.add('phone-pairing-mode');
  $('#scannerTitle').textContent = 'Pair your phone scanner';
  $('#scannerOverlay').querySelector('.scanner-card > p').textContent = 'Scan this code with your phone camera, then allow camera access to scan medicine barcodes.';
  $('#scannerOverlay').hidden = true;
  setScannerLive('Scanner input ready', 'ready');
};
document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    $('#search').focus();
  }
  if (event.key === 'Escape' && !$('#scannerOverlay').hidden) $('#closeScanner').click();
});

async function loadProduct(id) {
  const data = await api(`/products/${id}`);
  const p = data.product || data;
  const units = p.units || p.product_units || [];
  if (!units.length) throw new Error(`${p.name} has no selling units.`);
  return { p, units };
}

async function addProduct(id, qty = 1, unitId = null) {
  try {
    const existing = cart.find((l) => l.productId === id && (!unitId || l.unitId === unitId));
    if (existing) existing.qty += qty;
    else {
      const { p, units } = await loadProduct(id);
      cart.push({ productId: id, name: p.name, units, unitId: unitId || units[0].id, qty });
    }
    $('search').value = '';
    $('results').innerHTML = '';
    $('search').focus();
    render();
    return true;
  } catch (e) { show(e.message); return false; }
}


function render() {
  $('cart').innerHTML = '';
  cart.forEach((line, i) => {
    const tr = document.createElement('tr');
    const options = line.units
      .map((u) => `<option value="${u.id}" ${u.id === line.unitId ? 'selected' : ''}>${u.unit_name} (${money(u.selling_price)})</option>`)
      .join('');
    tr.innerHTML = `<td>${line.name}</td>
      <td><select class="form-select form-select-sm">${options}</select></td>
      <td><input type="number" min="1" class="form-control form-control-sm" value="${line.qty}"></td>
      <td class="text-end">${money(lineTotal(line))}</td>
      <td><button class="btn btn-sm btn-outline-danger">x</button></td>`;
    tr.querySelector('select').onchange = (e) => { line.unitId = Number(e.target.value); render(); };
    tr.querySelector('input').onchange = (e) => { line.qty = Math.max(1, parseInt(e.target.value) || 1); render(); };
    tr.querySelector('button').onclick = () => { cart.splice(i, 1); render(); };
    $('cart').appendChild(tr);
  });

  $('cartEmpty').classList.toggle('d-none', cart.length > 0);
  $('cartCount').textContent = `${cart.reduce((sum, line) => sum + line.qty, 0)} ${cart.reduce((sum, line) => sum + line.qty, 0) === 1 ? 'item' : 'items'}`;
  $('subtotal').textContent = money(subtotal());
  $('total').textContent = money(total());
  const d = discountAmount();
  $('discNote').textContent = d ? `Subtotal ${money(subtotal())}, discount ${money(d)}` : '';
  renderPayments();
}

function renderPayments() {
  $('payments').innerHTML = '';
  payments.forEach((pay, i) => {
    const row = document.createElement('div');
    row.className = 'row g-1 mb-1';
    row.innerHTML = `
      <div class="col-4"><select class="form-select form-select-sm">
        ${['cash', 'mpesa', 'card', 'credit'].map((m) => `<option ${m === pay.method ? 'selected' : ''}>${m}</option>`).join('')}
      </select></div>
      <div class="col-3"><input type="number" min="0" class="form-control form-control-sm" placeholder="Amount" value="${pay.amount}"></div>
      <div class="col-4"><input class="form-control form-control-sm" placeholder="M-Pesa code" value="${pay.reference}"></div>
      <div class="col-1"><button class="btn btn-sm btn-outline-danger">x</button></div>`;
    const [sel, amt, ref] = row.querySelectorAll('select, input');
    sel.onchange = () => { pay.method = sel.value; };
    amt.oninput = () => { pay.amount = amt.value; updateChange(); };
    ref.oninput = () => { pay.reference = ref.value; };
    row.querySelector('button').onclick = () => { payments.splice(i, 1); if (!payments.length) payments.push({ method: 'cash', amount: '', reference: '' }); renderPayments(); };
    $('payments').appendChild(row);
  });
  updateChange();
}

function updateChange() {
  const paid = round(payments.reduce((s, p) => s + (Number(p.amount) || 0), 0));
  const diff = round(paid - total());
  $('changeLine').textContent = !cart.length ? '' : diff >= 0 ? `Change due: KES ${money(diff)}` : `Still to pay: KES ${money(-diff)}`;
}

$('addPay').onclick = () => { payments.push({ method: 'mpesa', amount: '', reference: '' }); renderPayments(); };
$('discType').onchange = $('discValue').oninput = render;
$('rxCheck').onchange = () => $('rxBox').classList.toggle('d-none', !$('rxCheck').checked);

// ---------- Complete / hold ----------
function prescription() {
  if (!$('rxCheck').checked) return undefined;
  const age = $('patientAge').value;
  return {
    patientName: $('patientName').value,
    patientAge: age === '' ? null : Number(age),
    patientPhone: $('patientPhone').value,
    prescriberName: $('prescriberName').value,
    prescriberRegNo: $('prescriberRegNo').value,
    facility: $('facility').value,
  };
}

const items = () => cart.map((l) => ({ productId: l.productId, unitId: l.unitId, quantity: l.qty }));
const customerId = () => ($('customerId').value ? Number($('customerId').value) : null);

$('payBtn').onclick = async () => {
  if (!cart.length) return show('The cart is empty.');
  try {
    const body = {
      items: items(),
      customerId: customerId(),
      payments: payments
        .filter((p) => Number(p.amount) > 0)
        .map((p) => ({ method: p.method, amount: Number(p.amount), reference: p.reference || undefined })),
    };
    const d = discount();
    if (d) body.discount = d;
    const rx = prescription();
    if (rx) body.prescription = rx;

    const { sale, change } = await api('/sales', { method: 'POST', body });
    if (heldId) { await api(`/sales/held/${heldId}`, { method: 'DELETE' }).catch(() => {}); heldId = null; }
    await showReceipt(sale.id, change);
    resetSale();
  } catch (e) { show(e.message); }
};

$('holdBtn').onclick = async () => {
  if (!cart.length) return show('The cart is empty.');
  const label = prompt('Label for this held sale (optional)') || '';
  try {
    await api('/sales/hold', { method: 'POST', body: { items: items(), customerId: customerId(), label } });
    resetSale();
    show('Sale held.', 'success');
  } catch (e) { show(e.message); }
};

$('clearBtn').onclick = resetSale;

function resetSale() {
  cart = [];
  heldId = null;
  payments = [{ method: 'cash', amount: '', reference: '' }];
  ['customerId', 'discValue', 'patientName', 'patientAge', 'patientPhone', 'prescriberName', 'prescriberRegNo', 'facility']
    .forEach((id) => ($(id).value = ''));
  $('discType').value = '';
  $('rxCheck').checked = false;
  $('rxBox').classList.add('d-none');
  render();
}


$('heldBtn').onclick = async () => {
  try {
    const { heldSales } = await api('/sales/held');
    $('heldList').innerHTML = heldSales.length ? '' : 'No held sales.';
    heldSales.forEach((h) => {
      const row = document.createElement('div');
      row.className = 'd-flex justify-content-between border-bottom py-2';
      row.innerHTML = `<span>${h.label || 'Held #' + h.id} (${h.items.length} items)</span>
        <span><button class="btn btn-sm btn-primary">Resume</button>
        <button class="btn btn-sm btn-outline-danger">Delete</button></span>`;
      const [resume, del] = row.querySelectorAll('button');
      resume.onclick = async () => {
        cart = [];
        for (const it of h.items) await addProduct(it.productId, it.quantity, it.unitId);
        $('customerId').value = h.customer_id || '';
        heldId = h.id;
        modal('heldModal').hide();
      };
      del.onclick = async () => { await api(`/sales/held/${h.id}`, { method: 'DELETE' }); row.remove(); };
      $('heldList').appendChild(row);
    });
    modal('heldModal').show();
  } catch (e) { show(e.message); }
};

async function showReceipt(saleId, change) {
  const { receipt: r } = await api(`/sales/${saleId}/receipt`);
  const shop = r.pharmacy || {};
  const line = (a, b) => `<div class="line"><span>${a}</span><span>${b}</span></div>`;

  $('receipt').innerHTML = `
    <div class="text-center">
      <b>${shop.name || ''}</b><br>${shop.address || ''}<br>${shop.phone || ''}<br>
      ${shop.kraPin ? 'PIN: ' + shop.kraPin + '<br>' : ''}
      ${shop.licenceNo ? 'PPB: ' + shop.licenceNo + '<br>' : ''}
    </div>
    <hr>${r.receiptNo} | ${new Date(r.date).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' })}<br>
    Cashier: ${r.cashier}<hr>
    ${r.items.map((i) => `${i.name}<br>` + line(`${i.quantity} ${i.unit} x ${money(i.unitPrice)}`, money(i.lineTotal))).join('')}
    <hr>
    ${line('Subtotal', money(r.subtotal))}
    ${Number(r.discount) ? line('Discount', '-' + money(r.discount)) : ''}
    ${line('<b>TOTAL</b>', '<b>' + money(r.total) + '</b>')}
    ${line('VAT included', money(r.vatIncluded))}<hr>
    ${r.payments.map((p) => line(p.method + (p.reference ? ' ' + p.reference : ''), money(p.amount))).join('')}
    ${change > 0 ? line('Change', money(change)) : ''}
    <hr><div class="text-center">${shop.footer || 'Thank you'}</div>`;
  modal('receiptModal').show();
}

render();
checkShift().catch((e) => show(e.message));
loadCatalog();
requestAnimationFrame(() => $('search')?.focus({ preventScroll: true }));
