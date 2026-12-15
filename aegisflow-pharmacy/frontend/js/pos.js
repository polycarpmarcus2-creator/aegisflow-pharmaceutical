import { api, getUser, logout } from './api.js';

const user = getUser();
if (!user) location.href = 'index.html';

const $ = (id) => document.getElementById(id);
const money = (n) => Number(n || 0).toFixed(2);
const round = (n) => Math.round(n * 100) / 100;
const modal = (id) => bootstrap.Modal.getOrCreateInstance($(id));

let cart = []; // { productId, name, units, unitId, qty }
let payments = [{ method: 'cash', amount: '', reference: '' }];
let heldId = null;

$('who').textContent = `${user.full_name || user.name || ''} (${user.role})`;
$('greetingName').textContent = user.full_name?.split(' ')[0] || user.name?.split(' ')[0] || 'team';
$('avatarInitials').textContent = (user.full_name || user.name || 'AF').split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
$('greetingName').textContent = user.full_name?.split(' ')[0] || user.name?.split(' ')[0] || 'team';
$('avatarInitials').textContent = (user.full_name || user.name || 'AF').split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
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
$('search').oninput = () => {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const text = $('search').value.trim();
    if (!text) { $('results').innerHTML = ''; return; }
    try {
      const data = await api(`/products?search=${encodeURIComponent(text)}`);
      const list = data.products || data.items || data;
      $('results').innerHTML = '';
      list.slice(0, 8).forEach((p) => {
        const row = document.createElement('button');
        row.className = 'list-group-item list-group-item-action result-row';
        const units = p.units || p.product_units || [];
        const unit = units.find((item) => item.is_default || item.isDefault) || units[0];
        const stock = Number(p.stock ?? p.quantity_in_stock ?? p.quantityInStock ?? 0);
        row.innerHTML = `<strong>${p.name || 'Medicine'}</strong><small>${p.generic_name || p.genericName || p.category_name || p.category || 'Pharmacy medicine'}${p.requires_prescription || p.prescription_required ? ' · Rx' : ''}</small><span class="result-meta"><span class="result-price">KES ${money(unit?.selling_price ?? unit?.sellingPrice)}</span><span class="result-stock ${stock <= 0 ? 'out' : stock <= 8 ? 'low' : ''}">${stock <= 0 ? 'Check stock' : stock <= 8 ? `Low · ${stock} left` : `${stock} in stock`}</span></span>`;
        row.onclick = () => addProduct(p.id);
        $('results').appendChild(row);
      });
    } catch (e) { show(e.message); }
  }, 300);
};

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
  } catch (e) { show(e.message); }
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
