const list = document.getElementById('list');
const summary = document.getElementById('summary');
const error = document.getElementById('error');
const searchBox = document.getElementById('search');
const yearFilter = document.getElementById('yearFilter');
const classFilter = document.getElementById('classFilter');
let entries = [];

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function sizeText(n) {
  return n < 1048576
    ? Math.max(1, Math.round(n / 1024)) + ' KB'
    : (n / 1048576).toFixed(1) + ' MB';
}

function option(value, text) {
  const o = document.createElement('option');
  o.value = value;
  o.textContent = text;
  return o;
}

// Newest academic year first
function yearOrder(a, b) {
  return (b.year_id || 0) - (a.year_id || 0);
}

function fillFilters() {
  const years = new Map();
  const classes = new Map();
  entries.forEach(e => {
    years.set(String(e.year_id || 0), { year_id: e.year_id, name: e.year_name });
    classes.set(e.class_name, { name: e.class_name });
  });

  const yearValue = yearFilter.value;
  const classValue = classFilter.value;

  yearFilter.replaceChildren(option('', 'All academic years'));
  [...years.values()].sort(yearOrder).forEach(y => {
    yearFilter.append(option(String(y.year_id || 0), y.name));
  });

  classFilter.replaceChildren(option('', 'All classes'));
  sortClasses([...classes.values()]).forEach(c => {
    classFilter.append(option(c.name, c.name));
  });

  yearFilter.value = yearValue;
  classFilter.value = classValue;
}

function studentCard(e) {
  const box = el('section', undefined, 'card sf-student');

  const head = el('div', undefined, 'sf-student-head');
  head.append(el('h3', e.full_name + ' (' + e.login_id + ')'));

  if (e.required_count) {
    const done = e.uploaded_count >= e.required_count;
    head.append(el(
      'span',
      e.uploaded_count + ' of ' + e.required_count + ' required documents',
      'doc-status ' + (done ? 'ok' : 'missing')
    ));
  }

  head.append(el('span', undefined, 'sf-spacer'));

  const print = el('a', '🖨 Print file', 'pill-link');
  print.href = '/pages/management/student-file.html?studentId=' + e.student_id;
  print.target = '_blank';
  print.rel = 'noopener';
  head.append(print);
  box.append(head);

  if (!e.files.length) {
    box.append(el('p', 'No documents uploaded yet.', 'muted sf-empty'));
    return box;
  }

  e.files.forEach(f => {
    const row = el('div', undefined, 'file-row');
    const base = '/api/management/student-files/file/' + f.id;

    const view = el('a', '👁 View', 'pill-link');
    view.href = base;
    view.target = '_blank';
    view.rel = 'noopener';
    const download = el('a', '⬇ Download', 'pill-link');
    download.href = base + '?download=1';

    row.append(
      el('strong', f.label),
      el('span', f.original_name + ' · ' + sizeText(f.size), 'muted'),
      view,
      download
    );
    box.append(row);
  });
  return box;
}

function render() {
  const q = searchBox.value.trim().toLowerCase();
  const yearValue = yearFilter.value;
  const classValue = classFilter.value;

  const shown = entries.filter(e =>
    (!yearValue || String(e.year_id || 0) === yearValue) &&
    (!classValue || e.class_name === classValue) &&
    (!q ||
      e.full_name.toLowerCase().includes(q) ||
      String(e.login_id).toLowerCase().includes(q))
  );

  list.replaceChildren();
  summary.textContent = shown.length + ' of ' + entries.length + ' student record(s) shown.';

  if (!shown.length) {
    list.textContent = entries.length
      ? 'No student matches your filters.'
      : 'No registered students yet.';
    return;
  }

  // academic year -> class -> students
  const years = new Map();
  shown.forEach(e => {
    const key = String(e.year_id || 0);
    if (!years.has(key)) years.set(key, { year_id: e.year_id, name: e.year_name, items: [] });
    years.get(key).items.push(e);
  });

  [...years.values()].sort(yearOrder).forEach(y => {
    const section = el('section', undefined, 'sf-year');
    section.append(el('h2', '📅 ' + y.name + ' — ' + y.items.length + ' student(s)'));

    const byClass = new Map();
    y.items.forEach(e => {
      if (!byClass.has(e.class_name)) byClass.set(e.class_name, []);
      byClass.get(e.class_name).push(e);
    });

    sortClasses([...byClass.keys()].map(name => ({ name }))).forEach(({ name }) => {
      const students = byClass.get(name)
        .sort((a, b) => a.full_name.localeCompare(b.full_name, undefined, { sensitivity: 'base' }));
      section.append(el('h3', name + ' (' + students.length + ')', 'sf-class'));
      students.forEach(s => section.append(studentCard(s)));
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
    error.textContent = err.message;
  }
}

searchBox.addEventListener('input', render);
yearFilter.addEventListener('change', render);
classFilter.addEventListener('change', render);
load();
