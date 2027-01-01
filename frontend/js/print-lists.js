const yearsBox = document.getElementById('years');
const printArea = document.getElementById('printArea');
const errBox = document.getElementById('error');

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

// "Grade 12A" belongs to grade 12. A class without a number is its own group.
function gradeKeyOf(className) {
  const n = classNumber(className);
  return n === Infinity ? className : n;
}
function gradeLabel(key) {
  return typeof key === 'number' ? 'Grade ' + key : key;
}
// "Grade 12A" gives "A"
function sectionOf(className) {
  const m = /^\D*\d+\s*(.*)$/.exec(className);
  return m && m[1] ? m[1] : className;
}

// year -> grade -> class -> students (active students only)
function group(rows) {
  const years = new Map();
  rows.filter(r => r.is_active).forEach(r => {
    if (!years.has(r.year_name)) years.set(r.year_name, new Map());
    const grades = years.get(r.year_name);
    const key = gradeKeyOf(r.class_name);
    if (!grades.has(key)) grades.set(key, new Map());
    const classMap = grades.get(key);
    if (!classMap.has(r.class_name)) classMap.set(r.class_name, []);
    classMap.get(r.class_name).push(r);
  });
  return years;
}

function sortedGrades(grades) {
  return [...grades.keys()].sort((a, b) => {
    const an = typeof a === 'number';
    const bn = typeof b === 'number';
    if (an && bn) return a - b;
    if (an) return -1;
    if (bn) return 1;
    return String(a).localeCompare(String(b));
  });
}

const yearSelect = document.getElementById('year');
const gradeSelect = document.getElementById('grade');
const printBtn = document.getElementById('printBtn');
let years = new Map();

function buildSheet(yearName, label, name, list) {
  const students = [...list].sort((a, b) => a.full_name.localeCompare(b.full_name));

  const head = el('div', undefined, 'list-head');
  head.append(
    el('h2', 'Buraticho School'),
    el('p', 'STUDENT LIST'),
    el('p', yearName + ' · ' + label + ' · ' + name)
  );

  const hr = el('tr');
  ['No.', 'Full name', 'Student ID'].forEach(t => hr.append(el('th', t)));
  const thead = el('thead');
  thead.append(hr);
  const tbody = el('tbody');
  students.forEach((s, i) => {
    const tr = el('tr');
    tr.append(el('td', i + 1), el('td', s.full_name), el('td', s.login_id));
    tbody.append(tr);
  });
  const table = el('table');
  table.append(thead, tbody);

  const sheet = el('section', undefined, 'list-sheet');
  sheet.append(head, table,
    el('p', 'Total students: ' + students.length + ' · Printed on ' + new Date().toLocaleDateString(), 'list-foot'));
  return sheet;
}

function preview() {
  const grades = years.get(yearSelect.value);
  const key = sortedGrades(grades).find(k => String(k) === gradeSelect.value);
  const classMap = grades.get(key);
  const names = sortClasses([...classMap.keys()].map(name => ({ name }))).map(c => c.name);
  const total = [...classMap.values()].reduce((sum, list) => sum + list.length, 0);

  document.getElementById('count').textContent =
    total + ' students, sections ' + names.map(sectionOf).join(', ');
  printArea.replaceChildren(...names.map(name =>
    buildSheet(yearSelect.value, gradeLabel(key), name, classMap.get(name))));
  printBtn.disabled = false;
}

function fillGrades() {
  gradeSelect.replaceChildren(...sortedGrades(years.get(yearSelect.value))
    .map(key => new Option(gradeLabel(key), String(key))));
  preview();
}

yearSelect.addEventListener('change', fillGrades);
gradeSelect.addEventListener('change', preview);
printBtn.addEventListener('click', () => window.print());

async function start() {
  try {
    years = group(await api('/api/management/students/all'));
    if (!years.size) {
      document.getElementById('count').textContent = 'No students are registered yet.';
      return;
    }
    yearSelect.replaceChildren(...[...years.keys()].sort().reverse().map(name => new Option(name, name)));
    fillGrades();
  } catch (err) { errBox.textContent = err.message; }
}
start();
start();
