import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import {
  findPrescriptionById,
  listPrescriptions,
  listRegister,
  listRegisterBalances,
} from '../models/dispensingModel.js';

const readDate = (value, label) => {
  if (!value) return null;

  const valid =
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value);

  if (!valid) throw new AppError(`${label} must be a real date like 2026-12-15.`, 400);
  return value;
};

export const getPrescriptions = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  res.json({ prescriptions: await listPrescriptions(search) });
});

export const getPrescription = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const prescription = Number.isInteger(id) && id > 0 ? await findPrescriptionById(id) : null;

  if (!prescription) throw new AppError('Prescription not found.', 404);
  res.json({ prescription });
});

export const getRegister = asyncHandler(async (req, res) => {
  const productId = req.query.productId ? Number(req.query.productId) : null;

  if (productId !== null && (!Number.isInteger(productId) || productId <= 0)) {
    throw new AppError('productId must be a whole number above 0.', 400);
  }

  const entries = await listRegister({
    productId,
    from: readDate(req.query.from, 'from'),
    to: readDate(req.query.to, 'to'),
  });
  res.json({ entries });
});

export const getRegisterBalances = asyncHandler(async (req, res) => {
  res.json({ balances: await listRegisterBalances() });
});