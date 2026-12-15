import { query } from '../config/db.js';

const day = (column) => `(${column} AT TIME ZONE 'Africa/Nairobi')::date`;
const TODAY = day('NOW()');
const SELLABLE = `b.expiry_date >= ${TODAY} AND b.is_recalled = FALSE`;

export const salesReport = async (from, to) => {
  const range = (column) => `${day(column)} BETWEEN $1::date AND $2::date`;
  const params = [from, to];

  const days = await query(
    `SELECT to_char(${day('completed_at')}, 'YYYY-MM-DD') AS date, COUNT(*)::int AS sales,
            SUM(total) AS total, SUM(discount) AS discount, SUM(tax) AS tax
     FROM sales
     WHERE status = 'completed' AND ${range('completed_at')}
     GROUP BY 1 ORDER BY 1`,
    params
  );
  const methods = await query(
    `SELECT p.method, SUM(p.amount) AS amount
     FROM payments p JOIN sales s ON s.id = p.sale_id
     WHERE s.status = 'completed' AND ${range('s.completed_at')}
     GROUP BY p.method ORDER BY p.method`,
    params
  );
  const top = await query(
    `SELECT i.product_id, i.product_name, SUM(i.base_quantity)::int AS base_quantity,
            SUM(i.line_total) AS amount_before_sale_discount
     FROM sale_items i JOIN sales s ON s.id = i.sale_id
     WHERE s.status = 'completed' AND ${range('s.completed_at')}
     GROUP BY i.product_id, i.product_name
     ORDER BY SUM(i.line_total) DESC LIMIT 10`,
    params
  );
  const returns = await query(
    `SELECT COUNT(*)::int AS count, COALESCE(SUM(refund_amount), 0) AS amount
     FROM sale_returns WHERE ${range('created_at')}`,
    params
  );

  return { days: days.rows, payments: methods.rows, topProducts: top.rows, returns: returns.rows[0] };
};

export const profitReport = async (from, to) => {
  const range = (column) => `${day(column)} BETWEEN $1::date AND $2::date`;

  const result = await query(
    `WITH sold AS (
       SELECT COALESCE(SUM(total), 0) AS revenue, COALESCE(SUM(tax), 0) AS tax
       FROM sales WHERE status = 'completed' AND ${range('completed_at')}
     ), cost AS (
       SELECT COALESCE(SUM(i.cost_total), 0) AS cost
       FROM sale_items i JOIN sales s ON s.id = i.sale_id
       WHERE s.status = 'completed' AND ${range('s.completed_at')}
     ), refunded AS (
       SELECT COALESCE(SUM(r.refund_amount), 0) AS refunds,
              COALESCE(SUM(r.refund_amount * s.tax / NULLIF(s.total, 0)), 0) AS tax_back
       FROM sale_returns r JOIN sales s ON s.id = r.sale_id
       WHERE ${range('r.created_at')}
     ), restocked AS (
       SELECT COALESCE(SUM(i.cost_total * ri.base_quantity / i.base_quantity), 0) AS cost_back
       FROM sale_return_items ri
       JOIN sale_returns r ON r.id = ri.return_id
       JOIN sale_items i ON i.id = ri.sale_item_id
       WHERE ri.restock AND ${range('r.created_at')}
     )
     SELECT ROUND(revenue - refunds, 2) AS net_sales,
            ROUND(tax - tax_back, 2) AS vat,
            ROUND(cost - cost_back, 2) AS cost_of_goods,
            ROUND((revenue - refunds) - (tax - tax_back) - (cost - cost_back), 2) AS gross_profit
     FROM sold, cost, refunded, restocked`,
    [from, to]
  );
  return result.rows[0];
};

export const stockValueReport = async () => {
  const result = await query(
    `SELECT p.id AS product_id, p.name AS product_name,
            COALESCE(SUM(b.quantity_remaining) FILTER (WHERE ${SELLABLE}), 0)::int AS sellable_qty,
            ROUND(COALESCE(SUM(b.quantity_remaining * b.cost_per_base_unit)
              FILTER (WHERE ${SELLABLE}), 0), 2) AS sellable_cost,
            ROUND(COALESCE(SUM(b.quantity_remaining * b.cost_per_base_unit)
              FILTER (WHERE NOT (${SELLABLE})), 0), 2) AS unsellable_cost
     FROM products p
     JOIN batches b ON b.product_id = p.id AND b.quantity_remaining > 0
     GROUP BY p.id
     ORDER BY p.name`
  );
  return result.rows;
};

export const expiringBatches = async () => {
  const result = await query(
    `SELECT b.id AS batch_id, b.batch_number, p.name AS product_name, b.quantity_remaining,
            to_char(b.expiry_date, 'YYYY-MM-DD') AS expiry_date,
            (b.expiry_date < ${TODAY}) AS expired
     FROM batches b
     JOIN products p ON p.id = b.product_id
     WHERE b.quantity_remaining > 0 AND b.is_recalled = FALSE
       AND b.expiry_date <= ${TODAY} + (SELECT expiry_alert_days FROM settings WHERE id = 1)
     ORDER BY b.expiry_date, p.name`
  );
  return result.rows;
};

export const lowStockProducts = async () => {
  const result = await query(
    `SELECT p.id AS product_id, p.name AS product_name, p.reorder_level,
            COALESCE(SUM(b.quantity_remaining), 0)::int AS sellable_qty
     FROM products p
     LEFT JOIN batches b ON b.product_id = p.id AND ${SELLABLE}
     WHERE p.is_active = TRUE AND p.reorder_level IS NOT NULL
     GROUP BY p.id
     HAVING COALESCE(SUM(b.quantity_remaining), 0) <= p.reorder_level
     ORDER BY p.name`
  );
  return result.rows;
};

export const dashboardTotals = async () => {
  const result = await query(
    `SELECT
       (SELECT COUNT(*)::int FROM sales
        WHERE status = 'completed' AND ${day('completed_at')} = ${TODAY}) AS sales_today,
       (SELECT COALESCE(SUM(total), 0) FROM sales
        WHERE status = 'completed' AND ${day('completed_at')} = ${TODAY}) AS sales_total_today,
       (SELECT COALESCE(SUM(refund_amount), 0) FROM sale_returns
        WHERE ${day('created_at')} = ${TODAY}) AS refunds_today,
       (SELECT COALESCE(SUM(p.amount), 0) FROM payments p JOIN sales s ON s.id = p.sale_id
        WHERE p.method = 'credit' AND s.status = 'completed')
       - (SELECT COALESCE(SUM(amount), 0) FROM customer_payments)
       - (SELECT COALESCE(SUM(refund_amount), 0) FROM sale_returns
          WHERE refund_method = 'credit') AS customer_debt,
       (SELECT COUNT(*)::int FROM shifts WHERE status = 'open') AS open_shifts`
  );
  return result.rows[0];
};