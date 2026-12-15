import { query } from '../config/db.js';

export const listPriceHistoryForProduct = async (productId, limit = 50) => {
  const result = await query(
    `SELECT ph.*, u.unit_name
     FROM price_history ph
     JOIN product_units u ON u.id = ph.product_unit_id
     WHERE u.product_id = $1
     ORDER BY ph.id DESC
     LIMIT $2`,
    [productId, limit]
  );
  return result.rows;
};