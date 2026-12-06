const form = document.getElementById('annForm');
const message = document.getElementById('message');
const error = document.getElementById('error');
const list = document.getElementById('list');
const AUDIENCE = {
  public: '🌍 Everyone (welcome page)',
  applicants: '📝 New applicants',
  all: '👥 Teachers and students',
  teachers: '🍎 Teachers',
  students: '🎓 Students'
};

async function load() {
  const rows = await api('/api/announcements');
  list.replaceChildren();
  if (!rows.length) {
    list.textContent = 'Nothing posted yet.';
    return;
  }
  rows.forEach(a => {
    const item = document.createElement('div');
    item.className = 'announce-item';

    const title = document.createElement('strong');
    title.textContent = a.title;
    const meta = document.createElement('span');
    meta.className = 'badge';
    meta.textContent = AUDIENCE[a.audience] || a.audience;
    const date = document.createElement('span');
    date.className = 'muted';
    date.textContent = ' ' + String(a.created_at).slice(0, 10) + ' ';

    const del = document.createElement('button');
    del.textContent = '🗑 Delete';
    del.className = 'danger';
    del.addEventListener('click', async () => {
      if (!confirm('Delete this announcement?')) return;
      await api('/api/management/announcements/' + a.id, { method: 'DELETE' });
      load();
    });

    const body = document.createElement('p');
    body.textContent = a.body;
    item.append(title, document.createTextNode(' '), meta, date, del, body);
    list.append(item);
  });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  message.textContent = '';
  error.textContent = '';
  try {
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
    load();
  } catch (err) { error.textContent = err.message; }
});

load();