import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import productRoutes from './routes/productRoutes.js';
import barcodeRoutes from './routes/barcodeRoutes.js';
import scannerRoutes from './routes/scannerRoutes.js';
import catalogRoutes from './routes/catalogRoutes.js';
import supplierRoutes from './routes/supplierRoutes.js';
import purchaseRoutes from './routes/purchaseRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import batchRoutes from './routes/batchRoutes.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import stockAdjustmentRoutes from './routes/stockAdjustmentRoutes.js';
import stockTakeRoutes from './routes/stockTakeRoutes.js';
import saleRoutes from './routes/saleRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import prescriptionRoutes from './routes/prescriptionRoutes.js';
import controlledRegisterRoutes from './routes/controlledRegisterRoutes.js';
import shiftRoutes from './routes/shiftRoutes.js';
import returnRoutes from './routes/returnRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import auditTrail from './middleware/audit.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

const app = express();

app.use(cors());
app.use(express.json());
app.use(auditTrail);
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'AegisflowPharmaceutical', scannerPairing: 'http-polling' });
});

app.get('/scan', (req, res) => {
  res.sendFile(path.join(currentDir, 'public', 'scan.html'));
});

app.get('/pc-test', (req, res) => {
  res.sendFile(path.join(currentDir, 'public', 'pc-test.html'));
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/barcodes', barcodeRoutes);
app.use('/api/scanners', scannerRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/batches', batchRoutes);
app.use('/api/stock-adjustments', stockAdjustmentRoutes);
app.use('/api/stock-takes', stockTakeRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/controlled-register', controlledRegisterRoutes);
app.use('/api/shifts', shiftRoutes);
app.use('/api/returns', returnRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/audit-logs', auditRoutes);


app.use(express.static(path.join(currentDir, '..', 'frontend')));
app.use(notFound);
app.use(errorHandler);

export default app;
