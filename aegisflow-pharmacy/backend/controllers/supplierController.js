import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { checkSupplierFields, cleanSupplierData } from '../utils/supplierValidation.js';
import {
  createSupplier,
  findSupplierById,
  listSuppliers,
  updateSupplier,
} from '../models/supplierModel.js';

export const getSuppliers = asyncHandler(async (req, res) => {
  const suppliers = await listSuppliers({
    search: req.query.search?.trim() || undefined,
    includeInactive: req.query.includeInactive === 'true',
  });

  res.json({ suppliers });
});

export const getSupplier = asyncHandler(async (req, res) => {
  const supplier = await findSupplierById(Number(req.params.id));

  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }

  res.json({ supplier });
});

export const createNewSupplier = asyncHandler(async (req, res) => {
  checkSupplierFields(req.body, { isNew: true });

  const supplier = await createSupplier(cleanSupplierData(req.body));
  res.status(201).json({ supplier });
});

export const editSupplier = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  const existing = await findSupplierById(id);
  if (!existing) {
    throw new AppError('Supplier not found.', 404);
  }

  checkSupplierFields(req.body);

  const supplier = await updateSupplier(id, cleanSupplierData(req.body));
  res.json({ supplier });
});