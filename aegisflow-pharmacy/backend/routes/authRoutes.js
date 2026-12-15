import { Router } from 'express';
import { login, me, setup } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.post('/setup', setup);
router.post('/login', login);
router.get('/me', authenticate, me);

export default router;