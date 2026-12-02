const message = document.getElementById('message');
const error = document.getElementById('error');
const STATUS_CLASS = { pending: 'submitted', approved: 'approved', rejected: 'returned' };

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text;
  return td;
}

function button(text, className, onClick) {
  const b = document.createElement('button');
  b.textContent = text;
  b.className = className;
  b.addEventListener('click', onClick);
  return b;
}

async function act(url, body, okText) {
  message.textContent = '';
  error.textContent = '';
  try {
    const result = await api(url, { method: 'POST', body: body || {} });
    message.textContent = okText(result);
    load();
  } catch (err) { error.textContent = err.message; }
}

// Says whether registration is open for students, and why
async function loadStatus() {
  const box = document.getElementById('regStatus');
  try {
    const s = await api('/api/management/promotions/status');
    box.textContent = (s.open ? '🟢 ' : '🔴 ') + s.message + (s.pending ? '  ·  ' + s.pending + ' request(s) waiting for you.' : '');
    box.className = 'banner ' + (s.open ? 'approved' : 'returned');
  } catch (err) {
    box.textContent = err.message;
  }
}

async function load() {
  loadStatus();
  const rows = await api('/api/management/promotions');
  const body = document.getElementById('rows');
  body.replaceChildren();
  document.getElementById('empty').textContent = rows.length ? '' : 'No requests yet.';

  rows.forEach(r => {
    const tr = document.createElement('tr');
    tr.append(cell(r.full_name), cell(r.login_id), cell(r.from_class), cell(r.to_class), cell(r.year_name));

    const statusTd = document.createElement('td');
    const chip = document.createElement('span');
    chip.className = 'status ' + STATUS_CLASS[r.status];
    chip.textContent = r.status;
    statusTd.append(chip);
    if (r.status === 'rejected' && r.note) statusTd.append(' · ' + r.note);
    tr.append(statusTd);

    const actionTd = document.createElement('td');
    if (r.status === 'pending') {
      const actions = document.createElement('div');
      actions.className = 'row-actions';
      actions.append(
        button('✅ Approve', 'secondary', () =>
          act('/api/management/promotions/' + r.id + '/approve', {}, () => r.full_name + ' was moved to ' + r.to_class + '.')),
        button('✖ Reject', 'danger', () => {
          const note = prompt('Reason for the student (optional):');
          if (note === null) return;
          act('/api/management/promotions/' + r.id + '/reject', { note }, () => 'Request rejected.');
        })
      );
      actionTd.append(actions);
    }
    tr.append(actionTd);
    body.append(tr);
  });
}

document.getElementById('approveAll').addEventListener('click', () => {
  if (!confirm('Approve every pending request?')) return;
  act('/api/management/promotions/approve-all', {}, (r) => r.count + ' request(s) approved.');
});

load();