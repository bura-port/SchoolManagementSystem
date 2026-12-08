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
// Flow: press "View my results" -> choose an academic year ->
// the class and marks of THAT year are shown and can be printed.
const show = (v) => (v === null || v === undefined ? '—' : v);

const viewBtn = document.getElementById('viewResultsBtn');
const panel = document.getElementById('resultsPanel');
const yearSelect = document.getElementById('yearSelect');
const yearHint = document.getElementById('yearHint');
const printBtn = document.getElementById('printBtn');
const printArea = document.getElementById('printArea');

let me = null;
let yearsLoaded = false;
let loadToken = 0; // ignores slow answers when the student changes the year quickly

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function metaItem(label, value) {
  const box = document.createElement('div');
  box.append(el('span', label), el('strong', value));
  return box;
}

function clearSheet() {
  loadToken++;
  printArea.hidden = true;
  printArea.replaceChildren();
  printBtn.hidden = true;
  error.textContent = '';
}

function semesterBlock(s) {
  const block = document.createElement('section');
  block.className = 'result-sem';
  block.append(el('h3', s.name));

  if (!s.subjects.length) {
    block.append(el('p', 'No approved marks for this semester yet.', 'muted'));
    return block;
  }

  const wrap = el('div', null, 'result-scroll');
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const head = document.createElement('tr');
  ['Subject', 'Assignment', 'Mid-exam', 'Final exam', 'Total', 'Grade']
    .forEach(t => head.append(cell(t, 'th')));
  thead.append(head);

  const tbody = document.createElement('tbody');
  s.subjects.forEach(x => {
    const tr = document.createElement('tr');
    tr.append(
      cell(x.name),
      cell(show(x.assignment)),
      cell(show(x.mid)),
      cell(show(x.final)),
      cell(show(x.total)),
      cell(x.grade || 'pending')
    );
    tbody.append(tr);
  });
  table.append(thead, tbody);
  wrap.append(table);
  block.append(wrap);

  block.append(el('p', s.average === null
    ? 'The total and grade appear when the assignment, mid-exam and final exam of a subject are all approved.'
    : 'Semester average: ' + s.average + ' (Grade ' + s.grade + ')'));

  return block;
}

// Builds the sheet for the chosen year. Everything shown (class, marks,
// ranks) comes from the server for THAT year, never from the current year.
function renderSheet(data) {
  const sheet = el('section', null, 'result-sheet');

  const head = el('div', null, 'result-head');
  head.append(el('h2', 'Buraticho School'), el('p', 'Student Result Report'));
  sheet.append(head);

  const meta = el('div', null, 'result-meta');
  const name = (data.student && data.student.full_name) || me.full_name;
  const loginId = (data.student && data.student.login_id) || me.login_id;
  meta.append(
    metaItem('Student name', name),
    metaItem('Student ID', loginId),
    metaItem('Academic year', data.academic_year.name),
    metaItem('Class in this year', data.class.name)
  );
  sheet.append(meta);

  // The student's rank in the class for the selected year.
  // - Both semesters complete: the year rank (with the year average).
  // - Otherwise: the rank from the latest semester that has one, and the
  //   line says which semester it comes from so it is not mistaken for a
  //   full-year rank.
  // - No rank exists for that year: nothing is shown.
  const y = data.years && data.years[0];
  let rankText = null;

  if (y && y.rank) {
    rankText = '🏆 ' +
      (y.average !== null ? 'Year average: ' + y.average + ' · ' : '') +
      'Rank in the class this year: ' + y.rank.position + ' of ' + y.rank.of;
  } else {
    const ranked = data.semesters.filter(s => s.rank);
    const last = ranked[ranked.length - 1];

    if (last) {
      rankText = '🏅 Rank in the class this year: ' + last.rank.position +
        ' of ' + last.rank.of + ' (' + last.name + ' results)';
    }
  }

  if (rankText) {
    sheet.append(el('p', rankText, 'result-year-summary'));
  }

  data.semesters.forEach(s => sheet.append(semesterBlock(s)));

  sheet.append(el('p', 'Printed on ' + new Date().toLocaleDateString(), 'result-foot'));

  printArea.replaceChildren(sheet);
  printArea.hidden = false;

  const hasMarks = data.semesters.some(s => s.subjects.length);
  printBtn.hidden = !hasMarks;
  yearHint.textContent = hasMarks
    ? 'Showing the class and marks of ' + data.academic_year.name + '.'
    : 'No marks have been approved for ' + data.academic_year.name + ' yet.';
}

async function loadResults(yearId) {
  clearSheet();
  const token = loadToken;
  yearHint.textContent = 'Loading…';

  try {
    const data = await api('/api/student/results?yearId=' + encodeURIComponent(yearId));
    if (token !== loadToken) return;
    renderSheet(data);
  } catch (err) {
    if (token !== loadToken) return;
    yearHint.textContent = '';
    error.textContent = err.message;
  }
}

async function loadYears() {
  yearSelect.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Choose an academic year';
  placeholder.disabled = true;
  placeholder.selected = true;
  yearSelect.append(placeholder);

  try {
    const data = await api('/api/student/result-years');
    data.years.forEach(y => {
      const option = document.createElement('option');
      option.value = y.id;
      option.textContent = y.name + ' — ' + y.class_name;
      yearSelect.append(option);
    });

    yearsLoaded = true;
    yearSelect.disabled = !data.years.length;
    yearHint.textContent = data.years.length
      ? 'Choose an academic year to see your class and marks for that year.'
      : 'You are not enrolled in any academic year yet.';
  } catch (err) {
    error.textContent = err.message;
  }
}

yearSelect.addEventListener('change', () => {
  if (yearSelect.value) loadResults(Number(yearSelect.value));
});

viewBtn.addEventListener('click', async () => {
  const opening = panel.hidden;
  panel.hidden = !opening;
  viewBtn.setAttribute('aria-expanded', String(opening));

  if (!opening) {
    clearSheet();
    yearSelect.selectedIndex = 0;
    return;
  }
  if (!yearsLoaded) await loadYears();
  yearSelect.focus();
});

printBtn.addEventListener('click', () => window.print());

async function start() {
  try {
    me = await api('/api/student/me');
  } catch (err) {
    location.href = '/';
    return;
  }
  document.getElementById('who').textContent = me.login_id;
  document.getElementById('studentName').textContent = me.full_name;
  document.getElementById('studentInfo').textContent =
    'Student ID: ' + me.login_id + ' · Current class: ' + me.class_name;

  loadNextClass();
}

start();
