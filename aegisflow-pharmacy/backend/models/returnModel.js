import pool, { query } from '../config/db.js';
import AppError from '../utils/AppError.js';

const roundMoney = (value) => Math.round(value * 100) / 100;

export const createReturn = async ({ saleId, reason, refundMethod, items }, userId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const saleResult = await client.query(
      'SELECT customer_id, status, subtotal, total FROM sales WHERE id = $1 FOR UPDATE',
      [saleId]
    );
    const sale = saleResult.rows[0];

    if (!sale) throw new AppError('Sale not found.', 404);
    if (sale.status !== 'completed') {
      throw new AppError(`Only a completed sale can have returns. This one is ${sale.status}.`, 400);
    }

    const lineResult = await client.query(
      `SELECT i.id, i.product_name, i.base_quantity, i.line_total, p.is_controlled,
              COALESCE(SUM(r.base_quantity), 0)::int AS returned,
              COALESCE(SUM(r.base_quantity) FILTER (WHERE r.restock), 0)::int AS restocked,
              COALESCE(SUM(r.refund_amount), 0) AS refunded
       FROM sale_items i
       JOIN products p ON p.id = i.product_id
       LEFT JOIN sale_return_items r ON r.sale_item_id = i.id
       WHERE i.sale_id = $1
       GROUP BY i.id, p.is_controlled`,
      [saleId]
    );
    const lines = new Map(lineResult.rows.map((row) => [row.id, row]));


    const paidShare = Number(sale.total) / Number(sale.subtotal);

    const returned = items.map((item) => {
      const line = lines.get(item.saleItemId);
      if (!line) throw new AppError(`Item ${item.saleItemId} is not on this sale.`, 400);

      const left = line.base_quantity - line.returned;
      if (item.baseQuantity > left) {
        throw new AppError(`${line.product_name}: only ${left} can still be returned.`, 400);
      }

      const lineNet = roundMoney(Number(line.line_total) * paidShare);
      const refund =
        item.baseQuantity === left
          ? roundMoney(lineNet - Number(line.refunded))
          : roundMoney((lineNet * item.baseQuantity) / line.base_quantity);

      return {
        ...item,
        refund,
        restock: item.resellable && !line.is_controlled,
        skip: line.restocked,
      };
    });

    const refundAmount = roundMoney(returned.reduce((sum, item) => sum + item.refund, 0));


    const money = await client.query(
      `SELECT
         COALESCE((SELECT SUM(amount) FROM payments WHERE sale_id = $1 AND method = 'credit'), 0)
           AS credit_paid,
         COALESCE((SELECT SUM(amount) FROM payments WHERE sale_id = $1 AND method <> 'credit'), 0)
           AS money_paid,
         COALESCE((SELECT SUM(refund_amount) FROM sale_returns
                   WHERE sale_id = $1 AND refund_method = 'credit'), 0) AS credit_refunded,
         COALESCE((SELECT SUM(refund_amount) FROM sale_returns
                   WHERE sale_id = $1 AND refund_method <> 'credit'), 0) AS money_refunded`,
      [saleId]
    );
    const m = money.rows[0];
    const limit =
      refundMethod === 'credit'
        ? roundMoney(Number(m.credit_paid) - Number(m.credit_refunded))
        : roundMoney(Number(m.money_paid) - Number(m.money_refunded));

    if (refundAmount > limit) {
      throw new AppError(
        `The refund is ${refundAmount}, but only ${limit} can be refunded by ${refundMethod}.`,
        400
      );
    }

    const header = await client.query(
      `INSERT INTO sale_returns (sale_id, user_id, reason, refund_amount, refund_method)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [saleId, userId, reason, refundAmount, refundMethod]
    );
    const returnId = header.rows[0].id;


    await client.query(
      `SELECT id FROM batches
       WHERE id IN (SELECT ib.batch_id FROM sale_item_batches ib
                    JOIN sale_items i ON i.id = ib.sale_item_id WHERE i.sale_id = $1)
       ORDER BY product_id, expiry_date, id
       FOR UPDATE`,
      [saleId]
    );

    for (const item of returned) {
      await client.query(
        `INSERT INTO sale_return_items
           (return_id, sale_item_id, base_quantity, refund_amount, restock)
         VALUES ($1, $2, $3, $4, $5)`,
        [returnId, item.saleItemId, item.baseQuantity, item.refund, item.restock]
      );

      if (!item.restock) continue;

      const allocations = await client.query(
        `SELECT batch_id, base_quantity FROM sale_item_batches
         WHERE sale_item_id = $1 ORDER BY batch_id`,
        [item.saleItemId]
      );

      
      let skip = item.skip;
      let left = item.baseQuantity;

      for (const allocation of allocations.rows) {
        const skipped = Math.min(skip, allocation.base_quantity);
        skip -= skipped;
        const add = Math.min(left, allocation.base_quantity - skipped);
        if (add === 0) continue;

        await client.query(
          'UPDATE batches SET quantity_remaining = quantity_remaining + $2 WHERE id = $1',
          [allocation.batch_id, add]
        );
        left -= add;
      }
    }

    await client.query('COMMIT');
    return {
      ...header.rows[0],
      items: returned.map(({ saleItemId, baseQuantity, refund, restock }) => ({
        saleItemId,
        baseQuantity,
        refund,
        restock,
      })),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const listReturns = async () => {
  const result = await query(
    `SELECT r.*, s.receipt_no, u.full_name AS user_name
     FROM sale_returns r
     JOIN sales s ON s.id = r.sale_id
     JOIN users u ON u.id = r.user_id
     ORDER BY r.id DESC
     LIMIT 100`
  );
  return result.rows;
};