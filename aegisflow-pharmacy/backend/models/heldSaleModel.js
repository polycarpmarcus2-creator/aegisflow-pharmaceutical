import { query } from '../config/db.js';

export const createHeldSale = async ({ userId, customerId, label, items }) => {
  const result = await query(
    `INSERT INTO held_sales (user_id, customer_id, label, items)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [userId, customerId, label, JSON.stringify(items)]
  );
  return result.rows[0];
};

export const listHeldSales = async (userId) => {
  const result = await query('SELECT * FROM held_sales WHERE user_id = $1 ORDER BY id', [userId]);
  return result.rows;
};

export const deleteHeldSale = async (id, userId, isAdmin) => {
  const result = await query(
    'DELETE FROM held_sales WHERE id = $1 AND (user_id = $2 OR $3::boolean) RETURNING id',
    [id, userId, isAdmin]
  );
  return result.rowCount > 0;
};