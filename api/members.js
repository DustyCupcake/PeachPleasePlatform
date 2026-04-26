import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

// Core columns (always present at top level)
const CORE_COLUMNS = ['name', 'playa_name', 'telegram', 'responsible_hr', 'status'];

// FIELD_MAP: PascalCase frontend key → { type, ... }
// type 'column'  → direct column update
// type 'jsonb'   → jsonb_build_object merge into the named section
const FIELD_MAP = {
  'Name':           { type: 'column', col: 'name' },
  'Playa Name':     { type: 'column', col: 'playa_name' },
  'Telegram':       { type: 'column', col: 'telegram' },
  'Responsible HR': { type: 'column', col: 'responsible_hr' },
  'Status':         { type: 'column', col: 'status' },
  // Application section
  'Pronouns':       { type: 'jsonb', section: 'application_data', key: 'pronouns' },
  'Why Barrio':     { type: 'jsonb', section: 'application_data', key: 'why_barrio' },
  'Sex Positivity': { type: 'jsonb', section: 'application_data', key: 'sex_positivity' },
  'Consent':        { type: 'jsonb', section: 'application_data', key: 'consent' },
  'About You':      { type: 'jsonb', section: 'application_data', key: 'about_you' },
  'Participation':  { type: 'jsonb', section: 'application_data', key: 'participation' },
  'Responsibility': { type: 'jsonb', section: 'application_data', key: 'responsibility' },
  'Workshop':       { type: 'jsonb', section: 'application_data', key: 'workshop' },
  'Contribution':   { type: 'jsonb', section: 'application_data', key: 'contribution' },
  'Can Build':      { type: 'jsonb', section: 'application_data', key: 'can_build' },
  'Can Strike':     { type: 'jsonb', section: 'application_data', key: 'can_strike' },
  'Burn History':   { type: 'jsonb', section: 'application_data', key: 'burn_history' },
  'Barrios':        { type: 'jsonb', section: 'application_data', key: 'barrios' },
  'Has Ticket':     { type: 'jsonb', section: 'application_data', key: 'has_ticket' },
  'Sticking With':  { type: 'jsonb', section: 'application_data', key: 'sticking_with' },
  'Languages':      { type: 'jsonb', section: 'application_data', key: 'languages' },
  'Country':        { type: 'jsonb', section: 'application_data', key: 'country' },
  // Onboarding section
  'Preferred Username':       { type: 'jsonb', section: 'onboarding_data', key: 'preferred_username' },
  'Preplanning Availability': { type: 'jsonb', section: 'onboarding_data', key: 'preplanning_availability' },
  'Onboarding Arrival':       { type: 'jsonb', section: 'onboarding_data', key: 'onboarding_arrival' },
  'Onboarding Departure':     { type: 'jsonb', section: 'onboarding_data', key: 'onboarding_departure' },
  'Transport':                { type: 'jsonb', section: 'onboarding_data', key: 'transport' },
  'Transport Room':           { type: 'jsonb', section: 'onboarding_data', key: 'transport_room' },
  'Transport From':           { type: 'jsonb', section: 'onboarding_data', key: 'transport_from' },
  'Sleeping':                 { type: 'jsonb', section: 'onboarding_data', key: 'sleeping' },
  'Dietary':                  { type: 'jsonb', section: 'onboarding_data', key: 'dietary' },
  'Access Needs':             { type: 'jsonb', section: 'onboarding_data', key: 'access_needs' },
  'Allergies':                { type: 'jsonb', section: 'onboarding_data', key: 'allergies' },
  // Health section (admin only — set via onboarding submit; editable here too)
  'Legal Name':          { type: 'jsonb', section: 'health_data', key: 'legal_name' },
  'Emergency Contact':   { type: 'jsonb', section: 'health_data', key: 'emergency_contact' },
  'Emergency Phone':     { type: 'jsonb', section: 'health_data', key: 'emergency_phone' },
  'Critical Meds':       { type: 'jsonb', section: 'health_data', key: 'critical_meds' },
  'Health Insurance':    { type: 'jsonb', section: 'health_data', key: 'health_insurance' },
  // Logistics section
  'Arrival Date':    { type: 'jsonb', section: 'logistics_data', key: 'arrival_date' },
  'Arrival Time':    { type: 'jsonb', section: 'logistics_data', key: 'arrival_time' },
  'Actual Transport':{ type: 'jsonb', section: 'logistics_data', key: 'transport' },
  'Needs Pickup':    { type: 'jsonb', section: 'logistics_data', key: 'needs_pickup' },
  'Departure Date':  { type: 'jsonb', section: 'logistics_data', key: 'departure_date' },
  'Camping Type':    { type: 'jsonb', section: 'logistics_data', key: 'camping_type' },
  'Tent Size':       { type: 'jsonb', section: 'logistics_data', key: 'tent_size' },
  'Notes':           { type: 'jsonb', section: 'logistics_data', key: 'notes' },
  'No Org Dates':    { type: 'jsonb', section: 'logistics_data', key: 'no_org_dates' },
};

// Section column name → JS property name on formatMember result
const SECTION_COL = {
  application_data: 'application',
  onboarding_data:  'onboarding',
  logistics_data:   'logistics',
  health_data:      'health',
};

function formatMember(m, includeHealth = false) {
  const app = m.application_data || {};
  const onb = m.onboarding_data || {};
  const log = m.logistics_data || {};
  return {
    email: m.email,
    name: m.name,
    playa_name: m.playa_name,
    telegram: m.telegram,
    responsible_hr: m.responsible_hr,
    status: m.status,
    timestamp: m.timestamp,
    onboarding_completed_at: m.onboarding_completed_at,
    // Flatten a few frequently-used application fields for grid columns
    country: app.country || '',
    languages: app.languages || '',
    burn_history: app.burn_history || '',
    has_ticket: app.has_ticket || '',
    can_build: app.can_build || '',
    // Full sections for modal detail view
    application: app,
    onboarding: onb,
    logistics: log,
    ...(includeHealth ? { health: m.health_data || {} } : {}),
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const auth = await authenticateRequest(req);
    const { action, ...payload } = req.body || {};

    // ── Fetch all members ─────────────────────────────────────────────────────
    if (!action) {
      const result = await query('SELECT * FROM members ORDER BY timestamp');
      const members = result.rows.map(m => formatMember(m, auth.admin));
      return res.status(200).json({ members, admin: auth.admin });
    }

    if (!auth.admin) return res.status(403).json({ error: 'Admin required' });

    // ── Update fields ─────────────────────────────────────────────────────────
    // Accepts { email, updates: { 'Field Name': 'value', ... } }
    if (action === 'update') {
      const { email: targetEmail, updates } = payload;
      if (!targetEmail || !updates || typeof updates !== 'object') {
        return res.status(400).json({ error: 'email and updates are required' });
      }

      // Group by column vs. jsonb section
      const columnSets = [];
      const columnVals = [];
      const sectionMerges = {};  // section_col → { key: value, ... }

      for (const [key, val] of Object.entries(updates)) {
        const mapping = FIELD_MAP[key];
        if (!mapping) continue;
        if (mapping.type === 'column') {
          columnSets.push(mapping.col);
          columnVals.push(val);
        } else if (mapping.type === 'jsonb') {
          if (!sectionMerges[mapping.section]) sectionMerges[mapping.section] = {};
          sectionMerges[mapping.section][mapping.key] = val;
        }
      }

      if (columnSets.length === 0 && Object.keys(sectionMerges).length === 0) {
        return res.status(400).json({ error: 'No valid fields to update' });
      }

      // Column updates
      if (columnSets.length > 0) {
        const setClauses = columnSets.map((col, i) => `${col} = $${i + 1}`);
        columnVals.push(targetEmail);
        await query(
          `UPDATE members SET ${setClauses.join(', ')} WHERE email = $${columnVals.length}`,
          columnVals
        );
      }

      // JSONB section merges
      for (const [section, kvs] of Object.entries(sectionMerges)) {
        const keys = Object.keys(kvs);
        const vals = keys.map(k => kvs[k]);
        const jsonbParts = keys.map((k, i) => `'${k}', $${i + 1}`).join(', ');
        vals.push(targetEmail);
        await query(
          `UPDATE members SET ${section} = ${section} || jsonb_build_object(${jsonbParts}) WHERE email = $${vals.length}`,
          vals
        );
      }

      return res.status(200).json({ success: true });
    }

    // ── Update status ─────────────────────────────────────────────────────────
    if (action === 'update-status') {
      const { email: targetEmail, status } = payload;
      if (!targetEmail || !status) return res.status(400).json({ error: 'email and status are required' });

      const memberRes = await query(
        'SELECT name, playa_name, status AS old_status FROM members WHERE email = $1',
        [targetEmail]
      );
      if (!memberRes.rows[0]) return res.status(404).json({ error: 'Member not found' });
      const { name, playa_name, old_status } = memberRes.rows[0];
      const memberName = playa_name || name || 'Unknown';

      await query('UPDATE members SET status = $1 WHERE email = $2', [status, targetEmail]);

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
