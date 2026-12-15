import { Router } from 'express';
import {
  adjustStock,
  getAdjustments,
  writeOffExpired,
} from '../controllers/stockAdjustmentController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'pharmacist'), getAdjustments);
router.post('/', authorize('admin', 'pharmacist'), adjustStock);
router.post('/write-off-expired', authorize('admin'), writeOffExpired);

export default router;