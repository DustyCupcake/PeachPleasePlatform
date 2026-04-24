import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const auth = await authenticateRequest(req);
    const { action, ...payload } = req.body || {};

    if (!action) {
      const result = await query('SELECT name AS "Name", description AS "Description", assigned_to AS "AssignedTo", status AS "Status", notes AS "Notes" FROM roles ORDER BY name');
      return res.status(200).json({ roles: result.rows });
    }

    if (!auth.admin) return res.status(401).json({ error: 'Admin required' });

    switch (action) {
      case 'upsert': {
        const { name, description, assignedTo, status, notes } = payload;
        if (!name) return res.status(400).json({ error: 'name required' });
        await query(
          `INSERT INTO roles (name, description, assigned_to, status, notes)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (name) DO UPDATE SET
             description=$2, assigned_to=$3, status=$4, notes=$5`,
          [name, description||'', assignedTo||'', status||'', notes||'']
        );
        break;
      }
      case 'delete': {
        const { name } = payload;
        if (!name) return res.status(400).json({ error: 'name required' });
        const r = await query('DELETE FROM roles WHERE name = $1', [name]);
        if (r.rowCount === 0) return res.status(404).json({ error: 'Role not found' });
        break;
      }
      default:
        return res.status(400).json({ error: 'Unknown action' });
    }
    return res.status(200).json({ success: true });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Roles API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
