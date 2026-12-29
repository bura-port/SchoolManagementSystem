const list = document.getElementById('list');
const summary = document.getElementById('summary');
const error = document.getElementById('error');
const searchBox = document.getElementById('search');
let applications = [];

const KIND = {
  grade8_certificate: 'Grade 8 certificate',
  grade6_certificate: 'Grade 6 certificate',
  transcript: 'Grade 7 and 8 transcript'
};

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function sizeText(n) {
  return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
}

function matches(a, q) {
  return [a.full_name, a.elementary_school, a.zone, a.woreda, a.kebele, a.phone, a.phone2, a.reference]
    .some(v => String(v || '').toLowerCase().includes(q));
}

function field(label, value) {
  const box = el('div');
  box.append(el('span', label), el('strong', value || '—'));
  return box;
}
function statusRow(a) {
  const names = { pending: 'Pending', accepted: 'Accepted', registered: 'Registered', rejected: 'Not accepted' };
  const row = el('div', undefined, 'file-row');
  row.append(el('strong', 'Status: ' + names[a.status || 'pending']));
  ['accepted', 'registered', 'rejected', 'pending'].forEach(status => {
    if (status === (a.status || 'pending')) return;
    const button = el('button', 'Mark ' + names[status]);
    button.type = 'button';
    button.addEventListener('click', async () => {
      if (!confirm('Mark ' + a.full_name + ' as ' + names[status] + '?')) return;
      error.textContent = '';
      try {
        await api('/api/management/applications/' + a.id + '/status', { method: 'PUT', body: { status } });
        load();
      } catch (err) { error.textContent = err.message; }
    });
    row.append(button);
  });
  return row;
}
function card(a) {
  const section = el('section', undefined, 'card app-card');

  const head = el('div', undefined, 'app-head');
  const title = el('h2', a.full_name);
  head.append(title, el('span', a.reference, 'badge'));
  const del = el('button', '🗑 Delete', 'danger');
  del.addEventListener('click', async () => {
    if (!confirm('Permanently delete the application of ' + a.full_name + ' and all of its documents? This cannot be undone.')) return;
    error.textContent = '';
    try {
      await api('/api/management/applications/' + a.id, { method: 'DELETE' });
      load();
    } catch (err) { error.textContent = err.message; }
  });
  head.append(del);
  section.append(head);

  const kv = el('div', undefined, 'kv');
  kv.append(
    field('Elementary school', a.elementary_school),
    field('Zone', a.zone),
    field('Woreda', a.woreda),
    field('Kebele', a.kebele),
    field('Phone', a.phone),
    field('Other phone', a.phone2),
    field('Applied on', String(a.created_at).slice(0, 16) + ' (UTC)')
  );
  section.append(kv);
    section.append(statusRow(a));

  a.files.forEach(f => {
    const row = el('div', undefined, 'file-row');
    const base = '/api/management/applications/' + a.id + '/files/' + f.id;

    const view = el('a', '👁 View', 'pill-link');
    view.href = base;
    view.target = '_blank';
    view.rel = 'noopener';
    const download = el('a', '⬇ Download', 'pill-link');
    download.href = base + '?download=1';

    row.append(
      el('strong', KIND[f.kind] || f.kind),
      el('span', f.original_name + ' · ' + sizeText(f.size), 'muted'),
      view,
      download
    );
    section.append(row);
  });
  return section;
}

function render() {
  const q = searchBox.value.trim().toLowerCase();
  const shown = applications.filter(a => !q || matches(a, q));
  list.replaceChildren();
  summary.textContent = shown.length + ' of ' + applications.length + ' application(s) shown.';
  if (!shown.length) {
    list.textContent = applications.length ? 'No applicant matches your search.' : 'No applications yet.';
    return;
  }
  shown.forEach(a => list.append(card(a)));
}

async function load() {
  try {
    applications = await api('/api/management/applications');
    render();
  } catch (err) { error.textContent = err.message; }
}

searchBox.addEventListener('input', render);
load();
// ---------- Open or close new applicant registration ----------
const applyState = document.getElementById('applyState');
const applyToggle = document.getElementById('applyToggle');
let applyOpen = true;

function showApplyState(open) {
  applyOpen = open;
  applyState.textContent = open ? 'OPEN' : 'CLOSED';
  applyToggle.textContent = open ? 'Close registration' : 'Open registration';
  applyToggle.disabled = false;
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
  .catch(err => { error.textContent = err.message; });
