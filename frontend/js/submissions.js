const tabsBox = document.getElementById('classTabs');
const panel = document.getElementById('panel');
const emptyMsg = document.getElementById('empty');
const LABEL = { assignment: 'Assignment', mid: 'Mid-exam', final: 'Final exam' };
let rows = [];
let classList = [];
let selected = null;

function classNumber(name) {
  const m = /\d+/.exec(String(name));
  return m ? parseInt(m[0], 10) : Infinity;
}
function sortClasses(list) {
  return [...list].sort((a, b) => {
    const x = classNumber(a.name);
    const y = classNumber(b.name);
    if (x !== y) return x < y ? -1 : 1;
    return String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' });
  });
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function groupBy(items, keyFn) {
  const map = new Map();
  items.forEach(item => {
    const key = keyFn(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  });
  return map;
}

function renderTabs() {
  tabsBox.replaceChildren();
  classList.forEach(c => {
    const b = el('button', undefined, 'class-tab' + (c.id === selected ? ' on' : ''));
    b.type = 'button';
    b.append(document.createTextNode(c.name), el('span', c.count, 'count'));
    b.addEventListener('click', () => { selected = c.id; render(); });
    tabsBox.append(b);
  });
}

function subjectBlock(subject, items) {
  const details = el('details');
  const summary = el('summary', subject + ' · ' + items.length + ' mark(s)  ');
  ['submitted', 'approved', 'returned'].forEach(status => {
    const n = items.filter(r => r.status === status).length;
    if (n) summary.append(el('span', n + ' ' + status, 'status ' + status), document.createTextNode(' '));
  });
  details.append(summary);

  const wrap = el('div');
  wrap.style.overflowX = 'auto';
  const table = el('table');
  const head = el('tr');
  ['Part', 'Student', 'ID', 'Mark', 'Status', 'Note from management', 'Last update'].forEach(t => head.append(el('th', t)));
  table.append(head);
  items.forEach(r => {
    const tr = el('tr');
    tr.append(el('td', LABEL[r.component] || r.component), el('td', r.full_name), el('td', r.login_id), el('td', r.score));
    const statusTd = el('td');
    statusTd.append(el('span', r.status, 'status ' + r.status));
    tr.append(statusTd, el('td', r.return_note || ''), el('td', String(r.updated_at || '').slice(0, 10)));
    table.append(tr);
  });
  wrap.append(table);
  details.append(wrap);
  return details;
}

function render() {
  renderTabs();
  panel.replaceChildren();
  const list = rows.filter(r => r.class_id === selected);

  groupBy(list, r => r.semester_id).forEach(items => {
    const card = el('section', undefined, 'card');
    card.style.marginTop = '1rem';
    card.append(el('h2', items[0].year_name + ' · ' + items[0].semester_name));
    groupBy(items, r => r.subject_name).forEach((subs, subject) => {
      card.append(subjectBlock(subject, subs));
    });
    panel.append(card);
  });
}

async function start() {
  try {
    rows = await api('/api/teacher/submissions');
  } catch (err) {
    emptyMsg.textContent = err.message;
    return;
  }
  if (!rows.length) {
    emptyMsg.textContent = 'You have not submitted any marks yet. When you submit a class, its history is filed here under that class.';
    return;
  }
  const byClass = new Map();
  rows.forEach(r => {
    if (!byClass.has(r.class_id)) byClass.set(r.class_id, { id: r.class_id, name: r.class_name, count: 0 });
    byClass.get(r.class_id).count++;
  });
  classList = sortClasses([...byClass.values()]);
  selected = classList[0].id;
  render();
}

start();