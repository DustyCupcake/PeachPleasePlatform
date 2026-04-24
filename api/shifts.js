import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

function formatShift(r) {
  return {
    ShiftID: r.shift_id,
    Name: r.name,
    Description: r.description,
    Date: r.date,
    StartTime: r.start_time,
    EndTime: r.end_time,
    AssignedTo: r.assigned_to,
    MaxPerSlot: r.max_per_slot,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const auth = await authenticateRequest(req);
    const { action, ...payload } = req.body || {};

    if (!action) {
      const result = await query('SELECT * FROM shift_data ORDER BY date, start_time, name');
      return res.status(200).json({ shifts: result.rows.map(formatShift) });
    }

    if (action === 'create') {
      if (!auth.admin) return res.status(401).json({ error: 'Admin required' });
      const { shiftId, name, description, date, startTime, endTime, maxPerSlot } = payload;
      if (!shiftId || !name || !date) return res.status(400).json({ error: 'shiftId, name, date required' });
      await query(
        `INSERT INTO shift_data (shift_id, name, description, date, start_time, end_time, assigned_to, max_per_slot)
         VALUES ($1,$2,$3,$4,$5,$6,'',$7)
         ON CONFLICT (shift_id) DO NOTHING`,
        [shiftId, name, description||'', date, startTime||'', endTime||'',
         maxPerSlot != null && maxPerSlot !== '' ? String(maxPerSlot) : '']
      );
      return res.status(200).json({ success: true });
    }

    if (action === 'rename-type') {
      if (!auth.admin) return res.status(401).json({ error: 'Admin required' });
      const { oldName, newName, description } = payload;
      if (!oldName || !newName) return res.status(400).json({ error: 'oldName and newName required' });
      const sets = ['name = $1'];
      const vals = [newName];
      if (description !== undefined) { sets.push('description = $2'); vals.push(description || ''); }
      vals.push(oldName);
      const result = await query(`UPDATE shift_data SET ${sets.join(', ')} WHERE name = $${vals.length}`, vals);
      return res.status(200).json({ success: true, updated: result.rowCount });
    }

    if (action === 'update-slot-max') {
      if (!auth.admin) return res.status(401).json({ error: 'Admin required' });
      const { name, startTime, endTime, maxPerSlot } = payload;
      if (!name) return res.status(400).json({ error: 'name required' });
      const newVal = maxPerSlot == null || maxPerSlot === '' ? '' : String(maxPerSlot);
      const result = await query(
        'UPDATE shift_data SET max_per_slot = $1 WHERE name = $2 AND start_time = $3 AND end_time = $4',
        [newVal, name, startTime||'', endTime||'']
      );
      return res.status(200).json({ success: true, updated: result.rowCount });
    }

    if (action === 'delete-slot') {
      if (!auth.admin) return res.status(401).json({ error: 'Admin required' });
      const { name, startTime, endTime } = payload;
      if (!name) return res.status(400).json({ error: 'name required' });
      const result = await query(
        'DELETE FROM shift_data WHERE name = $1 AND start_time = $2 AND end_time = $3',
        [name, startTime||'', endTime||'']
      );
      return res.status(200).json({ success: true, deleted: result.rowCount });
    }

    if (action === 'assign') {
      const { shiftId, memberName, override } = payload;
      if (!shiftId || !memberName) return res.status(400).json({ error: 'shiftId and memberName required' });
      const shiftRes = await query('SELECT max_per_slot FROM shift_data WHERE shift_id = $1', [shiftId]);
      if (!shiftRes.rows[0]) return res.status(404).json({ error: 'Shift not found' });
      const maxRaw = shiftRes.rows[0].max_per_slot || '';
      const maxNum = parseInt(maxRaw, 10);
      if (!isNaN(maxNum) && maxNum > 0) {
        const names = memberName.split(',').map(s => s.trim()).filter(Boolean);
        if (names.length > maxNum) {
          if (!auth.admin) return res.status(409).json({ error: 'This shift is full' });
          if (!override) return res.status(409).json({ error: 'This shift is full — admins must pass override:true' });
        }
      }
      await query('UPDATE shift_data SET assigned_to = $1 WHERE shift_id = $2', [memberName, shiftId]);
      return res.status(200).json({ success: true });
    }

    if (action === 'unassign') {
      if (!auth.admin) return res.status(401).json({ error: 'Admin required' });
      const { shiftId } = payload;
      if (!shiftId) return res.status(400).json({ error: 'shiftId required' });
      await query("UPDATE shift_data SET assigned_to = '' WHERE shift_id = $1", [shiftId]);
      return res.status(200).json({ success: true });
    }

    if (action === 'delete') {
      if (!auth.admin) return res.status(401).json({ error: 'Admin required' });
      const { shiftId } = payload;
      if (!shiftId) return res.status(400).json({ error: 'shiftId required' });
      const r = await query('DELETE FROM shift_data WHERE shift_id = $1', [shiftId]);
      if (r.rowCount === 0) return res.status(404).json({ error: 'Shift not found' });
      return res.status(200).json({ success: true });
    }

    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Shifts API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
