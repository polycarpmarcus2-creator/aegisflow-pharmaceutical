import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { checkBarcodeFields, cleanBarcode } from '../utils/barcodeValidation.js';
import { findProductById } from '../models/productModel.js';
import { findUnitById } from '../models/unitModel.js';
import { enrichUnknownBarcode } from '../services/barcodeEnrichmentService.js';
import {
  addBarcode,
  deleteBarcode,
  findByBarcode,
  listBarcodesForProduct,
} from '../models/barcodeModel.js';

export const lookupBarcode = asyncHandler(async (req, res) => {
  const code = cleanBarcode(req.params.code);

  if (!code) {
    throw new AppError('Barcode is required.', 400);
  }

  const found = await findByBarcode(code);

  if (!found) {
    const onlineLookup = req.query.enrich === '1' ? await enrichUnknownBarcode(code) : null;
    return res.json({
      message: 'Unknown barcode. Register this product first.',
      unknown: true,
      barcode: code,
      onlineLookup,
    });
  }

  res.json(found);
});

export const getProductBarcodes = asyncHandler(async (req, res) => {
  const productId = Number(req.params.id);

  const product = await findProductById(productId);
  if (!product) {
    throw new AppError('Product not found.', 404);
  }

  const barcodes = await listBarcodesForProduct(productId);
  res.json({ barcodes });
});

export const addProductBarcode = asyncHandler(async (req, res) => {
  const productId = Number(req.params.id);

  const product = await findProductById(productId);
  if (!product) {
    throw new AppError('Product not found.', 404);
  }

  checkBarcodeFields(req.body);

  if (req.body.unitId) {
    const unit = await findUnitById(req.body.unitId);
    if (!unit || unit.product_id !== productId) {
      throw new AppError('Unit not found for this product.', 404);
    }
  }

  const barcode = await addBarcode(productId, {
    ...req.body,
    barcode: cleanBarcode(req.body.barcode),
  });

  res.status(201).json({ barcode });
});

export const removeBarcode = asyncHandler(async (req, res) => {
  const deleted = await deleteBarcode(Number(req.params.barcodeId));

  if (!deleted) {
    throw new AppError('Barcode not found.', 404);
  }

  res.json({ message: 'Barcode deleted.' });
});
