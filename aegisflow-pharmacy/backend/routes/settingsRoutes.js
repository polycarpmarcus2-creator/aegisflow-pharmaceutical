import { Router } from 'express';
import { editSettings, readSettings } from '../controllers/adminController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', readSettings);
router.patch('/', authorize('admin'), editSettings);

export default router;