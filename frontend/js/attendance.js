const assignSelect = document.getElementById('assignment');
const dateInput = document.getElementById('date');
const rowsBody = document.getElementById('rows');
const msg = document.getElementById('message');
const errBox = document.getElementById('error');
const STATUS = [['present', 'Present'], ['absent', 'Absent'], ['late', 'Late'], ['excused', 'Excused']];

function todayLocal() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

async function load() {
  msg.textContent = '';
  errBox.textContent = '';
  rowsBody.replaceChildren();
  try {
    const data = await api('/api/teacher/attendance/' + assignSelect.value + '?date=' + dateInput.value);
    if (!data.students.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 3;
      td.textContent = 'No students in this class for the current academic year.';
      tr.append(td);
      rowsBody.append(tr);
      return;
    }
    data.students.forEach(s => {
      const tr = document.createElement('tr');
      const name = document.createElement('td');
      name.textContent = s.full_name;
      const id = document.createElement('td');
      id.textContent = s.login_id;

      const statusTd = document.createElement('td');
      const select = document.createElement('select');
      select.dataset.id = s.student_id;
      const none = document.createElement('option');
      none.value = '';
      none.textContent = '— not marked —';
      select.append(none);
      STATUS.forEach(([value, label]) => {
        const o = document.createElement('option');
        o.value = value;
        o.textContent = label;
        if (s.status === value) o.selected = true;
        select.append(o);
      });
      statusTd.append(select);

      tr.append(name, id, statusTd);
      rowsBody.append(tr);
    });
  } catch (err) { errBox.textContent = err.message; }
}

document.getElementById('allPresent').addEventListener('click', () => {
  rowsBody.querySelectorAll('select').forEach(s => { s.value = 'present'; });
});

document.getElementById('saveBtn').addEventListener('click', async () => {
  msg.textContent = '';
  errBox.textContent = '';
  const entries = [...rowsBody.querySelectorAll('select')]
    .filter(s => s.value)
    .map(s => ({ studentId: Number(s.dataset.id), status: s.value }));
  if (!entries.length) {
    errBox.textContent = 'Mark at least one student first.';
    return;
  }
  try {
    const result = await api('/api/teacher/attendance/' + assignSelect.value, {
      method: 'POST',
      body: { date: dateInput.value, entries }
    });
    msg.textContent = 'Attendance saved for ' + result.saved + ' student(s) on ' + dateInput.value + '.';
  } catch (err) { errBox.textContent = err.message; }
});

async function start() {
  try {
    const data = await api('/api/teacher/classes');
    if (!data.assignments.length) {
      errBox.textContent = 'Management has not assigned you to any class yet.';
      return;
    }
    data.assignments.forEach(a => {
      const o = document.createElement('option');
      o.value = a.id;
      o.textContent = a.class_name + ' · ' + a.subject_name;
      assignSelect.append(o);
    });
    dateInput.max = todayLocal();
    dateInput.value = todayLocal();
    assignSelect.addEventListener('change', load);
    dateInput.addEventListener('change', load);
    load();
  } catch (err) { errBox.textContent = err.message; }
}
start();