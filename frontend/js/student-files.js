const list = document.getElementById('list');
const summary = document.getElementById('summary');
const error = document.getElementById('error');
const searchBox = document.getElementById('search');
const yearFilter = document.getElementById('yearFilter');
const classFilter = document.getElementById('classFilter');
let entries = [];
const opened = new Set(); // remembers which files are open while filtering

function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(text, href, newTab) {
  const a = el('a', text, 'tp-btn');
  a.href = href;
  if (newTab) {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  return a;
}

function option(value, text) {
  const o = el('option', text);
  o.value = value;
  return o;
}

const sizeText = n => n < 1048576
  ? Math.max(1, Math.round(n / 1024)) + ' KB'
  : (n / 1048576).toFixed(1) + ' MB';

const yearOrder = (a, b) => (b.year_id || 0) - (a.year_id || 0);

function fillFilters() {
  const years = new Map(entries.map(e => [String(e.year_id || 0), { year_id: e.year_id, name: e.year_name }]));
  const classes = [...new Set(entries.map(e => e.class_name))].map(name => ({ name }));

  yearFilter.replaceChildren(option('', 'All academic years'),
    ...[...years.values()].sort(yearOrder).map(y => option(String(y.year_id || 0), y.name)));
  classFilter.replaceChildren(option('', 'All classes'),
    ...sortClasses(classes).map(c => option(c.name, c.name)));
}

function studentFile(e) {
  const key = e.student_id + '-' + e.year_id;
  const box = el('details', '', 'sf-item');
  box.open = opened.has(key);
  box.addEventListener('toggle', () => box.open ? opened.add(key) : opened.delete(key));

  const head = el('summary');
  head.append(el('strong', e.full_name), el('span', e.login_id, 'sf-id'));
  if (e.required_count) {
    const done = e.uploaded_count >= e.required_count;
    head.append(el('span', e.uploaded_count + ' of ' + e.required_count + ' documents',
      'doc-status ' + (done ? 'ok' : 'missing')));
  }

  const body = el('div', '', 'sf-body');
  if (!e.files.length) body.append(el('p', 'No documents uploaded yet.', 'muted'));

  e.files.forEach(f => {
    const base = '/api/management/student-files/file/' + f.id;
    const info = el('div');
    info.append(el('strong', f.label), el('span', f.original_name + ', ' + sizeText(f.size), 'muted'));

    const actions = el('div', '', 'tp-actions');
    actions.append(link('View', base, true), link('Download', base + '?download=1'));

    const row = el('div', '', 'sf-doc');
    row.append(info, actions);
    body.append(row);
  });

  const print = el('div', '', 'tp-actions sf-print');
  print.append(link('Open printable file', '/pages/management/student-file.html?studentId=' + e.student_id, true));
  body.append(print);

  box.append(head, body);
  return box;
}

function groupBy(items, keyOf) {
  const groups = new Map();
  items.forEach(item => {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  });
  return groups;
}

function render() {
  const q = searchBox.value.trim().toLowerCase();
  const shown = entries.filter(e =>
    (!yearFilter.value || String(e.year_id || 0) === yearFilter.value) &&
    (!classFilter.value || e.class_name === classFilter.value) &&
    (!q || e.full_name.toLowerCase().includes(q) || String(e.login_id).toLowerCase().includes(q)));

  summary.textContent = shown.length + ' of ' + entries.length + ' student records shown';
  list.replaceChildren();

  if (!shown.length) {
    list.append(el('p', entries.length ? 'No student matches your filters.' : 'No registered students yet.', 'tp-panel muted'));
    return;
  }

  const years = [...groupBy(shown, e => String(e.year_id || 0)).values()]
    .sort((a, b) => yearOrder(a[0], b[0]));

  years.forEach(items => {
    const section = el('section', '', 'tp-panel');
    section.append(el('h2', items[0].year_name + ' (' + items.length + ')'));

    const byClass = groupBy(items, e => e.class_name);
    sortClasses([...byClass.keys()].map(name => ({ name }))).forEach(({ name }) => {
      const students = byClass.get(name).sort((a, b) => a.full_name.localeCompare(b.full_name));
      section.append(el('h3', name + ' (' + students.length + ')', 'sf-class'));
      section.append(...students.map(studentFile));
    });
    list.append(section);
  });
}

async function load() {
  try {
    entries = await api('/api/management/student-files');
    fillFilters();
    render();
  } catch (err) {
    summary.textContent = '';
    error.textContent = err.message;
  }
}

searchBox.addEventListener('input', render);
yearFilter.addEventListener('change', render);
classFilter.addEventListener('change', render);
document.getElementById('expandAll').addEventListener('click', () =>
  list.querySelectorAll('.sf-item').forEach(d => { d.open = true; }));
document.getElementById('collapseAll').addEventListener('click', () =>
  list.querySelectorAll('.sf-item').forEach(d => { d.open = false; }));
load();
