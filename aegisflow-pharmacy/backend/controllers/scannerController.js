import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { checkBarcodeFields, cleanBarcode } from '../utils/barcodeValidation.js';
import {
  connectPhoneHttp,
  createSession,
  disconnectPhoneHttp,
  findOwnedSession,
  queueScannerCode,
  removeSession,
  takeScannerCodes,
} from '../utils/pairingStore.js';

const requireOwnedSession = (req) => {
  const session = findOwnedSession(req.params.code, req.user.id);
  if (!session) throw new AppError('Scanner session expired. Reopen phone pairing in the POS.', 404);
  return session;
};

export const createScannerSession = asyncHandler(async (req, res) => {
  const code = createSession(req.user.id);
  res.status(201).json({ code, expiresInSeconds: 600 });
});

export const pollScannerSession = asyncHandler(async (req, res) => {
  const session = requireOwnedSession(req);
  res.json({
    phoneConnected: session.phoneConnected,
    scans: takeScannerCodes(session),
  });
});

export const closeScannerSession = asyncHandler(async (req, res) => {
  requireOwnedSession(req);
  removeSession(req.params.code);
  res.status(204).end();
});

export const connectPhoneScanner = asyncHandler(async (req, res) => {
  const session = connectPhoneHttp(req.params.code);
  if (!session) throw new AppError('This scanner pairing code expired. Create a new code on the POS.', 404);
  res.json({ connected: true });
});

export const disconnectPhoneScanner = asyncHandler(async (req, res) => {
  if (!disconnectPhoneHttp(req.params.code)) {
    return res.status(204).end();
  }
  res.status(204).end();
});

export const receiveScannerCode = asyncHandler(async (req, res) => {
  const barcode = cleanBarcode(req.body?.barcode);
  checkBarcodeFields({ barcode });
  const session = queueScannerCode(req.params.code, barcode);
  if (!session) throw new AppError('This scanner pairing code expired. Create a new code on the POS.', 404);
  res.status(202).json({ accepted: true });
});
