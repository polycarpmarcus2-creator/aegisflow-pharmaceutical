import AppError from './AppError.js';

export const PAYMENT_METHODS = ['cash', 'mpesa', 'bank', 'cheque'];

const MAX_LINES = 200;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const todayString = () => new Date().toISOString().slice(0, 10);

export const daysUntil = (dateString) => {
  const target = Date.parse(`${dateString}T00:00:00Z`);
  const today = Date.parse(`${todayString()}T00:00:00Z`);
  return Math.round((target - today) / 86400000);
};

const isRealDate = (value) => {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const isMoney = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;

const readLine = (line, number) => {
  const prefix = `Line ${number}: `;

  if (!line || typeof line !== 'object') {
    throw new AppError(`${prefix}is not valid.`, 400);
  }

  if (!Number.isInteger(line.productId) || !Number.isInteger(line.unitId)) {
    throw new AppError(`${prefix}productId and unitId must be whole numbers.`, 400);
  }

  const batchNumber = typeof line.batchNumber === 'string' ? line.batchNumber.trim() : '';
  if (!batchNumber || batchNumber.length > 50) {
    throw new AppError(`${prefix}batch number is required (50 characters at most).`, 400);
  }

  if (!isRealDate(line.expiryDate)) {
    throw new AppError(`${prefix}expiry date must be a real date like 2028-06-30.`, 400);
  }

  if (line.expiryDate <= todayString()) {
    throw new AppError(`${prefix}this batch is already expired. Expired stock cannot be received.`, 400);
  }

  if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
    throw new AppError(`${prefix}quantity must be a whole number above 0.`, 400);
  }

  if (!isMoney(line.unitCost)) {
    throw new AppError(`${prefix}unit cost must be a number, 0 or more.`, 400);
  }

  return {
    productId: line.productId,
    unitId: line.unitId,
    batchNumber,
    expiryDate: line.expiryDate,
    quantity: line.quantity,
    unitCost: line.unitCost,
  };
};

export const readPurchaseInput = (body) => {
  if (!Number.isInteger(body.supplierId)) {
    throw new AppError('Supplier is required.', 400);
  }

  if (!Array.isArray(body.lines) || body.lines.length === 0) {
    throw new AppError('A purchase needs at least one line.', 400);
  }

  if (body.lines.length > MAX_LINES) {
    throw new AppError(`A purchase can have ${MAX_LINES} lines at most.`, 400);
  }

  const purchaseDate = body.purchaseDate ?? todayString();
  if (!isRealDate(purchaseDate)) {
    throw new AppError('Purchase date must be a real date like 2026-12-15.', 400);
  }

  const invoiceNo = typeof body.invoiceNo === 'string' ? body.invoiceNo.trim() : '';
  if (invoiceNo.length > 50) {
    throw new AppError('Invoice number is too long (50 characters at most).', 400);
  }

  const amountPaid = body.amountPaid ?? 0;
  if (!isMoney(amountPaid)) {
    throw new AppError('Amount paid must be a number, 0 or more.', 400);
  }

  const paymentMethod = body.paymentMethod ?? 'cash';
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    throw new AppError(`Payment method must be one of: ${PAYMENT_METHODS.join(', ')}.`, 400);
  }

  const paymentReference = typeof body.paymentReference === 'string' ? body.paymentReference.trim() : '';
  if (paymentReference.length > 100) {
    throw new AppError('Payment reference is too long (100 characters at most).', 400);
  }

  return {
    supplierId: body.supplierId,
    invoiceNo: invoiceNo || null,
    purchaseDate,
    notes: typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null,
    amountPaid,
    paymentMethod,
    paymentReference: paymentReference || null,
    lines: body.lines.map((line, index) => readLine(line, index + 1)),
  };
};