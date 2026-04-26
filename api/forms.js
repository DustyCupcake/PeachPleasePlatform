import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

function slugify(title) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

async function uniqueSlug(base) {
  let slug = base, n = 1;
  while (true) {
    const existing = await query('SELECT id FROM forms WHERE id = $1', [slug]);
    if (!existing.rows[0]) return slug;
    slug = `${base}-${++n}`;
  }
}

export default async function handler(req, res) {
  // ── Public: fetch single form config by ID ────────────────────────────────
  // Called by apply.html, onboard.html, form.html to load field definitions.
  if (req.method === 'GET') {
    const id = req.query?.id || (req.url || '').split('/').pop();
    if (!id) return res.status(400).json({ error: 'id required' });
    const result = await query(
      'SELECT id, title, description, fields, settings, status FROM forms WHERE id = $1',
      [id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Form not found' });
    const f = result.rows[0];
    if (f.status === 'closed') return res.status(403).json({ error: 'This form is closed.' });
    return res.status(200).json({ form: f });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { action, ...payload } = req.body || {};

  try {
    // ── Public: submit response to an ad-hoc form ─────────────────────────────
    if (action === 'submit') {
      const { form_id, data, member_token } = payload;
      if (!form_id || !data) return res.status(400).json({ error: 'form_id and data required' });

      const formRes = await query('SELECT id, settings, status FROM forms WHERE id = $1', [form_id]);
      if (!formRes.rows[0]) return res.status(404).json({ error: 'Form not found' });
      const form = formRes.rows[0];
      if (form.status === 'closed') return res.status(403).json({ error: 'This form is closed.' });

      // Try to resolve member email from optional member_token
      let memberEmail = null;
      if (member_token) {
        try {
          const { default: jwt } = await import('jsonwebtoken');
          const p = jwt.verify(member_token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
          if (p.email) memberEmail = p.email;
        } catch (_) { /* ignore bad token — anonymous response */ }
      }

      await query(
        'INSERT INTO form_responses (form_id, member_email, data) VALUES ($1, $2, $3::jsonb)',
        [form_id, memberEmail, JSON.stringify(data)]
      );
      return res.status(200).json({ success: true });
    }

    // All remaining actions require admin auth
    const auth = await authenticateRequest(req);
    if (!auth.admin) return res.status(403).json({ error: 'Admin required' });

    // ── List all forms ────────────────────────────────────────────────────────
    if (action === 'list') {
      const result = await query(
        `SELECT f.id, f.title, f.description, f.settings, f.status, f.created_at, f.updated_at, f.created_by,
                COUNT(r.id)::int AS response_count
         FROM forms f
         LEFT JOIN form_responses r ON r.form_id = f.id
         GROUP BY f.id
         ORDER BY f.created_at DESC`
      );
      return res.status(200).json({ forms: result.rows });
    }

    // ── Get single form (with fields) ─────────────────────────────────────────
    if (action === 'get') {
      const { id } = payload;
      if (!id) return res.status(400).json({ error: 'id required' });
      const result = await query('SELECT * FROM forms WHERE id = $1', [id]);
      if (!result.rows[0]) return res.status(404).json({ error: 'Form not found' });
      return res.status(200).json({ form: result.rows[0] });
    }

    // ── Create form ───────────────────────────────────────────────────────────
    if (action === 'create') {
      const { title, description, fields, settings } = payload;
      if (!title) return res.status(400).json({ error: 'title required' });
      const id = await uniqueSlug(slugify(title));
      await query(
        `INSERT INTO forms (id, title, description, fields, settings, status, created_by)
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, 'open', $6)`,
        [id, title, description || '', JSON.stringify(fields || []), JSON.stringify(settings || {}), auth.email]
      );
      return res.status(200).json({ id });
    }

    // ── Update form ───────────────────────────────────────────────────────────
    if (action === 'update') {
      const { id, title, description, fields, settings, status } = payload;
      if (!id) return res.status(400).json({ error: 'id required' });
      const sets = [], vals = [];
      if (title !== undefined)       { sets.push(`title = $${sets.length+1}`);       vals.push(title); }
      if (description !== undefined) { sets.push(`description = $${sets.length+1}`); vals.push(description); }
      if (fields !== undefined)      { sets.push(`fields = $${sets.length+1}::jsonb`);   vals.push(JSON.stringify(fields)); }
      if (settings !== undefined)    { sets.push(`settings = $${sets.length+1}::jsonb`); vals.push(JSON.stringify(settings)); }
      if (status !== undefined)      { sets.push(`status = $${sets.length+1}`);      vals.push(status); }
      sets.push(`updated_at = now()`);
      if (sets.length === 1) return res.status(400).json({ error: 'Nothing to update' });
      vals.push(id);
      await query(`UPDATE forms SET ${sets.join(', ')} WHERE id = $${vals.length}`, vals);
      return res.status(200).json({ success: true });
    }

    // ── Delete form ───────────────────────────────────────────────────────────
    if (action === 'delete') {
      const { id } = payload;
      if (!id) return res.status(400).json({ error: 'id required' });
      if (id === 'application' || id === 'onboarding') {
        return res.status(400).json({ error: 'Core forms cannot be deleted' });
      }
      await query('DELETE FROM forms WHERE id = $1', [id]);
      return res.status(200).json({ success: true });
    }

    // ── Get responses for a form ──────────────────────────────────────────────
    if (action === 'get-responses') {
      const { id } = payload;
      if (!id) return res.status(400).json({ error: 'id required' });
      const result = await query(
        `SELECT r.id, r.member_email, r.data, r.submitted_at, m.name, m.playa_name
         FROM form_responses r
         LEFT JOIN members m ON m.email = r.member_email
         WHERE r.form_id = $1
         ORDER BY r.submitted_at DESC`,
        [id]
      );
      return res.status(200).json({ responses: result.rows });
    }

    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Forms API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
