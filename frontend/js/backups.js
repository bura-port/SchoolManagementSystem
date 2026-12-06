const message = document.getElementById('message');
const error = document.getElementById('error');
const createBtn = document.getElementById('createBtn');

function sizeText(n) {
  return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
}

async function load() {
  const rows = await api('/api/management/backups');
  const body = document.getElementById('rows');
  body.replaceChildren();
  document.getElementById('empty').textContent = rows.length ? '' : 'No backups yet.';
  rows.forEach(b => {
    const tr = document.createElement('tr');
    [b.name, b.kind, sizeText(b.size), new Date(b.time).toLocaleString()].forEach(text => {
      const td = document.createElement('td');
      td.textContent = text;
      tr.append(td);
    });
    const td = document.createElement('td');
    const link = document.createElement('a');
    link.className = 'pill-link';
    link.textContent = '⬇ Download';
    link.href = '/api/management/backups/' + encodeURIComponent(b.name);
    link.setAttribute('download', b.name);
    td.append(link);
    tr.append(td);
    body.append(tr);
  });
}

createBtn.addEventListener('click', async () => {
  message.textContent = '';
  error.textContent = '';
  createBtn.disabled = true;
  try {
    const result = await api('/api/management/backups', { method: 'POST' });
    message.textContent = 'Backup created: ' + result.name;
    load();
  } catch (err) { error.textContent = err.message; }
  createBtn.disabled = false;
});

load();