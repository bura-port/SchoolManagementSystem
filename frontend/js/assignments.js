const form = document.getElementById('assignForm');
const message = document.getElementById('message');
const error = document.getElementById('error');
const groups = document.getElementById('classGroups');
const teacherSelect = document.getElementById('teacherId');
const classSelect = document.getElementById('classId');
const subjectSelect = document.getElementById('subjectId');
let classes = [];
let subjects = [];
let rows = [];
const opened = new Set(); // remembers which classes are open

function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, className, onClick) {
  const b = el('button', text, className);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function fill(select, items, label) {
  select.replaceChildren(...items.map(item => {
    const option = el('option', item[label]);
    option.value = item.id;
    return option;
  }));
}

async function run(task) {
  message.textContent = '';
  error.textContent = '';
  try { await task(); } catch (err) { error.textContent = err.message; }
}

function remove(a) {
  if (!confirm('Remove ' + a.teacher_name + ' from ' + a.class_name + ' ' + a.subject_name + '?')) return;
  run(async () => {
    await api('/api/management/assignments/' + a.id, { method: 'DELETE' });
    await load();
  });
}

function classGroup(c) {
  const mine = rows.filter(a => a.class_name === c.name);
  const missing = subjects.filter(s => !mine.some(a => a.subject_name === s.name));

  const box = el('details', '', 'tc-group');
  box.open = opened.has(c.id);
  box.addEventListener('toggle', () => box.open ? opened.add(c.id) : opened.delete(c.id));

  const head = el('summary');
  head.append(el('strong', c.name), el('span', mine.length + ' assigned', 'tc-count'));

  const body = el('div', '', 'tc-body');
  if (!mine.length) body.append(el('p', 'No teachers assigned yet.', 'muted'));

  mine.forEach(a => {
    const info = el('div');
    info.append(el('strong', a.subject_name), el('span', a.teacher_name, 'muted'));
    const row = el('div', '', 'tc-row');
    row.append(info, button('Remove', 'tc-remove', () => remove(a)));
    body.append(row);
  });

  if (missing.length) {
    const chips = el('div', '', 'tc-chips');
    chips.append(el('span', 'No teacher yet:', 'muted'));
    missing.forEach(s => chips.append(button(s.name, 'tc-chip', () => {
      classSelect.value = c.id;
      subjectSelect.value = s.id;
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      teacherSelect.focus({ preventScroll: true });
    })));
    body.append(chips);
  }

  box.append(head, body);
  return box;
}

function render() {
  document.getElementById('summary').textContent =
    rows.length + ' assignment(s) across ' + classes.length + ' class(es)';
  groups.replaceChildren(...classes.map(classGroup));
  if (!classes.length) groups.append(el('p', 'No classes yet.', 'muted'));
}

async function load() {
  rows = await api('/api/management/assignments');
  render();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  run(async () => {
    const classId = Number(classSelect.value);
    await api('/api/management/assignments', {
      method: 'POST',
      body: {
        teacherId: Number(teacherSelect.value),
        classId,
        subjectId: Number(subjectSelect.value)
      }
    });
    message.textContent = 'Teacher assigned.';
    opened.add(classId);
    await load();
  });
});

run(async () => {
  const [teachers, classList, subjectList] = await Promise.all([
    api('/api/management/teachers'),
    api('/api/management/classes'),
    api('/api/management/subjects')
  ]);
  const active = teachers.filter(t => t.is_active);
  classes = sortClasses(classList);
  subjects = subjectList;
  fill(teacherSelect, active, 'full_name');
  fill(classSelect, classes, 'name');
  fill(subjectSelect, subjects, 'name');
  await load();
  if (!active.length || !classes.length || !subjects.length) {
    error.textContent = 'You need at least one active teacher, one class and one subject first.';
  }
});
