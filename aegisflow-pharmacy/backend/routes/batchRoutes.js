import { Router } from 'express';
import { getBatch, getBatches, recallBatch } from '../controllers/batchController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', getBatches);
router.get('/:id', getBatch);
router.patch('/:id/recall', authorize('admin', 'pharmacist'), recallBatch);

export default router;