import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import {
  createAdjustment,
  listAdjustments,
  writeOffExpiredBatches,
} from '../models/stockAdjustmentModel.js';

const REASONS = ['damaged', 'expired', 'theft', 'correction', 'returned_to_supplier'];
const NOTES_REQUIRED = ['theft', 'correction'];

export const adjustStock = asyncHandler(async (req, res) => {
  const { batchId, quantityChange, reason } = req.body;

  if (!Number.isInteger(batchId)) {
    throw new AppError('batchId must be a whole number.', 400);
  }

  if (!Number.isInteger(quantityChange) || quantityChange === 0) {
    throw new AppError('quantityChange must be a whole number other than 0.', 400);
  }

  if (!REASONS.includes(reason)) {
    throw new AppError(`Reason must be one of: ${REASONS.join(', ')}.`, 400);
  }

  if (quantityChange > 0 && reason !== 'correction') {
    throw new AppError('Only a correction can add stock. Other reasons remove it.', 400);
  }

  const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';

  if (NOTES_REQUIRED.includes(reason) && !notes) {
    throw new AppError(`Notes are required when the reason is ${reason}.`, 400);
  }

  if (notes.length > 500) {
    throw new AppError('Notes are too long (500 characters at most).', 400);
  }

  const adjustment = await createAdjustment(
    { batchId, change: quantityChange, reason, notes: notes || null },
    req.user.id
  );

  res.status(201).json({ adjustment });
});

export const writeOffExpired = asyncHandler(async (req, res) => {
  const written = await writeOffExpiredBatches(req.user.id);
  res.json({ count: written.length, adjustments: written });
});

export const getAdjustments = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);

  const adjustments = await listAdjustments({
    productId: req.query.productId ? Number(req.query.productId) : undefined,
    batchId: req.query.batchId ? Number(req.query.batchId) : undefined,
    limit,
    offset: (page - 1) * limit,
  });

  res.json({ page, limit, adjustments });
});