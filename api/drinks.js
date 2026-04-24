import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const auth = await authenticateRequest(req);
    const { action, ...payload } = req.body || {};

    if (!action) {
      const [drinksRes, logisticsRes] = await Promise.all([
        query('SELECT name AS "Name", category AS "Category", unit AS "Unit", per_person_per_day AS "PerPersonPerDay", notes AS "Notes" FROM drinks_snacks ORDER BY name'),
        query('SELECT member_name AS "MemberName", arrival_date AS "ArrivalDate", arrival_time AS "ArrivalTime", transport AS "Transport", needs_pickup AS "NeedsPickup", departure_date AS "DepartureDate", camping_type AS "CampingType", tent_size AS "TentSize", notes AS "Notes", no_org_dates AS "NoOrgDates" FROM member_logistics ORDER BY member_name'),
      ]);
      return res.status(200).json({ items: drinksRes.rows, logistics: logisticsRes.rows });
    }

    if (!auth.admin) return res.status(401).json({ error: 'Admin required' });

    switch (action) {
      case 'upsert': {
        const { name, category, unit, perPersonPerDay, notes } = payload;
        if (!name) return res.status(400).json({ error: 'name required' });
        await query(
          `INSERT INTO drinks_snacks (name, category, unit, per_person_per_day, notes)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (name) DO UPDATE SET
             category=$2, unit=$3, per_person_per_day=$4, notes=$5`,
          [name, category||'', unit||'', perPersonPerDay!=null ? String(perPersonPerDay) : '', notes||'']
        );
        break;
      }
      case 'delete': {
        const { name } = payload;
        if (!name) return res.status(400).json({ error: 'name required' });
        const r = await query('DELETE FROM drinks_snacks WHERE name = $1', [name]);
        if (r.rowCount === 0) return res.status(404).json({ error: 'Item not found' });
        break;
      }
      default:
        return res.status(400).json({ error: 'Unknown action' });
    }
    return res.status(200).json({ success: true });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Drinks API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
