const list = document.getElementById('list');
const summary = document.getElementById('summary');
const error = document.getElementById('error');
const searchBox = document.getElementById('search');
const statusFilter = document.getElementById('statusFilter');
let applications = [];
const opened = new Set(); // remembers which applicants are open

const KIND = {
  grade8_certificate: 'Grade 8 certificate',
  grade6_certificate: 'Grade 6 certificate',
  transcript: 'Grade 7 and 8 transcript'
};
const STATUS = { pending: 'Pending', accepted: 'Accepted', registered: 'Registered', rejected: 'Not accepted' };

function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

const sizeText = n => n < 1048576
  ? Math.max(1, Math.round(n / 1024)) + ' KB'
  : (n / 1048576).toFixed(1) + ' MB';

const statusOf = a => a.status || 'pending';

function matches(a, q) {
  return [a.full_name, a.elementary_school, a.zone, a.woreda, a.kebele, a.phone, a.phone2, a.reference]
    .some(v => String(v || '').toLowerCase().includes(q));
}

function field(label, value) {
  const box = el('div');
  box.append(el('span', label), el('strong', value || 'Not given'));
  return box;
}

function actionButton(label, onClick, extra = '') {
  const button = el('button', label, 'tp-btn ' + extra);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

async function change(question, path, options) {
  if (!confirm(question)) return;
  error.textContent = '';
  try {
    await api(path, options);
    await load();
  } catch (err) { error.textContent = err.message; }
}

function link(text, href, newTab) {
  const a = el('a', text, 'tp-btn');
  a.href = href;
  if (newTab) {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  return a;
}

function applicant(a) {
  const current = statusOf(a);
  const url = '/api/management/applications/' + a.id;

  const box = el('details', '', 'sf-item');
  box.open = opened.has(a.id);
  box.addEventListener('toggle', () => box.open ? opened.add(a.id) : opened.delete(a.id));

  const head = el('summary');
  head.append(
    el('strong', a.full_name),
    el('span', a.reference, 'sf-id'),
    el('span', STATUS[current] || current, 'tp-status ap-' + current),
    el('span', a.files.length + ' document(s)', 'sf-id')
  );

  const body = el('div', '', 'sf-body');

  const info = el('div', '', 'ap-info');
  info.append(
    field('Elementary school', a.elementary_school),
    field('Zone', a.zone),
    field('Woreda', a.woreda),
    field('Kebele', a.kebele),
    field('Phone', a.phone),
    field('Other phone', a.phone2),
    field('Applied on', String(a.created_at).slice(0, 16) + ' (UTC)')
  );
  body.append(info, el('h3', 'Documents', 'sf-class'));

  if (!a.files.length) body.append(el('p', 'No documents uploaded.', 'muted'));

  a.files.forEach(f => {
    const base = url + '/files/' + f.id;
    const text = el('div');
    text.append(el('strong', KIND[f.kind] || f.kind), el('span', f.original_name + ', ' + sizeText(f.size), 'muted'));

    const links = el('div', '', 'tp-actions');
    links.append(link('View', base, true), link('Download', base + '?download=1'));

    const row = el('div', '', 'sf-doc');
    row.append(text, links);
    body.append(row);
  });

  const actions = el('div', '', 'tp-actions sf-print');
  Object.keys(STATUS).filter(s => s !== current).forEach(status => {
    actions.append(actionButton('Mark ' + STATUS[status], () => change(
      'Mark ' + a.full_name + ' as ' + STATUS[status] + '?',
      url + '/status', { method: 'PUT', body: { status } })));
  });
  actions.append(actionButton('Delete', () => change(
    'Permanently delete the application of ' + a.full_name + ' and all of its documents? This cannot be undone.',
    url, { method: 'DELETE' }), 'delete'));
  body.append(actions);

  box.append(head, body);
  return box;
}

function render() {
  const q = searchBox.value.trim().toLowerCase();
  const shown = applications.filter(a =>
    (!statusFilter.value || statusOf(a) === statusFilter.value) && (!q || matches(a, q)));

  summary.textContent = shown.length + ' of ' + applications.length + ' application(s) shown';
  list.replaceChildren(...shown.map(applicant));
  if (!shown.length) {
    list.append(el('p', applications.length ? 'No applicant matches your search or filter.' : 'No applications yet.', 'muted'));
  }
}

async function load() {
  try {
    applications = await api('/api/management/applications');
    render();
  } catch (err) { error.textContent = err.message; }
}

searchBox.addEventListener('input', render);
statusFilter.addEventListener('change', render);
load();

// ---------- Open or close new applicant registration ----------
const applyState = document.getElementById('applyState');
const applyToggle = document.getElementById('applyToggle');
let applyOpen = true;
// Keep the box empty (same size) until the real state arrives, so nothing flickers
const applyPanel = document.querySelector('.ap-switch');
applyPanel.style.visibility = 'hidden';

function showApplyState(open) {
  applyOpen = open;
  applyState.textContent = open ? 'Open' : 'Closed';
  applyState.className = 'tp-status' + (open ? '' : ' off');
  applyToggle.textContent = open ? 'Close registration' : 'Open registration';
  applyToggle.disabled = false;
  applyPanel.style.visibility = '';
}

applyToggle.addEventListener('click', async () => {
  if (!confirm(applyOpen ? 'Close registration for new applicants?' : 'Open registration for new applicants?')) return;
  applyToggle.disabled = true;
  error.textContent = '';
  try {
    const data = await api('/api/management/apply-status', { method: 'PUT', body: { open: !applyOpen } });
    showApplyState(data.open);
  } catch (err) {
    error.textContent = err.message;
    applyToggle.disabled = false;
  }
});

api('/api/management/apply-status')
  .then(data => showApplyState(data.open))
  .catch(err => { error.textContent = err.message; applyPanel.style.visibility = ''; });
