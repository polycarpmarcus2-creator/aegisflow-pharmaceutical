import { Router } from 'express';
import { endShift, getShifts, startShift } from '../controllers/shiftController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', getShifts);
router.post('/open', startShift);
router.post('/close', endShift);

export default router;