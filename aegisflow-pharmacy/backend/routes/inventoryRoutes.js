import { Router } from 'express';
import {
  getExpired,
  getExpiring,
  getLowStock,
  getStock,
} from '../controllers/inventoryController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/stock', getStock);
router.get('/low-stock', authorize('admin', 'pharmacist'), getLowStock);
router.get('/expiring', authorize('admin', 'pharmacist'), getExpiring);
router.get('/expired', authorize('admin', 'pharmacist'), getExpired);

export default router;