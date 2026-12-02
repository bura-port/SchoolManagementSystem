const message = document.getElementById('message');
const error = document.getElementById('error');
const select = document.getElementById('semesterId');
const LABEL = { assignment: 'Assignment', mid: 'Mid-exam', final: 'Final exam' };

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function decide(group, action, note) {
  message.textContent = '';
  error.textContent = '';
  try {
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
    load();
  } catch (err) { error.textContent = err.message; }
}

function renderGroup(g) {
  const card = el('section', undefined, 'card');
  card.style.marginTop = '1rem';

  const head = el('div', undefined, 'row-head');
  head.append(el('h2', g.class_name + ' · ' + g.subject_name + ' · ' + LABEL[g.component]));
  const actions = el('div', undefined, 'row-actions');
  if (g.counts.submitted > 0) {
    const approve = el('button', 'Approve all submitted');
    approve.addEventListener('click', () => {
      if (confirm('Approve ' + g.counts.submitted + ' ' + LABEL[g.component] + ' mark(s)? Students will be able to see them.')) {
        decide(g, 'approve');
      }
    });
    const back = el('button', 'Return to teacher', 'secondary');
    back.addEventListener('click', () => {
      const note = prompt('Note for the teacher (what should be corrected?):');
      if (note === null) return;
      decide(g, 'return', note);
    });
    actions.append(approve, back);
  }
  head.append(actions);
  card.append(head);

  card.append(el('p', 'Teacher: ' + (g.teacher_name || 'not assigned'), 'muted'));

  const chips = el('div', undefined, 'chips');
  ['draft', 'submitted', 'approved', 'returned'].forEach(s => {
    if (g.counts[s] > 0) chips.append(el('span', g.counts[s] + ' ' + s, 'status ' + s));
  });
  card.append(chips);

  const details = el('details');
  details.append(el('summary', 'View marks'));
  const table = el('table');
  const headRow = el('tr');
  ['Student', 'ID', 'Mark', 'Status', 'Note'].forEach(t => headRow.append(el('th', t)));
  table.append(headRow);
  g.marks.forEach(m => {
    const tr = el('tr');
    tr.append(el('td', m.full_name), el('td', m.login_id), el('td', m.score));
    const statusTd = el('td');
    statusTd.append(el('span', m.status, 'status ' + m.status));
    tr.append(statusTd, el('td', m.return_note || ''));
    table.append(tr);
  });
  details.append(table);
  card.append(details);
  return card;
}

async function load() {
  const box = document.getElementById('groups');
  box.replaceChildren();
  const data = await api('/api/management/marks?semesterId=' + select.value);
  if (!data.groups.length) {
    box.textContent = 'No marks have been entered for this semester yet.';
    return;
  }
  data.groups.forEach(g => box.append(renderGroup(g)));
}

async function start() {
  const terms = await api('/api/management/terms');
  terms.semesters.forEach(s => {
    const option = el('option', s.year_name + ' · ' + s.name + (s.is_current ? ' (current)' : ''));
    option.value = s.id;
    if (s.is_current) option.selected = true;
    select.append(option);
  });
  if (!terms.semesters.length) {
    error.textContent = 'No semesters exist yet. Add one on the Academic terms page.';
    return;
  }
  select.addEventListener('change', load);
  load();
}
start();