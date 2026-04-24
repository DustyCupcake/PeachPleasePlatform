import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

// Return member rows in the same shape the original Sheets API returned,
// using PascalCase field names the frontend expects.
function formatMember(m) {
  return {
    Email: m.email,
    Name: m.name,
    'Playa Name': m.playa_name,
    Phone: m.phone,
    Telegram: m.telegram,
    'Contact Methods': m.contact_methods,
    'Contact Other': m.contact_other,
    Location: m.location,
    Nationality: m.nationality,
    Gender: m.gender,
    Age: m.age,
    Language: m.language,
    'Other Languages': m.other_languages,
    'First Burn': m.first_burn,
    'First Elsewhere/Nowhere': m.first_elsewhere,
    'Know Core Team': m.know_core_team,
    'Leave No Trace': m.leave_no_trace,
    Consent: m.consent,
    'Why Elsewhere': m.why_elsewhere,
    Background: m.background,
    'Art Project': m.art_project,
    Skills: m.skills,
    'Lift Kg': m.lift_kg,
    'Deepest Secrets': m.deepest_secrets,
    Talents: m.talents,
    'Has Ticket': m.has_ticket,
    'Can Build': m.can_build,
    'Has Car': m.has_car,
    'Moving Car': m.moving_car,
    'Other Camp': m.other_camp,
    Volunteer: m.volunteer,
    'How Heard': m.how_heard,
    'Special Needs': m.special_needs,
    'Needs Description': m.needs_description,
    Status: m.status,
  };
}

// Map PascalCase field name → snake_case column name
const FIELD_MAP = {
  'Name': 'name',
  'Playa Name': 'playa_name',
  'Phone': 'phone',
  'Telegram': 'telegram',
  'Contact Methods': 'contact_methods',
  'Contact Other': 'contact_other',
  'Location': 'location',
  'Nationality': 'nationality',
  'Gender': 'gender',
  'Age': 'age',
  'Language': 'language',
  'Other Languages': 'other_languages',
  'First Burn': 'first_burn',
  'First Elsewhere/Nowhere': 'first_elsewhere',
  'Know Core Team': 'know_core_team',
  'Leave No Trace': 'leave_no_trace',
  'Consent': 'consent',
  'Why Elsewhere': 'why_elsewhere',
  'Background': 'background',
  'Art Project': 'art_project',
  'Skills': 'skills',
  'Lift Kg': 'lift_kg',
  'Deepest Secrets': 'deepest_secrets',
  'Talents': 'talents',
  'Has Ticket': 'has_ticket',
  'Can Build': 'can_build',
  'Has Car': 'has_car',
  'Moving Car': 'moving_car',
  'Other Camp': 'other_camp',
  'Volunteer': 'volunteer',
  'How Heard': 'how_heard',
  'Special Needs': 'special_needs',
  'Needs Description': 'needs_description',
  'Status': 'status',
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const auth = await authenticateRequest(req);
    const { action, ...payload } = req.body || {};

    if (!action) {
      const result = await query('SELECT * FROM members ORDER BY timestamp');
      return res.status(200).json({ members: result.rows.map(formatMember), admin: auth.admin });
    }

    if (!auth.admin) return res.status(401).json({ error: 'Admin required' });

    // ── Update arbitrary fields ───────────────────────────────────────────────
    // Accepts { email, updates } — frontend must send email instead of row number
    if (action === 'update') {
      const { email: targetEmail, updates } = payload;
      if (!targetEmail || !updates || typeof updates !== 'object') {
        return res.status(400).json({ error: 'email and updates are required' });
      }
      const setClauses = [];
      const values = [];
      let i = 1;
      for (const [key, val] of Object.entries(updates)) {
        const col = FIELD_MAP[key];
        if (!col) continue;
        setClauses.push(`${col} = $${i++}`);
        values.push(val);
      }
      if (setClauses.length === 0) return res.status(400).json({ error: 'No valid fields to update' });
      values.push(targetEmail);
      await query(`UPDATE members SET ${setClauses.join(', ')} WHERE email = $${i}`, values);
      return res.status(200).json({ success: true });
    }

    // ── Update status ─────────────────────────────────────────────────────────
    // Accepts { email, status } — frontend must send email
    if (action === 'update-status') {
      const { email: targetEmail, status } = payload;
      if (!targetEmail || !status) return res.status(400).json({ error: 'email and status are required' });

      const memberRes = await query('SELECT name, playa_name, status AS old_status FROM members WHERE email = $1', [targetEmail]);
      if (!memberRes.rows[0]) return res.status(404).json({ error: 'Member not found' });
      const { name, playa_name, old_status } = memberRes.rows[0];
      const memberName = playa_name || name || 'Unknown';

      await query('UPDATE members SET status = $1 WHERE email = $2', [status, targetEmail]);

      // Also sync approval in users table if the member has a user account
      if (status.toLowerCase() === 'approved') {
        await query('UPDATE users SET is_approved = true WHERE email = $1', [targetEmail]);
      } else if (status.toLowerCase() === 'rejected') {
        await query('UPDATE users SET is_approved = false WHERE email = $1', [targetEmail]);
      }

      if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
        try {
          const tgBody = {
            chat_id: process.env.TELEGRAM_CHAT_ID,
            text: status.toLowerCase() === 'approved'
              ? `🎉 Welcome to the barrio! ${memberName} has been approved — say hi!`
              : `📋 Application update: ${memberName} moved from ${old_status} → ${status}`,
          };
          if (process.env.TELEGRAM_TOPIC_ID) tgBody.message_thread_id = parseInt(process.env.TELEGRAM_TOPIC_ID);
          await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(tgBody),
          });
        } catch (tgErr) {
          console.error('Telegram send failed:', tgErr);
        }
      }
      return res.status(200).json({ success: true });
    }

    // ── Delete member ─────────────────────────────────────────────────────────
    if (action === 'delete') {
      const { email: targetEmail } = payload;
      if (!targetEmail) return res.status(400).json({ error: 'Email is required' });
      const r = await query('DELETE FROM members WHERE email = $1', [targetEmail]);
      if (r.rowCount === 0) return res.status(404).json({ error: 'Member not found' });
      return res.status(200).json({ success: true });
    }

    return res.status(400).json({ error: 'Invalid action' });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Members API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
