import { Router } from 'express';
import {
  addProductUnit,
  createNewProduct,
  editProduct,
  editProductUnit,
  getProduct,
  getProducts,
  removeProductUnit,
  setUnitPrice,
} from '../controllers/productController.js';
import { addProductBarcode, getProductBarcodes } from '../controllers/barcodeController.js';
import { getProductPriceHistory } from '../controllers/priceHistoryController.js';
import { getProductBatches } from '../controllers/batchController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', getProducts);
router.get('/:id', getProduct);

router.post('/', authorize('admin', 'pharmacist'), createNewProduct);
router.patch('/:id', authorize('admin', 'pharmacist'), editProduct);

router.post('/:id/units', authorize('admin', 'pharmacist'), addProductUnit);
router.patch('/:id/units/:unitId', authorize('admin', 'pharmacist'), editProductUnit);
router.delete('/:id/units/:unitId', authorize('admin', 'pharmacist'), removeProductUnit);

router.patch('/:id/units/:unitId/price', authorize('admin'), setUnitPrice);

router.get('/:id/barcodes', getProductBarcodes);
router.post('/:id/barcodes', authorize('admin', 'pharmacist'), addProductBarcode);

router.get('/:id/price-history', authorize('admin', 'pharmacist'), getProductPriceHistory);

router.get('/:id/batches', getProductBatches);

export default router;