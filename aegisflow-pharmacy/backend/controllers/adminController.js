import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { getSettings, listAuditLogs, updateSettings } from '../models/adminModel.js';

const TEXT_FIELDS = {
  pharmacyName: ['pharmacy_name', 100],
  address: ['address', 300],
  phone: ['phone', 20],
  kraPin: ['kra_pin', 20],
  ppbLicenceNo: ['ppb_licence_no', 50],
  receiptFooter: ['receipt_footer', 300],
};

const NUMBER_FIELDS = {
  vatRate: ['vat_rate', 0, 100],
  expiryAlertDays: ['expiry_alert_days', 1, 730],
  maxCashierDiscountPercent: ['max_cashier_discount_percent', 0, 100],
};

export const readSettings = asyncHandler(async (req, res) => {
  res.json({ settings: await getSettings() });
});

export const editSettings = asyncHandler(async (req, res) => {
  const fields = {};

  for (const [key, value] of Object.entries(req.body ?? {})) {
    if (Object.hasOwn(TEXT_FIELDS, key)) {
      const [column, max] = TEXT_FIELDS[key];
      if (typeof value !== 'string' || value.trim().length > max) {
        throw new AppError(`${key} must be text of ${max} characters at most.`, 400);
      }
      if (key === 'pharmacyName' && !value.trim()) {
        throw new AppError('pharmacyName cannot be empty.', 400);
      }
      fields[column] = value.trim() || null;
    } else if (Object.hasOwn(NUMBER_FIELDS, key)) {
      const [column, min, max] = NUMBER_FIELDS[key];
      const whole = key === 'expiryAlertDays';
      if (typeof value !== 'number' || !(value >= min && value <= max) || (whole && !Number.isInteger(value))) {
        throw new AppError(`${key} must be a ${whole ? 'whole ' : ''}number from ${min} to ${max}.`, 400);
      }
      fields[column] = value;
    } else if (key === 'etimsEnabled') {
      if (typeof value !== 'boolean') throw new AppError('etimsEnabled must be true or false.', 400);
      fields.etims_enabled = value;
    } else {
      throw new AppError(`Unknown setting: ${key}.`, 400);
    }
  }

  if (Object.keys(fields).length === 0) throw new AppError('Nothing to update.', 400);

  res.json({ settings: await updateSettings(fields) });
});

export const getAuditLogs = asyncHandler(async (req, res) => {
  const page = Math.max(Math.floor(Number(req.query.page)) || 1, 1);
  const limit = Math.min(Math.max(Math.floor(Number(req.query.limit)) || 50, 1), 200);
  const userId = req.query.userId ? Number(req.query.userId) : null;

  if (userId !== null && !Number.isInteger(userId)) {
    throw new AppError('userId must be a whole number.', 400);
  }

  const logs = await listAuditLogs({
    userId,
    entityType: typeof req.query.entityType === 'string' ? req.query.entityType : null,
    limit,
    offset: (page - 1) * limit,
  });

  res.json({ page, limit, logs });
});