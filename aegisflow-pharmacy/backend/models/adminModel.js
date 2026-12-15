import { query } from '../config/db.js';

export const getSettings = async () => {
  const result = await query('SELECT * FROM settings WHERE id = 1');
  return result.rows[0];
};

export const updateSettings = async (fields) => {
  const sets = Object.keys(fields).map((column, index) => `${column} = $${index + 1}`);
  const result = await query(
    `UPDATE settings SET ${sets.join(', ')}, updated_at = NOW() WHERE id = 1 RETURNING *`,
    Object.values(fields)
  );
  return result.rows[0];
};

export const addAuditLog = async ({ userId, action, entityType, entityId, details, ip }) => {
  await query(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
    [userId, action, entityType, entityId, JSON.stringify(details), ip]
  );
};

export const listAuditLogs = async ({ userId, entityType, limit, offset }) => {
  const result = await query(
    `SELECT a.*, u.full_name AS user_name
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.user_id
     WHERE ($1::int IS NULL OR a.user_id = $1::int)
       AND ($2::text IS NULL OR a.entity_type = $2::text)
     ORDER BY a.id DESC
     LIMIT $3 OFFSET $4`,
    [userId, entityType, limit, offset]
  );
  return result.rows;
};