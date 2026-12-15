import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { canSeeCost } from '../utils/roles.js';
import { closeShift, listShifts, openShift } from '../models/shiftModel.js';

const readCash = (value, label) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new AppError(`${label} must be a number, 0 or more.`, 400);
  }
  return Math.round(value * 100) / 100;
};

export const startShift = asyncHandler(async (req, res) => {
  const openingCash = readCash(req.body?.openingCash, 'openingCash');
  res.status(201).json({ shift: await openShift(req.user.id, openingCash) });
});

export const endShift = asyncHandler(async (req, res) => {
  const countedCash = readCash(req.body?.countedCash, 'countedCash');
  const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';

  if (notes.length > 500) {
    throw new AppError('Notes are too long (500 characters at most).', 400);
  }

  res.json({ shift: await closeShift(req.user.id, countedCash, notes || null) });
});

export const getShifts = asyncHandler(async (req, res) => {
  const shifts = await listShifts(canSeeCost(req.user) ? null : req.user.id);
  res.json({ shifts });
});