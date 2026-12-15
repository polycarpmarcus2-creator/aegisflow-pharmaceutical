import { query } from '../config/db.js';

export const listCategories = async () => {
  const result = await query('SELECT id, name FROM categories ORDER BY name');
  return result.rows;
};

export const findCategoryById = async (id) => {
  const result = await query('SELECT id, name FROM categories WHERE id = $1', [id]);
  return result.rows[0];
};

export const createCategory = async (name) => {
  const result = await query(
    'INSERT INTO categories (name) VALUES ($1) RETURNING id, name',
    [name]
  );
  return result.rows[0];
};

export const updateCategory = async (id, name) => {
  const result = await query(
    'UPDATE categories SET name = $2 WHERE id = $1 RETURNING id, name',
    [id, name]
  );
  return result.rows[0];
};

export const deleteCategory = async (id) => {
  const result = await query('DELETE FROM categories WHERE id = $1 RETURNING id', [id]);
  return result.rowCount > 0;
};