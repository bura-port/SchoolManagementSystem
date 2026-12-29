const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function showError(text) {
  let box = document.getElementById('dashError');
  if (!box) {
    box = document.createElement('p');
    box.id = 'dashError';
    box.className = 'banner returned';
    document.querySelector('main').prepend(box);
  }
  box.textContent = text;
}

// Numbers count up slowly from 0
function countUp(el, target, duration) {
  if (reduceMotion || target === 0) { el.textContent = target; return; }
  const start = performance.now();
  function frame(now) {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(target * eased);
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // Safety: if the tab was in the background, still show the real number
  setTimeout(() => { el.textContent = target; }, duration + 400);
}

// Each card appears one after another, then its number counts up
function animateStat(numId, subId, value, subText, index) {
  const num = document.getElementById(numId);
  const sub = document.getElementById(subId);
  if (!num || !sub) return;
  const duration = 2200;
  setTimeout(() => {
    countUp(num, value, duration);
    setTimeout(() => {
      sub.textContent = subText;
      sub.classList.add('show');
    }, reduceMotion ? 0 : duration * 0.6);
  }, reduceMotion ? 0 : 500 + index * 300);
}

async function start() {
  let s;
  try {
    s = await api('/api/management/stats');
  } catch (err) {
    showError('Could not load the dashboard numbers: ' + err.message);
    return;
  }

  let requests = [];
  try {
    requests = await api('/api/management/promotions');
  } catch (err) { /* the numbers below still show */ }

  const pending = requests.filter(r => r.status === 'pending').length;
  const average = s.classes ? Math.round((s.students.total / s.classes) * 10) / 10 : 0;

  const badge = document.getElementById('yearBadge');
  if (badge) badge.textContent = s.year ? '📅 Academic year ' + s.year : '📅 No academic year started yet';

  animateStat('statStudents', 'subStudents', s.students.total, s.students.active + ' active this year', 0);
  animateStat('statTeachers', 'subTeachers', s.teachers.total, s.teachers.active + ' active', 1);
  animateStat('statClasses', 'subClasses', s.classes, average + ' students per class on average', 2);
  animateStat('statSubjects', 'subSubjects', s.subjects, s.assignments + ' teaching assignments', 3);
  animateStat('statRequests', 'subRequests', pending, 'waiting for approval', 4);

  const percent = s.students.total ? Math.round((s.students.active / s.students.total) * 100) : 0;
  document.getElementById('donut').style.setProperty('--p', percent);
  document.getElementById('donutText').textContent = percent + '%';
  document.getElementById('donutNote').textContent =
    s.students.active + ' active · ' + (s.students.total - s.students.active) + ' inactive students';
  document.getElementById('teacherNote').textContent =
    s.teachers.active + ' of ' + s.teachers.total + ' teachers active';

  document.getElementById('todoRequests').textContent = pending;
  api('/api/management/applications')
    .then(apps => {
      document.getElementById('todoApplicants').textContent =
        apps.filter(a => !a.status || a.status === 'pending').length;
    })
    .catch(() => {});

  const bySize = [...s.perClass].sort((a, b) => b.count - a.count);
  const describe = c => (c ? c.name + ' (' + c.count + ')' : '-');
  const facts = [
    ['Average students per class', average],
    ['Students per teacher', s.teachers.active ? Math.round(s.students.active / s.teachers.active) : '-'],
    ['Largest class', describe(bySize[0])],
    ['Smallest class', describe(bySize[bySize.length - 1])]
  ];
  document.getElementById('facts').replaceChildren(...facts.map(([label, value]) => {
    const row = document.createElement('div');
    row.className = 'fact';
    const name = document.createElement('span');
    name.textContent = label;
    const number = document.createElement('strong');
    number.textContent = value;
    row.append(name, number);
    return row;
  }));

  const box = document.getElementById('classBars');
  if (!box) return;
  box.replaceChildren();
  if (!s.perClass.length) {
    box.textContent = 'No classes yet.';
    return;
  }
  const sorted = typeof sortClasses === 'function' ? sortClasses(s.perClass) : s.perClass;
  const max = Math.max(...sorted.map(c => c.count), 1);
  const bars = [];
  sorted.forEach(c => {
    const row = document.createElement('div');
    row.className = 'bar-row';
    const name = document.createElement('span');
    name.textContent = c.name;
    const track = document.createElement('div');
    track.className = 'bar-track';
    const bar = document.createElement('div');
    bar.className = 'bar';
    track.append(bar);
    const num = document.createElement('strong');
    num.textContent = c.count;
    row.title = c.name + ': ' + c.count + ' of ' + s.students.total + ' students';
    row.append(name, track, num);
    box.append(row);
    bars.push([bar, (c.count / max) * 100]);
  });
  // The bars grow slowly once the cards have appeared
  setTimeout(() => {
    bars.forEach(([bar, pct]) => { bar.style.width = pct + '%'; });
  }, reduceMotion ? 0 : 2300);
}

start();
