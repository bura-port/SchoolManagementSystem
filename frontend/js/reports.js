const semSelect = document.getElementById('semester');
const tabsBox = document.getElementById('classTabs');
const rowsBody = document.getElementById('rows');
const printArea = document.getElementById('printArea');
const errBox = document.getElementById('error');
let classes = [];
let selectedClass = null;
let data = null;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const show = (v) => (v === null || v === undefined ? '—' : v);

function field(label, value) {
  const box = el('div');
  box.append(el('span', label), el('strong', value));
  return box;
}

// One printable report card
function buildCard(row) {
  const card = el('section', undefined, 'report-card');

  const head = el('div', undefined, 'report-head');
  head.append(
    el('h2', 'Buraticho School'),
    el('p', 'STUDENT REPORT CARD'),
    el('p', data.semester.year + ' · ' + data.semester.name)
  );
  card.append(head);

  const info = el('div', undefined, 'report-info');
  info.append(field('Student name', row.full_name), field('Student ID', row.login_id), field('Class', data.class.name));
  card.append(info);

  const table = el('table');
  const hr = el('tr');
  ['Subject', 'Assignment', 'Mid-exam', 'Final exam', 'Total', 'Grade'].forEach(t => hr.append(el('th', t)));
  table.append(hr);
  data.subjects.forEach(s => {
    const p = row.parts[s.id];
    const tr = el('tr');
    tr.append(el('td', s.name), el('td', show(p.assignment)), el('td', show(p.mid)), el('td', show(p.final)),
      el('td', p.complete ? p.total : '—'), el('td', p.grade || '—'));
    table.append(tr);
  });
  card.append(table);

  const summary = el('div', undefined, 'report-summary');
  summary.append(
    el('span', 'Average: ' + show(row.average) + (row.grade ? ' (Grade ' + row.grade + ')' : '')),
    el('span', 'Rank in class: ' + (row.rank ? row.rank + ' of ' + data.rankedCount : 'not ranked yet'))
  );
  card.append(summary);

  card.append(el('p', 'Only marks approved by the school office are shown. A dash (—) means the mark is not approved yet.', 'report-note'));

  const sign = el('div', undefined, 'sign-row');
  sign.append(el('span', 'Homeroom teacher'), el('span', 'Director'), el('span', 'Parent / guardian'));
  card.append(sign);
  return card;
}

function showCards(list) {
  printArea.replaceChildren(...list.map(buildCard));
  printArea.scrollIntoView({ behavior: 'smooth' });
  setTimeout(() => window.print(), 250);
}

function render() {
  rowsBody.replaceChildren();
  printArea.replaceChildren();
  document.getElementById('title').textContent = data.class.name + ' · ' + data.semester.year + ' · ' + data.semester.name;
  document.getElementById('empty').textContent = data.rows.length ? '' : 'No students are registered in this class for that academic year.';

  data.rows.forEach(r => {
    const tr = el('tr');
    tr.append(
      el('td', r.full_name),
      el('td', r.login_id),
      el('td', r.completeCount + ' of ' + data.subjects.length),
      el('td', show(r.average)),
      el('td', show(r.grade)),
      el('td', r.rank ? r.rank + ' of ' + data.rankedCount : '—')
    );
    const td = el('td');
       const btn = el('button', 'Report card', 'rs-print');
    btn.addEventListener('click', () => showCards([r]));
    td.append(btn);
    tr.append(td);
    rowsBody.append(tr);
  });
}

async function load() {
  errBox.textContent = '';
  if (!semSelect.value || !selectedClass) return;
  try {
    data = await api('/api/management/overview?classId=' + selectedClass + '&semesterId=' + semSelect.value);
    render();
  } catch (err) { errBox.textContent = err.message; }
}

function renderTabs() {
  tabsBox.replaceChildren();
  classes.forEach(c => {
    const b = el('button', c.name, 'class-tab' + (c.id === selectedClass ? ' on' : ''));
    b.type = 'button';
    b.addEventListener('click', () => { selectedClass = c.id; renderTabs(); load(); });
    tabsBox.append(b);
  });
}

document.getElementById('allBtn').addEventListener('click', () => {
  if (!data || !data.rows.length) {
    errBox.textContent = 'There are no students to print.';
    return;
  }
  showCards(data.rows);
});

document.getElementById('csvBtn').addEventListener('click', () => {
  if (!semSelect.value || !selectedClass) return;
  location.href = '/api/management/overview.csv?classId=' + selectedClass + '&semesterId=' + semSelect.value;
});

async function start() {
  const [classList, terms] = await Promise.all([
    api('/api/management/classes'),
    api('/api/management/terms')
  ]);
  classes = sortClasses(classList);
  selectedClass = classes.length ? classes[0].id : null;

  terms.semesters.forEach(s => {
    const o = el('option', s.year_name + ' · ' + s.name + (s.is_current ? ' (current)' : ''));
    o.value = s.id;
    if (s.is_current) o.selected = true;
    semSelect.append(o);
  });
  if (!semSelect.value && semSelect.options.length) semSelect.options[0].selected = true;

  semSelect.addEventListener('change', load);
  renderTabs();
  load();
}
start();
