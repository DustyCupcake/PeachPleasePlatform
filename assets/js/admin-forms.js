(async function () {
  var members = await JH.authenticate();
  if (!members) return;

  var CORE_FORM_IDS = ['application', 'onboarding'];
  var FIELD_TYPES = ['text', 'email', 'tel', 'textarea', 'radio', 'checkboxes', 'select'];
  var allForms = [];
  var editingFormId = null;  // null = new form
  var editingFields = [];    // working copy of fields in the editor

  // ── Load + Render forms list ──────────────────────────────────────────────

  async function loadForms() {
    var res = await JH.apiFetch('/api/forms', { action: 'list' });
    if (!res.ok) { document.getElementById('forms-list-wrap').innerHTML = '<div class="empty-state">Failed to load forms.</div>'; return; }
    var data = await res.json();
    allForms = data.forms || [];
    renderFormsList();
  }

  function statusBadge(status) {
    return '<span class="form-status ' + (status || 'draft') + '">' + (status || 'draft') + '</span>';
  }

  function renderFormsList() {
    var wrap = document.getElementById('forms-list-wrap');
    if (!allForms.length) {
      wrap.innerHTML = '<div class="empty-state">No forms yet. Click "New Form" to create one.</div>';
      return;
    }
    var html = '<div style="overflow-x:auto"><table class="forms-table"><thead><tr>' +
      '<th>Title</th><th>Status</th><th>Responses</th><th>Created</th><th>Actions</th>' +
      '</tr></thead><tbody>';
    allForms.forEach(function (f) {
      var isCore = CORE_FORM_IDS.indexOf(f.id) !== -1;
      var coreBadge = isCore ? '<span class="core-badge">core</span>' : '';
      var createdDate = f.created_at ? new Date(f.created_at).toLocaleDateString('en-GB') : '—';
      html += '<tr>';
      html += '<td><strong>' + JH.esc(f.title) + '</strong>' + coreBadge + (f.description ? '<div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">' + JH.esc(f.description.slice(0, 80)) + (f.description.length > 80 ? '…' : '') + '</div>' : '') + '</td>';
      html += '<td>' + statusBadge(f.status) + '</td>';
      html += '<td style="color:' + (f.response_count > 0 ? 'var(--accent)' : 'var(--text-muted)') + '">' + (f.response_count || 0) + '</td>';
      html += '<td style="color:var(--text-muted)">' + createdDate + '</td>';
      html += '<td><div class="action-btns">';
      html += '<button class="btn-xs" data-action="edit" data-id="' + JH.esc(f.id) + '">Edit</button>';
      html += '<button class="btn-xs" data-action="responses" data-id="' + JH.esc(f.id) + '" data-title="' + JH.esc(f.title) + '">Responses</button>';
      if (!isCore) {
        html += '<button class="btn-xs" data-action="copy-link" data-id="' + JH.esc(f.id) + '">Copy Link</button>';
        var toggleLabel = f.status === 'open' ? 'Close' : 'Open';
        var toggleStatus = f.status === 'open' ? 'closed' : 'open';
        html += '<button class="btn-xs" data-action="toggle-status" data-id="' + JH.esc(f.id) + '" data-status="' + toggleStatus + '">' + toggleLabel + '</button>';
        html += '<button class="btn-xs danger" data-action="delete" data-id="' + JH.esc(f.id) + '">Delete</button>';
      }
      html += '</div></td>';
      html += '</tr>';
    });
    html += '</tbody></table></div>';
    wrap.innerHTML = html;

    wrap.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var action = btn.dataset.action;
        var id = btn.dataset.id;
        if (action === 'edit') openEditor(id);
        else if (action === 'responses') openResponses(id, btn.dataset.title);
        else if (action === 'copy-link') copyFormLink(id);
        else if (action === 'toggle-status') toggleStatus(id, btn.dataset.status);
        else if (action === 'delete') deleteForm(id);
      });
    });
  }

  // ── Form editor ───────────────────────────────────────────────────────────

  async function openEditor(formId) {
    editingFormId = formId || null;
    editingFields = [];

    var isCore = formId && CORE_FORM_IDS.indexOf(formId) !== -1;
    document.getElementById('editor-core-notice').style.display = isCore ? '' : 'none';
    document.getElementById('editor-msg').textContent = '';
    document.getElementById('editor-save-btn').disabled = false;

    if (formId) {
      document.getElementById('editor-title').textContent = 'Edit Form';
      var res = await JH.apiFetch('/api/forms', { action: 'get', id: formId });
      if (!res.ok) { JH.toast('Could not load form', 'error'); return; }
      var data = await res.json();
      var f = data.form;
      document.getElementById('editor-form-title').value = f.title || '';
      document.getElementById('editor-form-desc').value = f.description || '';
      document.getElementById('editor-form-status').value = f.status || 'open';

      // For core forms: only show non-core (admin-added) fields in editor
      var fields = (f.fields || []);
      editingFields = isCore
        ? fields.filter(function (field) { return !field.column; })
        : fields.slice();
    } else {
      document.getElementById('editor-title').textContent = 'New Form';
      document.getElementById('editor-form-title').value = '';
      document.getElementById('editor-form-desc').value = '';
      document.getElementById('editor-form-status').value = 'open';
      editingFields = [];
    }

    renderFieldList();
    document.getElementById('editorOverlay').classList.add('active');
  }

  function renderFieldList() {
    var list = document.getElementById('field-list');
    if (!editingFields.length) {
      list.innerHTML = '<div style="color:var(--text-muted);font-size:0.82rem;font-style:italic;padding:8px 0">No custom fields yet. Add one below.</div>';
      return;
    }
    list.innerHTML = editingFields.map(function (field, idx) {
      var hasOptions = field.type === 'radio' || field.type === 'checkboxes' || field.type === 'select';
      return '<div class="field-card" data-idx="' + idx + '">' +
        '<div class="field-card-header">' +
        '<span class="field-type-badge">' + JH.esc(field.type || 'text') + '</span>' +
        '<strong>' + JH.esc(field.label || '(untitled)') + '</strong>' +
        (field.required ? '<span style="color:var(--accent);font-size:0.78rem">required</span>' : '') +
        '<button class="btn-xs" data-remove="' + idx + '" style="margin-left:auto;color:#f44336;border-color:#f44336">✕</button>' +
        '</div>' +
        '<div class="field-grid">' +
        '<div class="form-row"><label>Label</label><input type="text" class="field-prop" data-idx="' + idx + '" data-prop="label" value="' + JH.esc(field.label || '') + '" placeholder="Question text"></div>' +
        '<div class="form-row"><label>Type</label><select class="field-prop" data-idx="' + idx + '" data-prop="type">' +
        FIELD_TYPES.map(function (t) { return '<option value="' + t + '"' + (field.type === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') +
        '</select></div>' +
        '</div>' +
        '<label class="required-check"><input type="checkbox" class="field-prop" data-idx="' + idx + '" data-prop="required"' + (field.required ? ' checked' : '') + '> Required</label>' +
        (hasOptions ? '<div class="field-options-row form-row" style="margin-top:8px"><label>Options (one per line)</label><textarea class="field-prop" data-idx="' + idx + '" data-prop="options" rows="3">' + JH.esc((field.options || []).join('\n')) + '</textarea></div>' : '') +
        '</div>';
    }).join('');

    // Wire remove buttons
    list.querySelectorAll('[data-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.dataset.remove, 10);
        editingFields.splice(idx, 1);
        renderFieldList();
      });
    });

    // Wire field property changes
    list.querySelectorAll('.field-prop').forEach(function (el) {
      el.addEventListener('change', function () {
        var idx = parseInt(el.dataset.idx, 10);
        var prop = el.dataset.prop;
        if (prop === 'required') {
          editingFields[idx].required = el.checked;
        } else if (prop === 'options') {
          editingFields[idx].options = el.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
        } else if (prop === 'type') {
          editingFields[idx].type = el.value;
          // Re-render to show/hide options textarea
          renderFieldList();
        } else {
          editingFields[idx][prop] = el.value;
        }
      });
      el.addEventListener('input', function () {
        var idx = parseInt(el.dataset.idx, 10);
        var prop = el.dataset.prop;
        if (prop === 'label') editingFields[idx].label = el.value;
      });
    });
  }

  document.getElementById('add-field-btn').addEventListener('click', function () {
    var newField = { id: 'field_' + Date.now(), type: 'text', label: '', required: false, section: 'application_data' };
    editingFields.push(newField);
    renderFieldList();
  });

  document.getElementById('editor-save-btn').addEventListener('click', async function () {
    var title = document.getElementById('editor-form-title').value.trim();
    if (!title) { document.getElementById('editor-msg').textContent = 'Title is required'; return; }

    var btn = this;
    var msg = document.getElementById('editor-msg');
    btn.disabled = true;
    msg.textContent = 'Saving...';
    msg.style.color = 'var(--text-muted)';

    // Sync any unsaved label changes before save
    document.querySelectorAll('.field-prop[data-prop="label"]').forEach(function (el) {
      var idx = parseInt(el.dataset.idx, 10);
      if (editingFields[idx]) editingFields[idx].label = el.value;
    });
    // Auto-generate field IDs from labels where missing/default
    editingFields.forEach(function (f) {
      if (!f.id || f.id.startsWith('field_')) {
        f.id = (f.label || 'field').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || ('field_' + Date.now());
      }
    });

    var payload = {
      title: title,
      description: document.getElementById('editor-form-desc').value.trim(),
      status: document.getElementById('editor-form-status').value,
      fields: editingFields,
    };

    try {
      var res;
      if (editingFormId) {
        res = await JH.apiFetch('/api/forms', Object.assign({ action: 'update', id: editingFormId }, payload));
      } else {
        res = await JH.apiFetch('/api/forms', Object.assign({ action: 'create' }, payload));
      }
      if (!res.ok) {
        var err = await res.json().catch(function () { return {}; });
        throw new Error(err.error || 'Save failed');
      }
      msg.textContent = 'Saved!';
      msg.style.color = '#4caf50';
      await loadForms();
      setTimeout(function () { document.getElementById('editorOverlay').classList.remove('active'); }, 600);
    } catch (e) {
      msg.textContent = e.message;
      msg.style.color = '#f44336';
      btn.disabled = false;
    }
  });

  function closeEditor() { document.getElementById('editorOverlay').classList.remove('active'); }
  document.getElementById('editorClose').addEventListener('click', closeEditor);
  document.getElementById('editorCancel').addEventListener('click', closeEditor);
  document.getElementById('editorOverlay').addEventListener('click', function (e) {
    if (e.target === this) closeEditor();
  });

  // ── Responses viewer ──────────────────────────────────────────────────────

  async function openResponses(formId, formTitle) {
    document.getElementById('responses-title').textContent = 'Responses — ' + (formTitle || formId);
    document.getElementById('responses-wrap').innerHTML = '<div class="empty-state">Loading...</div>';
    document.getElementById('response-detail').className = 'resp-detail';
    document.getElementById('response-detail').innerHTML = '';

    var isCore = CORE_FORM_IDS.indexOf(formId) !== -1;
    var shareSection = document.getElementById('responses-share');
    if (!isCore) {
      var publicUrl = window.location.origin + '/form?id=' + encodeURIComponent(formId);
      document.getElementById('responses-url').textContent = publicUrl;
      shareSection.style.display = '';
      document.getElementById('responses-copy-link').onclick = function () {
        navigator.clipboard.writeText(publicUrl).then(function () { JH.toast('Link copied!'); });
      };
    } else {
      shareSection.style.display = 'none';
    }

    document.getElementById('responsesOverlay').classList.add('active');

    try {
      var res = await JH.apiFetch('/api/forms', { action: 'get-responses', id: formId });
      if (!res.ok) throw new Error('Failed to load responses');
      var data = await res.json();
      renderResponses(data.responses || []);
    } catch (e) {
      document.getElementById('responses-wrap').innerHTML = '<div class="empty-state">' + JH.esc(e.message) + '</div>';
    }
  }

  function renderResponses(responses) {
    var wrap = document.getElementById('responses-wrap');
    if (!responses.length) {
      wrap.innerHTML = '<div class="empty-state">No responses yet.</div>';
      return;
    }

    // Collect all data keys across responses for column headers
    var keySet = {};
    responses.forEach(function (r) {
      Object.keys(r.data || {}).forEach(function (k) { keySet[k] = true; });
    });
    var dataKeys = Object.keys(keySet).slice(0, 6); // limit to 6 columns in the table

    var html = '<table class="resp-table"><thead><tr>';
    html += '<th>Submitted</th><th>Member</th>';
    dataKeys.forEach(function (k) {
      html += '<th>' + JH.esc(k.replace(/_/g, ' ')) + '</th>';
    });
    html += '</tr></thead><tbody>';

    responses.forEach(function (r, idx) {
      var name = r.playa_name || r.name || r.member_email || 'Anonymous';
      var date = r.submitted_at ? new Date(r.submitted_at).toLocaleDateString('en-GB') : '—';
      html += '<tr data-resp-idx="' + idx + '">';
      html += '<td>' + date + '</td>';
      html += '<td>' + JH.esc(name) + '</td>';
      dataKeys.forEach(function (k) {
        var v = (r.data || {})[k] || '';
        html += '<td title="' + JH.esc(String(v)) + '">' + JH.esc(String(v).slice(0, 50)) + (String(v).length > 50 ? '…' : '') + '</td>';
      });
      html += '</tr>';
    });
    html += '</tbody></table>';
    wrap.innerHTML = html;

    // Click row to expand full detail
    wrap.querySelectorAll('tr[data-resp-idx]').forEach(function (row) {
      row.addEventListener('click', function () {
        var idx = parseInt(row.dataset.respIdx, 10);
        var r = responses[idx];
        var detail = document.getElementById('response-detail');
        var detailHtml = '<div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:8px">Submitted ' +
          (r.submitted_at ? new Date(r.submitted_at).toLocaleString('en-GB', { hour12: false }) : '—') +
          (r.member_email ? ' by ' + JH.esc(r.member_email) : '') + '</div>';
        Object.entries(r.data || {}).forEach(function (kv) {
          detailHtml += '<div class="resp-detail-row"><div class="resp-key">' + JH.esc(kv[0].replace(/_/g, ' ')) + '</div><div class="resp-val">' + JH.esc(String(kv[1] || '')) + '</div></div>';
        });
        detail.innerHTML = detailHtml;
        detail.className = 'resp-detail active';
        detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
  }

  function closeResponses() { document.getElementById('responsesOverlay').classList.remove('active'); }
  document.getElementById('responsesClose').addEventListener('click', closeResponses);
  document.getElementById('responsesOverlay').addEventListener('click', function (e) {
    if (e.target === this) closeResponses();
  });

  // ── Quick actions ─────────────────────────────────────────────────────────

  function copyFormLink(formId) {
    var url = window.location.origin + '/form?id=' + encodeURIComponent(formId);
    navigator.clipboard.writeText(url).then(function () { JH.toast('Link copied!'); });
  }

  async function toggleStatus(formId, newStatus) {
    try {
      var res = await JH.apiFetch('/api/forms', { action: 'update', id: formId, status: newStatus });
      if (!res.ok) throw new Error('Failed');
      JH.toast('Form ' + newStatus);
      await loadForms();
    } catch (e) {
      JH.toast('Error: ' + e.message, 'error');
    }
  }

  async function deleteForm(formId) {
    if (!confirm('Delete this form and all its responses? This cannot be undone.')) return;
    try {
      var res = await JH.apiFetch('/api/forms', { action: 'delete', id: formId });
      if (!res.ok) {
        var err = await res.json().catch(function () { return {}; });
        throw new Error(err.error || 'Delete failed');
      }
      JH.toast('Form deleted');
      await loadForms();
    } catch (e) {
      JH.toast(e.message, 'error');
    }
  }

  // ── New form button ───────────────────────────────────────────────────────

  document.getElementById('new-form-btn').addEventListener('click', function () {
    openEditor(null);
  });

  // ── Init ──────────────────────────────────────────────────────────────────

  await loadForms();

})();
