import { query } from './_lib/db.js';
import { verifyToken, getUserByEmail, isAdmin } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { action, ...payload } = req.body || {};

  try {
    const tokenPayload = verifyToken(req);
    const requestingUser = await getUserByEmail(tokenPayload.email);
    if (!requestingUser) return res.status(403).json({ error: 'Not approved' });

    // ── Invite: grant a Nextcloud user access to Peach Please ──────────────────
    // The person must already have a Nextcloud account. This just adds them to
    // the users table so they can log in via Nextcloud OAuth2.
    if (action === 'invite') {
      if (!isAdmin(requestingUser)) return res.status(403).json({ error: 'Admin required' });
      const { email } = payload;
      if (!email) return res.status(400).json({ error: 'email required' });

      const existing = await query('SELECT id FROM users WHERE email = $1', [email.toLowerCase().trim()]);
      if (existing.rows[0]) return res.status(409).json({ error: 'User already has access' });

      await query(
        'INSERT INTO users (email, is_admin, is_approved) VALUES ($1, false, true)',
        [email.toLowerCase().trim()]
      );
      return res.status(200).json({ success: true });
    }

    // ── Resend invite: no-op with Nextcloud auth ───────────────────────────────
    // Login is handled by Nextcloud — direct the member to their Nextcloud instance.
    if (action === 'resend-invite') {
      if (!isAdmin(requestingUser)) return res.status(403).json({ error: 'Admin required' });
      const ncUrl = process.env.NEXTCLOUD_URL || '';
      return res.status(200).json({ success: true, message: `Direct the member to log in at ${ncUrl}` });
    }

    // ── Clear password flag: no-op (Nextcloud manages passwords) ──────────────
    if (action === 'clear-password-flag') {
      return res.status(200).json({ success: true });
    }

    // ── Remove user access (keeps Nextcloud account intact) ────────────────────
    if (action === 'delete-user') {
      if (!isAdmin(requestingUser)) return res.status(403).json({ error: 'Admin required' });
      const { email: targetEmail } = payload;
      if (!targetEmail) return res.status(400).json({ error: 'email required' });
      await query('DELETE FROM users WHERE email = $1', [targetEmail.toLowerCase().trim()]);
      return res.status(200).json({ success: true });
    }

    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Auth API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
