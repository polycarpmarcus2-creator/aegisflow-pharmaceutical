import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import {
  dashboardTotals,
  expiringBatches,
  lowStockProducts,
  profitReport,
  salesReport,
  stockValueReport,
} from '../models/reportModel.js';

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' });

const readRange = ({ from = today(), to = today() }) => {
  for (const value of [from, to]) {
    const valid =
      typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(Date.parse(value)) &&
      new Date(value).toISOString().startsWith(value);
    if (!valid) throw new AppError('Dates must be real dates like 2026-12-15.', 400);
  }
  if (from > to) throw new AppError('from cannot be after to.', 400);
  return [from, to];
};

export const getDashboard = asyncHandler(async (req, res) => {
  const [totals, expiring, lowStock] = await Promise.all([
    dashboardTotals(),
    expiringBatches(),
    lowStockProducts(),
  ]);
  res.json({ ...totals, expiring_batches: expiring.length, low_stock_products: lowStock.length });
});

export const getSalesReport = asyncHandler(async (req, res) => {
  const [from, to] = readRange(req.query);
  res.json({ from, to, ...(await salesReport(from, to)) });
});

export const getProfitReport = asyncHandler(async (req, res) => {
  const [from, to] = readRange(req.query);
  res.json({ from, to, ...(await profitReport(from, to)) });
});

export const getStockValue = asyncHandler(async (req, res) => {
  const products = await stockValueReport();
  const total = (key) =>
    Math.round(products.reduce((sum, row) => sum + Number(row[key]), 0) * 100) / 100;

  res.json({
    totalSellableCost: total('sellable_cost'),
    totalUnsellableCost: total('unsellable_cost'),
    products,
  });
});

export const getStockAlerts = asyncHandler(async (req, res) => {
  const [expiring, lowStock] = await Promise.all([expiringBatches(), lowStockProducts()]);
  res.json({ expiring, lowStock });
});