import { query } from '../config/db.js';

const SAFE_COLUMNS = 'id, full_name, username, roles, ppb_reg_no, is_active, created_at';

export const countUsers = async () => {
  const result = await query('SELECT COUNT(*)::int AS total FROM users');
  return result.rows[0].total;
};

export const findUserByUsername = async (username) => {
  const result = await query('SELECT * FROM users WHERE username = $1', [username]);
  return result.rows[0];
};

export const findUserById = async (id) => {
  const result = await query(`SELECT ${SAFE_COLUMNS} FROM users WHERE id = $1`, [id]);
  return result.rows[0];
};

export const listUsers = async () => {
  const result = await query(`SELECT ${SAFE_COLUMNS} FROM users ORDER BY created_at`);
  return result.rows;
};

export const createUser = async ({ fullName, username, passwordHash, roles, ppbRegNo }) => {
  const result = await query(
    `INSERT INTO users (full_name, username, password_hash, roles, ppb_reg_no)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${SAFE_COLUMNS}`,
    [fullName, username, passwordHash, roles, ppbRegNo || null]
  );
  return result.rows[0];
};

export const updateUser = async (id, { fullName, roles, ppbRegNo, isActive }) => {
  const result = await query(
    `UPDATE users
     SET full_name = COALESCE($2, full_name),
         roles = COALESCE($3, roles),
         ppb_reg_no = COALESCE($4, ppb_reg_no),
         is_active = COALESCE($5, is_active),
         updated_at = NOW()
     WHERE id = $1
     RETURNING ${SAFE_COLUMNS}`,
    [id, fullName ?? null, roles ?? null, ppbRegNo ?? null, isActive ?? null]
  );
  return result.rows[0];
};