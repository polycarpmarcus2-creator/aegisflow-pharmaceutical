import pool, { query } from '../config/db.js';

export const PRODUCT_SELECT = `
  SELECT p.*,
         c.name AS category_name,
         COALESCE(
           (SELECT json_agg(
                     json_build_object(
                       'id', u.id,
                       'unit_name', u.unit_name,
                       'base_qty', u.base_qty,
                       'selling_price', u.selling_price,
                       'is_default', u.is_default
                     ) ORDER BY u.base_qty DESC
                   )
            FROM product_units u
            WHERE u.product_id = p.id),
           '[]'::json
         ) AS units
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
`;

export const listProducts = async ({ search, categoryId, includeInactive, limit = 50, offset = 0 }) => {
  const conditions = [];
  const params = [];

  if (!includeInactive) {
    conditions.push('p.is_active = TRUE');
  }

  if (search) {
    params.push(`%${search.toLowerCase()}%`);
    conditions.push(
      `(LOWER(p.name) LIKE $${params.length} OR LOWER(p.generic_name) LIKE $${params.length})`
    );
  }

  if (categoryId) {
    params.push(categoryId);
    conditions.push(`p.category_id = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  params.push(limit, offset);
  const result = await query(
    `${PRODUCT_SELECT}
     ${where}
     ORDER BY p.name
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return result.rows;
};

export const findProductById = async (id) => {
  const result = await query(`${PRODUCT_SELECT} WHERE p.id = $1`, [id]);
  return result.rows[0];
};

export const createProduct = async (data, units) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const productResult = await client.query(
      `INSERT INTO products
         (name, generic_name, active_ingredients, category_id, catalog_id,
          dosage_form, strength, manufacturer, description, usage_info, warnings,
          base_unit, requires_prescription, is_controlled, reorder_level)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING id`,
      [
        data.name,
        data.genericName || null,
        data.activeIngredients || null,
        data.categoryId || null,
        data.catalogId || null,
        data.dosageForm || null,
        data.strength || null,
        data.manufacturer || null,
        data.description || null,
        data.usageInfo || null,
        data.warnings || null,
        data.baseUnit || 'tablet',
        data.requiresPrescription ?? false,
        data.isControlled ?? false,
        data.reorderLevel ?? 0,
      ]
    );

    const productId = productResult.rows[0].id;

    for (const unit of units) {
      await client.query(
        `INSERT INTO product_units (product_id, unit_name, base_qty, selling_price, is_default)
         VALUES ($1, $2, $3, $4, $5)`,
        [productId, unit.unitName, unit.baseQty, unit.sellingPrice, unit.isDefault ?? false]
      );
    }

    await client.query('COMMIT');
    return productId;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const updateProduct = async (id, data) => {
  const result = await query(
    `UPDATE products
     SET name = COALESCE($2, name),
         generic_name = COALESCE($3, generic_name),
         active_ingredients = COALESCE($4, active_ingredients),
         category_id = COALESCE($5, category_id),
         dosage_form = COALESCE($6, dosage_form),
         strength = COALESCE($7, strength),
         manufacturer = COALESCE($8, manufacturer),
         description = COALESCE($9, description),
         usage_info = COALESCE($10, usage_info),
         warnings = COALESCE($11, warnings),
         requires_prescription = COALESCE($12, requires_prescription),
         is_controlled = COALESCE($13, is_controlled),
         reorder_level = COALESCE($14, reorder_level),
         is_active = COALESCE($15, is_active),
         updated_at = NOW()
     WHERE id = $1
     RETURNING id`,
    [
      id,
      data.name ?? null,
      data.genericName ?? null,
      data.activeIngredients ?? null,
      data.categoryId ?? null,
      data.dosageForm ?? null,
      data.strength ?? null,
      data.manufacturer ?? null,
      data.description ?? null,
      data.usageInfo ?? null,
      data.warnings ?? null,
      data.requiresPrescription ?? null,
      data.isControlled ?? null,
      data.reorderLevel ?? null,
      data.isActive ?? null,
    ]
  );

  return result.rows[0]?.id;
};