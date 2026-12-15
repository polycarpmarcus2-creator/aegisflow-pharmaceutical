import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { canSeeCost } from '../utils/roles.js';
import {
  addCustomerPayment,
  findCustomerById,
  getStatementEntries,
  insertCustomer,
  listCustomers,
  updateCustomer,
} from '../models/customerModel.js';

const TEXT_FIELDS = [
  ['fullName', 'full_name', 100],
  ['phone', 'phone', 20],
  ['email', 'email', 100],
  ['allergies', 'allergies', 500],
  ['notes', 'notes', 500],
];

const readCustomer = (body = {}) => {
  const fields = {};

  for (const [key, column, max] of TEXT_FIELDS) {
    const value = body[key];
    if (value === undefined) continue;
    if (value !== null && typeof value !== 'string') {
      throw new AppError(`${key} must be text.`, 400);
    }
    const text = value?.trim() || null;
    if (text && text.length > max) {
      throw new AppError(`${key} is too long (${max} characters at most).`, 400);
    }
    fields[column] = text;
  }

  if (body.dateOfBirth !== undefined) {
    const date = body.dateOfBirth;
    const valid =
      date === null ||
      (typeof date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        !Number.isNaN(Date.parse(date)) &&
        new Date(date).toISOString().startsWith(date));
    if (!valid) throw new AppError('dateOfBirth must be a real date like 1990-05-20.', 400);
    fields.date_of_birth = date;
  }

  if (body.creditLimit !== undefined) {
    const limit = body.creditLimit;
    if (typeof limit !== 'number' || !Number.isFinite(limit) || limit < 0) {
      throw new AppError('creditLimit must be a number, 0 or more.', 400);
    }
    fields.credit_limit = limit;
  }

  if (body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') {
      throw new AppError('isActive must be true or false.', 400);
    }
    fields.is_active = body.isActive;
  }

  return fields;
};

const readId = (value) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError('Customer not found.', 404);
  }
  return id;
};

const getExisting = async (value) => {
  const customer = await findCustomerById(readId(value));
  if (!customer) throw new AppError('Customer not found.', 404);
  return customer;
};

const savePhoneSafe = async (save) => {
  try {
    return await save();
  } catch (error) {
    if (error.code === '23505') {
      throw new AppError('Another customer already has this phone number.', 400);
    }
    throw error;
  }
};

export const createCustomer = asyncHandler(async (req, res) => {
  const fields = readCustomer(req.body);
  delete fields.is_active;

  if (!fields.full_name) throw new AppError('fullName is required.', 400);
  if (fields.credit_limit > 0 && !canSeeCost(req.user)) {
    throw new AppError('Only a pharmacist or admin can give credit.', 403);
  }

  const id = await savePhoneSafe(() => insertCustomer(fields));
  res.status(201).json({ customer: await findCustomerById(id) });
});

export const getCustomers = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  res.json({ customers: await listCustomers(search) });
});

export const getCustomer = asyncHandler(async (req, res) => {
  res.json({ customer: await getExisting(req.params.id) });
});

export const editCustomer = asyncHandler(async (req, res) => {
  const id = readId(req.params.id);
  const fields = readCustomer(req.body);

  if (Object.keys(fields).length === 0) throw new AppError('Nothing to update.', 400);
  if (fields.full_name === null) throw new AppError('fullName cannot be empty.', 400);

  const found = await savePhoneSafe(() => updateCustomer(id, fields));
  if (!found) throw new AppError('Customer not found.', 404);

  res.json({ customer: await findCustomerById(id) });
});

export const payDebt = asyncHandler(async (req, res) => {
  const customerId = readId(req.params.id);
  const { amount, method } = req.body ?? {};
  const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim() : '';

  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0.01) {
    throw new AppError('amount must be a number above 0.', 400);
  }
  if (!['cash', 'mpesa', 'card'].includes(method)) {
    throw new AppError('method must be cash, mpesa or card.', 400);
  }
  if (method === 'mpesa' && !reference) {
    throw new AppError('The M-Pesa confirmation code is required.', 400);
  }
  if (reference.length > 100) {
    throw new AppError('reference is too long (100 characters at most).', 400);
  }

  const result = await addCustomerPayment({
    customerId,
    amount: Math.round(amount * 100) / 100,
    method,
    reference: reference || null,
    userId: req.user.id,
  });

  res.status(201).json(result);
});

export const getStatement = asyncHandler(async (req, res) => {
  const customer = await getExisting(req.params.id);

  let balance = 0;
  const entries = (await getStatementEntries(customer.id)).map((entry) => {
    const sign = entry.type === 'credit_sale' ? 1 : -1;
    balance = Math.round((balance + sign * Number(entry.amount)) * 100) / 100;
    return { ...entry, balance };
  });

  res.json({ customer, entries, balance });
});