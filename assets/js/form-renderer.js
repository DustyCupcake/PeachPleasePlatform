// Peach Please — Form Renderer
// Renders a form config (from /api/forms) into a container element.
// Works with the field schema defined in schema.sql.

(function(global) {
  'use strict';

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Render a single field into an HTML string
  function renderField(field, prefill, readonly) {
    var id = 'field-' + field.id;
    var val = (prefill && prefill[field.id] !== undefined) ? prefill[field.id] : '';
    var isReadonly = readonly && readonly.indexOf(field.id) !== -1;
    var required = field.required ? ' *' : '';
    var requiredAttr = field.required ? ' required' : '';
    var readonlyAttr = isReadonly ? ' readonly' : '';

    var html = '<div class="form-group" data-field-id="' + field.id + '">';

    // Label
    html += '<label for="' + id + '">' + esc(field.label) + (required ? '<span class="optional">' + required + '</span>' : '') + '</label>';

    // Optional description
    if (field.description) {
      html += '<p class="field-desc">' + esc(field.description) + '</p>';
    }

    if (field.type === 'textarea') {
      html += '<textarea id="' + id + '" name="' + field.id + '"' + requiredAttr + readonlyAttr + '>' + esc(val) + '</textarea>';
    } else if (field.type === 'radio') {
      html += '<div class="radio-group">';
      (field.options || []).forEach(function(opt) {
        var checked = val === opt ? ' checked' : '';
        html += '<label><input type="radio" name="' + field.id + '" value="' + esc(opt) + '"' + checked + requiredAttr + '> ' + esc(opt) + '</label>';
      });
      if (field.allowOther) {
        var otherChecked = val && !(field.options || []).includes(val) ? ' checked' : '';
        var otherVal = val && !(field.options || []).includes(val) ? val : '';
        html += '<label><input type="radio" name="' + field.id + '" value="__other__"' + otherChecked + '> Other</label>';
        html += '<input type="text" class="radio-other-input" id="' + id + '-other" name="' + field.id + '__other" placeholder="Please specify" value="' + esc(otherVal) + '" style="' + (otherChecked ? '' : 'display:none') + '">';
      }
      html += '</div>';
    } else if (field.type === 'checkboxes') {
      var selectedVals = val ? val.split(',').map(function(v) { return v.trim(); }) : [];
      var inline = (field.options || []).length <= 4 && !field.options.some(function(o) { return o.length > 30; });
      html += '<div class="checkbox-group' + (inline ? ' checkbox-group--inline' : '') + '">';
      (field.options || []).forEach(function(opt) {
        var checked = selectedVals.indexOf(opt) !== -1 ? ' checked' : '';
        html += '<label><input type="checkbox" name="' + field.id + '" value="' + esc(opt) + '"' + checked + '> ' + esc(opt) + '</label>';
      });
      if (field.allowOther) {
        var otherSelected = selectedVals.some(function(v) { return !(field.options || []).includes(v); });
        var otherCheckboxVal = selectedVals.find(function(v) { return !(field.options || []).includes(v) && v; }) || '';
        html += '<label><input type="checkbox" name="' + field.id + '__other_cb" value="__other__"' + (otherSelected ? ' checked' : '') + '> Other</label>';
        html += '<input type="text" class="checkbox-other-input" id="' + id + '-other" name="' + field.id + '__other" placeholder="Please specify" value="' + esc(otherCheckboxVal) + '" style="' + (otherSelected ? '' : 'display:none') + '">';
      }
      html += '</div>';
    } else if (field.type === 'select') {
      html += '<select id="' + id + '" name="' + field.id + '"' + requiredAttr + '>';
      html += '<option value="">Select...</option>';
      (field.options || []).forEach(function(opt) {
        var selected = val === opt ? ' selected' : '';
        html += '<option value="' + esc(opt) + '"' + selected + '>' + esc(opt) + '</option>';
      });
      html += '</select>';
    } else {
      // text, email, tel, number
      var placeholder = field.placeholder ? ' placeholder="' + esc(field.placeholder) + '"' : '';
      html += '<input type="' + esc(field.type || 'text') + '" id="' + id + '" name="' + field.id + '" value="' + esc(val) + '"' + requiredAttr + readonlyAttr + placeholder + '>';
    }

    html += '</div>';
    return html;
  }

  // Render a section's fields
  function renderSection(section, prefill, readonly) {
    var privateClass = section.private ? ' form-section--private' : '';
    var html = '<div class="form-section' + privateClass + '" data-section-id="' + esc(section.id) + '">';
    if (section.title) {
      html += '<h3>' + esc(section.title) + '</h3>';
    }
    if (section.description) {
      html += '<p class="section-desc">' + esc(section.description) + '</p>';
    }
    if (section.private) {
      html += '<p class="privacy-notice">This information is kept strictly private and used only in an emergency. It will not be shared with other members. Only the core team lead and on-site first aiders will have access.</p>';
    }
    (section.fields || []).forEach(function(field) {
      html += renderField(field, prefill, readonly);
    });
    html += '</div>';
    return html;
  }

  // Group a flat fields array into sections
  function groupIntoSections(fields) {
    // Fields with private:true → private section
    // Fields without a sectionTitle → grouped by proximity
    // For now: simple approach — one section per declared section title group
    var sections = [];
    var currentSection = null;

    fields.forEach(function(field) {
      if (field.sectionBreak) {
        currentSection = {
          id: field.sectionBreak,
          title: field.sectionTitle || '',
          description: field.sectionDescription || '',
          private: !!field.private,
          fields: [],
        };
        sections.push(currentSection);
      } else {
        if (!currentSection) {
          currentSection = { id: 'main', title: '', description: '', private: false, fields: [] };
          sections.push(currentSection);
        }
        currentSection.fields.push(field);
      }
    });
    return sections;
  }

  // Main render function
  // config: form object from API (fields array is flat, grouped by sectionBreak markers)
  // container: DOM element to render into
  // options: { prefill, readonly, sections }
  //   prefill: { fieldId: value } — pre-populate fields
  //   readonly: [fieldId] — make these fields readonly
  //   sections: pre-grouped sections array (skips auto-grouping)
  function render(config, container, options) {
    options = options || {};
    var prefill = options.prefill || {};
    var readonly = options.readonly || [];
    var sections = options.sections || groupIntoSections(config.fields || []);

    var html = '';
    sections.forEach(function(section) {
      html += renderSection(section, prefill, readonly);
    });
    container.innerHTML = html;

    // Wire up interactivity
    wireInteractivity(container);
  }

  function wireInteractivity(container) {
    // Radio "Other" toggle
    container.querySelectorAll('.radio-group input[type="radio"]').forEach(function(radio) {
      radio.addEventListener('change', function() {
        var group = radio.closest('.radio-group');
        if (!group) return;
        var otherInput = group.querySelector('.radio-other-input');
        if (!otherInput) return;
        otherInput.style.display = radio.value === '__other__' ? '' : 'none';
        if (radio.value !== '__other__') otherInput.value = '';
      });
    });

    // Checkbox "Other" toggle
    container.querySelectorAll('input[type="checkbox"][value="__other__"]').forEach(function(cb) {
      cb.addEventListener('change', function() {
        var group = cb.closest('.checkbox-group');
        if (!group) return;
        var otherInput = group.querySelector('.checkbox-other-input');
        if (!otherInput) return;
        otherInput.style.display = cb.checked ? '' : 'none';
        if (!cb.checked) otherInput.value = '';
      });
    });
  }

  // Collect form values from a rendered container
  // Returns { columns: { name, email, telegram }, sections: { application_data: {...}, ... } }
  // field definitions needed to know which key → which section
  function collect(container, fieldDefs) {
    var result = { columns: {}, sections: {} };

    function getSection(field) {
      if (field.column) return null; // goes to columns
      return field.section || 'application_data';
    }

    function setVal(field, value) {
      if (field.column) {
        result.columns[field.column] = value;
      } else {
        var sec = field.section || 'application_data';
        if (!result.sections[sec]) result.sections[sec] = {};
        result.sections[sec][field.id] = value;
      }
    }

    // Build a map of id → field def
    var fieldMap = {};
    (fieldDefs || []).forEach(function(f) { fieldMap[f.id] = f; });

    // Walk form groups
    container.querySelectorAll('.form-group[data-field-id]').forEach(function(group) {
      var fieldId = group.dataset.fieldId;
      var field = fieldMap[fieldId];
      if (!field) return;

      if (field.type === 'radio') {
        var checked = group.querySelector('input[type="radio"]:checked');
        if (checked) {
          if (checked.value === '__other__') {
            var otherInput = group.querySelector('.radio-other-input');
            setVal(field, otherInput ? otherInput.value.trim() : '');
          } else {
            setVal(field, checked.value);
          }
        } else {
          setVal(field, '');
        }
      } else if (field.type === 'checkboxes') {
        var vals = [];
        group.querySelectorAll('input[type="checkbox"]:not([value="__other__"]):checked').forEach(function(cb) {
          vals.push(cb.value);
        });
        var otherCb = group.querySelector('input[value="__other__"]:checked');
        if (otherCb) {
          var otherInput = group.querySelector('.checkbox-other-input');
          if (otherInput && otherInput.value.trim()) vals.push(otherInput.value.trim());
        }
        setVal(field, vals.join(', '));
      } else if (field.type === 'textarea') {
        var ta = group.querySelector('textarea');
        setVal(field, ta ? ta.value.trim() : '');
      } else {
        var input = group.querySelector('input, select');
        setVal(field, input ? input.value.trim() : '');
      }
    });

    return result;
  }

  // Validate required fields; returns array of error messages
  function validate(container) {
    var errors = [];
    container.querySelectorAll('.form-group[data-field-id]').forEach(function(group) {
      var required = group.querySelector('[required]');
      if (!required) return;
      var fieldId = group.dataset.fieldId;
      var label = (group.querySelector('label') || {}).textContent || fieldId;
      label = label.replace(/\s*\*\s*$/, '').trim();

      if (required.tagName === 'INPUT' && (required.type === 'radio' || required.type === 'checkbox')) {
        var checked = group.querySelector('input:checked');
        if (!checked) errors.push(label + ' is required');
      } else if (!(required.value || '').trim()) {
        errors.push(label + ' is required');
      }
    });
    return errors;
  }

  global.FormRenderer = { render: render, collect: collect, validate: validate, groupIntoSections: groupIntoSections };

})(window);
