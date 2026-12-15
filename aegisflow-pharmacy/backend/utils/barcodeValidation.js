import AppError from './AppError.js';

export const BARCODE_TYPES = ['EAN', 'GTIN', 'CUSTOM'];

export const cleanBarcode = (value) => (typeof value === 'string' ? value.trim() : '');

export const checkBarcodeFields = ({ barcode, barcodeType, unitId }) => {
  const code = cleanBarcode(barcode);

  if (code.length < 4 || code.length > 50) {
    throw new AppError('Barcode must be between 4 and 50 characters.', 400);
  }

  if (/\s/.test(code)) {
    throw new AppError('Barcode cannot contain spaces.', 400);
  }

  if (barcodeType !== undefined && !BARCODE_TYPES.includes(barcodeType)) {
    throw new AppError(`Barcode type must be one of: ${BARCODE_TYPES.join(', ')}.`, 400);
  }

  if (unitId !== undefined && unitId !== null && !Number.isInteger(unitId)) {
    throw new AppError('Unit id must be a whole number.', 400);
  }
};