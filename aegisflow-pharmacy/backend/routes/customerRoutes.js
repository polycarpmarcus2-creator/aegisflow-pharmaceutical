import { Router } from 'express';
import {
  createCustomer,
  editCustomer,
  getCustomer,
  getCustomers,
  getStatement,
  payDebt,
} from '../controllers/customerController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', getCustomers);
router.post('/', createCustomer);
router.get('/:id', getCustomer);
router.patch('/:id', authorize('admin', 'pharmacist'), editCustomer);
router.post('/:id/payments', payDebt);
router.get('/:id/statement', getStatement);

export default router;