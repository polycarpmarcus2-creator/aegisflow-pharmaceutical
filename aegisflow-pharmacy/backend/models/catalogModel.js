import { query } from '../config/db.js';

const CATALOG_COLUMNS = `
  id, barcode, brand_name, generic_name, active_ingredients, dosage_form,
  strength, manufacturer, description, usage_info, warnings, source, created_at
`;

export const findCatalogEntryById = async (id) => {
  const result = await query(`SELECT ${CATALOG_COLUMNS} FROM drug_catalog WHERE id = $1`, [id]);
  return result.rows[0];
};

export const findExistingCatalogEntry = async (brandName, genericName) => {
  const result = await query(
    `SELECT ${CATALOG_COLUMNS}
     FROM drug_catalog
     WHERE LOWER(brand_name) = LOWER($1)
       AND LOWER(COALESCE(generic_name, '')) = LOWER($2)
     LIMIT 1`,
    [brandName, genericName || '']
  );
  return result.rows[0];
};

export const createCatalogEntry = async (data) => {
  const result = await query(
    `INSERT INTO drug_catalog
       (barcode, brand_name, generic_name, active_ingredients, dosage_form, strength,
        manufacturer, description, usage_info, warnings, source, raw_data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING ${CATALOG_COLUMNS}`,
    [
      data.barcode,
      data.brandName,
      data.genericName,
      data.activeIngredients,
      data.dosageForm,
      data.strength,
      data.manufacturer,
      data.description,
      data.usageInfo,
      data.warnings,
      data.source,
      data.rawData ? JSON.stringify(data.rawData) : null,
    ]
  );
  return result.rows[0];
};

export const searchLocalCatalog = async (term, limit = 20) => {
  const like = `%${term.toLowerCase()}%`;

  const result = await query(
    `SELECT ${CATALOG_COLUMNS}
     FROM drug_catalog
     WHERE LOWER(brand_name) LIKE $1
        OR LOWER(generic_name) LIKE $1
        OR LOWER(active_ingredients) LIKE $1
     ORDER BY brand_name
     LIMIT $2`,
    [like, limit]
  );
  return result.rows;
};