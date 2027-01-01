const error = document.getElementById('error');

async function load() {
  error.textContent = '';
  try {
    const rows = await api('/api/management/security');
    const body = document.getElementById('rows');
    body.replaceChildren();
    document.getElementById('empty').textContent = rows.length ? '' : 'Nobody is locked right now.';

    rows.forEach(r => {
      const tr = document.createElement('tr');
      const who = document.createElement('td');
      who.textContent = r.label;
      const left = document.createElement('td');
      left.textContent = r.minutes + ' more minute(s)';
      const action = document.createElement('td');
      const btn = document.createElement('button');
           btn.className = 'sy-plain';
      btn.textContent = 'Unlock';
      btn.addEventListener('click', async () => {
        try {
          await api('/api/management/security/unlock', { method: 'POST', body: { key: r.key } });
          load();
        } catch (err) { error.textContent = err.message; }
      });
      action.append(btn);
      tr.append(who, left, action);
      body.append(tr);
    });
  } catch (err) { error.textContent = err.message; }
}

document.getElementById('refreshBtn').addEventListener('click', load);
document.getElementById('unlockAllBtn').addEventListener('click', async () => {
  if (!confirm('Unlock everyone?')) return;
  try {
    await api('/api/management/security/unlock', { method: 'POST', body: { key: '*' } });
    load();
  } catch (err) { error.textContent = err.message; }
});

load();
