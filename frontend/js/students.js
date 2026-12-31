const form = document.getElementById('studentForm');
const message = document.getElementById('message');
const error = document.getElementById('error');
const searchBox = document.getElementById('search');
const viewSelect = document.getElementById('view');
const classSelect = document.getElementById('classId');
const tabsBox = document.getElementById('classTabs');
const panel = document.getElementById('studentPanel');

let classes = [];
let terms = { years: [], semesters: [] };
let students = [];
let selectedClass = null;
let currentOption = null;

const viewYearId = () => Number(viewSelect.value) || null;

function make(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function fillClassSelect(select, selectedId) {
  select.replaceChildren(...classes.map(c => {
    const option = make('option', c.name);
    option.value = c.id;
    option.selected = c.id === selectedId;
    return option;
  }));
}

async function run(task) {
  message.textContent = '';
  error.textContent = '';
  try { await task(); } catch (err) { error.textContent = err.message; }
}

function buildViewOptions() {
  viewSelect.replaceChildren();
  currentOption = null;

  const add = (value, label) => {
    const option = make('option', label);
    option.value = value;
    viewSelect.append(option);
    return option;
  };

  if (!terms.years.length) {
    add('', 'No academic year yet: showing all students');
    return;
  }
  terms.years.forEach(y => {
    const yearOption = add(y.id, y.name + ', all students');
    if (y.is_current && !currentOption) currentOption = yearOption;

    terms.semesters.filter(s => s.academic_year_id === y.id).forEach(s => {
      const option = add(y.id, y.name + ', ' + s.name + (s.is_current ? ' (current)' : ''));
      if (s.is_current) currentOption = option;
    });
  });
  (currentOption || viewSelect.options[0]).selected = true;
}

function actionButton(label, onClick, extra = '') {
  const button = make('button', label, 'tp-btn ' + extra);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function changeClass(s, select) {
  run(async () => {
    await api('/api/management/students/' + s.id + '/class', {
      method: 'PATCH',
      body: { classId: Number(select.value), yearId: viewYearId() }
    });
    message.textContent = 'Class changed for ' + s.full_name + ' to ' + select.options[select.selectedIndex].text + '.';
    await load();
  });
}

function toggleActive(s) {
  run(async () => {
    await api('/api/management/students/' + s.id, {
      method: 'PATCH',
      body: { active: !s.is_active }
    });
    await load();
  });
}

function removeStudent(s) {
  const marks = s.mark_count ? ' and their ' + s.mark_count + ' mark(s)' : '';
  if (!confirm('Permanently delete ' + s.full_name + marks + ' from every academic year? This cannot be undone.\n\nTo keep the records, use Deactivate instead.')) return;
  run(async () => {
    await api('/api/management/students/' + s.id, { method: 'DELETE' });
    message.textContent = s.full_name + ' was deleted.';
    await load();
  });
}

function studentRow(s) {
  const classCell = make('td');
  const select = make('select');
  select.setAttribute('aria-label', 'Class of ' + s.full_name);
  fillClassSelect(select, s.class_id);
  select.addEventListener('change', () => changeClass(s, select));
  classCell.append(select);

  const statusCell = make('td');
  statusCell.append(make('span', s.is_active ? 'Active' : 'Disabled', 'tp-status' + (s.is_active ? '' : ' off')));

  const actions = make('div', '', 'tp-actions');
  actions.append(
    actionButton('Reset password', () => resetPassword(s.id, s.full_name)),
    actionButton(s.is_active ? 'Deactivate' : 'Activate', () => toggleActive(s)),
    actionButton('Delete', () => removeStudent(s), 'delete')
  );
  const actionCell = make('td');
  actionCell.append(actions);

  const row = make('tr');
  row.append(make('td', s.full_name), make('td', s.login_id), classCell, statusCell, actionCell);
  return row;
}

function renderTabs() {
  tabsBox.replaceChildren(...classes.map(c => {
    const tab = make('button', c.name, 'class-tab' + (c.id === selectedClass ? ' on' : ''));
    tab.type = 'button';
    tab.setAttribute('aria-pressed', String(c.id === selectedClass));
    tab.append(make('span', students.filter(s => s.class_id === c.id).length, 'count'));
    tab.addEventListener('click', () => {
      selectedClass = c.id;
      searchBox.value = '';
      render();
    });
    return tab;
  }));
}

function render() {
  const q = searchBox.value.trim().toLowerCase();
  renderTabs();
  panel.replaceChildren();

  const active = students.filter(s => s.is_active).length;
  document.getElementById('summary').textContent =
    students.length + ' students, ' + active + ' active, ' + (students.length - active) + ' disabled';

  const card = make('section', '', 'tp-panel');
  panel.append(card);

  if (!classes.length) {
    card.append(make('p', 'No classes yet. Add one on the Classes and subjects page.', 'muted'));
    return;
  }

  const cls = classes.find(c => c.id === selectedClass);
  const list = q
    ? students.filter(s => s.full_name.toLowerCase().includes(q) || s.login_id.toLowerCase().includes(q))
    : students.filter(s => s.class_id === selectedClass);

  card.append(make('h2', q ? 'Search results (' + list.length + ')' : cls.name + ' (' + list.length + ')'));

  if (!list.length) {
    card.append(make('p', q ? 'No students match your search.' : 'No students in this class for this academic year.', 'muted'));
    return;
  }

  const head = make('tr');
  ['Name', 'Student ID', 'Class', 'Status', 'Actions'].forEach(t => head.append(make('th', t)));
  const thead = make('thead');
  thead.append(head);
  const tbody = make('tbody');
  tbody.append(...list.map(studentRow));
  const table = make('table', '', 'tp-table');
  table.append(thead, tbody);
  card.append(table);
}

async function load() {
  const yearId = viewYearId();
  students = await api('/api/management/students' + (yearId ? '?yearId=' + yearId : ''));
  render();
}

viewSelect.addEventListener('change', () => run(load));
searchBox.addEventListener('input', render);
classSelect.addEventListener('change', () => sessionStorage.setItem('registerClass', classSelect.value));

form.addEventListener('submit', (e) => {
  e.preventDefault();
  run(async () => {
    const classId = Number(classSelect.value);
    const nameBox = document.getElementById('fullName');
    const result = await api('/api/management/students', {
      method: 'POST',
      body: { fullName: nameBox.value, classId }
    });
    message.textContent = 'Registered in ' + classSelect.options[classSelect.selectedIndex].text +
      '. Student ID: ' + result.loginId + '. They log in with the default password and must change it.';

    // Clear only the name, so the class stays selected
    nameBox.value = '';
    nameBox.focus();
    sessionStorage.setItem('registerClass', classId);

    selectedClass = classId;
    searchBox.value = '';
    if (currentOption) currentOption.selected = true;
    await load();
  });
});

run(async () => {
  [classes, terms] = await Promise.all([
    api('/api/management/classes'),
    api('/api/management/terms')
  ]);
  classes = sortClasses(classes);

  const saved = Number(sessionStorage.getItem('registerClass'));
  const start = classes.find(c => c.id === saved) || classes[0];
  selectedClass = start ? start.id : null;
  fillClassSelect(classSelect, selectedClass);

  buildViewOptions();
  await load();
});
