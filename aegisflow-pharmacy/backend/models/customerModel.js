import pool, { query } from '../config/db.js';
import AppError from '../utils/AppError.js';

const balanceSql = (id) => `(
  COALESCE((SELECT SUM(p.amount) FROM payments p JOIN sales s ON s.id = p.sale_id
            WHERE s.customer_id = ${id} AND s.status = 'completed' AND p.method = 'credit'), 0)
  - COALESCE((SELECT SUM(cp.amount) FROM customer_payments cp WHERE cp.customer_id = ${id}), 0)
  - COALESCE((SELECT SUM(sr.refund_amount) FROM sale_returns sr JOIN sales s ON s.id = sr.sale_id
              WHERE s.customer_id = ${id} AND sr.refund_method = 'credit'), 0)
)`;

const COLUMNS = `c.id, c.full_name, c.phone, c.email,
  to_char(c.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
  c.allergies, c.notes, c.credit_limit, c.is_active, c.created_at`;

export const getCustomerBalance = async (id, client) => {
  const sql = `SELECT ${balanceSql('$1::int')} AS balance`;
  const result = client ? await client.query(sql, [id]) : await query(sql, [id]);
  return Number(result.rows[0].balance);
};

export const findCustomerById = async (id) => {
  const result = await query(
    `SELECT ${COLUMNS}, ${balanceSql('c.id')} AS balance FROM customers c WHERE c.id = $1`,
    [id]
  );
  return result.rows[0];
};

export const listCustomers = async (search) => {
  const result = await query(
    `SELECT ${COLUMNS}, ${balanceSql('c.id')} AS balance
     FROM customers c
     WHERE $1::text = '' OR c.full_name ILIKE '%' || $1 || '%' OR c.phone ILIKE '%' || $1 || '%'
     ORDER BY c.full_name
     LIMIT 100`,
    [search]
  );
  return result.rows;
};

export const insertCustomer = async (fields) => {
  const columns = Object.keys(fields);
  const marks = columns.map((_, index) => `$${index + 1}`);
  const result = await query(
    `INSERT INTO customers (${columns.join(', ')}) VALUES (${marks.join(', ')}) RETURNING id`,
    Object.values(fields)
  );
  return result.rows[0].id;
};

export const updateCustomer = async (id, fields) => {
  const sets = Object.keys(fields).map((column, index) => `${column} = $${index + 2}`);
  const result = await query(
    `UPDATE customers SET ${sets.join(', ')} WHERE id = $1 RETURNING id`,
    [id, ...Object.values(fields)]
  );
  return result.rowCount > 0;
};

export const addCustomerPayment = async ({ customerId, amount, method, reference, userId }) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const customer = await client.query('SELECT id FROM customers WHERE id = $1 FOR UPDATE', [
      customerId,
    ]);
    if (customer.rowCount === 0) {
      throw new AppError('Customer not found.', 404);
    }

    const balance = await getCustomerBalance(customerId, client);
    if (amount > balance) {
      throw new AppError(`This customer owes ${balance}. The payment cannot be more than that.`, 400);
    }

    const payment = await client.query(
      `INSERT INTO customer_payments (customer_id, amount, method, reference, user_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [customerId, amount, method, reference, userId]
    );

    const newBalance = await getCustomerBalance(customerId, client);
    await client.query('COMMIT');
    return { payment: payment.rows[0], balance: newBalance };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const getStatementEntries = async (customerId) => {
  const result = await query(
    `SELECT s.completed_at AS date, 'credit_sale' AS type, s.receipt_no AS reference,
            SUM(p.amount) AS amount
     FROM sales s
     JOIN payments p ON p.sale_id = s.id AND p.method = 'credit'
     WHERE s.customer_id = $1 AND s.status = 'completed'
     GROUP BY s.id
          UNION ALL
     SELECT sr.created_at, 'return', s.receipt_no, sr.refund_amount
     FROM sale_returns sr
     JOIN sales s ON s.id = sr.sale_id
     WHERE s.customer_id = $1 AND sr.refund_method = 'credit'
  
     ORDER BY date`,
    [customerId]
  );
  return result.rows;
};