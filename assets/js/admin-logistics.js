(async function () {
  var members = await JH.authenticate();
  if (!members) return;

  var approvedMembers = members.filter(function (m) {
    var s = (m.status || '').toLowerCase();
    return s === 'approved' || s === 'on-boarding' || s === 'attending';
  });

  // state.members: full member objects with nested .logistics from API
  var state = { members: [], myEmail: null, editingEmail: null };

  function activeEmail() { return state.editingEmail || state.myEmail; }

  function findMember(email) {
    return state.members.find(function (m) { return (m.email || '') === email; }) || null;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  function campBadge(type) {
    if (!type) return '<span class="not-filled">—</span>';
    var cls = 'camp-badge camp-' + type.toLowerCase().replace(/\s+/g, '-');
    return '<span class="' + cls + '">' + JH.esc(type) + '</span>';
  }

  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var DAYS_ABBR = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  function ordinal(n) {
    var s = ['th','st','nd','rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }
  function formatNoOrgDate(dateStr) {
    var parts = (dateStr || '').split('-');
    if (parts.length !== 3) return dateStr;
    var d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    if (isNaN(d.getTime())) return dateStr;
    return ordinal(d.getDate()) + ' ' + MONTHS[d.getMonth()] + ', ' + DAYS_ABBR[d.getDay()];
  }

  // ── Name / identity ───────────────────────────────────────────────────────

  state.myEmail = JH.currentUser.email || null;

  var nameModal = document.getElementById('name-modal');
  var nameSelect = document.getElementById('name-select');
  var nameConfirmBtn = document.getElementById('name-confirm-btn');

  function renderNameDisplay() {
    var me = findMember(state.myEmail);
    var displayName = me ? (me.playa_name || me.name || state.myEmail) : state.myEmail;
    var wrap = document.getElementById('name-display-wrap');
    wrap.innerHTML = '<div id="name-display" style="margin-bottom:16px"><span style="font-size:0.8rem;color:var(--text-muted)">Signed in as <strong style="color:var(--accent)">' + JH.esc(displayName) + '</strong></span></div>';
  }

  function populateNameSelect() {
    nameSelect.innerHTML = '<option value="">Select your name...</option>';
    approvedMembers.forEach(function (m) {
      var label = (m.playa_name || m.name || m.email || '');
      if (!label) return;
      var opt = document.createElement('option');
      opt.value = m.email;
      opt.textContent = label;
      nameSelect.appendChild(opt);
    });
  }

  // If authenticated user is in approved members list, proceed directly
  var meInList = approvedMembers.find(function (m) { return (m.email || '') === state.myEmail; });
  if (meInList) {
    nameModal.classList.remove('active');
    renderNameDisplay();
  } else {
    populateNameSelect();
    nameModal.classList.add('active');
  }

  nameConfirmBtn.addEventListener('click', function () {
    var val = nameSelect.value;
    if (!val) return;
    state.myEmail = val;
    nameModal.classList.remove('active');
    renderNameDisplay();
    render();
  });

  // ── Data fetching ─────────────────────────────────────────────────────────

  async function fetchData() {
    var res = await JH.apiFetch('/api/logistics', {});
    if (!res.ok) { console.error('logistics fetch failed'); return; }
    var data = await res.json();
    state.members = data.members || [];
  }

  // ── My Info panel ─────────────────────────────────────────────────────────

  function renderMyInfo() {
    var wrap = document.getElementById('my-info-content');
    var email = activeEmail();
    if (!email) {
      wrap.innerHTML = '<div class="empty-state">Select your name to fill in your info.</div>';
      return;
    }

    var member = findMember(email);
    var log = (member && member.logistics) ? member.logistics : {};
    var displayName = member ? (member.playa_name || member.name || email) : email;
    var hasData = log.arrival_date || log.departure_date;

    var html = '';
    if (state.editingEmail) {
      html += '<div class="editing-banner"><span>Editing <strong>' + JH.esc(displayName) + '</strong></span><a id="back-to-me">← Back to my info</a></div>';
    }
    if (!hasData) {
      html += '<div style="background:rgba(232,168,76,0.1);border:1px solid var(--accent);border-radius:8px;padding:12px 16px;margin-bottom:16px;font-size:0.85rem;color:var(--text)">';
      html += '<strong style="color:var(--accent)">Hey ' + JH.esc(displayName) + '!</strong> We don\'t have arrival info yet. Please fill in the form below so we can plan meals and pickups.';
      html += '</div>';
    }
    html += '<form id="logistics-form">';
    html += '<div class="form-row"><label>Arrival Date</label><input type="text" id="f-arrival" placeholder="dd/mm/yyyy" value="' + JH.esc(log.arrival_date || '') + '"></div>';
    html += '<div class="form-row"><label>Arriving at (time)</label><input type="text" id="f-arrival-time" placeholder="HH:MM" value="' + JH.esc(log.arrival_time || '') + '"><div class="form-hint">So we know how many mouths to feed!</div></div>';
    html += '<div class="form-row"><label>How are you getting there?</label><select id="f-transport">';
    ['', 'vehicle', 'bus', 'train', 'ride-share', 'other'].forEach(function (opt) {
      var selected = (log.transport || '') === opt ? ' selected' : '';
      var label = opt ? opt.charAt(0).toUpperCase() + opt.slice(1) : 'Select...';
      html += '<option value="' + JH.esc(opt) + '"' + selected + '>' + label + '</option>';
    });
    html += '</select></div>';
    var showPickup = log.transport === 'train';
    html += '<div class="form-row pickup-row' + (showPickup ? ' visible' : '') + '" id="pickup-row"><label>Would you like to be picked up?</label><select id="f-pickup">';
    ['', 'yes', 'no'].forEach(function (opt) {
      var selected = (log.needs_pickup || '') === opt ? ' selected' : '';
      var label = opt === 'yes' ? 'Yes please!' : opt === 'no' ? 'No, I\'ll manage' : 'Select...';
      html += '<option value="' + JH.esc(opt) + '"' + selected + '>' + label + '</option>';
    });
    html += '</select></div>';
    html += '<div class="form-row"><label>Departure Date</label><input type="text" id="f-departure" placeholder="dd/mm/yyyy" value="' + JH.esc(log.departure_date || '') + '"></div>';
    html += '<div class="form-row"><label>Camping Type</label><select id="f-camping">';
    ['', 'tent', 'caravan', 'out-of-camp'].forEach(function (opt) {
      var selected = (log.camping_type || '') === opt ? ' selected' : '';
      var label = opt === 'caravan' ? 'Caravan' : (opt ? opt.charAt(0).toUpperCase() + opt.slice(1) : 'Select...');
      html += '<option value="' + JH.esc(opt) + '"' + selected + '>' + label + '</option>';
    });
    html += '</select></div>';
    var showSize = log.camping_type === 'tent' || log.camping_type === 'caravan';
    html += '<div class="form-row tent-size-row' + (showSize ? ' visible' : '') + '" id="tent-size-row"><label>Size</label><input type="text" id="f-tent-size" placeholder="e.g. 2-person, 4x4m" value="' + JH.esc(log.tent_size || '') + '"></div>';
    html += '<div class="form-row"><label>NoOrg duty days</label>';
    html += '<input type="text" id="f-noorg" placeholder="Pick one or more days" value="' + JH.esc(log.no_org_dates || '') + '">';
    html += '<div class="form-hint">Days you\'re on general event crew — barrio setup tasks won\'t be assigned to you on these days.</div></div>';
    html += '<div class="form-row"><label>Notes</label><textarea id="f-notes" placeholder="Anything else the team should know...">' + JH.esc(log.notes || '') + '</textarea></div>';
    html += '<div style="display:flex;align-items:center">';
    html += '<button type="submit" class="btn-primary" id="save-btn">Save</button>';
    html += '<span class="save-feedback" id="save-feedback">Saved!</span>';
    html += '</div>';
    html += '</form>';

    wrap.innerHTML = html;

    var backLink = document.getElementById('back-to-me');
    if (backLink) {
      backLink.addEventListener('click', function (e) {
        e.preventDefault();
        state.editingEmail = null;
        renderMyInfo();
      });
    }

    JH.initDate(document.getElementById('f-arrival'));
    JH.initDate(document.getElementById('f-departure'));
    JH.initTime(document.getElementById('f-arrival-time'));
    var noorgEl = document.getElementById('f-noorg');
    if (noorgEl) JH.initDate(noorgEl, { mode: 'multiple', conjunction: ',' });

    document.getElementById('f-camping').addEventListener('change', function () {
      var sizeRow = document.getElementById('tent-size-row');
      sizeRow.classList.toggle('visible', this.value === 'tent' || this.value === 'caravan');
    });

    document.getElementById('f-transport').addEventListener('change', function () {
      document.getElementById('pickup-row').classList.toggle('visible', this.value === 'train');
    });

    document.getElementById('logistics-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = document.getElementById('save-btn');
      btn.textContent = 'Saving...';
      btn.disabled = true;

      var pickupEl = document.getElementById('f-pickup');
      var tentEl = document.getElementById('f-tent-size');
      var noorgEl2 = document.getElementById('f-noorg');

      var res = await JH.apiFetch('/api/logistics', {
        action: 'upsert',
        email: email,
        logistics_data: {
          arrival_date: document.getElementById('f-arrival').value,
          arrival_time: document.getElementById('f-arrival-time').value,
          transport: document.getElementById('f-transport').value,
          needs_pickup: pickupEl ? pickupEl.value : '',
          departure_date: document.getElementById('f-departure').value,
          camping_type: document.getElementById('f-camping').value,
          tent_size: tentEl ? tentEl.value : '',
          notes: document.getElementById('f-notes').value,
          no_org_dates: noorgEl2 ? noorgEl2.value : '',
        },
      });

      btn.textContent = 'Save';
      btn.disabled = false;

      if (!res.ok) {
        alert('Save failed. Please try again.');
        return;
      }

      var feedback = document.getElementById('save-feedback');
      feedback.classList.add('visible');
      setTimeout(function () { feedback.classList.remove('visible'); }, 2000);

      await fetchData();
      if (state.editingEmail) state.editingEmail = null;
      renderAllMembers();
      renderMyInfo();
    });
  }

  // ── All Members table ─────────────────────────────────────────────────────

  function renderAllMembers() {
    var wrap = document.getElementById('all-members-content');

    if (!approvedMembers.length) {
      wrap.innerHTML = '<div class="empty-state">No approved members found.</div>';
      return;
    }

    // Build a map of logistics by email from the API-enriched members list
    var logByEmail = {};
    state.members.forEach(function (m) {
      logByEmail[m.email] = m.logistics || {};
    });

    var sorted = approvedMembers.slice().sort(function (a, b) {
      var logA = logByEmail[a.email] || {};
      var logB = logByEmail[b.email] || {};
      var dateA = logA.arrival_date || '';
      var dateB = logB.arrival_date || '';
      if (dateA && dateB) return dateA < dateB ? -1 : dateA > dateB ? 1 : 0;
      if (dateA) return -1;
      if (dateB) return 1;
      var nameA = a.playa_name || a.name || '';
      var nameB = b.playa_name || b.name || '';
      return nameA < nameB ? -1 : nameA > nameB ? 1 : 0;
    });

    var html = '<div style="overflow-x:auto"><table class="logistics-table"><thead><tr>';
    html += '<th>Name</th><th>Arrives</th><th>Time</th><th>Transport</th><th>Pickup</th><th>Departs</th><th>Camping</th><th>Size</th><th>NoOrg</th><th>Notes</th>';
    html += '</tr></thead><tbody>';

    sorted.forEach(function (m) {
      var name = m.playa_name || m.name || m.email || '';
      var log = logByEmail[m.email] || {};
      var hasLog = log.arrival_date || log.departure_date;
      var isMe = state.myEmail && m.email === state.myEmail;
      var rowClass = isMe ? ' class="my-row"' : '';

      html += '<tr' + rowClass + '>';
      var editBtn = '';
      if (JH.isAdmin()) {
        editBtn = '<button class="edit-pencil" data-email="' + JH.esc(m.email) + '" title="Edit logistics">✎</button>';
      }
      html += '<td>' + editBtn + '<strong>' + JH.esc(name) + (isMe ? ' <span style="color:var(--accent);font-size:0.75rem">(you)</span>' : '') + '</strong></td>';

      if (hasLog) {
        html += '<td>' + (log.arrival_date ? JH.formatDate(log.arrival_date) : '<span class="not-filled">—</span>') + '</td>';
        html += '<td>' + (log.arrival_time ? JH.esc(log.arrival_time) : '<span class="not-filled">—</span>') + '</td>';
        html += '<td>' + (log.transport ? JH.esc(log.transport) : '<span class="not-filled">—</span>') + '</td>';
        html += '<td>' + (log.needs_pickup ? JH.esc(log.needs_pickup) : '<span class="not-filled">—</span>') + '</td>';
        html += '<td>' + (log.departure_date ? JH.formatDate(log.departure_date) : '<span class="not-filled">—</span>') + '</td>';
        html += '<td>' + campBadge(log.camping_type) + '</td>';
        html += '<td>' + (log.tent_size ? JH.esc(log.tent_size) : '<span class="not-filled">—</span>') + '</td>';
        var noorgList = (log.no_org_dates || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        if (noorgList.length) {
          html += '<td>' + noorgList.map(function (d) { return JH.esc(formatNoOrgDate(d)); }).join('<br>') + '</td>';
        } else {
          html += '<td><span class="not-filled">—</span></td>';
        }
        html += '<td>' + (log.notes ? JH.esc(log.notes) : '<span class="not-filled">—</span>') + '</td>';
      } else {
        html += '<td colspan="9"><span class="not-filled">Not filled in yet</span></td>';
      }

      html += '</tr>';
    });

    html += '</tbody></table></div>';
    wrap.innerHTML = html;

    if (JH.isAdmin()) {
      wrap.querySelectorAll('.edit-pencil').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var targetEmail = btn.getAttribute('data-email');
          if (!targetEmail) return;
          state.editingEmail = targetEmail;
          renderMyInfo();
          document.getElementById('my-info-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
    }
  }

  // ── Render coordinator ────────────────────────────────────────────────────

  async function render() {
    await fetchData();
    renderMyInfo();
    renderAllMembers();
  }

  // ── Init ──────────────────────────────────────────────────────────────────

  if (meInList) render();

})();
