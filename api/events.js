import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const auth = await authenticateRequest(req);
    const { action, ...payload } = req.body || {};

    if (!action) {
      const result = await query('SELECT name AS "Name", date AS "Date", time AS "Time", end_time AS "EndTime", description AS "Description", responsible AS "Responsible", status AS "Status", notes AS "Notes" FROM events ORDER BY date, time');
      return res.status(200).json({ events: result.rows });
    }

    if (!auth.admin) return res.status(401).json({ error: 'Admin required' });

    switch (action) {
      case 'upsert': {
        const { name, date, time, endTime, description, responsible, status, notes } = payload;
        if (!name) return res.status(400).json({ error: 'name required' });
        await query(
          `INSERT INTO events (name, date, time, end_time, description, responsible, status, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (name) DO UPDATE SET
             date=$2, time=$3, end_time=$4, description=$5,
             responsible=$6, status=$7, notes=$8`,
          [name, date||'', time||'', endTime||'', description||'', responsible||'', status||'', notes||'']
        );
        break;
      }
      case 'delete': {
        const { name } = payload;
        if (!name) return res.status(400).json({ error: 'name required' });
        const r = await query('DELETE FROM events WHERE name = $1', [name]);
        if (r.rowCount === 0) return res.status(404).json({ error: 'Event not found' });
        break;
      }
      default:
        return res.status(400).json({ error: 'Unknown action' });
    }
    return res.status(200).json({ success: true });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Events API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
