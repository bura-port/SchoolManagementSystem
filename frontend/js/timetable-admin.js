const tabsBox = document.getElementById('classTabs');
const gridBox = document.getElementById('grid');
const message = document.getElementById('message');
const error = document.getElementById('error');
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
let classes = [];
let selected = null;
let current = null;
let dirty = false;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function teacherText(subjectId) {
  if (!subjectId) return '';
  return current.teachers[subjectId] || 'No teacher assigned';
}

function paint(cell, subjectId) {
  const i = current.subjects.findIndex(s => s.id === Number(subjectId));
  cell.style.background = i < 0 ? '' : 'hsl(' + ((i * 137) % 360) + ' 75% 92%)';
}

function render() {
  gridBox.replaceChildren();
  document.getElementById('title').textContent = current.class.name + ' · weekly timetable';
  const slotMap = new Map(current.slots.map(s => [s.day + '|' + s.period, s.subject_id]));

  const wrap = el('div', undefined, 'tt-wrap');
  const table = el('table', undefined, 'tt-grid');
  const head = el('tr');
  head.append(el('th', 'Period / time'));
  DAYS.forEach(d => head.append(el('th', d)));
  table.append(head);

  current.periods.forEach(p => {
    const tr = el('tr');
    const first = el('td', undefined, 'tt-period');
    first.append(el('div', 'Period ' + p.period));
    const label = document.createElement('input');
    label.type = 'text';
    label.className = 'tt-label';
    label.maxLength = 30;
    label.placeholder = '08:00–08:40';
    label.value = p.label;
    label.dataset.period = p.period;
    label.addEventListener('input', () => { dirty = true; });
    first.append(label);
    tr.append(first);

    DAYS.forEach((_, i) => {
      const day = i + 1;
      const td = el('td');
      const select = document.createElement('select');
      select.dataset.day = day;
      select.dataset.period = p.period;
      select.append(new Option('—', ''));
      current.subjects.forEach(s => select.append(new Option(s.name, s.id)));
      const value = slotMap.get(day + '|' + p.period);
      if (value) select.value = String(value);

          const caption = el('div', teacherText(value), 'tt-teacher');
      select.addEventListener('change', () => {
        dirty = true;
        caption.textContent = teacherText(Number(select.value));
        paint(td, select.value);
      });
      paint(td, value);
      td.append(select, caption);
      tr.append(td);
    });
    table.append(tr);
  });
  wrap.append(table);
  gridBox.append(wrap);
  dirty = false;
}

async function load() {
  message.textContent = '';
  error.textContent = '';
  if (!selected) return;
  try {
    current = await api('/api/management/timetable?classId=' + selected);
    render();
  } catch (err) { error.textContent = err.message; }
}

function renderTabs() {
  tabsBox.replaceChildren();
  classes.forEach(c => {
    const b = el('button', c.name, 'class-tab' + (c.id === selected ? ' on' : ''));
    b.type = 'button';
    b.addEventListener('click', () => {
      if (c.id === selected) return;
      if (dirty && !confirm('You have unsaved changes. Leave them?')) return;
      selected = c.id;
      renderTabs();
      load();
    });
    tabsBox.append(b);
  });
}

document.getElementById('saveBtn').addEventListener('click', async () => {
  message.textContent = '';
  error.textContent = '';
  const slots = [...gridBox.querySelectorAll('select')]
    .filter(s => s.value)
    .map(s => ({ day: Number(s.dataset.day), period: Number(s.dataset.period), subjectId: Number(s.value) }));
  const periods = [...gridBox.querySelectorAll('input.tt-label')]
    .map(i => ({ period: Number(i.dataset.period), label: i.value }));
  try {
    await api('/api/management/timetable', { method: 'POST', body: { classId: selected, slots, periods } });
    message.textContent = 'Timetable saved.';
    await load();
    message.textContent = 'Timetable saved.';
  } catch (err) { error.textContent = err.message; }
});

document.getElementById('clearBtn').addEventListener('click', () => {
  if (!confirm('Remove every lesson from this class timetable? (Save to confirm.)')) return;
  gridBox.querySelectorAll('select').forEach(s => { s.value = ''; });
  gridBox.querySelectorAll('.tt-teacher').forEach(c => { c.textContent = ''; });
    gridBox.querySelectorAll('td').forEach(td => { td.style.background = ''; });
  dirty = true;
});

async function start() {
  classes = sortClasses(await api('/api/management/classes'));
  selected = classes.length ? classes[0].id : null;
  if (!classes.length) error.textContent = 'Add a class first (Classes and subjects page).';
  renderTabs();
  load();
}
start();
