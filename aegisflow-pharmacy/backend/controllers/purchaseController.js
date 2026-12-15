import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { daysUntil, readPurchaseInput } from '../utils/purchaseValidation.js';
import { findSupplierById } from '../models/supplierModel.js';
import {
  createPurchase,
  findProductsForPurchase,
  findPurchaseById,
  findUnitsForPurchase,
  getExpiryAlertDays,
  listPurchases,
} from '../models/purchaseModel.js';

const unique = (values) => [...new Set(values)];

const roundMoney = (value) => Math.round(value * 100) / 100;

export const receivePurchase = asyncHandler(async (req, res) => {
  const input = readPurchaseInput(req.body);

  const supplier = await findSupplierById(input.supplierId);
  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }
  if (!supplier.is_active) {
    throw new AppError('This supplier is deactivated.', 400);
  }

  const products = await findProductsForPurchase(unique(input.lines.map((line) => line.productId)));
  const units = await findUnitsForPurchase(unique(input.lines.map((line) => line.unitId)));

  const productById = new Map(products.map((product) => [product.id, product]));
  const unitById = new Map(units.map((unit) => [unit.id, unit]));

  const alertDays = await getExpiryAlertDays();
  const warnings = [];
  const batchLines = [];
  let totalCost = 0;

  input.lines.forEach((line, index) => {
    const number = index + 1;
    const product = productById.get(line.productId);
    const unit = unitById.get(line.unitId);

    if (!product) {
      throw new AppError(`Line ${number}: product not found.`, 404);
    }
    if (!product.is_active) {
      throw new AppError(`Line ${number}: ${product.name} is deactivated.`, 400);
    }
    if (!unit || unit.product_id !== product.id) {
      throw new AppError(`Line ${number}: that unit does not belong to ${product.name}.`, 400);
    }

    totalCost += roundMoney(line.quantity * line.unitCost);

    const days = daysUntil(line.expiryDate);
    if (days <= alertDays) {
      warnings.push(
        `Line ${number}: ${product.name} batch ${line.batchNumber} expires in ${days} days.`
      );
    }

    batchLines.push({
      productId: product.id,
      isControlled: product.is_controlled,
      batchNumber: line.batchNumber,
      expiryDate: line.expiryDate,
      baseQuantity: line.quantity * unit.base_qty,
      costPerBaseUnit: Number((line.unitCost / unit.base_qty).toFixed(4)),
    });
  });

  totalCost = roundMoney(totalCost);

  if (input.amountPaid > totalCost) {
    throw new AppError(`Amount paid (${input.amountPaid}) is more than the total (${totalCost}).`, 400);
  }

  const purchaseId = await createPurchase({ ...input, totalCost }, batchLines, req.user.id);
  const purchase = await findPurchaseById(purchaseId);

  res.status(201).json({ purchase, warnings });
});

export const getPurchases = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);

  const purchases = await listPurchases({
    supplierId: req.query.supplierId ? Number(req.query.supplierId) : undefined,
    from: req.query.from || undefined,
    to: req.query.to || undefined,
    limit,
    offset: (page - 1) * limit,
  });

  res.json({ page, limit, purchases });
});

export const getPurchase = asyncHandler(async (req, res) => {
  const purchase = await findPurchaseById(Number(req.params.id));

  if (!purchase) {
    throw new AppError('Purchase not found.', 404);
  }

  res.json({ purchase });
});