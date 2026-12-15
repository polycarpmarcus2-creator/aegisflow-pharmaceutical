import { query } from '../config/db.js';

const STOCK_CTE = `
  WITH stock AS (
    SELECT p.id,
           p.name,
           p.generic_name,
           p.base_unit,
           p.reorder_level,
           p.category_id,
           c.name AS category_name,
           COALESCE(SUM(b.quantity_remaining)
             FILTER (WHERE b.expiry_date >= CURRENT_DATE AND b.is_recalled = FALSE), 0)::int AS sellable_qty,
           COALESCE(SUM(b.quantity_remaining)
             FILTER (WHERE b.expiry_date < CURRENT_DATE AND b.is_recalled = FALSE), 0)::int AS expired_qty,
           COALESCE(SUM(b.quantity_remaining)
             FILTER (WHERE b.is_recalled = TRUE), 0)::int AS recalled_qty,
           COALESCE(SUM(b.quantity_remaining * b.cost_per_base_unit)
             FILTER (WHERE b.expiry_date >= CURRENT_DATE AND b.is_recalled = FALSE), 0)::numeric(14,2) AS stock_value
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN batches b ON b.product_id = p.id
    WHERE p.is_active = TRUE
    GROUP BY p.id, c.name
  )
`;

export const listStock = async ({ search, categoryId, status, limit = 50, offset = 0 }) => {
  const conditions = [];
  const params = [];

  if (search) {
    params.push(`%${search.toLowerCase()}%`);
    conditions.push(
      `(LOWER(name) LIKE $${params.length} OR LOWER(generic_name) LIKE $${params.length})`
    );
  }

  if (categoryId) {
    params.push(categoryId);
    conditions.push(`category_id = $${params.length}`);
  }

  if (status === 'in_stock') {
    conditions.push('sellable_qty > 0');
  }

  if (status === 'out_of_stock') {
    conditions.push('sellable_qty = 0');
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  params.push(limit, offset);

  const result = await query(
    `${STOCK_CTE}
     SELECT * FROM stock
     ${where}
     ORDER BY name
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return result.rows;
};

export const listLowStock = async () => {
  const result = await query(
    `${STOCK_CTE}
     SELECT * FROM stock
     WHERE reorder_level > 0
       AND sellable_qty <= reorder_level
     ORDER BY (sellable_qty::float / reorder_level), name`
  );

  return result.rows;
};

export const listUnitsForProducts = async (productIds) => {
  if (productIds.length === 0) {
    return [];
  }

  const result = await query(
    'SELECT product_id, unit_name, base_qty FROM product_units WHERE product_id = ANY($1::int[])',
    [productIds]
  );

  return result.rows;
};

export const listExpiringBatches = async (days) => {
  const result = await query(
    `SELECT b.id,
            b.product_id,
            p.name AS product_name,
            b.batch_number,
            to_char(b.expiry_date, 'YYYY-MM-DD') AS expiry_date,
            (b.expiry_date - CURRENT_DATE)::int AS days_left,
            b.quantity_remaining,
            (b.quantity_remaining * b.cost_per_base_unit)::numeric(14,2) AS cost_at_risk
     FROM batches b
     JOIN products p ON p.id = b.product_id
     WHERE b.quantity_remaining > 0
       AND b.is_recalled = FALSE
       AND b.expiry_date >= CURRENT_DATE
       AND b.expiry_date <= CURRENT_DATE + $1::int
     ORDER BY b.expiry_date, b.id`,
    [days]
  );

  return result.rows;
};

export const listExpiredBatches = async () => {
  const result = await query(
    `SELECT b.id,
            b.product_id,
            p.name AS product_name,
            b.batch_number,
            to_char(b.expiry_date, 'YYYY-MM-DD') AS expiry_date,
            (CURRENT_DATE - b.expiry_date)::int AS days_expired,
            b.quantity_remaining,
            b.is_recalled,
            (b.quantity_remaining * b.cost_per_base_unit)::numeric(14,2) AS cost_at_risk
     FROM batches b
     JOIN products p ON p.id = b.product_id
     WHERE b.quantity_remaining > 0
       AND b.expiry_date < CURRENT_DATE
     ORDER BY b.expiry_date, b.id`
  );

  return result.rows;
};