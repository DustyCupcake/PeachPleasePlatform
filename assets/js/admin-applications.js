(async function() {
  var members = await JH.authenticate();
  if (!members) return;

  var isAdmin = JH.isAdmin();
  var allMembers = members.slice();
  var ALL_STATUSES = ['Pending', 'Review', 'Vibe Check', 'Team Discussion', 'On-boarding', 'Approved', 'Rejected'];
  var STATUS_IDS = { 'Pending': 'stat-pending', 'Review': 'stat-review', 'Vibe Check': 'stat-vibe-check', 'Team Discussion': 'stat-team-discussion', 'On-boarding': 'stat-on-boarding', 'Approved': 'stat-approved', 'Rejected': 'stat-rejected' };

  // Label map for JSONB field keys → human-readable
  var FIELD_LABELS = {
    why_barrio: 'Why Peach Please?', sex_positivity: 'Sex positivity', consent: 'Consent', about_you: 'About you',
    participation: 'Participation', responsibility: 'Responsibility', workshop: 'Workshop', contribution: 'Contribution',
    can_build: 'Can build/strike?', can_strike: 'Can strike?', burn_history: 'Burn history', barrios: 'Other barrios',
    has_ticket: 'Has ticket?', sticking_with: 'Sticking with', languages: 'Languages', country: 'Country', pronouns: 'Pronouns',
    preferred_username: 'Preferred username', preplanning_availability: 'Pre-planning availability',
    onboarding_arrival: 'Estimated arrival', onboarding_departure: 'Estimated departure',
    transport: 'Transport', transport_room: 'Transport room?', transport_from: 'Travelling from',
    sleeping: 'Sleeping', dietary: 'Dietary needs', access_needs: 'Access needs', allergies: 'Allergies',
    legal_name: 'Legal name', emergency_contact: 'Emergency contact', emergency_phone: 'Emergency phone',
    critical_meds: 'Critical medications', health_insurance: 'Health insurance',
  };

  function labelFor(key) {
    return FIELD_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, function(c) { return c.toUpperCase(); });
  }

  function normalizeStatus(s) {
    s = (s || '').toLowerCase();
    for (var i = 0; i < ALL_STATUSES.length; i++) {
      if (ALL_STATUSES[i].toLowerCase() === s) return ALL_STATUSES[i];
    }
    return 'Pending';
  }

  function refreshStats() {
    document.getElementById('stat-total').textContent = allMembers.length;
    ALL_STATUSES.forEach(function(status) {
      var count = allMembers.filter(function(x) { return normalizeStatus(x.status) === status; }).length;
      document.getElementById(STATUS_IDS[status]).textContent = count;
    });
  }
  refreshStats();

  function getRowData() {
    return allMembers.map(function(m) {
      return {
        email: m.email || '',
        name: m.name || '',
        playa_name: m.playa_name || '',
        telegram: m.telegram || '',
        country: m.country || '',
        languages: m.languages || '',
        burn_history: m.burn_history || '',
        has_ticket: m.has_ticket || '',
        can_build: m.can_build || '',
        responsible_hr: m.responsible_hr || '',
        status: normalizeStatus(m.status),
      };
    });
  }

  function StatusCellRenderer() {}
  StatusCellRenderer.prototype.init = function(params) {
    var v = normalizeStatus(params.value);
    if (isAdmin) {
      this.eGui = document.createElement('select');
      this.eGui.style.cssText = 'background:#0a0a0a;color:#e0e0e0;border:1px solid #2a2a2a;border-radius:4px;padding:2px 4px;font-size:0.8rem;cursor:pointer;width:100%;';
      var self = this;
      ALL_STATUSES.forEach(function(opt) {
        var o = document.createElement('option');
        o.value = opt; o.textContent = opt;
        if (opt === v) o.selected = true;
        self.eGui.appendChild(o);
      });
      this.eGui.addEventListener('change', function() {
        var member = allMembers.find(function(m) { return m.email === params.data.email; });
        if (member) updateStatus(member, self.eGui.value);
      });
    } else {
      this.eGui = document.createElement('span');
      this.eGui.className = 'status-' + v.toLowerCase().replace(/\s+/g, '-');
      this.eGui.textContent = v;
    }
  };
  StatusCellRenderer.prototype.getGui = function() { return this.eGui; };

  function ViewBtnRenderer() {}
  ViewBtnRenderer.prototype.init = function(params) {
    this.eGui = document.createElement('button');
    this.eGui.textContent = 'View';
    this.eGui.style.cssText = 'background:#e8a84c;color:#0a0a0a;border:none;border-radius:4px;padding:2px 10px;font-size:0.75rem;font-weight:600;cursor:pointer;font-family:Inter,sans-serif;';
    this.eGui.addEventListener('click', function(e) {
      e.stopPropagation();
      var member = allMembers.find(function(m) { return m.email === params.data.email; });
      if (member) openModal(member);
    });
  };
  ViewBtnRenderer.prototype.getGui = function() { return this.eGui; };

  var columnDefs = [
    { headerName: '', field: '_view', cellRenderer: ViewBtnRenderer, valueGetter: function() { return ''; }, width: 70, maxWidth: 70, sortable: false, filter: false, resizable: false, suppressSizeToFit: true },
    { field: 'name', headerName: 'Name', sortable: true, filter: true },
    { field: 'playa_name', headerName: 'Playa Name', sortable: true, filter: true },
    { field: 'email', headerName: 'Email', sortable: true, filter: true, hide: true },
    { field: 'telegram', headerName: 'Telegram', sortable: true, filter: true, hide: true },
    { field: 'country', headerName: 'Country', sortable: true, filter: true, hide: true },
    { field: 'languages', headerName: 'Languages', sortable: true, filter: true, hide: true },
    { field: 'burn_history', headerName: 'Burn History', sortable: true, filter: true, hide: true },
    { field: 'has_ticket', headerName: 'Has Ticket', sortable: true, filter: true, hide: true },
    { field: 'can_build', headerName: 'Can Build', sortable: true, filter: true, hide: true },
    { field: 'responsible_hr', headerName: 'Responsible HR', sortable: true, filter: true, editable: isAdmin },
    { field: 'status', headerName: 'Status', sortable: true, filter: true, cellRenderer: StatusCellRenderer },
  ];

  var gridOptions = {
    columnDefs: columnDefs,
    rowData: getRowData(),
    defaultColDef: { resizable: !JH.isMobile, flex: 1, minWidth: 100, suppressMovable: JH.isMobile },
    pagination: true,
    paginationPageSize: JH.isMobile ? 15 : 25,
    suppressCellFocus: true,
    onModelUpdated: function() {
      var count = gridApi ? gridApi.getDisplayedRowCount() : 0;
      document.getElementById('filter-count').textContent = count + ' applications';
    },
    onCellValueChanged: function(event) {
      if (event.colDef.field === 'responsible_hr') {
        var member = allMembers.find(function(m) { return m.email === event.data.email; });
        if (!member) return;
        JH.apiFetch('/api/members', { action: 'update', email: member.email, updates: { 'Responsible HR': event.newValue || '' } })
          .then(function(res) { if (res.ok) member.responsible_hr = event.newValue || ''; });
      }
    },
  };

  JH.mobileColumns(columnDefs, ['name', 'status']);
  if (JH.isMobile) {
    var nameCol = columnDefs.find(function(c) { return c.field === 'name'; });
    if (nameCol) nameCol.cellRenderer = JH.NameLinkRenderer;
  }

  var gridDiv = document.getElementById('app-grid');
  var gridApi = agGrid.createGrid(gridDiv, gridOptions);

  if (JH.isMobile) {
    gridApi.addEventListener('rowClicked', function(event) {
      var member = allMembers.find(function(m) { return m.email === event.data.email; });
      if (member) openModal(member);
    });
  }

  // Column toggles
  var togglesEl = document.getElementById('colToggles');
  columnDefs.filter(function(col) { return col.field && col.field !== '_view'; }).forEach(function(col) {
    var label = document.createElement('label');
    label.className = 'col-toggle' + (col.hide ? '' : ' active');
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !col.hide;
    cb.addEventListener('change', function() {
      label.className = 'col-toggle' + (this.checked ? ' active' : '');
      gridApi.setColumnsVisible([col.field], this.checked);
    });
    label.appendChild(cb);
    label.appendChild(document.createTextNode(col.headerName || col.field));
    togglesEl.appendChild(label);
  });

  // Status filter
  document.getElementById('statusFilter').addEventListener('change', function() {
    var filterVal = this.value;
    if (filterVal) {
      gridApi.setColumnFilterModel('status', { type: 'equals', filter: filterVal }).then(function() {
        gridApi.onFilterChanged();
      });
    } else {
      gridApi.setColumnFilterModel('status', null).then(function() {
        gridApi.onFilterChanged();
      });
    }
  });

  // ── Status update ─────────────────────────────────────────────────────────

  async function updateStatus(member, newStatus) {
    var oldStatus = member.status || '';
    try {
      var res = await JH.apiFetch('/api/members', { action: 'update-status', email: member.email, status: newStatus });
      if (!res.ok) throw new Error('Failed');
      member.status = newStatus;
      refreshStats();
      gridApi.setGridOption('rowData', getRowData());

      if (newStatus === 'Approved') {
        if (member.email && confirm('Send invite email to ' + (member.name || member.email) + ' at ' + member.email + '?')) {
          try {
            var inviteRes = await JH.apiFetch('/api/auth', { action: 'invite', email: member.email });
            if (inviteRes.status === 409) {
              if (confirm((member.name || member.email) + ' already has an account. Send a password reset email instead?')) {
                var resetRes = await JH.apiFetch('/api/auth', { action: 'resend-invite', email: member.email });
                if (!resetRes.ok) {
                  var resetErr = await resetRes.json().catch(function() { return {}; });
                  alert('Resend failed: ' + (resetErr.error || 'Unknown error'));
                }
              }
            } else if (!inviteRes.ok) {
              var inviteErr = await inviteRes.json().catch(function() { return {}; });
              alert('Invite failed: ' + (inviteErr.error || 'Unknown error'));
            }
          } catch (inviteEx) {
            alert('Failed to send invite: ' + inviteEx.message);
          }
        }
      }
    } catch (err) {
      gridApi.setGridOption('rowData', getRowData());
    }
  }

  // ── Modal ─────────────────────────────────────────────────────────────────

  function renderSectionFields(data) {
    if (!data || !Object.keys(data).length) return '<div style="color:var(--text-muted);font-size:0.82rem;font-style:italic;padding:8px 0">No data</div>';
    return Object.entries(data).map(function(kv) {
      var k = kv[0], v = kv[1];
      if (!v && v !== 0) return '';
      var display = String(v).replace(/</g, '&lt;');
      return '<div class="detail-row"><div class="detail-label">' + JH.esc(labelFor(k)) + '</div><div class="detail-value">' + display + '</div></div>';
    }).join('');
  }

  function collapsibleSection(id, title, content, startCollapsed) {
    var icon = startCollapsed ? '&#9654;' : '&#9660;';
    var display = startCollapsed ? 'display:none' : '';
    return '<div class="modal-section">' +
      '<div class="modal-section-header" data-target="' + id + '" style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:10px 0;border-top:1px solid #2a2a2a;user-select:none;">' +
      '<span class="toggle-icon" style="font-size:0.7rem;color:var(--text-muted)">' + icon + '</span>' +
      '<strong style="font-size:0.85rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em">' + title + '</strong>' +
      '</div>' +
      '<div id="' + id + '" style="' + display + '">' + content + '</div>' +
      '</div>';
  }

  function openModal(m) {
    document.getElementById('modal-title').textContent = m.playa_name || m.name || 'Application';

    var html = '';

    // ── Core editable fields ──
    var s = normalizeStatus(m.status);
    var statusSel = '<select class="field-input" data-key="Status">';
    ALL_STATUSES.forEach(function(opt) {
      statusSel += '<option value="' + opt + '"' + (opt === s ? ' selected' : '') + '>' + opt + '</option>';
    });
    statusSel += '</select>';

    var ts = m.timestamp ? new Date(m.timestamp).toLocaleString('en-GB', { hour12: false }) : '—';

    html += '<div class="detail-row"><div class="detail-label">Name</div><div class="detail-value"><input class="field-input" data-key="Name" value="' + JH.esc(m.name || '') + '"></div></div>';
    html += '<div class="detail-row"><div class="detail-label">Playa Name</div><div class="detail-value"><input class="field-input" data-key="Playa Name" value="' + JH.esc(m.playa_name || '') + '"></div></div>';
    html += '<div class="detail-row"><div class="detail-label">Email</div><div class="detail-value" style="color:#888">' + JH.esc(m.email || '') + '</div></div>';
    html += '<div class="detail-row"><div class="detail-label">Telegram</div><div class="detail-value"><input class="field-input" data-key="Telegram" value="' + JH.esc(m.telegram || '') + '"></div></div>';
    html += '<div class="detail-row"><div class="detail-label">Responsible HR</div><div class="detail-value"><input class="field-input" data-key="Responsible HR" value="' + JH.esc(m.responsible_hr || '') + '"></div></div>';
    html += '<div class="detail-row"><div class="detail-label">Status</div><div class="detail-value">' + (isAdmin ? statusSel : '<span>' + s + '</span>') + '</div></div>';
    html += '<div class="detail-row"><div class="detail-label">Submitted</div><div class="detail-value" style="color:#888">' + ts + '</div></div>';

    // ── Application section ──
    var appFields = m.application || {};
    html += collapsibleSection('sec-application', 'Application', renderSectionFields(appFields), false);

    // ── Onboarding section ──
    var onbFields = m.onboarding || {};
    var onbHasData = Object.keys(onbFields).length > 0;
    var onbContent = '';
    if (m.onboarding_completed_at) {
      var completedDate = new Date(m.onboarding_completed_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      onbContent += '<div class="detail-row"><div class="detail-label">Completed</div><div class="detail-value" style="color:#4caf50">' + completedDate + '</div></div>';
    } else {
      onbContent += '<div class="detail-row"><div class="detail-label">Completed</div><div class="detail-value" style="color:#888;font-style:italic">Not completed</div></div>';
    }
    onbContent += renderSectionFields(onbHasData ? onbFields : null);
    html += collapsibleSection('sec-onboarding', 'Onboarding', onbContent, !onbHasData);

    // ── Health section (admin only) ──
    if (isAdmin && m.health) {
      html += collapsibleSection('sec-health', '🔒 Health / Emergency', renderSectionFields(m.health), true);
    }

    document.getElementById('modal-details').innerHTML = html;

    // Wire collapsible toggles
    document.querySelectorAll('.modal-section-header').forEach(function(header) {
      header.addEventListener('click', function() {
        var target = document.getElementById(header.dataset.target);
        var icon = header.querySelector('.toggle-icon');
        if (!target) return;
        var collapsed = target.style.display === 'none';
        target.style.display = collapsed ? '' : 'none';
        if (icon) icon.innerHTML = collapsed ? '&#9660;' : '&#9654;';
      });
    });

    // ── Actions ──
    var statusActions = document.getElementById('status-actions');
    var onboardBtn = document.getElementById('modal-onboard-btn');
    var modalMsg = document.getElementById('modal-msg');

    if (isAdmin) {
      statusActions.style.display = 'flex';
      modalMsg.textContent = '';
      modalMsg.style.color = '';

      // Show onboarding link button for On-boarding or Approved members
      var showOnboardBtn = (s === 'On-boarding' || s === 'Approved');
      onboardBtn.style.display = showOnboardBtn ? '' : 'none';

      document.getElementById('modal-save').onclick = async function() {
        var updates = {};
        document.querySelectorAll('#modal-details .field-input').forEach(function(el) {
          var key = el.dataset.key;
          if (!key) return;
          var newVal = el.value.trim();
          var oldVal = key === 'Name' ? (m.name || '') :
                       key === 'Playa Name' ? (m.playa_name || '') :
                       key === 'Telegram' ? (m.telegram || '') :
                       key === 'Responsible HR' ? (m.responsible_hr || '') :
                       key === 'Status' ? normalizeStatus(m.status) : '';
          if (newVal !== oldVal) updates[key] = newVal;
        });

        if (Object.keys(updates).length === 0) {
          modalMsg.textContent = 'No changes';
          modalMsg.style.color = '#888';
          return;
        }

        modalMsg.textContent = 'Saving...';
        modalMsg.style.color = '#888';

        try {
          var res = await JH.apiFetch('/api/members', { action: 'update', email: m.email, updates: updates });
          if (!res.ok) {
            var err = await res.json().catch(function() { return {}; });
            throw new Error(err.error || 'Failed');
          }
          // Sync local state
          if (updates['Name']) m.name = updates['Name'];
          if (updates['Playa Name']) m.playa_name = updates['Playa Name'];
          if (updates['Telegram']) m.telegram = updates['Telegram'];
          if (updates['Responsible HR']) m.responsible_hr = updates['Responsible HR'];
          if (updates['Status']) {
            var newStatus = updates['Status'];
            if (newStatus !== m.status) await updateStatus(m, newStatus);
          }

          modalMsg.textContent = 'Saved!';
          modalMsg.style.color = '#4caf50';
          refreshStats();
          gridApi.setGridOption('rowData', getRowData());
        } catch (e) {
          modalMsg.textContent = e.message;
          modalMsg.style.color = '#f44336';
        }
      };

      onboardBtn.onclick = async function() {
        onboardBtn.textContent = 'Generating...';
        onboardBtn.disabled = true;
        try {
          var res = await JH.apiFetch('/api/onboard', { action: 'generate-link', email: m.email });
          if (!res.ok) throw new Error('Failed to generate link');
          var data = await res.json();
          await navigator.clipboard.writeText(data.url);
          JH.toast('Onboarding link copied to clipboard!');
          onboardBtn.textContent = '✓ Copied!';
          setTimeout(function() { onboardBtn.textContent = '📋 Onboarding Link'; onboardBtn.disabled = false; }, 2000);
        } catch (e) {
          JH.toast('Failed: ' + e.message, 'error');
          onboardBtn.textContent = '📋 Onboarding Link';
          onboardBtn.disabled = false;
        }
      };
    } else {
      statusActions.style.display = 'none';
    }

    document.getElementById('modalOverlay').classList.add('active');
  }

  document.getElementById('modalClose').addEventListener('click', function() {
    document.getElementById('modalOverlay').classList.remove('active');
  });
  document.getElementById('modalOverlay').addEventListener('click', function(e) {
    if (e.target === this) this.classList.remove('active');
  });

  // ── CSV Import ────────────────────────────────────────────────────────────

  var CSV_COL_MAP = {
    'email': 'email', 'email address': 'email', 'e-mail': 'email',
    'name': 'name', 'full name': 'name', 'real name': 'name', 'your name': 'name',
    'playa name': 'playa_name', 'burn name': 'playa_name', 'camp name': 'playa_name',
    'telegram': 'telegram', 'telegram handle': 'telegram', 'telegram username': 'telegram',
    'status': 'status', 'responsible hr': 'responsible_hr', 'responsible': 'responsible_hr',
    'pronouns': 'pronouns', 'country': 'country', 'nationality': 'country',
    'languages': 'languages', 'burn history': 'burn_history', 'number of burns': 'burn_history',
    'has ticket': 'has_ticket', 'do you have a ticket': 'has_ticket',
    'can build': 'can_build', 'can strike': 'can_strike',
    'dietary': 'dietary', 'dietary requirements': 'dietary', 'dietary needs': 'dietary',
    'do you have any dietary restrictions?': 'dietary',
    'access needs': 'access_needs', 'accessibility': 'access_needs',
    'do you have any access needs?': 'access_needs',
    'allergies': 'allergies', 'medical allergies': 'allergies',
    'do you have any allergies?': 'allergies',
    'sleeping': 'sleeping', 'sleeping arrangements': 'sleeping',
    'where will you sleep?': 'sleeping',
    'legal name': 'legal_name', 'full legal name': 'legal_name',
    'emergency contact': 'emergency_contact', 'emergency contact name': 'emergency_contact',
    'emergency phone': 'emergency_phone', 'emergency contact phone': 'emergency_phone',
    'emergency contact number': 'emergency_phone', 'emergency contact phone number': 'emergency_phone',
    'critical medications': 'critical_meds', 'medications': 'critical_meds',
    'health insurance': 'health_insurance', 'health insurance information': 'health_insurance',
    'preferred username': 'preferred_username', 'username': 'preferred_username',
    'pre-planning availability': 'preplanning_availability',
    'pre-planning availability:': 'preplanning_availability',
    'preplanning availability': 'preplanning_availability',
    'pre planning availability': 'preplanning_availability',
    'what day do you expect to arrive at the event?': 'onboarding_arrival',
    'arrival day': 'onboarding_arrival', 'expected arrival': 'onboarding_arrival',
    'when do you plan to leave site?': 'onboarding_departure',
    'departure day': 'onboarding_departure', 'expected departure': 'onboarding_departure',
    'how are you getting to and from the event?': 'transport', 'transport': 'transport',
    'getting there': 'transport',
    "if you're driving, would you have extra room?": 'transport_room',
    'extra room': 'transport_room', 'room in car': 'transport_room',
    'from where are you leaving to go to the event?': 'transport_from',
    'leaving from': 'transport_from', 'departure location': 'transport_from',
  };

  var APP_KEYS = ['pronouns', 'country', 'languages', 'burn_history', 'has_ticket', 'can_build', 'can_strike'];
  var ONBOARD_KEYS = ['dietary', 'access_needs', 'allergies', 'sleeping',
    'preferred_username', 'preplanning_availability', 'onboarding_arrival', 'onboarding_departure',
    'transport', 'transport_room', 'transport_from'];
  var HEALTH_KEYS = ['legal_name', 'emergency_contact', 'emergency_phone', 'critical_meds', 'health_insurance'];
  var CORE_KEYS = ['email', 'name', 'playa_name', 'telegram', 'status', 'responsible_hr'];

  // Human-readable labels for the mapping UI
  var FIELD_LABELS = [
    { key: 'email',                  label: 'Email',                    note: 'required' },
    { key: 'name',                   label: 'Name' },
    { key: 'playa_name',             label: 'Playa Name' },
    { key: 'telegram',               label: 'Telegram' },
    { key: 'status',                 label: 'Status' },
    { key: 'responsible_hr',         label: 'Responsible HR' },
    { key: 'pronouns',               label: 'Pronouns' },
    { key: 'country',                label: 'Country' },
    { key: 'languages',              label: 'Languages' },
    { key: 'burn_history',           label: 'Burn History' },
    { key: 'has_ticket',             label: 'Has Ticket' },
    { key: 'can_build',              label: 'Can Build' },
    { key: 'can_strike',             label: 'Can Strike' },
    { key: 'preferred_username',     label: 'Preferred Username' },
    { key: 'preplanning_availability', label: 'Pre-planning Availability' },
    { key: 'onboarding_arrival',     label: 'Expected Arrival Day' },
    { key: 'onboarding_departure',   label: 'Expected Departure Day' },
    { key: 'transport',              label: 'Transport' },
    { key: 'transport_room',         label: 'Extra Room in Vehicle' },
    { key: 'transport_from',         label: 'Departing From' },
    { key: 'dietary',                label: 'Dietary Restrictions' },
    { key: 'access_needs',           label: 'Access Needs' },
    { key: 'allergies',              label: 'Allergies' },
    { key: 'sleeping',               label: 'Sleeping Arrangements' },
    { key: 'legal_name',             label: 'Legal Name' },
    { key: 'emergency_contact',      label: 'Emergency Contact' },
    { key: 'emergency_phone',        label: 'Emergency Phone' },
    { key: 'critical_meds',          label: 'Critical Medications' },
    { key: 'health_insurance',       label: 'Health Insurance' },
  ];

  function parseCSV(text) {
    var lines = text.split(/\r?\n/);
    function parseLine(line) {
      var result = [], current = '', inQuote = false;
      for (var i = 0; i < line.length; i++) {
        var c = line[i];
        if (c === '"' && !inQuote) { inQuote = true; }
        else if (c === '"' && inQuote) { if (line[i + 1] === '"') { current += '"'; i++; } else { inQuote = false; } }
        else if (c === ',' && !inQuote) { result.push(current); current = ''; }
        else { current += c; }
      }
      result.push(current);
      return result;
    }
    var nonEmpty = lines.filter(function(l) { return l.trim(); });
    if (!nonEmpty.length) return [];
    var headers = parseLine(nonEmpty[0]).map(function(h) { return h.trim(); });
    return nonEmpty.slice(1).map(function(line) {
      var fields = parseLine(line);
      var row = {};
      headers.forEach(function(h, i) { row[h] = (fields[i] || '').trim(); });
      return row;
    }).filter(function(row) {
      return Object.values(row).some(function(v) { return v; });
    });
  }

  // customMapping: { fieldKey: csvColumnHeader } — built from the mapping modal selects.
  // If omitted, falls back to auto-detection via CSV_COL_MAP.
  function mapCsvRow(rawRow, customMapping) {
    var row = {}, appData = {}, onboardData = {}, healthData = {};
    function assign(fieldKey, val) {
      if (!val) return;
      if (CORE_KEYS.indexOf(fieldKey) !== -1) { row[fieldKey] = val; }
      else if (APP_KEYS.indexOf(fieldKey) !== -1) { appData[fieldKey] = val; }
      else if (ONBOARD_KEYS.indexOf(fieldKey) !== -1) { onboardData[fieldKey] = val; }
      else if (HEALTH_KEYS.indexOf(fieldKey) !== -1) { healthData[fieldKey] = val; }
    }
    if (customMapping) {
      Object.keys(customMapping).forEach(function(fieldKey) {
        var csvCol = customMapping[fieldKey];
        if (!csvCol) return;
        assign(fieldKey, (rawRow[csvCol] || '').trim());
      });
    } else {
      Object.keys(rawRow).forEach(function(csvKey) {
        var mapped = CSV_COL_MAP[csvKey.toLowerCase().trim()];
        if (mapped) assign(mapped, (rawRow[csvKey] || '').trim());
      });
    }
    if (Object.keys(appData).length) row.application_data = appData;
    if (Object.keys(onboardData).length) row.onboarding_data = onboardData;
    if (Object.keys(healthData).length) row.health_data = healthData;
    return row;
  }

  var pendingImportRows = [];
  var storedRawRows = [];

  function showImportPreview(rawRows, customMapping) {
    var mapped = rawRows.map(function(r) { return mapCsvRow(r, customMapping); }).filter(function(r) { return r.email; });
    pendingImportRows = mapped;

    var validCount = mapped.length;
    var skipped = rawRows.length - validCount;

    var summary = document.getElementById('import-summary');
    summary.innerHTML = '<strong>' + validCount + '</strong> rows with an email address found' +
      (skipped ? ' (<strong>' + skipped + '</strong> skipped — no email column matched)' : '') + '.';

    var preview = document.getElementById('import-preview');
    if (!mapped.length) {
      preview.innerHTML = '<div style="color:var(--text-muted);padding:16px;text-align:center">No importable rows found. Make sure the CSV has an "Email" or "Email Address" column.</div>';
    } else {
      var cols = ['email', 'name', 'playa_name', 'status'];
      var html = '<table style="width:100%;border-collapse:collapse">';
      html += '<thead><tr>' + cols.map(function(c) {
        return '<th style="text-align:left;padding:6px 10px;border-bottom:1px solid #2a2a2a;font-size:0.75rem;color:var(--text-muted);text-transform:uppercase;white-space:nowrap">' + c + '</th>';
      }).join('') + '<th style="text-align:left;padding:6px 10px;border-bottom:1px solid #2a2a2a;font-size:0.75rem;color:var(--text-muted)">extra sections</th></tr></thead><tbody>';
      mapped.slice(0, 10).forEach(function(r) {
        var sections = [r.application_data && 'application', r.onboarding_data && 'onboarding', r.health_data && 'health'].filter(Boolean);
        html += '<tr>' + cols.map(function(c) {
          return '<td style="padding:5px 10px;border-bottom:1px solid #1a1a1a;font-size:0.82rem;color:#ccc">' + JH.esc(r[c] || '—') + '</td>';
        }).join('') + '<td style="padding:5px 10px;border-bottom:1px solid #1a1a1a;font-size:0.8rem;color:#888">' + (sections.join(', ') || '—') + '</td></tr>';
      });
      if (mapped.length > 10) {
        html += '<tr><td colspan="' + (cols.length + 1) + '" style="padding:8px 10px;color:#888;font-size:0.8rem;font-style:italic">… and ' + (mapped.length - 10) + ' more rows</td></tr>';
      }
      html += '</tbody></table>';
      preview.innerHTML = html;
    }

    document.getElementById('import-msg').textContent = '';
    document.getElementById('importOverlay').classList.add('active');
  }

  document.getElementById('import-btn').addEventListener('click', function() {
    document.getElementById('import-file').click();
  });

  document.getElementById('import-file').addEventListener('change', function(e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(ev) {
      storedRawRows = parseCSV(ev.target.result);
      buildMappingModal(storedRawRows);
    };
    reader.readAsText(file);
    this.value = '';
  });

  function buildMappingModal(rawRows) {
    var csvHeaders = rawRows.length ? Object.keys(rawRows[0]) : [];
    // Build reverse map: fieldKey → best-matching CSV header
    var autoMatch = {};
    csvHeaders.forEach(function(h) {
      var fieldKey = CSV_COL_MAP[h.toLowerCase().trim()];
      if (fieldKey && !autoMatch[fieldKey]) autoMatch[fieldKey] = h;
    });

    var tbody = document.getElementById('import-mapping-rows');
    tbody.innerHTML = '';
    FIELD_LABELS.forEach(function(f) {
      var matched = autoMatch[f.key] || '';
      var tr = document.createElement('tr');
      var labelCell = '<td>' + JH.esc(f.label) + (f.note ? '<small>' + JH.esc(f.note) + '</small>' : '') + '</td>';
      var opts = '<option value="">— skip —</option>' + csvHeaders.map(function(h) {
        return '<option value="' + JH.esc(h) + '"' + (h === matched ? ' selected' : '') + '>' + JH.esc(h) + '</option>';
      }).join('');
      var selectCell = '<td><select class="mapping-select' + (matched ? ' matched' : '') + '" data-field="' + JH.esc(f.key) + '">' + opts + '</select></td>';
      tr.innerHTML = labelCell + selectCell;
      tbody.appendChild(tr);
    });

    // Highlight selects as user changes them
    tbody.querySelectorAll('.mapping-select').forEach(function(sel) {
      sel.addEventListener('change', function() {
        this.classList.toggle('matched', !!this.value);
      });
    });

    document.getElementById('importMappingOverlay').classList.add('active');
  }

  document.getElementById('importMappingClose').addEventListener('click', function() {
    document.getElementById('importMappingOverlay').classList.remove('active');
  });
  document.getElementById('import-mapping-cancel').addEventListener('click', function() {
    document.getElementById('importMappingOverlay').classList.remove('active');
  });

  document.getElementById('import-mapping-next').addEventListener('click', function() {
    var customMapping = {};
    document.querySelectorAll('#import-mapping-rows .mapping-select').forEach(function(sel) {
      if (sel.value) customMapping[sel.dataset.field] = sel.value;
    });
    document.getElementById('importMappingOverlay').classList.remove('active');
    showImportPreview(storedRawRows, customMapping);
  });

  document.getElementById('importClose').addEventListener('click', function() {
    document.getElementById('importOverlay').classList.remove('active');
  });
  document.getElementById('import-cancel').addEventListener('click', function() {
    document.getElementById('importOverlay').classList.remove('active');
  });

  document.getElementById('import-confirm').addEventListener('click', async function() {
    if (!pendingImportRows.length) return;
    var btn = this;
    var msg = document.getElementById('import-msg');
    btn.disabled = true;
    btn.textContent = 'Importing...';
    msg.textContent = '';

    try {
      var res = await JH.apiFetch('/api/onboard', { action: 'csv-import', rows: pendingImportRows });
      var data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');
      msg.textContent = 'Done! ' + data.inserted + ' added, ' + data.updated + ' updated' + (data.errors && data.errors.length ? ', ' + data.errors.length + ' errors' : '') + '.';
      msg.style.color = '#4caf50';
      btn.textContent = 'Done';
      // Refresh grid
      var refreshRes = await JH.apiFetch('/api/members', {});
      if (refreshRes.ok) {
        var refreshData = await refreshRes.json();
        allMembers = refreshData.members || [];
        refreshStats();
        gridApi.setGridOption('rowData', getRowData());
      }
    } catch (e) {
      msg.textContent = e.message;
      msg.style.color = '#f44336';
      btn.textContent = 'Confirm Import';
      btn.disabled = false;
    }
  });

})();
