import jwt from 'jsonwebtoken';
import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

function verifyOnboardToken(token) {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (payload.purpose !== 'onboarding') throw new Error('Wrong token purpose');
    if (!payload.email) throw new Error('Token missing email');
    return payload;
  } catch (e) {
    const err = new Error(e.message === 'jwt expired' ? 'This link has expired. Please ask an organiser for a new one.' : 'Invalid or expired link.');
    err.status = 400;
    throw err;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { action, token, ...payload } = req.body || {};

  try {
    // ── Generate onboarding link (admin only) ─────────────────────────────────
    if (action === 'generate-link') {
      const auth = await authenticateRequest(req);
      if (!auth.admin) return res.status(403).json({ error: 'Admin required' });

      const { email } = payload;
      if (!email) return res.status(400).json({ error: 'email required' });

      const memberRes = await query('SELECT name, status FROM members WHERE email = $1', [email]);
      if (!memberRes.rows[0]) return res.status(404).json({ error: 'Member not found' });

      const onboardToken = jwt.sign(
        { email, purpose: 'onboarding' },
        process.env.JWT_SECRET,
        { algorithm: 'HS256', expiresIn: '14d' }
      );
      const url = `${process.env.SITE_URL}/onboard?token=${onboardToken}`;
      return res.status(200).json({ url });
    }

    // ── Verify token (public) ─────────────────────────────────────────────────
    if (action === 'verify') {
      if (!token) return res.status(400).json({ error: 'token required' });
      const tokenPayload = verifyOnboardToken(token);

      const memberRes = await query(
        'SELECT name, email, onboarding_completed_at FROM members WHERE email = $1',
        [tokenPayload.email]
      );
      if (!memberRes.rows[0]) return res.status(404).json({ error: 'Member not found' });

      const m = memberRes.rows[0];
      return res.status(200).json({
        name: m.name,
        email: m.email,
        onboarding_completed_at: m.onboarding_completed_at,
      });
    }

    // ── Submit onboarding form (public, token-gated) ───────────────────────────
    if (action === 'submit') {
      if (!token) return res.status(400).json({ error: 'token required' });
      const tokenPayload = verifyOnboardToken(token);
      const { email } = tokenPayload;

      const { onboarding_data: onboardingData, health_data: healthData, telegram } = payload;

      // Validate required private fields
      const hd = healthData || {};
      if (!hd.legal_name?.trim()) return res.status(400).json({ error: 'Full legal name is required' });
      if (!hd.emergency_contact?.trim()) return res.status(400).json({ error: 'Emergency contact name is required' });
      if (!hd.emergency_phone?.trim()) return res.status(400).json({ error: 'Emergency contact phone is required' });

      const memberRes = await query('SELECT email FROM members WHERE email = $1', [email]);
      if (!memberRes.rows[0]) return res.status(404).json({ error: 'Member not found' });

      await query(
        `UPDATE members SET
           onboarding_data = $1::jsonb,
           health_data = $2::jsonb,
           telegram = CASE WHEN $3 != '' THEN $3 ELSE telegram END,
           onboarding_completed_at = now()
         WHERE email = $4`,
        [
          JSON.stringify(onboardingData || {}),
          JSON.stringify(hd),
          telegram || '',
          email,
        ]
      );
      return res.status(200).json({ success: true });
    }

    // ── CSV import (admin only) ───────────────────────────────────────────────
    if (action === 'csv-import') {
      const auth = await authenticateRequest(req);
      if (!auth.admin) return res.status(403).json({ error: 'Admin required' });

      const { rows } = payload;
      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ error: 'rows array required' });
      }

      let inserted = 0, updated = 0;
      const errors = [];

      for (const row of rows) {
        if (!row.email) { errors.push({ row, error: 'Missing email' }); continue; }
        const rowEmail = row.email.toLowerCase().trim();

        try {
          const existing = await query('SELECT email FROM members WHERE email = $1', [rowEmail]);

          // Extract core columns vs. section data from the row
          const { email: _e, name, playa_name, telegram, status, responsible_hr,
                  application_data, onboarding_data, logistics_data, health_data,
                  ...extraFields } = row;

          if (existing.rows[0]) {
            // UPDATE: merge JSONB sections if provided
            const ops = [];
            if (name) ops.push(query('UPDATE members SET name = $1 WHERE email = $2', [name, rowEmail]));
            if (playa_name) ops.push(query('UPDATE members SET playa_name = $1 WHERE email = $2', [playa_name, rowEmail]));
            if (telegram) ops.push(query('UPDATE members SET telegram = $1 WHERE email = $2', [telegram, rowEmail]));
            if (responsible_hr) ops.push(query('UPDATE members SET responsible_hr = $1 WHERE email = $2', [responsible_hr, rowEmail]));
            if (status) ops.push(query('UPDATE members SET status = $1 WHERE email = $2', [status, rowEmail]));
            if (application_data) ops.push(query('UPDATE members SET application_data = application_data || $1::jsonb WHERE email = $2', [JSON.stringify(application_data), rowEmail]));
            if (onboarding_data) ops.push(query('UPDATE members SET onboarding_data = onboarding_data || $1::jsonb WHERE email = $2', [JSON.stringify(onboarding_data), rowEmail]));
            if (logistics_data) ops.push(query('UPDATE members SET logistics_data = logistics_data || $1::jsonb WHERE email = $2', [JSON.stringify(logistics_data), rowEmail]));
            if (health_data) ops.push(query('UPDATE members SET health_data = health_data || $1::jsonb WHERE email = $2', [JSON.stringify(health_data), rowEmail]));
            // Extra fields go into onboarding_data by default (Google Forms mapping)
            if (Object.keys(extraFields).length > 0) {
              ops.push(query('UPDATE members SET onboarding_data = onboarding_data || $1::jsonb WHERE email = $2', [JSON.stringify(extraFields), rowEmail]));
            }
            await Promise.all(ops);
            updated++;
          } else {
            // INSERT new member
            await query(
              `INSERT INTO members (email, name, playa_name, telegram, status, application_data, onboarding_data, logistics_data, health_data)
               VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb)`,
              [
                rowEmail,
                name || '',
                playa_name || '',
                telegram || '',
                status || 'Approved',
                JSON.stringify(application_data || extraFields || {}),
                JSON.stringify(onboarding_data || {}),
                JSON.stringify(logistics_data || {}),
                JSON.stringify(health_data || {}),
              ]
            );
            inserted++;
          }
        } catch (rowErr) {
          errors.push({ email: rowEmail, error: rowErr.message });
        }
      }

      return res.status(200).json({ inserted, updated, errors });
    }

    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Onboard API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
