const form = document.getElementById('studentForm');
const message = document.getElementById('message');
const error = document.getElementById('error');
const searchBox = document.getElementById('search');
const viewSelect = document.getElementById('view');
const tabsBox = document.getElementById('classTabs');
const panel = document.getElementById('studentPanel');

let classes = [];
let terms = { years: [], semesters: [] };
let students = [];
let selectedClass = null;
let currentOption = null;

function viewYearId() { return Number(viewSelect.value) || null; }
function viewLabel() {
  const o = viewSelect.options[viewSelect.selectedIndex];
  return o ? o.textContent : '';
}

function fillClassSelect(select, selectedId) {
  select.replaceChildren();
  classes.forEach(c => {
    const option = document.createElement('option');
    option.value = c.id;
    option.textContent = c.name;
    if (c.id === selectedId) option.selected = true;
    select.append(option);
  });
}

async function run(task) {
  message.textContent = '';
  error.textContent = '';
  try { await task(); } catch (err) { error.textContent = err.message; }
}

function matches(s, q) {
  return s.full_name.toLowerCase().includes(q) || s.login_id.toLowerCase().includes(q);
}

// ---------- Academic year / semester selector ----------
function buildViewOptions() {
  viewSelect.replaceChildren();
  currentOption = null;
  if (!terms.years.length) {
    const o = document.createElement('option');
    o.value = '';
    o.textContent = 'No academic year yet: showing all students';
    viewSelect.append(o);
    return;
  }
  terms.years.forEach(y => {
    const yo = document.createElement('option');
    yo.value = y.id;
    yo.textContent = y.name + ' · all students';
    viewSelect.append(yo);
    if (y.is_current && !currentOption) currentOption = yo;

    terms.semesters.filter(s => s.academic_year_id === y.id).forEach(s => {
      const so = document.createElement('option');
      so.value = y.id;
      so.textContent = y.name + ' · ' + s.name + (s.is_current ? ' (current)' : '');
      viewSelect.append(so);
      if (s.is_current) currentOption = so;
    });
  });
  (currentOption || viewSelect.options[0]).selected = true;
}

// ---------- One student row ----------
function studentRow(s) {
  const tr = document.createElement('tr');

  [s.full_name, s.login_id].forEach(text => {
    const td = document.createElement('td');
    td.textContent = text;
    tr.append(td);
  });

  const classTd = document.createElement('td');
  const select = document.createElement('select');
  fillClassSelect(select, s.class_id);
  select.addEventListener('change', () => run(async () => {
    await api('/api/management/students/' + s.id + '/class', {
      method: 'PATCH',
      body: { classId: Number(select.value), yearId: viewYearId() }
    });
    message.textContent = 'Class changed for ' + s.full_name + ' to ' + select.options[select.selectedIndex].text + '.';
    load();
  }));
  classTd.append(select);
  tr.append(classTd);

  const statusTd = document.createElement('td');
  statusTd.textContent = s.is_active ? 'Active' : 'Disabled';
  tr.append(statusTd);

  const actionTd = document.createElement('td');
  actionTd.append(actionMenu([
    {
      icon: '🔑', label: 'Reset password', className: 'secondary',
      onClick: () => resetPassword(s.id, s.full_name)
    },
    {
      icon: s.is_active ? '⏸' : '▶', label: s.is_active ? 'Deactivate' : 'Activate', className: 'warn',
      onClick: () => run(async () => {
        await api('/api/management/students/' + s.id, {
          method: 'PATCH',
          body: { active: !s.is_active }
        });
        load();
      })
    },
    {
      icon: '🗑', label: 'Delete', className: 'danger',
      onClick: () => {
        const marks = s.mark_count ? ' and their ' + s.mark_count + ' mark(s)' : '';
        if (!confirm('Permanently delete ' + s.full_name + marks + ' from every academic year? This cannot be undone.\n\nTo keep the records, use Deactivate instead.')) return;
        run(async () => {
          await api('/api/management/students/' + s.id, { method: 'DELETE' });
          message.textContent = s.full_name + ' was deleted.';
          load();
        });
      }
    }
  ]));
  tr.append(actionTd);
  return tr;
}

function studentTable(list) {
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  ['Name', 'Student ID', 'Class', 'Status', 'Actions'].forEach(t => {
    const th = document.createElement('th');
    th.textContent = t;
    headRow.append(th);
  });
  thead.append(headRow);
  const tbody = document.createElement('tbody');
  list.forEach(s => tbody.append(studentRow(s)));
  table.append(thead, tbody);
  return table;
}

// ---------- Class buttons (left to right, ascending) and the panel ----------
function renderTabs() {
  tabsBox.replaceChildren();
  classes.forEach(c => {
    const n = students.filter(s => s.class_id === c.id).length;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'class-tab' + (c.id === selectedClass ? ' on' : '');
    b.append(document.createTextNode(c.name));
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = n;
    b.append(count);
    b.addEventListener('click', () => {
      selectedClass = c.id;
      searchBox.value = '';
      render();
    });
    tabsBox.append(b);
  });
}

function render() {
  const q = searchBox.value.trim().toLowerCase();
  renderTabs();
  panel.replaceChildren();

  if (!classes.length) {
    panel.textContent = 'No classes yet. Add one on the Classes and subjects page.';
    return;
  }

  let list, title;
  if (q) {
    list = students.filter(s => matches(s, q));
    title = 'Search results';
  } else {
    const cls = classes.find(c => c.id === selectedClass);
    list = students.filter(s => s.class_id === selectedClass);
    title = (cls ? cls.name : '') + ' · ' + viewLabel();
  }

  const card = document.createElement('section');
  card.className = 'card class-card';
  const head = document.createElement('div');
  head.className = 'class-head';
  const h2 = document.createElement('h2');
  h2.textContent = title;
  const count = document.createElement('span');
  count.className = 'badge';
  count.textContent = list.length + (list.length === 1 ? ' student' : ' students');
  head.append(h2, count);
  card.append(head);

  if (!list.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = q ? 'No students match your search.' : 'No students in this class for this academic year.';
    card.append(empty);
  } else {
    card.append(studentTable(list));
  }
  panel.append(card);
}

async function load() {
  const yearId = viewYearId();
  students = await api('/api/management/students' + (yearId ? '?yearId=' + yearId : ''));
  render();
}

viewSelect.addEventListener('change', load);
searchBox.addEventListener('input', render);

form.addEventListener('submit', (e) => {
  e.preventDefault();
  run(async () => {
    const classId = Number(document.getElementById('classId').value);
    const result = await api('/api/management/students', {
      method: 'POST',
      body: { fullName: document.getElementById('fullName').value, classId }
    });
    message.textContent = 'Registered. Student ID: ' + result.loginId + '. They log in with the default password and must change it.';
    form.reset();
    selectedClass = classId;
    if (currentOption) currentOption.selected = true;
    load();
  });
});

async function start() {
  [classes, terms] = await Promise.all([
    api('/api/management/classes'),
    api('/api/management/terms')
  ]);
  classes = sortClasses(classes);
  selectedClass = classes.length ? classes[0].id : null;
  if (!classes.length) {
    error.textContent = 'Add at least one class first (Classes and subjects page).';
  }
  fillClassSelect(document.getElementById('classId'));
  buildViewOptions();
  load();
}
start();