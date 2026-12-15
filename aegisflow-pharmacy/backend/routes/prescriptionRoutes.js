import { Router } from 'express';
import { getPrescription, getPrescriptions } from '../controllers/dispensingController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, authorize('admin', 'pharmacist'));

router.get('/', getPrescriptions);
router.get('/:id', getPrescription);

export default router;