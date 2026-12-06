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

// One page per class (section): school name, year, grade and section, then No., name and ID only
function printGrade(yearName, key, classMap) {
  const today = new Date().toLocaleDateString();
  const sheets = sortClasses([...classMap.keys()].map(name => ({ name }))).map(({ name }) => {
    const students = classMap.get(name).slice().sort((a, b) => a.full_name.localeCompare(b.full_name));

    const sheet = el('section', undefined, 'list-sheet');
    const head = el('div', undefined, 'list-head');
    head.append(
      el('h2', 'Buraticho School'),
      el('p', 'STUDENT LIST'),
      el('p', yearName + ' · ' + gradeLabel(key) + ' · ' + name)
    );
    sheet.append(head);

    const table = el('table');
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
    table.append(thead, tbody);
    sheet.append(table);
    sheet.append(el('p', 'Total students: ' + students.length + ' · Printed on ' + today, 'list-foot'));
    return sheet;
  });

  printArea.replaceChildren(...sheets);
  printArea.scrollIntoView({ behavior: 'smooth' });
  setTimeout(() => window.print(), 300);
}

function render(years) {
  yearsBox.replaceChildren();
  if (!years.size) {
    yearsBox.textContent = 'No students are registered yet.';
    return;
  }
  years.forEach((grades, yearName) => {
    const total = [...grades.values()].reduce(
      (sum, classMap) => sum + [...classMap.values()].reduce((s, list) => s + list.length, 0), 0);

    const card = el('section', undefined, 'card');
    card.style.marginTop = '1rem';
    const head = el('div', undefined, 'row-head');
    head.append(el('h2', '📅 ' + yearName), el('span', total + ' students', 'badge'));
    card.append(head);

    const buttons = el('div', undefined, 'print-buttons');
    sortedGrades(grades).forEach(key => {
      const classMap = grades.get(key);
      const names = sortClasses([...classMap.keys()].map(name => ({ name }))).map(c => sectionOf(c.name));
      const count = [...classMap.values()].reduce((s, list) => s + list.length, 0);
      const btn = el('button', '🖨 ' + gradeLabel(key) + ' · sections ' + names.join(', ') + ' · ' + count + ' students', 'secondary');
      btn.type = 'button';
      btn.addEventListener('click', () => printGrade(yearName, key, classMap));
      buttons.append(btn);
    });
    card.append(buttons);
    yearsBox.append(card);
  });
}

async function start() {
  try {
    const rows = await api('/api/management/students/all');
    render(group(rows));
  } catch (err) { errBox.textContent = err.message; }
}
start();