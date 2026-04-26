import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const auth = await authenticateRequest(req);
    const { action, ...payload } = req.body || {};

    // ── Fetch all members with logistics data ─────────────────────────────────
    if (!action) {
      const result = await query(
        `SELECT email, name, playa_name, telegram, status, logistics_data
         FROM members
         WHERE status IN ('On-boarding', 'Approved')
         ORDER BY name`
      );
      const members = result.rows.map(m => ({
        email: m.email,
        name: m.name,
        playa_name: m.playa_name,
        telegram: m.telegram,
        status: m.status,
        logistics: m.logistics_data || {},
      }));
      return res.status(200).json({ members });
    }

    // ── Upsert logistics for a member ─────────────────────────────────────────
    if (action === 'upsert') {
      const { email: targetEmail, ...logisticsFields } = payload;
      if (!targetEmail) return res.status(400).json({ error: 'email required' });

      // Non-admins can only edit their own record
      if (!auth.admin && targetEmail.toLowerCase() !== auth.email.toLowerCase()) {
        return res.status(403).json({ error: 'Only admins can edit other members' });
      }

      const memberRes = await query('SELECT email FROM members WHERE email = $1', [targetEmail]);
      if (!memberRes.rows[0]) return res.status(404).json({ error: 'Member not found' });

      // Allowed logistics fields
      const allowed = ['arrival_date','arrival_time','transport','needs_pickup','departure_date','camping_type','tent_size','notes','no_org_dates'];
      const data = {};
      for (const k of allowed) {
        if (k in logisticsFields) data[k] = logisticsFields[k] ?? '';
      }

      await query(
        `UPDATE members SET logistics_data = logistics_data || $1::jsonb WHERE email = $2`,
        [JSON.stringify(data), targetEmail]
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
