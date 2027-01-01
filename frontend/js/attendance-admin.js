const tabsBox = document.getElementById('classTabs');
const rowsBody = document.getElementById('rows');
const errBox = document.getElementById('error');
const fromInput = document.getElementById('from');
const toInput = document.getElementById('to');
let classes = [];
let selected = null;

const setText = (id, text) => { document.getElementById(id).textContent = text; };

function ymd(d) {
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function renderTabs() {
  tabsBox.replaceChildren(...classes.map(c => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'class-tab' + (c.id === selected ? ' on' : '');
    b.textContent = c.name;
    b.addEventListener('click', () => { selected = c.id; renderTabs(); load(); });
    return b;
  }));
}

function cell(content) {
  const td = document.createElement('td');
  td.append(content);
  return td;
}

function bar(percent) {
  if (percent === null) return 'Not marked';
  const box = document.createElement('div');
  box.className = 'tc-meter' + (percent < 75 ? ' low' : '');
  const track = document.createElement('span');
  const fill = document.createElement('i');
  fill.style.width = percent + '%';
  track.append(fill);
  const label = document.createElement('b');
  label.textContent = percent + '%';
  box.append(track, label);
  return box;
}

async function load() {
  errBox.textContent = '';
  rowsBody.replaceChildren();
  ['average', 'lowCount', 'days'].forEach(id => setText(id, '-'));
  if (!selected) {
    setText('info', 'No classes yet.');
    return;
  }
  try {
    const data = await api('/api/management/attendance?classId=' + selected +
      '&from=' + fromInput.value + '&to=' + toInput.value);
    const marked = data.rows.filter(r => r.percent !== null);

    setText('title', data.class.name + ' attendance summary');
    setText('info', data.from + ' to ' + data.to);
    setText('days', data.days);
    if (marked.length) {
      setText('average', Math.round(marked.reduce((sum, r) => sum + Number(r.percent), 0) / marked.length) + '%');
      setText('lowCount', marked.filter(r => r.percent < 75).length);
    }

    if (!data.rows.length) {
      const td = cell('No students or attendance records for this class.');
      td.colSpan = 7;
      const tr = document.createElement('tr');
      tr.append(td);
      rowsBody.append(tr);
      return;
    }

    rowsBody.append(...data.rows.map(r => {
      const tr = document.createElement('tr');
      tr.append(...[r.full_name, r.login_id, r.present, r.absent, r.late, r.excused].map(cell), cell(bar(r.percent)));
      return tr;
    }));
  } catch (err) { errBox.textContent = err.message; }
}

async function start() {
  try {
    classes = sortClasses(await api('/api/management/classes'));
  } catch (err) {
    errBox.textContent = err.message;
    return;
  }
  selected = classes.length ? classes[0].id : null;
  toInput.value = ymd(new Date());
  fromInput.value = ymd(new Date(Date.now() - 30 * 86400000));
  fromInput.addEventListener('change', load);
  toInput.addEventListener('change', load);
  renderTabs();
  load();
}

start();
