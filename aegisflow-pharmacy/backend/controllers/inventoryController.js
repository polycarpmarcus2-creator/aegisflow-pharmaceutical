import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { canSeeCost } from '../utils/roles.js';
import { breakdownUnits, describeBreakdown } from '../utils/stockFormat.js';
import { getExpiryAlertDays } from '../models/purchaseModel.js';
import {
  listExpiredBatches,
  listExpiringBatches,
  listLowStock,
  listStock,
  listUnitsForProducts,
} from '../models/inventoryModel.js';

const STOCK_STATUSES = ['all', 'in_stock', 'out_of_stock'];
const MAX_EXPIRY_DAYS = 730;

const addBreakdown = async (rows, user) => {
  const units = await listUnitsForProducts(rows.map((row) => row.id));

  return rows.map((row) => {
    const productUnits = units.filter((unit) => unit.product_id === row.id);
    const parts = breakdownUnits(row.sellable_qty, productUnits);

    const item = {
      ...row,
      sellable_breakdown: parts,
      sellable_text: describeBreakdown(parts),
      is_low: row.reorder_level > 0 && row.sellable_qty <= row.reorder_level,
    };

    if (!canSeeCost(user)) {
      delete item.stock_value;
    }

    return item;
  });
};

export const getStock = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const status = req.query.status || 'all';

  if (!STOCK_STATUSES.includes(status)) {
    throw new AppError(`Status must be one of: ${STOCK_STATUSES.join(', ')}.`, 400);
  }

  const rows = await listStock({
    search: req.query.search?.trim() || undefined,
    categoryId: req.query.categoryId ? Number(req.query.categoryId) : undefined,
    status,
    limit,
    offset: (page - 1) * limit,
  });

  const stock = await addBreakdown(rows, req.user);
  res.json({ page, limit, stock });
});

export const getLowStock = asyncHandler(async (req, res) => {
  const rows = await listLowStock();
  const stock = await addBreakdown(rows, req.user);

  res.json({ count: stock.length, stock });
});

export const getExpiring = asyncHandler(async (req, res) => {
  let days = await getExpiryAlertDays();

  if (req.query.days !== undefined) {
    days = Number(req.query.days);

    if (!Number.isInteger(days) || days < 1 || days > MAX_EXPIRY_DAYS) {
      throw new AppError(`Days must be a whole number from 1 to ${MAX_EXPIRY_DAYS}.`, 400);
    }
  }

  const batches = await listExpiringBatches(days);
  res.json({ days, count: batches.length, batches });
});

export const getExpired = asyncHandler(async (req, res) => {
  const batches = await listExpiredBatches();
  res.json({ count: batches.length, batches });
});