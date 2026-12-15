import pool, { query } from '../config/db.js';
import AppError from '../utils/AppError.js';

export const applyAdjustment = async (client, { batchId, change, reason, notes }, userId) => {
  const batchResult = await client.query(
    `SELECT b.id, b.product_id, b.batch_number, b.quantity_remaining, p.is_controlled
     FROM batches b
     JOIN products p ON p.id = b.product_id
     WHERE b.id = $1
     FOR UPDATE OF b`,
    [batchId]
  );

  if (batchResult.rowCount === 0) {
    throw new AppError('Batch not found.', 404);
  }

  const batch = batchResult.rows[0];
  const newQuantity = batch.quantity_remaining + change;

  if (newQuantity < 0) {
    throw new AppError(
      `Batch ${batch.batch_number} only has ${batch.quantity_remaining} left. It cannot go below 0.`,
      400
    );
  }

  await client.query('UPDATE batches SET quantity_remaining = $2 WHERE id = $1', [
    batchId,
    newQuantity,
  ]);

  const adjustmentResult = await client.query(
    `INSERT INTO stock_adjustments (batch_id, quantity_change, reason, notes, user_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, batch_id, quantity_change, reason, notes, user_id, created_at`,
    [batchId, change, reason, notes, userId]
  );

  if (batch.is_controlled) {
    const balanceResult = await client.query(
      'SELECT COALESCE(SUM(quantity_remaining), 0)::int AS balance FROM batches WHERE product_id = $1',
      [batch.product_id]
    );

    await client.query(
      `INSERT INTO controlled_drug_register
         (product_id, batch_id, entry_type, quantity, balance_after, user_id, notes)
       VALUES ($1, $2, 'adjustment', $3, $4, $5, $6)`,
      [
        batch.product_id,
        batchId,
        change,
        balanceResult.rows[0].balance,
        userId,
        `Adjustment (${reason})${notes ? `: ${notes}` : ''}`,
      ]
    );
  }

  return {
    ...adjustmentResult.rows[0],
    product_id: batch.product_id,
    batch_number: batch.batch_number,
    quantity_before: batch.quantity_remaining,
    quantity_after: newQuantity,
  };
};

export const createAdjustment = async (data, userId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const adjustment = await applyAdjustment(client, data, userId);
    await client.query('COMMIT');
    return adjustment;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const writeOffExpiredBatches = async (userId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const expired = await client.query(
      `SELECT id, quantity_remaining
       FROM batches
       WHERE quantity_remaining > 0 AND expiry_date < CURRENT_DATE
       ORDER BY id
       FOR UPDATE`
    );

    const written = [];

    for (const batch of expired.rows) {
      const adjustment = await applyAdjustment(
        client,
        {
          batchId: batch.id,
          change: -batch.quantity_remaining,
          reason: 'expired',
          notes: 'Bulk write-off of expired stock',
        },
        userId
      );
      written.push(adjustment);
    }

    await client.query('COMMIT');
    return written;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const listAdjustments = async ({ productId, batchId, limit = 50, offset = 0 }) => {
  const conditions = [];
  const params = [];

  if (productId) {
    params.push(productId);
    conditions.push(`b.product_id = $${params.length}`);
  }

  if (batchId) {
    params.push(batchId);
    conditions.push(`a.batch_id = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  params.push(limit, offset);

  const result = await query(
    `SELECT a.id, a.batch_id, b.batch_number, b.product_id, p.name AS product_name,
            a.quantity_change, a.reason, a.notes, a.user_id, a.created_at
     FROM stock_adjustments a
     JOIN batches b ON b.id = a.batch_id
     JOIN products p ON p.id = b.product_id
     ${where}
     ORDER BY a.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return result.rows;
};