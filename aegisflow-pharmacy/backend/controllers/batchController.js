import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { canSeeCost } from '../utils/roles.js';
import { findProductById } from '../models/productModel.js';
import {
  BATCH_STATUSES,
  findBatchById,
  listBatches,
  setBatchRecall,
  listBatchesForProduct,
} from '../models/batchModel.js';

const hideCost = (batch) => {
  const { cost_per_base_unit, ...rest } = batch;
  return rest;
};

export const getProductBatches = asyncHandler(async (req, res) => {
  const productId = Number(req.params.id);

  const product = await findProductById(productId);
  if (!product) {
    throw new AppError('Product not found.', 404);
  }

  const includeEmpty = req.query.includeEmpty === 'true';
  const batches = await listBatchesForProduct(productId, includeEmpty);

  const visibleBatches = canSeeCost(req.user) ? batches : batches.map(hideCost);

  const totalRemaining = batches
    .filter((batch) => !batch.is_expired && !batch.is_recalled)
    .reduce((sum, batch) => sum + batch.quantity_remaining, 0);

  res.json({ totalRemaining, batches: visibleBatches });
});

export const getBatches = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const status = req.query.status || 'active';

  if (!BATCH_STATUSES.includes(status)) {
    throw new AppError(`Status must be one of: ${BATCH_STATUSES.join(', ')}.`, 400);
  }

  const batches = await listBatches({
    productId: req.query.productId ? Number(req.query.productId) : undefined,
    status,
    limit,
    offset: (page - 1) * limit,
  });

  res.json({
    page,
    limit,
    batches: canSeeCost(req.user) ? batches : batches.map(hideCost),
  });
});

export const getBatch = asyncHandler(async (req, res) => {
  const batch = await findBatchById(Number(req.params.id));

  if (!batch) {
    throw new AppError('Batch not found.', 404);
  }

  res.json({ batch: canSeeCost(req.user) ? batch : hideCost(batch) });
});


export const recallBatch = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const isRecalled = req.body.isRecalled ?? true;
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';

  if (typeof isRecalled !== 'boolean') {
    throw new AppError('isRecalled must be true or false.', 400);
  }

  if (!reason || reason.length > 500) {
    throw new AppError('A reason is required (500 characters at most).', 400);
  }

  const batch = await findBatchById(id);
  if (!batch) {
    throw new AppError('Batch not found.', 404);
  }

  if (batch.is_recalled === isRecalled) {
    throw new AppError(
      isRecalled ? 'This batch is already recalled.' : 'This batch is not recalled.',
      400
    );
  }

  await setBatchRecall(id, isRecalled, reason, req.user.id);

  const updated = await findBatchById(id);
  res.json({ batch: updated });
});