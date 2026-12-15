import { Router } from 'express';
import { getPurchase, getPurchases, receivePurchase } from '../controllers/purchaseController.js';
import { payPurchase } from '../controllers/supplierPaymentController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);
router.use(authorize('admin', 'pharmacist'));

router.get('/', getPurchases);
router.get('/:id', getPurchase);
router.post('/', receivePurchase);

router.patch('/:id/payment', authorize('admin'), payPurchase);

export default router;