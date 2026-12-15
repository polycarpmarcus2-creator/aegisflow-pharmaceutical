import pool, { query } from '../config/db.js';
import AppError from '../utils/AppError.js';

const roundMoney = (value) => Math.round(value * 100) / 100;

export const addPaymentToPurchase = async (purchaseId, { amount, method, reference }, userId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const purchaseResult = await client.query(
      'SELECT id, total_cost, amount_paid FROM purchases WHERE id = $1 FOR UPDATE',
      [purchaseId]
    );

    if (purchaseResult.rowCount === 0) {
      throw new AppError('Purchase not found.', 404);
    }

    const totalCost = Number(purchaseResult.rows[0].total_cost);
    const amountPaid = Number(purchaseResult.rows[0].amount_paid);
    const balance = roundMoney(totalCost - amountPaid);

    if (balance <= 0) {
      throw new AppError('This purchase is already fully paid.', 400);
    }

    if (amount > balance) {
      throw new AppError(`Payment (${amount}) is more than the balance due (${balance}).`, 400);
    }

    const paymentResult = await client.query(
      `INSERT INTO supplier_payments (purchase_id, amount, method, reference, user_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [purchaseId, amount, method, reference, userId]
    );

    await client.query('UPDATE purchases SET amount_paid = amount_paid + $2 WHERE id = $1', [
      purchaseId,
      amount,
    ]);

    await client.query('COMMIT');
    return paymentResult.rows[0].id;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const getSupplierBalance = async (supplierId) => {
  const totalsResult = await query(
    `SELECT COUNT(*)::int AS purchase_count,
            COALESCE(SUM(total_cost), 0) AS total_purchased,
            COALESCE(SUM(amount_paid), 0) AS total_paid,
            COALESCE(SUM(total_cost - amount_paid), 0) AS balance_due
     FROM purchases
     WHERE supplier_id = $1`,
    [supplierId]
  );

  const unpaidResult = await query(
    `SELECT id,
            invoice_no,
            to_char(purchase_date, 'YYYY-MM-DD') AS purchase_date,
            total_cost,
            amount_paid,
            (total_cost - amount_paid) AS balance_due
     FROM purchases
     WHERE supplier_id = $1
       AND total_cost > amount_paid
     ORDER BY purchase_date, id`,
    [supplierId]
  );

  return { ...totalsResult.rows[0], unpaid_purchases: unpaidResult.rows };
};