const message = document.getElementById('message');
const error = document.getElementById('error');
const select = document.getElementById('semesterId');
const box = document.getElementById('groups');
const LABEL = { assignment: 'Assignment', mid: 'Mid-exam', final: 'Final exam' };
const opened = new Set(); // remembers which rows are open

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

async function run(task) {
  error.textContent = '';
  try { await task(); } catch (err) { error.textContent = err.message; }
}

function decide(group, action, note) {
  message.textContent = '';
  run(async () => {
    const result = await api('/api/management/marks/' + action, {
      method: 'POST',
      body: {
        semesterId: group.semester_id,
        classId: group.class_id,
        subjectId: group.subject_id,
        component: group.component,
        note
      }
    });
    message.textContent = result.count + ' ' + LABEL[group.component] + ' mark(s) ' +
      (action === 'approve' ? 'approved.' : 'returned to the teacher.');
    await load();
  });
}

function renderGroup(g) {
  const key = [g.semester_id, g.class_id, g.subject_id, g.component].join('-');
  const item = el('details', '', 'rs-item' + (g.counts.submitted ? ' waiting' : ''));
  item.open = opened.has(key);
  item.addEventListener('toggle', () => item.open ? opened.add(key) : opened.delete(key));

  const head = el('summary');
  head.append(el('strong', g.class_name + ', ' + g.subject_name), el('span', LABEL[g.component], 'rs-type'));
  ['draft', 'submitted', 'approved', 'returned'].forEach(s => {
    if (g.counts[s] > 0) head.append(el('span', g.counts[s] + ' ' + s, 'rs-status ' + s));
  });

  const body = el('div', '', 'rs-body');
  body.append(el('p', 'Teacher: ' + (g.teacher_name || 'not assigned'), 'muted'));

  const headRow = el('tr');
  ['Student', 'ID', 'Mark', 'Status', 'Note'].forEach(t => headRow.append(el('th', t)));
  const table = el('table', '', 'rs-table');
  table.append(headRow);
  g.marks.forEach(m => {
    const status = el('td');
    status.append(el('span', m.status, 'rs-status ' + m.status));
    const tr = el('tr');
    tr.append(el('td', m.full_name), el('td', m.login_id), el('td', m.score), status, el('td', m.return_note || ''));
    table.append(tr);
  });
  const scroll = el('div', '', 'rs-scroll');
  scroll.append(table);
  body.append(scroll);

  if (g.counts.submitted > 0) {
    const actions = el('div', '', 'rs-actions');
    actions.append(
      button('Approve all submitted', 'rs-approve', () => {
        if (confirm('Approve ' + g.counts.submitted + ' ' + LABEL[g.component] + ' mark(s)? Students will be able to see them.')) {
          decide(g, 'approve');
        }
      }),
      button('Return to teacher', 'rs-return', () => {
        const note = prompt('Note for the teacher (what should be corrected?):');
        if (note !== null) decide(g, 'return', note);
      })
    );
    body.append(actions);
  }

  item.append(head, body);
  return item;
}

async function load() {
  const data = await api('/api/management/marks?semesterId=' + select.value);
  const groups = [...data.groups].sort((a, b) =>
    Number(b.counts.submitted > 0) - Number(a.counts.submitted > 0));
  const waiting = groups.filter(g => g.counts.submitted > 0).length;

  document.getElementById('summary').textContent =
    waiting + ' waiting for review, ' + groups.length + ' in total';
  box.replaceChildren(...groups.map(renderGroup));
  if (!groups.length) box.append(el('p', 'No marks have been entered for this semester yet.', 'muted'));
}

run(async () => {
  const terms = await api('/api/management/terms');
  terms.semesters.forEach(s => {
    const option = el('option', s.year_name + ', ' + s.name + (s.is_current ? ' (current)' : ''));
    option.value = s.id;
    if (s.is_current) option.selected = true;
    select.append(option);
  });
  if (!terms.semesters.length) {
    document.getElementById('summary').textContent = 'No semesters yet';
    error.textContent = 'Add one on the Academic terms page.';
    return;
  }
  select.addEventListener('change', () => {
    message.textContent = '';
    run(load);
  });
  await load();
});
