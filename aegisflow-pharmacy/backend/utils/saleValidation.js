import AppError from './AppError.js';

export const SALE_PAYMENT_METHODS = ['cash', 'mpesa', 'card', 'credit'];

const MAX_LINES = 100;
const MAX_QUANTITY = 100000;

const isMoney = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;

const cleanText = (value, max, label) => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > max) {
    throw new AppError(`${label} is too long (${max} characters at most).`, 400);
  }
  return text || null;
};

export const readItem = (item, number) => {
  const prefix = `Line ${number}: `;

  if (!item || typeof item !== 'object') {
    throw new AppError(`${prefix}is not valid.`, 400);
  }

  if (!Number.isInteger(item.productId) || !Number.isInteger(item.unitId)) {
    throw new AppError(`${prefix}productId and unitId must be whole numbers.`, 400);
  }

  if (!Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > MAX_QUANTITY) {
    throw new AppError(`${prefix}quantity must be a whole number from 1 to ${MAX_QUANTITY}.`, 400);
  }

  return { productId: item.productId, unitId: item.unitId, quantity: item.quantity };
};

const readPayment = (payment, number) => {
  const prefix = `Payment ${number}: `;

  if (!payment || typeof payment !== 'object') {
    throw new AppError(`${prefix}is not valid.`, 400);
  }

  if (!SALE_PAYMENT_METHODS.includes(payment.method)) {
    throw new AppError(`${prefix}method must be one of: ${SALE_PAYMENT_METHODS.join(', ')}.`, 400);
  }

  if (!isMoney(payment.amount)) {
    throw new AppError(`${prefix}amount must be a number above 0.`, 400);
  }

  const reference = cleanText(payment.reference, 100, `${prefix}reference`);

  if (payment.method === 'mpesa' && !reference) {
    throw new AppError(`${prefix}the M-Pesa confirmation code is required.`, 400);
  }

  return { method: payment.method, amount: payment.amount, reference };
};

const readPrescription = (data) => {
  if (data === undefined || data === null) {
    return null;
  }

  if (typeof data !== 'object') {
    throw new AppError('Prescription details are not valid.', 400);
  }

  const patientName = cleanText(data.patientName, 100, 'Patient name');
  const prescriberName = cleanText(data.prescriberName, 100, 'Prescriber name');

  if (!patientName || !prescriberName) {
    throw new AppError('Prescription needs the patient name and the prescriber name.', 400);
  }

  if (data.patientAge !== undefined && data.patientAge !== null) {
    if (!Number.isInteger(data.patientAge) || data.patientAge < 0 || data.patientAge > 130) {
      throw new AppError('Patient age must be a whole number from 0 to 130.', 400);
    }
  }

  return {
    patientName,
    patientAge: data.patientAge ?? null,
    patientPhone: cleanText(data.patientPhone, 20, 'Patient phone'),
    prescriberName,
    prescriberRegNo: cleanText(data.prescriberRegNo, 50, 'Prescriber registration number'),
    facility: cleanText(data.facility, 150, 'Facility'),
  };
};

const readDiscount = (data) => {
  if (data === undefined || data === null) {
    return null;
  }

  if (typeof data !== 'object' || !['amount', 'percent'].includes(data.type)) {
    throw new AppError('Discount type must be "amount" or "percent".', 400);
  }

  if (typeof data.value !== 'number' || !Number.isFinite(data.value) || data.value < 0) {
    throw new AppError('Discount value must be a number, 0 or more.', 400);
  }

  if (data.type === 'percent' && data.value > 100) {
    throw new AppError('A percent discount cannot be more than 100.', 400);
  }

  return { type: data.type, value: data.value };
};

export const readSaleInput = (body) => {
  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new AppError('A sale needs at least one item.', 400);
  }

  if (body.items.length > MAX_LINES) {
    throw new AppError(`A sale can have ${MAX_LINES} lines at most.`, 400);
  }

  if (!Array.isArray(body.payments) || body.payments.length === 0 || body.payments.length > 5) {
    throw new AppError('A sale needs 1 to 5 payments.', 400);
  }

  if (body.customerId !== undefined && body.customerId !== null && !Number.isInteger(body.customerId)) {
    throw new AppError('customerId must be a whole number.', 400);
  }

  return {
    customerId: body.customerId ?? null,
    items: body.items.map((item, index) => readItem(item, index + 1)),
    payments: body.payments.map((payment, index) => readPayment(payment, index + 1)),
    discount: readDiscount(body.discount),
    prescription: readPrescription(body.prescription),
  };
};