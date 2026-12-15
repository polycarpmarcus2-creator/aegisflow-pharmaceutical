import { Router } from 'express';
import {
  getDashboard,
  getProfitReport,
  getSalesReport,
  getStockAlerts,
  getStockValue,
} from '../controllers/reportController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, authorize('admin', 'pharmacist'));

router.get('/dashboard', getDashboard);
router.get('/sales', getSalesReport);
router.get('/profit', getProfitReport);
router.get('/stock-value', getStockValue);
router.get('/stock-alerts', getStockAlerts);

export default router;