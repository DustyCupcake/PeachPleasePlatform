import { query } from './_lib/db.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const b = req.body || {};

  if (!b.name || !b.email) return res.status(400).json({ error: 'Name and Email are required' });
  if (!b.email.includes('@') || !b.email.includes('.')) return res.status(400).json({ error: 'Invalid email format' });

  try {
    await query(
      `INSERT INTO members (
        email, name, playa_name, phone, telegram, contact_methods, contact_other,
        location, nationality, gender, age, language, other_languages,
        first_burn, first_elsewhere, know_core_team, leave_no_trace, consent,
        why_elsewhere, background, art_project, skills, lift_kg, deepest_secrets,
        talents, has_ticket, can_build, has_car, moving_car, other_camp,
        volunteer, how_heard, special_needs, needs_description, status
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,
        $19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,'Pending'
      )
      ON CONFLICT (email) DO NOTHING`,
      [
        b.email, b.name, b.playaName||'', b.phone||'', b.telegram||'',
        b.contactMethods||'', b.contactOther||'', b.location||'', b.nationality||'',
        b.gender||'', b.age||'', b.language||'', b.otherLanguages||'',
        b.firstBurn||'', b.firstElsewhere||'', b.knowCoreTeam||'', b.leaveNoTrace||'',
        b.consent||'', b.whyElsewhere||'', b.background||'', b.artProject||'',
        b.skills||'', b.liftKg||'', b.deepestSecrets||'', b.talents||'',
        b.hasTicket||'', b.canBuild||'', b.hasCar||'', b.movingCar||'',
        b.otherCamp||'', b.volunteer||'', b.howHeard||'', b.specialNeeds||'',
        b.needsDescription||'',
      ]
    );

    if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
      try {
        const tgBody = {
          chat_id: process.env.TELEGRAM_CHAT_ID,
          text: `New application from ${b.playaName || b.name || 'Unknown'}`,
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
    return res.status(500).json({ error: 'Failed to save registration' });
  }
}
