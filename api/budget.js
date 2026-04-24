import { query } from './_lib/db.js';
import { verifyToken, getUserByEmail, isAdmin } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const tokenPayload = verifyToken(req);
    const user = await getUserByEmail(tokenPayload.email);
    if (!user) return res.status(403).json({ error: 'Member not found or not approved' });
    const admin = isAdmin(user);

    const { action, ...payload } = req.body || {};

    // ── Fetch budget totals ───────────────────────────────────────────────────
    if (!action || action === 'fetch') {
      const result = await query('SELECT category AS "Category", total AS "Total" FROM budget_totals ORDER BY category');
      return res.status(200).json(result.rows);
    }

    // ── Fetch items, fees, shopping requests ──────────────────────────────────
    if (action === 'fetch-items') {
      const [itemsRes, feesRes, srRes] = await Promise.all([
        query('SELECT id, category AS "Category", item AS "Item", qty AS "Qty", price AS "Price", (COALESCE(qty,0) * COALESCE(price,0)) AS "Total Actual", paid AS "Paid", notes AS "Notes" FROM budget_items ORDER BY category, item'),
        query('SELECT id, member_name AS "Name", expected_fee, amount_paid, paid_in_full FROM barrio_fees ORDER BY id'),
        query('SELECT request_id AS "RequestID", item AS "Item", description AS "Description", link AS "Link", price AS "Price", submitted_by AS "SubmittedBy", status AS "Status" FROM shopping_requests ORDER BY created_at'),
      ]);

      const items = itemsRes.rows;
      const headers = items.length > 0 ? Object.keys(items[0]).filter(k => k !== 'id') : [];

      let totalExpected = 0, totalPaid = 0;
      const feeMembers = feesRes.rows.map(r => {
        const expected = parseFloat(r.expected_fee) || 0;
        const paid = parseFloat(r.amount_paid) || 0;
        totalExpected += expected;
        totalPaid += paid;
        return {
          _row: r.id,
          Name: r.Name,
          _expected: expected,
          _paid: paid,
          ExpectedFee: r.expected_fee,
          AmountPaid: r.amount_paid,
          PaidInFull: r.paid_in_full,
        };
      });

      const feesPayload = admin
        ? { expected: totalExpected, paid: totalPaid, members: feeMembers, feeHeaders: ['Name', 'ExpectedFee', 'AmountPaid', 'PaidInFull'] }
        : { expected: totalExpected, paid: 0, members: [], feeHeaders: [] };

      return res.status(200).json({
        items: items.map(r => ({ ...r, _row: r.id })),
        headers,
        fees: feesPayload,
        shoppingRequests: srRes.rows,
      });
    }

    // ── Shopping request (all authenticated members) ───────────────────────────
    if (action === 'shopping-request') {
      const { requestId, item, description, link, price, submittedBy } = payload;
      if (!requestId || !item || !submittedBy) return res.status(400).json({ error: 'requestId, item, submittedBy required' });
      await query(
        'INSERT INTO shopping_requests (request_id, item, description, link, price, submitted_by, status) VALUES ($1,$2,$3,$4,$5,$6,\'pending\')',
        [requestId, item, description||'', link||'', price||'', submittedBy]
      );
      return res.status(200).json({ success: true });
    }

    // ── Admin-only actions ────────────────────────────────────────────────────
    if (!admin) return res.status(401).json({ error: 'Admin required' });

    if (action === 'add') {
      const { data } = payload;
      if (!data || !data.Category || !data.Item) return res.status(400).json({ error: 'Category and Item are required' });
      const result = await query(
        'INSERT INTO budget_items (category, item, qty, price, paid, notes) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [data.Category, data.Item, parseFloat(data.Qty)||null, parseFloat(data.Price)||null, false, data.Notes||'']
      );
      return res.status(200).json({ success: true, row: result.rows[0].id });
    }

    if (action === 'update') {
      const { row: id, data } = payload;
      if (!id || !data) return res.status(400).json({ error: 'row (id) and data are required' });
      const setClauses = [];
      const values = [];
      let i = 1;
      const colMap = { Category: 'category', Item: 'item', Qty: 'qty', Price: 'price', Paid: 'paid', Notes: 'notes' };
      for (const [key, val] of Object.entries(data)) {
        const col = colMap[key];
        if (!col || key === 'Total Actual') continue;
        setClauses.push(`${col} = $${i++}`);
        values.push(key === 'Paid' ? (val === true || val === 'true' || val === 'TRUE') : val);
      }
      if (setClauses.length === 0) return res.status(400).json({ error: 'No valid fields to update' });
      values.push(id);
      await query(`UPDATE budget_items SET ${setClauses.join(', ')} WHERE id = $${i}`, values);
      return res.status(200).json({ success: true });
    }

    if (action === 'delete') {
      const { row: id } = payload;
      if (!id) return res.status(400).json({ error: 'row (id) is required' });
      await query('DELETE FROM budget_items WHERE id = $1', [id]);
      return res.status(200).json({ success: true });
    }

    if (action === 'approve-request' || action === 'reject-request') {
      const { requestId } = payload;
      if (!requestId) return res.status(400).json({ error: 'requestId required' });
      const newStatus = action === 'approve-request' ? 'approved' : 'rejected';
      const r = await query('UPDATE shopping_requests SET status = $1 WHERE request_id = $2', [newStatus, requestId]);
      if (r.rowCount === 0) return res.status(404).json({ error: 'Request not found' });
      return res.status(200).json({ success: true });
    }

    if (action === 'update-fee') {
      const { row: id, amount, paidInFull, name, expectedFee } = payload;
      if (id) {
        await query(
          'UPDATE barrio_fees SET amount_paid = $1, paid_in_full = $2 WHERE id = $3',
          [amount != null ? amount : null, !!paidInFull, id]
        );
        return res.status(200).json({ success: true, row: id });
      }
      if (!name) return res.status(400).json({ error: 'name required for new fee entry' });
      const result = await query(
        'INSERT INTO barrio_fees (member_name, expected_fee, amount_paid, paid_in_full) VALUES ($1,$2,$3,$4) RETURNING id',
        [name, parseFloat(expectedFee)||250, amount != null ? amount : null, !!paidInFull]
      );
      return res.status(200).json({ success: true, row: result.rows[0].id });
    }

    return res.status(400).json({ error: 'Invalid action' });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Budget API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
