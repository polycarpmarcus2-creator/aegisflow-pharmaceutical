import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { searchDrugLabels } from '../services/openFdaService.js';
import {
  createCatalogEntry,
  findCatalogEntryById,
  findExistingCatalogEntry,
  searchLocalCatalog,
} from '../models/catalogModel.js';

const ALLOWED_SOURCES = ['openfda', 'manual'];

const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);

const readSearchTerm = (req) => (typeof req.query.q === 'string' ? req.query.q.trim() : '');

export const searchCatalog = asyncHandler(async (req, res) => {
  const term = readSearchTerm(req);

  if (term.length < 2) {
    throw new AppError('Type at least 2 characters to search.', 400);
  }

  const suggestions = await searchDrugLabels(term);
  res.json({ suggestions });
});

export const searchLocal = asyncHandler(async (req, res) => {
  const term = readSearchTerm(req);

  if (term.length < 2) {
    throw new AppError('Type at least 2 characters to search.', 400);
  }

  const entries = await searchLocalCatalog(term);
  res.json({ entries });
});

export const getCatalogEntry = asyncHandler(async (req, res) => {
  const entry = await findCatalogEntryById(Number(req.params.id));

  if (!entry) {
    throw new AppError('Catalog entry not found.', 404);
  }

  res.json({ entry });
});

export const saveCatalogEntry = asyncHandler(async (req, res) => {
  const body = req.body;

  const brandName = text(body.brandName) || text(body.name);
  if (!brandName) {
    throw new AppError('Brand name is required.', 400);
  }

  const source = body.source ?? 'manual';
  if (!ALLOWED_SOURCES.includes(source)) {
    throw new AppError(`Source must be one of: ${ALLOWED_SOURCES.join(', ')}.`, 400);
  }

  const barcode = text(body.barcode);
  if (barcode && (barcode.length < 4 || barcode.length > 50 || /\s/.test(barcode))) {
    throw new AppError('Barcode must be 4 to 50 characters with no spaces.', 400);
  }

  const genericName = text(body.genericName);

  const existing = await findExistingCatalogEntry(brandName, genericName);
  if (existing) {
    return res.json({ entry: existing, created: false });
  }

  const entry = await createCatalogEntry({
    barcode,
    brandName,
    genericName,
    activeIngredients: text(body.activeIngredients),
    dosageForm: text(body.dosageForm),
    strength: text(body.strength),
    manufacturer: text(body.manufacturer),
    description: text(body.description),
    usageInfo: text(body.usageInfo),
    warnings: text(body.warnings),
    source,
    rawData: source === 'openfda' ? body : null,
  });

  res.status(201).json({ entry, created: true });
});