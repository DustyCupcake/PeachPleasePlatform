import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const auth = await authenticateRequest(req);
    const { action, ...payload } = req.body || {};

    // ── Build Photos ──────────────────────────────────────────────────────────
    if (action === 'photo-list') {
      const result = await query('SELECT id, url, labels, uploaded_by AS "uploadedBy", uploaded_at AS "uploadedAt" FROM build_photos ORDER BY uploaded_at');
      const photos = result.rows.map(p => ({
        id: p.id,
        url: p.url,
        labels: (p.labels || '').split(',').map(s => s.trim()).filter(Boolean),
        uploadedBy: p.uploadedBy,
        uploadedAt: p.uploadedAt,
      }));
      return res.status(200).json({ photos });
    }

    if (action === 'photo-add') {
      const { url, labels } = payload;
      if (!url) return res.status(400).json({ error: 'url required' });
      const labelsStr = Array.isArray(labels) ? labels.join(',') : (labels || '');
      const newId = `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const now = new Date().toISOString();
      await query(
        'INSERT INTO build_photos (id, url, labels, uploaded_by, uploaded_at) VALUES ($1,$2,$3,$4,$5)',
        [newId, url, labelsStr, auth.email, now]
      );
      return res.status(200).json({ ok: true, id: newId });
    }

    if (action === 'photo-update-labels') {
      const { id, labels } = payload;
      if (!id) return res.status(400).json({ error: 'id required' });
      const existing = await query('SELECT uploaded_by FROM build_photos WHERE id = $1', [id]);
      if (!existing.rows[0]) return res.status(404).json({ error: 'Not found' });
      const uploader = (existing.rows[0].uploaded_by || '').toLowerCase();
      if (!auth.admin && uploader !== auth.email.toLowerCase()) {
        return res.status(403).json({ error: 'Only the uploader or an admin can edit' });
      }
      const labelsStr = Array.isArray(labels) ? labels.join(',') : (labels || '');
      await query('UPDATE build_photos SET labels = $1 WHERE id = $2', [labelsStr, id]);
      return res.status(200).json({ ok: true });
    }

    if (action === 'photo-delete') {
      const { id } = payload;
      if (!id) return res.status(400).json({ error: 'id required' });
      const existing = await query('SELECT uploaded_by FROM build_photos WHERE id = $1', [id]);
      if (!existing.rows[0]) return res.status(404).json({ error: 'Not found' });
      const uploader = (existing.rows[0].uploaded_by || '').toLowerCase();
      if (!auth.admin && uploader !== auth.email.toLowerCase()) {
        return res.status(403).json({ error: 'Only the uploader or an admin can delete' });
      }
      await query('DELETE FROM build_photos WHERE id = $1', [id]);
      return res.status(200).json({ ok: true });
    }

    // ── Inventory ─────────────────────────────────────────────────────────────
    if (!action) {
      const result = await query('SELECT item_id AS "ItemID", name AS "Name", category AS "Category", description AS "Description", photo_url AS "PhotoURL", quantity AS "Quantity", location AS "Location", notes AS "Notes" FROM inventory ORDER BY category, name');
      return res.status(200).json({ items: result.rows });
    }

    if (!auth.admin) return res.status(401).json({ error: 'Admin required' });

    switch (action) {
      case 'upsert': {
        const { itemId, name, category, description, photoUrl, quantity, location, notes } = payload;
        if (!itemId || !name) return res.status(400).json({ error: 'itemId and name required' });
        await query(
          `INSERT INTO inventory (item_id, name, category, description, photo_url, quantity, location, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (item_id) DO UPDATE SET name=$2, category=$3, description=$4, photo_url=$5, quantity=$6, location=$7, notes=$8`,
          [itemId, name, category||'', description||'', photoUrl||'', quantity||'', location||'', notes||'']
        );
        break;
      }
      case 'delete': {
        const { itemId } = payload;
        if (!itemId) return res.status(400).json({ error: 'itemId required' });
        const r = await query('DELETE FROM inventory WHERE item_id = $1', [itemId]);
        if (r.rowCount === 0) return res.status(404).json({ error: 'Item not found' });
        break;
      }
      default:
        return res.status(400).json({ error: 'Unknown action' });
    }
    return res.status(200).json({ success: true });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Inventory API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
