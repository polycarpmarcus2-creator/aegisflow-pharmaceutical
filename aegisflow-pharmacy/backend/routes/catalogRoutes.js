import { Router } from 'express';
import {
  getCatalogEntry,
  saveCatalogEntry,
  searchCatalog,
  searchLocal,
} from '../controllers/catalogController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/search', authorize('admin', 'pharmacist'), searchCatalog);
router.get('/local', searchLocal);
router.get('/:id', getCatalogEntry);
router.post('/', authorize('admin', 'pharmacist'), saveCatalogEntry);

export default router;