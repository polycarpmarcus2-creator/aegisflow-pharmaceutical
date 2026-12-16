import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  closeScannerSession,
  connectPhoneScanner,
  createScannerSession,
  acknowledgeScannerScan,
  disconnectPhoneScanner,
  getScannerScanResult,
  pollScannerSession,
  receiveScannerCode,
} from '../controllers/scannerController.js';

const router = Router();

router.post('/sessions', authenticate, createScannerSession);
router.get('/sessions/:code/poll', authenticate, pollScannerSession);
router.delete('/sessions/:code', authenticate, closeScannerSession);
router.post('/sessions/:code/connect', connectPhoneScanner);
router.post('/sessions/:code/disconnect', disconnectPhoneScanner);
router.get('/sessions/:code/scans/:scanId/result', getScannerScanResult);
router.post('/sessions/:code/scans/:scanId/result', authenticate, acknowledgeScannerScan);
router.post('/sessions/:code/scans', receiveScannerCode);

export default router;
