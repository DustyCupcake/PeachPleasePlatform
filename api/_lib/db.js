import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export const query = (text, params) => pool.query(text, params);
export const getClient = () => pool.connect();

export async function getRows(table) {
  const result = await pool.query(`SELECT * FROM ${table} ORDER BY id`);
  return result.rows;
}

export async function upsertRow(table, idCol, idValue, data) {
  const keys = Object.keys(data);
  const values = Object.values(data);

  if (!keys.includes(idCol)) {
    keys.unshift(idCol);
    values.unshift(idValue);
  }

  const cols = keys.map(k => `"${k}"`).join(', ');
  const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
  const updates = keys
    .filter(k => k !== idCol)
    .map(k => `"${k}" = EXCLUDED."${k}"`)
    .join(', ');

  await pool.query(
    `INSERT INTO ${table} (${cols}) VALUES (${placeholders})
     ON CONFLICT ("${idCol}") DO UPDATE SET ${updates}`,
    values
  );
}

export async function deleteRowById(table, idCol, idValue) {
  await pool.query(`DELETE FROM ${table} WHERE "${idCol}" = $1`, [idValue]);
}
