import { Router } from 'express';
import {
  cancelTake,
  completeTake,
  countItem,
  getStockTake,
  getStockTakes,
  startTake,
} from '../controllers/stockTakeController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);
router.use(authorize('admin', 'pharmacist'));

router.get('/', getStockTakes);
router.post('/', startTake);
router.get('/:id', getStockTake);
router.patch('/:id/items/:itemId', countItem);
router.post('/:id/complete', authorize('admin'), completeTake);
router.post('/:id/cancel', cancelTake);

export default router;