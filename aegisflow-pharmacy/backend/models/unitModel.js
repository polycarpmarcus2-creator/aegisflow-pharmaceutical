import pool, { query } from '../config/db.js';
import AppError from '../utils/AppError.js';

export const findUnitById = async (id) => {
  const result = await query('SELECT * FROM product_units WHERE id = $1', [id]);
  return result.rows[0];
};

export const addUnit = async (productId, { unitName, baseQty, sellingPrice, isDefault }) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (isDefault) {
      await client.query(
        'UPDATE product_units SET is_default = FALSE WHERE product_id = $1',
        [productId]
      );
    }

    const result = await client.query(
      `INSERT INTO product_units (product_id, unit_name, base_qty, selling_price, is_default)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [productId, unitName, baseQty, sellingPrice, isDefault ?? false]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const updateUnit = async (id, { unitName, baseQty, isDefault }) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (isDefault) {
      await client.query(
        `UPDATE product_units SET is_default = FALSE
         WHERE product_id = (SELECT product_id FROM product_units WHERE id = $1)`,
        [id]
      );
    }

    const result = await client.query(
      `UPDATE product_units
       SET unit_name = COALESCE($2, unit_name),
           base_qty = COALESCE($3, base_qty),
           is_default = COALESCE($4, is_default)
       WHERE id = $1
       RETURNING *`,
      [id, unitName ?? null, baseQty ?? null, isDefault ?? null]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const changeUnitPrice = async (id, newPrice, userId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const current = await client.query(
      'SELECT selling_price FROM product_units WHERE id = $1 FOR UPDATE',
      [id]
    );

    if (current.rowCount === 0) {
      throw new AppError('Unit not found.', 404);
    }

    const oldPrice = Number(current.rows[0].selling_price);

    if (oldPrice === Number(newPrice)) {
      await client.query('COMMIT');
      return { changed: false, oldPrice, newPrice: oldPrice };
    }

    await client.query('UPDATE product_units SET selling_price = $2 WHERE id = $1', [id, newPrice]);

    await client.query(
      `INSERT INTO price_history (product_unit_id, old_price, new_price, changed_by)
       VALUES ($1, $2, $3, $4)`,
      [id, oldPrice, newPrice, userId]
    );

    await client.query('COMMIT');
    return { changed: true, oldPrice, newPrice: Number(newPrice) };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const deleteUnit = async (id) => {
  const unit = await findUnitById(id);
  if (!unit) {
    return false;
  }

  const count = await query(
    'SELECT COUNT(*)::int AS total FROM product_units WHERE product_id = $1',
    [unit.product_id]
  );

  if (count.rows[0].total <= 1) {
    throw new AppError('A product must keep at least one unit.', 400);
  }

  await query('DELETE FROM product_units WHERE id = $1', [id]);
  return true;
};