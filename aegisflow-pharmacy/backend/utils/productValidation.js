import AppError from './AppError.js';

const isWholePositive = (value) => Number.isInteger(value) && value > 0;
const isValidPrice = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;

export const checkProductFields = (data, { isNew = false } = {}) => {
  if (isNew && (typeof data.name !== 'string' || !data.name.trim())) {
    throw new AppError('Product name is required.', 400);
  }

  if (data.name !== undefined && (typeof data.name !== 'string' || !data.name.trim())) {
    throw new AppError('Product name cannot be empty.', 400);
  }

  if (data.baseUnit !== undefined && (typeof data.baseUnit !== 'string' || !data.baseUnit.trim())) {
    throw new AppError('Base unit cannot be empty (for example tablet, sachet or ml).', 400);
  }

  if (data.reorderLevel !== undefined && !(Number.isInteger(data.reorderLevel) && data.reorderLevel >= 0)) {
    throw new AppError('Reorder level must be a whole number, 0 or more.', 400);
  }

  if (data.isControlled === true && data.requiresPrescription === false) {
    throw new AppError('A controlled drug must also require a prescription.', 400);
  }
};

export const checkPrice = (price) => {
  if (!isValidPrice(price)) {
    throw new AppError('Price must be a number, 0 or more.', 400);
  }
};

export const checkUnitFields = (unit, { isNew = false } = {}) => {
  if (isNew || unit.unitName !== undefined) {
    if (typeof unit.unitName !== 'string' || !unit.unitName.trim()) {
      throw new AppError('Each unit needs a name, for example box, strip or tablet.', 400);
    }
  }

  if (isNew || unit.baseQty !== undefined) {
    if (!isWholePositive(unit.baseQty)) {
      throw new AppError('Base quantity must be a whole number greater than 0.', 400);
    }
  }

  if (isNew || unit.sellingPrice !== undefined) {
    checkPrice(unit.sellingPrice);
  }
};

export const checkUnits = (units) => {
  if (!Array.isArray(units) || units.length === 0) {
    throw new AppError('A product needs at least one unit.', 400);
  }

  units.forEach((unit) => checkUnitFields(unit, { isNew: true }));

  const names = units.map((unit) => unit.unitName.trim().toLowerCase());
  if (new Set(names).size !== names.length) {
    throw new AppError('Two units cannot have the same name.', 400);
  }

  if (units.filter((unit) => unit.isDefault).length > 1) {
    throw new AppError('Only one unit can be the default.', 400);
  }

  if (!units.some((unit) => unit.baseQty === 1)) {
    throw new AppError(
      'One unit must have a base quantity of 1 (the smallest unit, such as a tablet or sachet).',
      400
    );
  }
};