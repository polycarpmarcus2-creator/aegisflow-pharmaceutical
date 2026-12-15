import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { checkPrice, checkProductFields, checkUnitFields, checkUnits } from '../utils/productValidation.js';
import {
  createProduct,
  findProductById,
  listProducts,
  updateProduct,
} from '../models/productModel.js';
import {
  addUnit,
  changeUnitPrice,
  deleteUnit,
  findUnitById,
  updateUnit,
} from '../models/unitModel.js';
import { findCatalogEntryById } from '../models/catalogModel.js';

const isAdmin = (user) => user.roles.includes('admin');

const getProductOrFail = async (id) => {
  const product = await findProductById(id);
  if (!product) {
    throw new AppError('Product not found.', 404);
  }
  return product;
};

const getUnitOfProductOrFail = async (productId, unitId) => {
  const unit = await findUnitById(unitId);
  if (!unit || unit.product_id !== productId) {
    throw new AppError('Unit not found for this product.', 404);
  }
  return unit;
};

export const getProducts = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);

  const products = await listProducts({
    search: req.query.search?.trim() || undefined,
    categoryId: req.query.categoryId ? Number(req.query.categoryId) : undefined,
    includeInactive: req.query.includeInactive === 'true' && isAdmin(req.user),
    limit,
    offset: (page - 1) * limit,
  });

  res.json({ page, limit, products });
});

export const getProduct = asyncHandler(async (req, res) => {
  const product = await getProductOrFail(Number(req.params.id));
  res.json({ product });
});

export const createNewProduct = asyncHandler(async (req, res) => {
  const { units, ...data } = req.body;

  checkProductFields(data, { isNew: true });
  checkUnits(units);

  if (data.catalogId !== undefined && data.catalogId !== null) {
    if (!Number.isInteger(data.catalogId)) {
      throw new AppError('Catalog id must be a whole number.', 400);
    }

    const catalogEntry = await findCatalogEntryById(data.catalogId);
    if (!catalogEntry) {
      throw new AppError('Catalog entry not found.', 404);
    }
  }

  const cleanUnits = units.map((unit) => ({ ...unit, unitName: unit.unitName.trim() }));

  if (!cleanUnits.some((unit) => unit.isDefault)) {
    const largest = cleanUnits.reduce((a, b) => (b.baseQty > a.baseQty ? b : a));
    largest.isDefault = true;
  }

  const id = await createProduct({ ...data, name: data.name.trim() }, cleanUnits);
  const product = await findProductById(id);

  res.status(201).json({ product });
});

export const editProduct = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const data = req.body;

  if (data.baseUnit !== undefined) {
    throw new AppError(
      'The base unit cannot be changed, because existing stock is counted in it.',
      400
    );
  }

  await getProductOrFail(id);
  checkProductFields(data);

  if (data.isControlled === true) {
    data.requiresPrescription = true;
  }

  await updateProduct(id, data);
  const product = await findProductById(id);

  res.json({ product });
});

export const addProductUnit = asyncHandler(async (req, res) => {
  const productId = Number(req.params.id);

  await getProductOrFail(productId);
  checkUnitFields(req.body, { isNew: true });

  const unit = await addUnit(productId, { ...req.body, unitName: req.body.unitName.trim() });
  res.status(201).json({ unit });
});

export const editProductUnit = asyncHandler(async (req, res) => {
  const productId = Number(req.params.id);
  const unitId = Number(req.params.unitId);

  await getUnitOfProductOrFail(productId, unitId);

  if (req.body.sellingPrice !== undefined) {
    throw new AppError('Use the price endpoint to change a price.', 400);
  }

  checkUnitFields(req.body);

  const unit = await updateUnit(unitId, {
    ...req.body,
    unitName: req.body.unitName?.trim(),
  });

  res.json({ unit });
});

export const setUnitPrice = asyncHandler(async (req, res) => {
  const productId = Number(req.params.id);
  const unitId = Number(req.params.unitId);

  await getUnitOfProductOrFail(productId, unitId);
  checkPrice(req.body.sellingPrice);

  const result = await changeUnitPrice(unitId, req.body.sellingPrice, req.user.id);
  res.json(result);
});

export const removeProductUnit = asyncHandler(async (req, res) => {
  const productId = Number(req.params.id);
  const unitId = Number(req.params.unitId);

  await getUnitOfProductOrFail(productId, unitId);
  await deleteUnit(unitId);

  res.json({ message: 'Unit deleted.' });
});