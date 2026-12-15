import { query } from '../config/db.js';
import { PRODUCT_SELECT } from './productModel.js';

export const addBarcode = async (productId, { barcode, unitId, barcodeType }) => {
  const result = await query(
    `INSERT INTO product_barcodes (product_id, unit_id, barcode, barcode_type)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [productId, unitId || null, barcode, barcodeType || 'EAN']
  );
  return result.rows[0];
};

export const listBarcodesForProduct = async (productId) => {
  const result = await query(
    `SELECT b.id, b.barcode, b.barcode_type, b.unit_id, u.unit_name
     FROM product_barcodes b
     LEFT JOIN product_units u ON u.id = b.unit_id
     WHERE b.product_id = $1
     ORDER BY b.id`,
    [productId]
  );
  return result.rows;
};

export const findBarcodeById = async (id) => {
  const result = await query('SELECT * FROM product_barcodes WHERE id = $1', [id]);
  return result.rows[0];
};

export const findByBarcode = async (code) => {
  const result = await query(
    `${PRODUCT_SELECT}
     JOIN product_barcodes pb ON pb.product_id = p.id
     WHERE pb.barcode = $1`,
    [code]
  );

  const product = result.rows[0];
  if (!product) {
    return null;
  }

  const unitResult = await query(
    `SELECT u.id, u.unit_name, u.base_qty, u.selling_price
     FROM product_barcodes pb
     LEFT JOIN product_units u ON u.id = pb.unit_id
     WHERE pb.barcode = $1`,
    [code]
  );

  return { product, scannedUnit: unitResult.rows[0]?.id ? unitResult.rows[0] : null };
};

export const deleteBarcode = async (id) => {
  const result = await query('DELETE FROM product_barcodes WHERE id = $1 RETURNING id', [id]);
  return result.rowCount > 0;
};