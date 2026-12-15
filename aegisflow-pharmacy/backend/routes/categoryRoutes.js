import { Router } from 'express';
import {
  createNewCategory,
  getCategories,
  removeCategory,
  renameCategory,
} from '../controllers/categoryController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', getCategories);
router.post('/', authorize('admin', 'pharmacist'), createNewCategory);
router.patch('/:id', authorize('admin', 'pharmacist'), renameCategory);
router.delete('/:id', authorize('admin', 'pharmacist'), removeCategory);

export default router;