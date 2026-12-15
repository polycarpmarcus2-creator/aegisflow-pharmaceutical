import pool, { query } from '../config/db.js';
import AppError from '../utils/AppError.js';
import { applyAdjustment } from './stockAdjustmentModel.js';

export const startStockTake = async ({ categoryId, notes }, userId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(4001)');

    const open = await client.query("SELECT id FROM stock_takes WHERE status = 'open' LIMIT 1");
    if (open.rowCount > 0) {
      throw new AppError(`Stock take #${open.rows[0].id} is already open.`, 400);
    }

    const take = await client.query(
      `INSERT INTO stock_takes (status, category_id, notes, started_by)
       VALUES ('open', $1, $2, $3)
       RETURNING id`,
      [categoryId ?? null, notes ?? null, userId]
    );
    const takeId = take.rows[0].id;

    const items = await client.query(
      `INSERT INTO stock_take_items (stock_take_id, batch_id, expected_qty)
       SELECT $1, b.id, b.quantity_remaining
       FROM batches b
       JOIN products p ON p.id = b.product_id
       WHERE b.quantity_remaining > 0
         AND p.is_active = TRUE
         AND ($2::int IS NULL OR p.category_id = $2::int)`,
      [takeId, categoryId ?? null]
    );

    if (items.rowCount === 0) {
      throw new AppError('There is no stock to count.', 400);
    }

    await client.query('COMMIT');
    return takeId;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const listStockTakes = async () => {
  const result = await query(
    `SELECT t.id, t.status, t.category_id, t.notes, t.started_by, t.completed_by,
            t.started_at, t.completed_at,
            COUNT(i.id)::int AS item_count,
            COUNT(i.counted_qty)::int AS counted_count
     FROM stock_takes t
     LEFT JOIN stock_take_items i ON i.stock_take_id = t.id
     GROUP BY t.id
     ORDER BY t.id DESC`
  );
  return result.rows;
};

export const findStockTake = async (id) => {
  const takeResult = await query(
    `SELECT id, status, category_id, notes, started_by, completed_by, started_at, completed_at
     FROM stock_takes WHERE id = $1`,
    [id]
  );

  const take = takeResult.rows[0];
  if (!take) {
    return null;
  }

  const items = await query(
    `SELECT i.id, i.batch_id, b.batch_number, p.name AS product_name,
            to_char(b.expiry_date, 'YYYY-MM-DD') AS expiry_date,
            i.expected_qty, i.counted_qty,
            (i.counted_qty - i.expected_qty) AS variance
     FROM stock_take_items i
     JOIN batches b ON b.id = i.batch_id
     JOIN products p ON p.id = b.product_id
     WHERE i.stock_take_id = $1
     ORDER BY p.name, b.expiry_date, i.id`,
    [id]
  );

  return { ...take, items: items.rows };
};

export const setCountedQuantity = async (takeId, itemId, counted) => {
  const take = await query('SELECT status FROM stock_takes WHERE id = $1', [takeId]);
  if (take.rowCount === 0) {
    throw new AppError('Stock take not found.', 404);
  }
  if (take.rows[0].status !== 'open') {
    throw new AppError('This stock take is not open.', 400);
  }

  const result = await query(
    `UPDATE stock_take_items
     SET counted_qty = $3
     WHERE id = $2 AND stock_take_id = $1
     RETURNING id, batch_id, expected_qty, counted_qty, (counted_qty - expected_qty) AS variance`,
    [takeId, itemId, counted]
  );

  if (result.rowCount === 0) {
    throw new AppError('Item not found in this stock take.', 404);
  }

  return result.rows[0];
};

export const completeStockTake = async (takeId, userId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const take = await client.query('SELECT status FROM stock_takes WHERE id = $1 FOR UPDATE', [
      takeId,
    ]);
    if (take.rowCount === 0) {
      throw new AppError('Stock take not found.', 404);
    }
    if (take.rows[0].status !== 'open') {
      throw new AppError('This stock take is not open.', 400);
    }

    const items = await client.query(
      `SELECT id, batch_id, expected_qty, counted_qty
       FROM stock_take_items
       WHERE stock_take_id = $1
       ORDER BY id`,
      [takeId]
    );

    const adjustments = [];
    let uncounted = 0;

    for (const item of items.rows) {
      if (item.counted_qty === null) {
        uncounted += 1;
        continue;
      }

      const variance = item.counted_qty - item.expected_qty;
      if (variance === 0) {
        continue;
      }

      const adjustment = await applyAdjustment(
        client,
        {
          batchId: item.batch_id,
          change: variance,
          reason: 'stock_take',
          notes: `Stock take #${takeId}`,
        },
        userId
      );
      adjustments.push(adjustment);
    }

    await client.query(
      `UPDATE stock_takes SET status = 'completed', completed_by = $2, completed_at = NOW()
       WHERE id = $1`,
      [takeId, userId]
    );

    await client.query('COMMIT');
    return { adjustments, uncounted };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const cancelStockTake = async (takeId) => {
  const result = await query(
    `UPDATE stock_takes SET status = 'cancelled'
     WHERE id = $1 AND status = 'open'
     RETURNING id`,
    [takeId]
  );

  if (result.rowCount === 0) {
    const exists = await query('SELECT 1 FROM stock_takes WHERE id = $1', [takeId]);
    throw exists.rowCount === 0
      ? new AppError('Stock take not found.', 404)
      : new AppError('This stock take is not open.', 400);
  }
};