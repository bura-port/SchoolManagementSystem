const message = document.getElementById('message');
const error = document.getElementById('error');
const cards = document.getElementById('cards');
const approveAll = document.getElementById('approveAll');
const STATUS_CLASS = { pending: 'submitted', approved: 'approved', rejected: 'returned' };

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

async function act(url, body, okText) {
  message.textContent = '';
  error.textContent = '';
  try {
    const result = await api(url, { method: 'POST', body: body || {} });
    message.textContent = okText(result);
    await load();
  } catch (err) { error.textContent = err.message; }
}

async function loadStatus() {
  const box = document.getElementById('regStatus');
  try {
    const s = await api('/api/management/promotions/status');
    box.textContent = s.message;
    box.className = 'rs-status ' + (s.open ? 'approved' : 'returned');
  } catch (err) { box.textContent = err.message; }
}

function requestCard(r) {
  const card = el('article', '', 'rs-card ' + r.status);
  card.append(
    el('span', r.status, 'rs-status ' + STATUS_CLASS[r.status]),
    el('strong', r.full_name),
    el('span', r.login_id, 'muted'),
    el('span', r.from_class + ' to ' + r.to_class, 'rs-move'),
    el('span', r.year_name, 'muted')
  );
  if (r.status === 'rejected' && r.note) card.append(el('span', 'Reason: ' + r.note));

  if (r.status === 'pending') {
    const actions = el('div', '', 'rs-actions');
    actions.append(
      button('Approve', 'rs-approve', () =>
        act('/api/management/promotions/' + r.id + '/approve', {}, () => r.full_name + ' was moved to ' + r.to_class + '.')),
      button('Reject', 'rs-return', () => {
        const note = prompt('Reason for the student (optional):');
        if (note !== null) act('/api/management/promotions/' + r.id + '/reject', { note }, () => 'Request rejected.');
      })
    );
    card.append(actions);
  }
  return card;
}

async function load() {
  loadStatus();
  try {
    const rows = await api('/api/management/promotions');
    const pending = rows.filter(r => r.status === 'pending').length;
    document.getElementById('summary').textContent = pending + ' waiting for you, ' + rows.length + ' in total';
    approveAll.disabled = !pending;
    cards.replaceChildren(...rows.map(requestCard));
    if (!rows.length) cards.append(el('p', 'No requests yet.', 'muted'));
  } catch (err) { error.textContent = err.message; }
}

approveAll.addEventListener('click', () => {
  if (confirm('Approve every pending request?')) {
    act('/api/management/promotions/approve-all', {}, r => r.count + ' request(s) approved.');
  }
});

load();
