import { Router } from 'express';
import { lookupBarcode, removeBarcode } from '../controllers/barcodeController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.delete('/item/:barcodeId', authorize('admin', 'pharmacist'), removeBarcode);
router.get('/:code', lookupBarcode);

export default router;