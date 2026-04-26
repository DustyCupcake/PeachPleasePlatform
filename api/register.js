import { query } from './_lib/db.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const b = req.body || {};

  if (!b.name || !b.email) return res.status(400).json({ error: 'Name and email are required' });
  if (!b.email.includes('@') || !b.email.includes('.')) return res.status(400).json({ error: 'Invalid email format' });

  // Check for existing application
  const existing = await query('SELECT email FROM members WHERE email = $1', [b.email.toLowerCase().trim()]);
  if (existing.rows[0]) return res.status(409).json({ error: 'An application with this email already exists.' });

  // Core columns extracted; everything else goes into application_data JSONB
  const { name, email, telegram, ...rest } = b;

  // Remove fields that are not application data
  const { _source, ...appFields } = rest;

  try {
    await query(
      `INSERT INTO members (email, name, playa_name, telegram, status, application_data)
       VALUES ($1, $2, $3, $4, 'Pending', $5)`,
      [
        email.toLowerCase().trim(),
        name.trim(),
        b.playa_name || b.playaName || '',
        telegram || '',
        appFields,
      ]
    );

    if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
      try {
        const displayName = b.playa_name || b.playaName || name || 'Unknown';
        const tgBody = {
          chat_id: process.env.TELEGRAM_CHAT_ID,
          text: `New application from ${displayName}`,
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
  } catch (err) {
    console.error('Registration error:', err);
    return res.status(500).json({ error: 'Failed to save application' });
  }
}
