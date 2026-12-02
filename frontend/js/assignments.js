const form = document.getElementById('assignForm');
const message = document.getElementById('message');
const error = document.getElementById('error');

function fill(select, items, label) {
  select.replaceChildren();
  items.forEach(item => {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item[label];
    select.append(option);
  });
}

async function loadTable() {
  const rows = await api('/api/management/assignments');
  const body = document.getElementById('assignRows');
  body.replaceChildren();
  rows.forEach(a => {
    const tr = document.createElement('tr');
    [a.class_name, a.subject_name, a.teacher_name].forEach(text => {
      const td = document.createElement('td');
      td.textContent = text;
      tr.append(td);
    });
    const td = document.createElement('td');
    const btn = document.createElement('button');
    btn.className = 'danger';
    btn.textContent = 'Remove';
    btn.addEventListener('click', async () => {
      if (!confirm('Remove ' + a.teacher_name + ' from ' + a.class_name + ' ' + a.subject_name + '?')) return;
      await api('/api/management/assignments/' + a.id, { method: 'DELETE' });
      loadTable();
    });
    td.append(btn);
    tr.append(td);
    body.append(tr);
  });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  message.textContent = '';
  error.textContent = '';
  try {
    await api('/api/management/assignments', {
      method: 'POST',
      body: {
        teacherId: Number(document.getElementById('teacherId').value),
        classId: Number(document.getElementById('classId').value),
        subjectId: Number(document.getElementById('subjectId').value)
      }
    });
    message.textContent = 'Teacher assigned.';
    loadTable();
  } catch (err) { error.textContent = err.message; }
});

async function start() {
  const [teachers, classes, subjects] = await Promise.all([
    api('/api/management/teachers'),
    api('/api/management/classes'),
    api('/api/management/subjects')
  ]);
  const active = teachers.filter(t => t.is_active);
  fill(document.getElementById('teacherId'), active, 'full_name');
  fill(document.getElementById('classId'), classes, 'name');
  fill(document.getElementById('subjectId'), subjects, 'name');
  if (!active.length || !classes.length || !subjects.length) {
    error.textContent = 'You need at least one active teacher, one class and one subject first.';
  }
  loadTable();
}
start();