import { Router } from 'express';
import {
  completeSale,
  getReceipt,
  getSale,
  getSales,
  voidCompletedSale,
} from '../controllers/saleController.js';
import { getHeldSales, holdSale, removeHeldSale } from '../controllers/heldSaleController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', getSales);
router.post('/', completeSale);
router.post('/hold', holdSale);
router.get('/held', getHeldSales);
router.delete('/held/:id', removeHeldSale);
router.get('/:id', getSale);
router.get('/:id/receipt', getReceipt);
router.post('/:id/void', authorize('admin', 'pharmacist'), voidCompletedSale);

export default router;