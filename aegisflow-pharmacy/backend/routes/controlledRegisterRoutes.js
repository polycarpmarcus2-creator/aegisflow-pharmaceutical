import { Router } from 'express';
import { getRegister, getRegisterBalances } from '../controllers/dispensingController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, authorize('admin', 'pharmacist'));

router.get('/', getRegister);
router.get('/balances', getRegisterBalances);

export default router;