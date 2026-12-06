const tabsBox = document.getElementById('classTabs');
const rowsBody = document.getElementById('rows');
const errBox = document.getElementById('error');
const fromInput = document.getElementById('from');
const toInput = document.getElementById('to');
let classes = [];
let selected = null;

function ymd(d) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function renderTabs() {
  tabsBox.replaceChildren();
  classes.forEach(c => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'class-tab' + (c.id === selected ? ' on' : '');
    b.textContent = c.name;
    b.addEventListener('click', () => { selected = c.id; renderTabs(); load(); });
    tabsBox.append(b);
  });
}

async function load() {
  errBox.textContent = '';
  rowsBody.replaceChildren();
  if (!selected) return;
  try {
    const data = await api('/api/management/attendance?classId=' + selected +
      '&from=' + fromInput.value + '&to=' + toInput.value);
    document.getElementById('title').textContent = data.class.name + ' · attendance summary';
    document.getElementById('info').textContent =
      data.from + ' to ' + data.to + ' · ' + data.days + ' day(s) with attendance marked';

    if (!data.rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 7;
      td.textContent = 'No students or attendance records for this class.';
      tr.append(td);
      rowsBody.append(tr);
      return;
    }
    data.rows.forEach(r => {
      const tr = document.createElement('tr');
      [r.full_name, r.login_id, r.present, r.absent, r.late, r.excused].forEach(v => {
        const td = document.createElement('td');
        td.textContent = v;
        tr.append(td);
      });
      const pct = document.createElement('td');
      pct.textContent = r.percent === null ? '—' : r.percent + '%';
      if (r.percent !== null) pct.className = r.percent < 75 ? 'low' : 'good';
      tr.append(pct);
      rowsBody.append(tr);
    });
  } catch (err) { errBox.textContent = err.message; }
}

async function start() {
  classes = sortClasses(await api('/api/management/classes'));
  selected = classes.length ? classes[0].id : null;

  const to = new Date();
  const from = new Date(Date.now() - 30 * 86400000);
  toInput.value = ymd(to);
  fromInput.value = ymd(from);
  fromInput.addEventListener('change', load);
  toInput.addEventListener('change', load);

  renderTabs();
  load();
}
start();