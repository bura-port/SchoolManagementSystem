// Colour theme for the student portal
document.body.dataset.portal = 'student';
const themeLink = document.createElement('link');
themeLink.rel = 'stylesheet';
themeLink.href = '/css/theme.css';
document.head.append(themeLink);

const error = document.getElementById('error');
const fab = document.getElementById('regFab');
const modal = document.getElementById('regModal');

function cell(text, tag) {
  const el = document.createElement(tag || 'td');
  el.textContent = text;
  return el;
}

function classNumber(name) {
  const m = /\d+/.exec(String(name));
  return m ? parseInt(m[0], 10) : Infinity;
}
function sortClasses(list) {
  return [...list].sort((a, b) => {
    const x = classNumber(a.name);
    const y = classNumber(b.name);
    if (x !== y) return x < y ? -1 : 1;
    return String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' });
  });
}

// ---------- Register for the next class ----------
function openModal() { modal.hidden = false; }
function closeModal() { modal.hidden = true; }
fab.addEventListener('click', openModal);
document.getElementById('regClose').addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

async function loadNextClass() {
  const banner = document.getElementById('regBanner');
  let data;
  try {
    data = await api('/api/student/next-class');
  } catch (err) { return; }

  banner.hidden = true;
  banner.className = 'banner no-print';
  fab.hidden = true;

  // No year started yet, or a Grade 12 student: show nothing
  if (!data.year || data.finished) return;

  const req = data.request;
  let text = '', kind = '';
  if (req && req.status === 'pending') {
    text = '⏳ Your request to join ' + req.to_class + ' for ' + data.year.name + ' is waiting for management approval.';
    kind = 'submitted';
  } else if (req && req.status === 'approved' && data.registered) {
    text = '✅ You are registered for ' + data.year.name + ' in ' + data.currentClass + '. Your student ID stays the same.';
    kind = 'approved';
  } else if (req && req.status === 'rejected') {
    text = '↩ Your last request was not approved' + (req.note ? ': ' + req.note : '') + '. You can send a new one.';
    kind = 'returned';
  } else if (data.noClasses) {
    text = 'Registration for ' + data.year.name + ' is open, but management has not created a class for Grade ' + data.nextGrade + ' yet.';
    kind = 'submitted';
  }
  if (text) {
    banner.textContent = text;
    banner.classList.add(kind);
    banner.hidden = false;
  }

  if (data.eligible) {
    document.getElementById('regInfo').textContent =
      'A new academic year (' + data.year.name + ') has started. You can apply for a class of the next grade only. Your student ID stays the same.';
    const select = document.getElementById('regClass');
    select.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose your class';
    placeholder.disabled = true;
    placeholder.selected = true;
    select.append(placeholder);
    sortClasses(data.classes).forEach(c => {
      const option = document.createElement('option');
      option.value = c.id;
      option.textContent = c.name;
      select.append(option);
    });
    fab.hidden = false;
  }
}

document.getElementById('regForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('regMsg');
  const err = document.getElementById('regErr');
  msg.textContent = '';
  err.textContent = '';
  try {
    await api('/api/student/next-class', {
      method: 'POST',
      body: { classId: Number(document.getElementById('regClass').value) }
    });
    closeModal();
    loadNextClass();
  } catch (e2) { err.textContent = e2.message; }
});

// ---------- Results ----------
const show = (v) => (v === null || v === undefined ? '—' : v);

function semesterCard(s) {
  const card = document.createElement('section');
  card.className = 'card';
  card.style.marginTop = '1rem';

  const title = document.createElement('h2');
  title.textContent = s.year + ' · ' + s.name;
  card.append(title);

  const wrap = document.createElement('div');
  wrap.style.overflowX = 'auto';
  const table = document.createElement('table');
  const head = document.createElement('tr');
  ['Subject', 'Assignment', 'Mid-exam', 'Final exam', 'Total', 'Grade'].forEach(t => head.append(cell(t, 'th')));
  table.append(head);
  s.subjects.forEach(x => {
    const tr = document.createElement('tr');
    tr.append(cell(x.name), cell(show(x.assignment)), cell(show(x.mid)), cell(show(x.final)),
      cell(x.total), cell(x.grade || 'pending'));
    table.append(tr);
  });
  wrap.append(table);
  card.append(wrap);

  const summary = document.createElement('p');
  const strong = document.createElement('strong');
  strong.textContent = s.average === null
    ? 'The total and grade appear when the assignment, mid-exam and final exam of a subject are all approved.'
    : 'Semester average: ' + s.average + ' (Grade ' + s.grade + ')';
  summary.append(strong);
  card.append(summary);

  if (s.rank) {
    const rank = document.createElement('p');
    rank.textContent = '🏅 Your rank in class this semester: ' + s.rank.position + ' of ' + s.rank.of;
    card.append(rank);
  }
  return card;
}

async function start() {
  let me;
  try {
    me = await api('/api/student/me');
  } catch (err) {
    location.href = '/';
    return;
  }
  document.getElementById('who').textContent = me.login_id;
  document.getElementById('studentName').textContent = me.full_name;
  document.getElementById('studentInfo').textContent = 'Student ID: ' + me.login_id + ' · Class: ' + me.class_name;

  loadNextClass();

  const box = document.getElementById('results');
  try {
    const data = await api('/api/student/results');
    if (!data.semesters.length) {
      box.textContent = 'No results have been published for you yet. Each mark appears here after management approves it.';
      return;
    }

    data.years.forEach(y => {
      const card = document.createElement('section');
      card.className = 'card';
      card.style.marginTop = '1rem';
      const h = document.createElement('h2');
      h.textContent = '🏆 Academic year ' + y.name;
      const p = document.createElement('p');
      p.textContent = 'Year average: ' + y.average + ' · Your rank in class: ' + y.rank.position + ' of ' + y.rank.of;
      card.append(h, p);
      box.append(card);
    });

    data.semesters.forEach(s => box.append(semesterCard(s)));
  } catch (err) { error.textContent = err.message; }
}

document.getElementById('printBtn').addEventListener('click', () => window.print());
start();