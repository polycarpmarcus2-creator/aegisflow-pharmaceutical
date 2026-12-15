import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { findProductById } from '../models/productModel.js';
import { listPriceHistoryForProduct } from '../models/priceHistoryModel.js';

export const getProductPriceHistory = asyncHandler(async (req, res) => {
  const productId = Number(req.params.id);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);

  const product = await findProductById(productId);
  if (!product) {
    throw new AppError('Product not found.', 404);
  }

  const history = await listPriceHistoryForProduct(productId, limit);
  res.json({ history });
});