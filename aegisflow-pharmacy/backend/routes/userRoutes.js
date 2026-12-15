import { Router } from 'express';
import { createStaff, getUsers, updateStaff } from '../controllers/userController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/', getUsers);
router.post('/', createStaff);
router.patch('/:id', updateStaff);

export default router;