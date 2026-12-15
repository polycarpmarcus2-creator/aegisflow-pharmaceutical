import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { readItem } from '../utils/saleValidation.js';
import { createHeldSale, deleteHeldSale, listHeldSales } from '../models/heldSaleModel.js';

export const holdSale = asyncHandler(async (req, res) => {
  const { items, customerId = null } = req.body;
  const label = typeof req.body.label === 'string' ? req.body.label.trim() : '';

  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    throw new AppError('A held sale needs 1 to 100 items.', 400);
  }
  if (customerId !== null && !Number.isInteger(customerId)) {
    throw new AppError('customerId must be a whole number.', 400);
  }
  if (label.length > 100) {
    throw new AppError('Label is too long (100 characters at most).', 400);
  }

  const heldSale = await createHeldSale({
    userId: req.user.id,
    customerId,
    label: label || null,
    items: items.map((item, index) => readItem(item, index + 1)),
  });

  res.status(201).json({ heldSale });
});

export const getHeldSales = asyncHandler(async (req, res) => {
  res.json({ heldSales: await listHeldSales(req.user.id) });
});

export const removeHeldSale = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const removed =
    Number.isInteger(id) && (await deleteHeldSale(id, req.user.id, req.user.role === 'admin'));

  if (!removed) {
    throw new AppError('Held sale not found.', 404);
  }
  res.json({ message: 'Held sale removed.' });
});