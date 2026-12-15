import { query } from '../config/db.js';

const BATCH_SELECT = `
  SELECT b.id,
         b.product_id,
         p.name AS product_name,
         b.batch_number,
         to_char(b.expiry_date, 'YYYY-MM-DD') AS expiry_date,
         (b.expiry_date < CURRENT_DATE) AS is_expired,
         b.quantity_received,
         b.quantity_remaining,
         b.cost_per_base_unit,
         b.is_recalled,
         b.purchase_id,
         b.received_at
  FROM batches b
  JOIN products p ON p.id = b.product_id
`;

export const BATCH_STATUSES = ['active', 'expired', 'recalled', 'empty', 'all'];

const STATUS_CONDITIONS = {
  active: 'b.quantity_remaining > 0 AND b.expiry_date >= CURRENT_DATE AND b.is_recalled = FALSE',
  expired: 'b.quantity_remaining > 0 AND b.expiry_date < CURRENT_DATE',
  recalled: 'b.is_recalled = TRUE',
  empty: 'b.quantity_remaining = 0',
};

export const listBatchesForProduct = async (productId, includeEmpty = false) => {
  const emptyFilter = includeEmpty ? '' : 'AND b.quantity_remaining > 0';

  const result = await query(
    `${BATCH_SELECT}
     WHERE b.product_id = $1
     ${emptyFilter}
     ORDER BY b.expiry_date, b.id`,
    [productId]
  );

  return result.rows;
};

export const listBatches = async ({ productId, status = 'active', limit = 50, offset = 0 }) => {
  const conditions = [];
  const params = [];

  if (productId) {
    params.push(productId);
    conditions.push(`b.product_id = $${params.length}`);
  }

  if (STATUS_CONDITIONS[status]) {
    conditions.push(STATUS_CONDITIONS[status]);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  params.push(limit, offset);

  const result = await query(
    `${BATCH_SELECT}
     ${where}
     ORDER BY b.expiry_date, b.id
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return result.rows;
};

export const findBatchById = async (id) => {
  const result = await query(
    `SELECT b.id,
            b.product_id,
            p.name AS product_name,
            b.batch_number,
            to_char(b.expiry_date, 'YYYY-MM-DD') AS expiry_date,
            (b.expiry_date < CURRENT_DATE) AS is_expired,
            b.quantity_received,
            b.quantity_remaining,
            b.cost_per_base_unit,
            b.is_recalled,
            b.purchase_id,
            pu.invoice_no,
            s.name AS supplier_name,
            b.received_at
     FROM batches b
     JOIN products p ON p.id = b.product_id
     LEFT JOIN purchases pu ON pu.id = b.purchase_id
     LEFT JOIN suppliers s ON s.id = pu.supplier_id
     WHERE b.id = $1`,
    [id]
  );

  return result.rows[0];
};

export const setBatchRecall = async (id, isRecalled, reason, userId) => {
  const result = await query(
    `UPDATE batches
     SET is_recalled = $2,
         recall_reason = $3,
         recalled_at = CASE WHEN $2 THEN NOW() ELSE NULL END,
         recalled_by = CASE WHEN $2 THEN $4::int ELSE NULL END
     WHERE id = $1
     RETURNING id`,
    [id, isRecalled, isRecalled ? reason : null, userId]
  );
  return result.rows[0];
};