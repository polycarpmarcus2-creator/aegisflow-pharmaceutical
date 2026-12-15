import asyncHandler from '../utils/asyncHandler.js';
import { canSeeCost } from '../utils/roles.js';
import { readSaleInput } from '../utils/saleValidation.js';
import AppError from '../utils/AppError.js';
import { createSale, findSaleById, listSales, voidSale } from '../models/saleModel.js';
import { getSettings } from '../models/adminModel.js';

const hideSaleCost = (sale) => ({
  ...sale,
  items: sale.items.map(({ cost_total, ...rest }) => rest),
});

export const completeSale = asyncHandler(async (req, res) => {
  const input = readSaleInput(req.body);

  const isStaff = canSeeCost(req.user);

  const { saleId, change } = await createSale(input, req.user, {
    canSellControlled: isStaff,
    canOverrideDiscount: isStaff,
  });

  const sale = await findSaleById(saleId);

  res.status(201).json({
    sale: isStaff ? sale : hideSaleCost(sale),
    change,
  });
});

const readDate = (value, label) => {
  if (!value) return undefined;

  const valid =
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value);

  if (!valid) {
    throw new AppError(`${label} must be a real date like 2026-12-15.`, 400);
  }
  return value;
};

const readId = (value, label) => {
  if (value === undefined || value === '') return undefined;

  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(`${label} must be a whole number above 0.`, 400);
  }
  return id;
};


const findVisibleSale = async (req) => {
  const id = readId(req.params.id, 'Sale id');
  const sale = await findSaleById(id);

  if (!sale || (!canSeeCost(req.user) && Number(sale.user_id) !== Number(req.user.id))) {
    throw new AppError('Sale not found.', 404);
  }
  return sale;
};

export const getSales = asyncHandler(async (req, res) => {
  const page = Math.max(Math.floor(Number(req.query.page)) || 1, 1);
  const limit = Math.min(Math.max(Math.floor(Number(req.query.limit)) || 50, 1), 200);

  const sales = await listSales({
    from: readDate(req.query.from, 'from'),
    to: readDate(req.query.to, 'to'),
    userId: canSeeCost(req.user) ? readId(req.query.userId, 'userId') : req.user.id,
    customerId: readId(req.query.customerId, 'customerId'),
    limit,
    offset: (page - 1) * limit,
  });

  res.json({ page, limit, sales });
});

export const getSale = asyncHandler(async (req, res) => {
  const sale = await findVisibleSale(req);
  res.json({ sale: canSeeCost(req.user) ? sale : hideSaleCost(sale) });
});

export const getReceipt = asyncHandler(async (req, res) => {
  const sale = await findVisibleSale(req);
  const shop = await getSettings();

  res.json({
    receipt: {
      pharmacy: {
        name: shop.pharmacy_name,
        address: shop.address,
        phone: shop.phone,
        kraPin: shop.kra_pin,
        licenceNo: shop.ppb_licence_no,
        footer: shop.receipt_footer,
      },
      receiptNo: sale.receipt_no,
      date: sale.completed_at,
      status: sale.status,
      cashier: sale.cashier_name,
      items: sale.items.map((item) => ({
        name: item.product_name,
        unit: item.unit_name,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        lineTotal: item.line_total,
      })),
      subtotal: sale.subtotal,
      discount: sale.discount,
      vatIncluded: sale.tax,
      total: sale.total,
      payments: sale.payments.map(({ method, amount, reference }) => ({
        method,
        amount,
        reference,
      })),
    },
  });
});


export const voidCompletedSale = asyncHandler(async (req, res) => {
  const id = readId(req.params.id, 'Sale id');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (!reason || reason.length > 500) {
    throw new AppError('A reason is required (500 characters at most).', 400);
  }

  const sale = await voidSale(id, reason, req.user.id);
  res.json({ sale });
});