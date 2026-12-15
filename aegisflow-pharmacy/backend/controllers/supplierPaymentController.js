import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { PAYMENT_METHODS } from '../utils/purchaseValidation.js';
import { findSupplierById } from '../models/supplierModel.js';
import { findPurchaseById } from '../models/purchaseModel.js';
import { addPaymentToPurchase, getSupplierBalance } from '../models/supplierPaymentModel.js';

export const payPurchase = asyncHandler(async (req, res) => {
  const purchaseId = Number(req.params.id);
  const { amount, method = 'cash' } = req.body;

  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    throw new AppError('Amount must be a number above 0.', 400);
  }

  if (!PAYMENT_METHODS.includes(method)) {
    throw new AppError(`Payment method must be one of: ${PAYMENT_METHODS.join(', ')}.`, 400);
  }

  const reference = typeof req.body.reference === 'string' ? req.body.reference.trim() : '';
  if (reference.length > 100) {
    throw new AppError('Payment reference is too long (100 characters at most).', 400);
  }

  await addPaymentToPurchase(
    purchaseId,
    { amount, method, reference: reference || null },
    req.user.id
  );

  const purchase = await findPurchaseById(purchaseId);
  res.json({ purchase });
});

export const getBalance = asyncHandler(async (req, res) => {
  const supplierId = Number(req.params.id);

  const supplier = await findSupplierById(supplierId);
  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }

  const balance = await getSupplierBalance(supplierId);
  res.json({ supplier: { id: supplier.id, name: supplier.name }, balance });
});