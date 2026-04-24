import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const auth = await authenticateRequest(req);
    const { action, memberName, arrivalDate, arrivalTime, transport, needsPickup, departureDate, campingType, tentSize, notes, noOrgDates } = req.body || {};

    if (!action) {
      const result = await query('SELECT member_name AS "MemberName", arrival_date AS "ArrivalDate", arrival_time AS "ArrivalTime", transport AS "Transport", needs_pickup AS "NeedsPickup", departure_date AS "DepartureDate", camping_type AS "CampingType", tent_size AS "TentSize", notes AS "Notes", no_org_dates AS "NoOrgDates" FROM member_logistics ORDER BY member_name');
      return res.status(200).json({ logistics: result.rows });
    }

    if (action === 'upsert') {
      if (!memberName) return res.status(400).json({ error: 'memberName required' });

      // Non-admins can only edit their own record (match by member name or playa name)
      if (!auth.admin) {
        const memberRes = await query('SELECT name, playa_name FROM members WHERE email = $1', [auth.email]);
        const member = memberRes.rows[0];
        const myName = (member?.name || '').trim();
        const myPlaya = (member?.playa_name || '').trim();
        const target = memberName.trim();
        if (target !== myName && target !== myPlaya) {
          return res.status(403).json({ error: 'Only admins can edit other members' });
        }
      }

      await query(
        `INSERT INTO member_logistics (member_name, arrival_date, arrival_time, transport, needs_pickup, departure_date, camping_type, tent_size, notes, no_org_dates)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (member_name) DO UPDATE SET
           arrival_date=$2, arrival_time=$3, transport=$4, needs_pickup=$5,
           departure_date=$6, camping_type=$7, tent_size=$8, notes=$9, no_org_dates=$10`,
        [memberName, arrivalDate||'', arrivalTime||'', transport||'', needsPickup||'', departureDate||'', campingType||'', tentSize||'', notes||'', noOrgDates||'']
      );
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Logistics API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
