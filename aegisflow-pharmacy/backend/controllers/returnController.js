import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { createReturn, listReturns } from '../models/returnModel.js';

const isId = (value) => Number.isInteger(value) && value > 0;

export const addReturn = asyncHandler(async (req, res) => {
  const { saleId, refundMethod, items } = req.body ?? {};
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (!isId(saleId)) throw new AppError('saleId must be a whole number.', 400);
  if (!reason || reason.length > 500) {
    throw new AppError('A reason is required (500 characters at most).', 400);
  }
  if (!['cash', 'mpesa', 'card', 'credit'].includes(refundMethod)) {
    throw new AppError('refundMethod must be cash, mpesa, card or credit.', 400);
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    throw new AppError('A return needs 1 to 100 items.', 400);
  }
  if (items.some((item) => !isId(item?.saleItemId) || !isId(item?.baseQuantity))) {
    throw new AppError('Each item needs saleItemId and baseQuantity as whole numbers above 0.', 400);
  }
  if (new Set(items.map((item) => item.saleItemId)).size !== items.length) {
    throw new AppError('Each sale item can appear only once.', 400);
  }

  const saleReturn = await createReturn(
    {
      saleId,
      reason,
      refundMethod,
      items: items.map((item) => ({
        saleItemId: item.saleItemId,
        baseQuantity: item.baseQuantity,
        resellable: item.resellable === true,
      })),
    },
    req.user.id
  );

  res.status(201).json({ return: saleReturn });
});

export const getReturns = asyncHandler(async (req, res) => {
  res.json({ returns: await listReturns() });
});