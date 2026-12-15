import { Router } from 'express';
import {
  createNewSupplier,
  editSupplier,
  getSupplier,
  getSuppliers,
} from '../controllers/supplierController.js';
import { getBalance } from '../controllers/supplierPaymentController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);
router.use(authorize('admin', 'pharmacist'));

router.get('/', getSuppliers);
router.get('/:id', getSupplier);
router.get('/:id/balance', getBalance);
router.post('/', createNewSupplier);
router.patch('/:id', editSupplier);

export default router;