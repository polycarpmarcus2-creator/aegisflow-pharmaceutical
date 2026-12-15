import { query } from '../config/db.js';

export const listPrescriptions = async (search) => {
  const result = await query(
    `SELECT p.*, u.full_name AS dispensed_by_name
     FROM prescriptions p
     LEFT JOIN users u ON u.id = p.dispensed_by
     WHERE $1::text = ''
        OR p.patient_name ILIKE '%' || $1 || '%'
        OR p.patient_phone ILIKE '%' || $1 || '%'
        OR p.prescriber_name ILIKE '%' || $1 || '%'
     ORDER BY p.id DESC
     LIMIT 100`,
    [search]
  );
  return result.rows;
};

export const findPrescriptionById = async (id) => {
  const found = await query(
    `SELECT p.*, u.full_name AS dispensed_by_name
     FROM prescriptions p
     LEFT JOIN users u ON u.id = p.dispensed_by
     WHERE p.id = $1`,
    [id]
  );
  if (!found.rows[0]) return null;

  const items = await query(
    `SELECT s.id AS sale_id, s.receipt_no, s.status, s.completed_at,
            i.product_name, i.unit_name, i.quantity
     FROM sales s
     JOIN sale_items i ON i.sale_id = s.id
     WHERE s.prescription_id = $1
     ORDER BY s.id, i.id`,
    [id]
  );

  return { ...found.rows[0], items: items.rows };
};

export const listRegister = async ({ productId, from, to }) => {
  const day = "(r.created_at AT TIME ZONE 'Africa/Nairobi')::date";
  const result = await query(
    `SELECT r.id, r.created_at, r.product_id, p.name AS product_name, b.batch_number,
            r.entry_type, r.quantity, r.balance_after, r.prescription_id,
            rx.patient_name, rx.prescriber_name, u.full_name AS recorded_by, r.notes
     FROM controlled_drug_register r
     JOIN products p ON p.id = r.product_id
     LEFT JOIN batches b ON b.id = r.batch_id
     LEFT JOIN prescriptions rx ON rx.id = r.prescription_id
     JOIN users u ON u.id = r.user_id
     WHERE ($1::int IS NULL OR r.product_id = $1::int)
       AND ($2::date IS NULL OR ${day} >= $2::date)
       AND ($3::date IS NULL OR ${day} <= $3::date)
     ORDER BY r.id
     LIMIT 1000`,
    [productId, from, to]
  );
  return result.rows;
};

export const listRegisterBalances = async () => {
  const result = await query(
    `SELECT product_id, product_name, stock, register_balance,
            COALESCE(stock = register_balance, FALSE) AS matches
     FROM (
       SELECT p.id AS product_id, p.name AS product_name,
              (SELECT COALESCE(SUM(b.quantity_remaining), 0)::int
               FROM batches b WHERE b.product_id = p.id) AS stock,
              (SELECT r.balance_after FROM controlled_drug_register r
               WHERE r.product_id = p.id ORDER BY r.id DESC LIMIT 1) AS register_balance
       FROM products p
       WHERE p.is_controlled = TRUE
     ) t
     ORDER BY product_name`
  );
  return result.rows;
};