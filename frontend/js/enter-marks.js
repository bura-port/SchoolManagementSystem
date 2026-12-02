const params = new URLSearchParams(location.search);
const assignmentId = Number(params.get('a'));
const COMPONENTS = [['assignment', 'Assignment'], ['mid', 'Mid-exam'], ['final', 'Final exam']];
const LABEL = Object.fromEntries(COMPONENTS);
let component = COMPONENTS.some(c => c[0] === params.get('c')) ? params.get('c') : 'assignment';

const message = document.getElementById('message');
const error = document.getElementById('error');
const saveBtn = document.getElementById('saveBtn');
const submitBtn = document.getElementById('submitBtn');
const banner = document.getElementById('banner');
const state = document.getElementById('saveState');
const tabsBox = document.getElementById('componentTabs');

let dirty = false;
let busy = false;
let editableCount = 0;

function setDirty(value) {
  dirty = value;
  state.textContent = value ? '● Unsaved changes' : '';
  state.className = 'save-state' + (value ? ' dirty' : '');
}

function refreshButtons() {
  saveBtn.disabled = submitBtn.disabled = busy || editableCount === 0;
}

function round(n) { return Math.round(n * 100) / 100; }

function buildTabs() {
  tabsBox.replaceChildren();
  COMPONENTS.forEach(([key, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'class-tab' + (key === component ? ' on' : '');
    b.textContent = label;
    b.addEventListener('click', () => {
      if (key === component) return;
      if (dirty && !confirm('You have unsaved marks. Leave them and switch?')) return;
      component = key;
      history.replaceState(null, '', '?a=' + assignmentId + '&c=' + component);
      message.textContent = '';
      error.textContent = '';
      buildTabs();
      load();
    });
    tabsBox.append(b);
  });
}

function entries() {
  return [...document.querySelectorAll('input[data-id]')]
    .filter(i => !i.disabled)
    .map(i => ({ studentId: Number(i.dataset.id), score: i.value === '' ? null : Number(i.value) }));
}

// Live total for one row
function refreshRow(input) {
  const others = Number(input.dataset.others);
  const value = input.value === '' ? 0 : Number(input.value);
  const total = round(others + (Number.isFinite(value) ? value : 0));
  const cell = input.closest('tr').querySelector('.total');
  cell.textContent = total + ' / 100';
  cell.classList.toggle('over', total > 100);
}

// Marks every wrong box red
function validate() {
  let bad = 0;
  let filled = 0;
  document.querySelectorAll('input[data-id]').forEach(i => {
    i.classList.remove('invalid');
    if (i.disabled || i.value === '') return;
    filled++;
    const n = Number(i.value);
    const others = Number(i.dataset.others);
    if (!Number.isFinite(n) || n < 0 || n > 100 || n + others > 100) {
      i.classList.add('invalid');
      bad++;
    }
  });
  return { bad, filled };
}

const LIMIT_TEXT = 'Check the red boxes: each mark must be 0 to 100, and the three parts of a student cannot add up to more than 100.';

function showBanner(students) {
  const statuses = students.map(r => r.status);
  banner.hidden = true;
  banner.className = 'banner';
  let text = '', kind = '';
  if (statuses.includes('returned')) {
    text = '↩ Management returned these ' + LABEL[component] + ' marks. Read the notes, correct them and submit again.';
    kind = 'returned';
  } else if (statuses.includes('submitted')) {
    text = '⏳ ' + LABEL[component] + ' marks submitted. Waiting for management approval.';
    kind = 'submitted';
  } else if (statuses.length && statuses.every(s => s === 'approved')) {
    text = '✅ Your ' + LABEL[component] + ' marks have been approved by management.';
    kind = 'approved';
  }
  if (text) {
    banner.textContent = text;
    banner.classList.add(kind);
    banner.hidden = false;
  }
}

async function load() {
  document.getElementById('markHead').textContent = LABEL[component] + ' mark';
  submitBtn.textContent = '📤 Submit ' + LABEL[component] + ' for approval';
  try {
    const data = await api('/api/teacher/sheet/' + assignmentId + '?component=' + component);
    document.getElementById('title').textContent = data.class_name + ' · ' + data.subject_name;
    document.getElementById('sem').textContent = 'Semester: ' + data.semester;
    showBanner(data.students);

    const body = document.getElementById('rows');
    body.replaceChildren();
    editableCount = 0;
    data.students.forEach(r => {
      const tr = document.createElement('tr');
      const name = document.createElement('td');
      name.textContent = r.full_name;
      const id = document.createElement('td');
      id.textContent = r.login_id;

      const markTd = document.createElement('td');
      const input = document.createElement('input');
      input.type = 'number';
      input.min = 0;
      input.max = 100;
      input.step = 'any';
      input.value = r.score === null ? '' : r.score;
      input.dataset.id = r.student_id;
      input.dataset.others = r.others_total;
      input.disabled = r.status === 'submitted' || r.status === 'approved';
      if (!input.disabled) editableCount++;
      markTd.append(input);

      const show = (v) => (v === null ? '—' : v);
      const othersTd = document.createElement('td');
      othersTd.textContent = 'A ' + show(r.assignment) + ' · M ' + show(r.mid) + ' · F ' + show(r.final);

      const totalTd = document.createElement('td');
      totalTd.className = 'total';

      const statusTd = document.createElement('td');
      const chip = document.createElement('span');
      chip.className = 'status ' + (r.status || '');
      chip.textContent = r.status || 'not entered';
      statusTd.append(chip);

      const note = document.createElement('td');
      note.textContent = r.status === 'returned' && r.return_note ? r.return_note : '';

      tr.append(name, id, markTd, othersTd, totalTd, statusTd, note);
      body.append(tr);
      refreshRow(input);
    });
    setDirty(false);
  } catch (err) {
    error.textContent = err.message;
    editableCount = 0;
  }
  refreshButtons();
}

async function saveRequest() {
  return api('/api/teacher/sheet/' + assignmentId + '/save', {
    method: 'POST',
    body: { component, entries: entries() }
  });
}

async function saveDraft() {
  if (busy || editableCount === 0) return;
  message.textContent = '';
  error.textContent = '';

  const { bad, filled } = validate();
  if (bad) { error.textContent = LIMIT_TEXT; return; }
  if (!filled) { error.textContent = 'Enter at least one mark first.'; return; }

  busy = true;
  refreshButtons();
  try {
    const result = await saveRequest();
    await load();
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    message.textContent = result.saved
      ? 'Draft saved: ' + result.saved + ' mark(s).'
      : 'No changes to save. Your draft is up to date.';
    state.textContent = '✓ Draft saved at ' + time;
    state.className = 'save-state saved';
  } catch (err) {
    error.textContent = err.message;
  }
  busy = false;
  refreshButtons();
}

async function submitMarks() {
  if (busy || editableCount === 0) return;
  message.textContent = '';
  error.textContent = '';

  const { bad } = validate();
  if (bad) { error.textContent = LIMIT_TEXT; return; }
  if (!confirm('Submit these ' + LABEL[component] + ' marks for approval? You will not be able to edit them afterwards.')) return;

  busy = true;
  refreshButtons();
  try {
    await saveRequest();
    await api('/api/teacher/sheet/' + assignmentId + '/submit', {
      method: 'POST',
      body: { component }
    });
    await load();
    message.textContent = LABEL[component] + ' marks submitted for approval.';
  } catch (err) {
    error.textContent = err.message;
    await load();
  }
  busy = false;
  refreshButtons();
}

saveBtn.addEventListener('click', saveDraft);
submitBtn.addEventListener('click', submitMarks);

document.getElementById('rows').addEventListener('input', (e) => {
  e.target.classList.remove('invalid');
  refreshRow(e.target);
  setDirty(true);
});

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveDraft();
  }
});

window.addEventListener('beforeunload', (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});

buildTabs();
load();