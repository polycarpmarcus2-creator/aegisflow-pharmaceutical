import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { checkBarcodeFields, cleanBarcode } from '../utils/barcodeValidation.js';
import {
  connectPhoneHttp,
  createSession,
  disconnectPhoneHttp,
  findOwnedSession,
  getScannerResult,
  queueScannerCode,
  removeSession,
  saveScannerResult,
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
  const scanId = req.body?.scanId;
  if (scanId !== undefined && (typeof scanId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(scanId))) {
    throw new AppError('The scanner request id is invalid.', 400);
  }
  const queued = queueScannerCode(req.params.code, barcode, scanId);
  if (!queued) throw new AppError('This scanner pairing code expired. Create a new code on the POS.', 404);
  res.status(202).json({ accepted: true, scanId: queued.scanId });
});

export const acknowledgeScannerScan = asyncHandler(async (req, res) => {
  requireOwnedSession(req);
  const allowed = ['added', 'identified', 'not_found', 'error'];
  const status = req.body?.status;
  if (!allowed.includes(status)) throw new AppError('The scanner result is invalid.', 400);
  const result = {
    status,
    productName: typeof req.body?.productName === 'string' ? req.body.productName.slice(0, 140) : '',
    message: typeof req.body?.message === 'string' ? req.body.message.slice(0, 180) : '',
  };
  if (!saveScannerResult(req.params.code, req.params.scanId, result)) {
    throw new AppError('This scanner pairing code expired. Reopen phone pairing in the POS.', 404);
  }
  res.json({ acknowledged: true });
});

export const getScannerScanResult = asyncHandler(async (req, res) => {
  const result = getScannerResult(req.params.code, req.params.scanId);
  if (!result) throw new AppError('This scanner pairing code expired. Reopen phone pairing in the POS.', 404);
  res.json(result);
});
