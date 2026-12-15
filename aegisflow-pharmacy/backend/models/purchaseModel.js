import pool, { query } from '../config/db.js';

const PURCHASE_COLUMNS = `
  p.id,
  p.supplier_id,
  s.name AS supplier_name,
  p.invoice_no,
  to_char(p.purchase_date, 'YYYY-MM-DD') AS purchase_date,
  p.total_cost,
  p.amount_paid,
  (p.total_cost - p.amount_paid) AS balance_due,
  p.notes,
  p.received_by,
  p.created_at
`;

export const getExpiryAlertDays = async () => {
  const result = await query('SELECT expiry_alert_days FROM settings WHERE id = 1');
  return result.rows[0]?.expiry_alert_days ?? 90;
};

export const findProductsForPurchase = async (ids) => {
  const result = await query(
    'SELECT id, name, is_active, is_controlled FROM products WHERE id = ANY($1::int[])',
    [ids]
  );
  return result.rows;
};

export const findUnitsForPurchase = async (ids) => {
  const result = await query(
    'SELECT id, product_id, unit_name, base_qty FROM product_units WHERE id = ANY($1::int[])',
    [ids]
  );
  return result.rows;
};

export const createPurchase = async (header, lines, userId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const purchaseResult = await client.query(
      `INSERT INTO purchases
         (supplier_id, invoice_no, purchase_date, total_cost, amount_paid, notes, received_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        header.supplierId,
        header.invoiceNo,
        header.purchaseDate,
        header.totalCost,
        header.amountPaid,
        header.notes,
        userId,
      ]
    );

    const purchaseId = purchaseResult.rows[0].id;

    for (const line of lines) {
      const batchResult = await client.query(
        `INSERT INTO batches
           (product_id, purchase_id, batch_number, expiry_date,
            quantity_received, quantity_remaining, cost_per_base_unit)
         VALUES ($1, $2, $3, $4, $5, $5, $6)
         RETURNING id`,
        [
          line.productId,
          purchaseId,
          line.batchNumber,
          line.expiryDate,
          line.baseQuantity,
          line.costPerBaseUnit,
        ]
      );

      const batchId = batchResult.rows[0].id;

      if (line.isControlled) {
        const balanceResult = await client.query(
          'SELECT COALESCE(SUM(quantity_remaining), 0)::int AS balance FROM batches WHERE product_id = $1',
          [line.productId]
        );

        await client.query(
          `INSERT INTO controlled_drug_register
             (product_id, batch_id, entry_type, quantity, balance_after, user_id, notes)
           VALUES ($1, $2, 'received', $3, $4, $5, $6)`,
          [
            line.productId,
            batchId,
            line.baseQuantity,
            balanceResult.rows[0].balance,
            userId,
            `Received in purchase #${purchaseId}`,
          ]
        );
      }
    }

    if (header.amountPaid > 0) {
      await client.query(
        `INSERT INTO supplier_payments (purchase_id, amount, method, reference, user_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [purchaseId, header.amountPaid, header.paymentMethod, header.paymentReference, userId]
      );
    }

    await client.query('COMMIT');
    return purchaseId;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const listPurchases = async ({ supplierId, from, to, limit = 50, offset = 0 }) => {
  const conditions = [];
  const params = [];

  if (supplierId) {
    params.push(supplierId);
    conditions.push(`p.supplier_id = $${params.length}`);
  }

  if (from) {
    params.push(from);
    conditions.push(`p.purchase_date >= $${params.length}`);
  }

  if (to) {
    params.push(to);
    conditions.push(`p.purchase_date <= $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  params.push(limit, offset);

  const result = await query(
    `SELECT ${PURCHASE_COLUMNS}
     FROM purchases p
     LEFT JOIN suppliers s ON s.id = p.supplier_id
     ${where}
     ORDER BY p.purchase_date DESC, p.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return result.rows;
};

export const findPurchaseById = async (id) => {
  const purchaseResult = await query(
    `SELECT ${PURCHASE_COLUMNS}
     FROM purchases p
     LEFT JOIN suppliers s ON s.id = p.supplier_id
     WHERE p.id = $1`,
    [id]
  );

  const purchase = purchaseResult.rows[0];
  if (!purchase) {
    return null;
  }

  const linesResult = await query(
    `SELECT b.id AS batch_id,
            b.product_id,
            pr.name AS product_name,
            b.batch_number,
            to_char(b.expiry_date, 'YYYY-MM-DD') AS expiry_date,
            b.quantity_received,
            b.quantity_remaining,
            b.cost_per_base_unit
     FROM batches b
     JOIN products pr ON pr.id = b.product_id
     WHERE b.purchase_id = $1
     ORDER BY b.id`,
    [id]
  );

  const paymentsResult = await query(
    `SELECT id, amount, method, reference, user_id, created_at
     FROM supplier_payments
     WHERE purchase_id = $1
     ORDER BY id`,
    [id]
  );

  return { ...purchase, lines: linesResult.rows, payments: paymentsResult.rows };
};