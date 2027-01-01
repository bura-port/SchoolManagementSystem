const form = document.getElementById('annForm');
const message = document.getElementById('message');
const error = document.getElementById('error');
const list = document.getElementById('list');
const AUDIENCE = {
  public: 'Everyone',
  applicants: 'New applicants',
  all: 'Teachers and students',
  teachers: 'Teachers',
  students: 'Students'
};

function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function run(task) {
  message.textContent = '';
  error.textContent = '';
  try { await task(); } catch (err) { error.textContent = err.message; }
}

function post(a) {
  const meta = el('div', '', 'sy-meta');
  meta.append(
    el('span', AUDIENCE[a.audience] || a.audience, 'sy-tag'),
    el('span', String(a.created_at).slice(0, 10), 'muted')
  );

  const del = el('button', 'Delete', 'sy-danger');
  del.type = 'button';
  del.addEventListener('click', () => {
    if (!confirm('Delete "' + a.title + '"?')) return;
    run(async () => {
      await api('/api/management/announcements/' + a.id, { method: 'DELETE' });
      await load();
    });
  });

  const item = el('article', '', 'sy-post');
  item.append(el('strong', a.title), meta, el('p', a.body), del);
  return item;
}

async function load() {
  const rows = await api('/api/announcements');
  document.getElementById('summary').textContent = rows.length + ' announcement(s) posted';
  list.replaceChildren(...rows.map(post));
  if (!rows.length) list.append(el('p', 'Nothing posted yet.', 'muted'));
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  run(async () => {
    await api('/api/management/announcements', {
      method: 'POST',
      body: {
        title: document.getElementById('title').value,
        body: document.getElementById('body').value,
        audience: document.getElementById('audience').value
      }
    });
    message.textContent = 'Announcement posted.';
    form.reset();
    await load();
  });
});

run(load);
