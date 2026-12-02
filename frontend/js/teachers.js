const form = document.getElementById('teacherForm');
const message = document.getElementById('message');
const error = document.getElementById('error');
const searchBox = document.getElementById('search');
let teachers = [];

async function run(task) {
  message.textContent = '';
  error.textContent = '';
  try { await task(); } catch (err) { error.textContent = err.message; }
}

function render() {
  const q = searchBox.value.trim().toLowerCase();
  const list = teachers.filter(t =>
    !q || t.full_name.toLowerCase().includes(q) || t.login_id.toLowerCase().includes(q));

  const body = document.getElementById('teacherRows');
  body.replaceChildren();
  document.getElementById('empty').textContent = list.length
    ? ''
    : (q ? 'No teachers match your search.' : 'No teachers registered yet.');

  list.forEach(t => {
    const tr = document.createElement('tr');
    [t.full_name, t.login_id, t.is_active ? 'Active' : 'Disabled'].forEach(text => {
      const td = document.createElement('td');
      td.textContent = text;
      tr.append(td);
    });

    const td = document.createElement('td');
    td.append(actionMenu([
      {
        icon: '🔑', label: 'Reset password', className: 'secondary',
        onClick: () => resetPassword(t.id, t.full_name)
      },
      {
        icon: t.is_active ? '⏸' : '▶', label: t.is_active ? 'Deactivate' : 'Activate', className: 'warn',
        onClick: () => run(async () => {
          await api('/api/management/teachers/' + t.id, {
            method: 'PATCH',
            body: { active: !t.is_active }
          });
          load();
        })
      },
      {
        icon: '🗑', label: 'Delete', className: 'danger',
        onClick: () => {
          if (!confirm('Permanently delete ' + t.full_name + ' and remove their class assignments? This cannot be undone.\n\nTo keep the records, use Deactivate instead.')) return;
          run(async () => {
            await api('/api/management/teachers/' + t.id, { method: 'DELETE' });
            message.textContent = t.full_name + ' was deleted.';
            load();
          });
        }
      }
    ]));
    tr.append(td);
    body.append(tr);
  });
}

async function load() {
  teachers = await api('/api/management/teachers');
  render();
}

searchBox.addEventListener('input', render);

form.addEventListener('submit', (e) => {
  e.preventDefault();
  run(async () => {
    const result = await api('/api/management/teachers', {
      method: 'POST',
      body: { fullName: document.getElementById('fullName').value }
    });
    message.textContent = 'Registered. Login ID: ' + result.loginId + '. They log in with the default password and must change it.';
    form.reset();
    load();
  });
});

load();