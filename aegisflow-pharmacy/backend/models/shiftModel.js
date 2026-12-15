import pool, { query } from '../config/db.js';
import AppError from '../utils/AppError.js';

export const openShift = async (userId, openingCash) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(4002, $1::int)', [userId]);

    const open = await client.query(
      "SELECT id FROM shifts WHERE user_id = $1 AND status = 'open'",
      [userId]
    );
    if (open.rowCount > 0) {
      throw new AppError('You already have an open shift.', 400);
    }

    const result = await client.query(
      `INSERT INTO shifts (user_id, opened_at, opening_cash, status)
       VALUES ($1, NOW(), $2, 'open')
       RETURNING *`,
      [userId, openingCash]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const closeShift = async (userId, countedCash, notes) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const open = await client.query(
      "SELECT id FROM shifts WHERE user_id = $1 AND status = 'open' FOR UPDATE",
      [userId]
    );
    if (open.rowCount === 0) {
      throw new AppError('You have no open shift.', 400);
    }
    const shiftId = open.rows[0].id;

    const totals = await client.query(
      `SELECT s.opening_cash
         + COALESCE((SELECT SUM(p.amount) FROM payments p JOIN sales sa ON sa.id = p.sale_id
                     WHERE sa.shift_id = s.id AND sa.status = 'completed' AND p.method = 'cash'), 0)
         + COALESCE((SELECT SUM(cp.amount) FROM customer_payments cp
                     WHERE cp.user_id = s.user_id AND cp.method = 'cash'
                       AND cp.created_at >= s.opened_at), 0)
         - COALESCE((SELECT SUM(r.refund_amount) FROM sale_returns r
                     WHERE r.user_id = s.user_id AND r.refund_method = 'cash'
                       AND r.created_at >= s.opened_at), 0) AS expected
       FROM shifts s WHERE s.id = $1`,
      [shiftId]
    );

    const result = await client.query(
      `UPDATE shifts
       SET status = 'closed', closed_at = NOW(), expected_cash = $2, counted_cash = $3, notes = $4
       WHERE id = $1
       RETURNING *, (counted_cash - expected_cash) AS difference`,
      [shiftId, totals.rows[0].expected, countedCash, notes]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const listShifts = async (userId) => {
  const result = await query(
    `SELECT s.*, u.full_name AS user_name, (s.counted_cash - s.expected_cash) AS difference
     FROM shifts s
     JOIN users u ON u.id = s.user_id
     WHERE $1::int IS NULL OR s.user_id = $1::int
     ORDER BY s.id DESC
     LIMIT 100`,
    [userId]
  );
  return result.rows;
};