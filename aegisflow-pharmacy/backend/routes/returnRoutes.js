import { Router } from 'express';
import { addReturn, getReturns } from '../controllers/returnController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, authorize('admin', 'pharmacist'));

router.get('/', getReturns);
router.post('/', addReturn);

export default router;