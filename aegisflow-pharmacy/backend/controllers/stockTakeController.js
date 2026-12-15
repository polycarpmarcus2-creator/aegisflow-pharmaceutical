import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import {
  cancelStockTake,
  completeStockTake,
  findStockTake,
  listStockTakes,
  setCountedQuantity,
  startStockTake,
} from '../models/stockTakeModel.js';

export const startTake = asyncHandler(async (req, res) => {
  const { categoryId } = req.body;

  if (categoryId !== undefined && categoryId !== null && !Number.isInteger(categoryId)) {
    throw new AppError('categoryId must be a whole number.', 400);
  }

  const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';
  if (notes.length > 500) {
    throw new AppError('Notes are too long (500 characters at most).', 400);
  }

  const id = await startStockTake({ categoryId, notes: notes || null }, req.user.id);
  const stockTake = await findStockTake(id);

  res.status(201).json({ stockTake });
});

export const getStockTakes = asyncHandler(async (req, res) => {
  const stockTakes = await listStockTakes();
  res.json({ stockTakes });
});

export const getStockTake = asyncHandler(async (req, res) => {
  const stockTake = await findStockTake(Number(req.params.id));

  if (!stockTake) {
    throw new AppError('Stock take not found.', 404);
  }

  res.json({ stockTake });
});

export const countItem = asyncHandler(async (req, res) => {
  const counted = req.body.countedQty;

  if (!Number.isInteger(counted) || counted < 0) {
    throw new AppError('countedQty must be a whole number, 0 or more.', 400);
  }

  const item = await setCountedQuantity(
    Number(req.params.id),
    Number(req.params.itemId),
    counted
  );

  res.json({ item });
});

export const completeTake = asyncHandler(async (req, res) => {
  const takeId = Number(req.params.id);
  const result = await completeStockTake(takeId, req.user.id);
  const stockTake = await findStockTake(takeId);

  res.json({
    stockTake,
    adjustmentsMade: result.adjustments.length,
    uncountedItems: result.uncounted,
    adjustments: result.adjustments,
  });
});

export const cancelTake = asyncHandler(async (req, res) => {
  await cancelStockTake(Number(req.params.id));
  res.json({ message: 'Stock take cancelled. No stock was changed.' });
});