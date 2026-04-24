import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const auth = await authenticateRequest(req);
    const { action, ...payload } = req.body || {};

    if (!action) {
      const [entriesRes, logisticsRes] = await Promise.all([
        query('SELECT person AS "Person", date AS "Date", period AS "Period", task AS "Task" FROM timeline ORDER BY date, period, person'),
        query('SELECT member_name AS "MemberName", arrival_date AS "ArrivalDate", arrival_time AS "ArrivalTime", transport AS "Transport", needs_pickup AS "NeedsPickup", departure_date AS "DepartureDate", camping_type AS "CampingType", tent_size AS "TentSize", notes AS "Notes", no_org_dates AS "NoOrgDates" FROM member_logistics ORDER BY member_name'),
      ]);
      return res.status(200).json({ entries: entriesRes.rows, logistics: logisticsRes.rows });
    }

    if (!auth.admin) return res.status(401).json({ error: 'Admin required' });

    if (action === 'upsert') {
      const { person, date, period, task } = payload;
      if (!person || !date || !period) return res.status(400).json({ error: 'person, date, period required' });

      if (!task) {
        await query('DELETE FROM timeline WHERE person=$1 AND date=$2 AND period=$3', [person, date, period]);
      } else {
        await query(
          `INSERT INTO timeline (person, date, period, task)
           VALUES ($1,$2,$3,$4)
           ON CONFLICT (person, date, period) DO UPDATE SET task=$4`,
          [person, date, period, task]
        );
      }
      return res.status(200).json({ success: true });
    }

    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Timeline API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
