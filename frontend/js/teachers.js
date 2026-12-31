const form = document.getElementById('teacherForm');
const message = document.getElementById('message');
const error = document.getElementById('error');
const searchBox = document.getElementById('search');
const filters = document.querySelectorAll('.tp-filter');
let teachers = [];
let filter = 'all';

async function run(task) {
  message.textContent = '';
  error.textContent = '';
  try { await task(); } catch (err) { error.textContent = err.message; }
}

function make(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function actionButton(label, onClick, extra = '') {
  const button = make('button', label, 'tp-btn ' + extra);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function toggleActive(t) {
  run(async () => {
    await api('/api/management/teachers/' + t.id, {
      method: 'PATCH',
      body: { active: !t.is_active }
    });
    await load();
  });
}

function removeTeacher(t) {
  if (!confirm('Permanently delete ' + t.full_name + ' and remove their class assignments? This cannot be undone.\n\nTo keep the records, use Deactivate instead.')) return;
  run(async () => {
    await api('/api/management/teachers/' + t.id, { method: 'DELETE' });
    message.textContent = t.full_name + ' was deleted.';
    await load();
  });
}

function render() {
  const q = searchBox.value.trim().toLowerCase();
  const list = teachers.filter(t =>
    (filter === 'all' || Boolean(t.is_active) === (filter === 'active')) &&
    (!q || t.full_name.toLowerCase().includes(q) || t.login_id.toLowerCase().includes(q)));

  const active = teachers.filter(t => t.is_active).length;
  document.getElementById('summary').textContent =
    teachers.length + ' registered, ' + active + ' active, ' + (teachers.length - active) + ' disabled';

  document.getElementById('empty').textContent = list.length ? ''
    : (teachers.length ? 'No teachers match your search or filter.' : 'No teachers registered yet. Add the first one above.');

  document.getElementById('teacherRows').replaceChildren(...list.map(t => {
    const status = document.createElement('td');
    status.append(make('span', t.is_active ? 'Active' : 'Disabled', 'tp-status' + (t.is_active ? '' : ' off')));

    const actions = make('div', '', 'tp-actions');
    actions.append(
      actionButton('Reset password', () => resetPassword(t.id, t.full_name)),
      actionButton(t.is_active ? 'Deactivate' : 'Activate', () => toggleActive(t)),
      actionButton('Delete', () => removeTeacher(t), 'delete')
    );
    const cell = document.createElement('td');
    cell.append(actions);

    const row = document.createElement('tr');
    row.append(make('td', t.full_name), make('td', t.login_id), status, cell);
    return row;
  }));
}

async function load() {
  teachers = await api('/api/management/teachers');
  render();
}

searchBox.addEventListener('input', render);

filters.forEach(button => button.addEventListener('click', () => {
  filter = button.dataset.filter;
  filters.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
  render();
}));

form.addEventListener('submit', (e) => {
  e.preventDefault();
  run(async () => {
    const result = await api('/api/management/teachers', {
      method: 'POST',
      body: { fullName: document.getElementById('fullName').value }
    });
    message.textContent = 'Registered. Login ID: ' + result.loginId + '. They log in with the default password and must change it.';
    form.reset();
    await load();
  });
});

run(load);
