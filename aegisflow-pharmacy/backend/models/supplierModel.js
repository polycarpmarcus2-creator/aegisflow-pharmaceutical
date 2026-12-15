import { query } from '../config/db.js';

export const listSuppliers = async ({ search, includeInactive }) => {
  const conditions = [];
  const params = [];

  if (!includeInactive) {
    conditions.push('is_active = TRUE');
  }

  if (search) {
    params.push(`%${search.toLowerCase()}%`);
    conditions.push(`LOWER(name) LIKE $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT id, name, phone, email, address, is_active, created_at
     FROM suppliers
     ${where}
     ORDER BY name`,
    params
  );

  return result.rows;
};

export const findSupplierById = async (id) => {
  const result = await query(
    `SELECT id, name, phone, email, address, is_active, created_at
     FROM suppliers
     WHERE id = $1`,
    [id]
  );
  return result.rows[0];
};

export const createSupplier = async ({ name, phone, email, address }) => {
  const result = await query(
    `INSERT INTO suppliers (name, phone, email, address)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, phone, email, address, is_active, created_at`,
    [name, phone || null, email || null, address || null]
  );
  return result.rows[0];
};

export const updateSupplier = async (id, data) => {
  const result = await query(
    `UPDATE suppliers
     SET name = COALESCE($2, name),
         phone = COALESCE($3, phone),
         email = COALESCE($4, email),
         address = COALESCE($5, address),
         is_active = COALESCE($6, is_active)
     WHERE id = $1
     RETURNING id, name, phone, email, address, is_active, created_at`,
    [
      id,
      data.name ?? null,
      data.phone ?? null,
      data.email ?? null,
      data.address ?? null,
      data.isActive ?? null,
    ]
  );
  return result.rows[0];
};