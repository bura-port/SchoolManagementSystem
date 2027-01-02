// Colour theme for the management portal
document.body.dataset.portal = 'management';
['/css/theme.css', '/css/extras.css'].forEach(href => {
    if (document.querySelector('link[href="' + href + '"]')) return; // already there
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.append(link);
});

const MENU = [
  ['', 'Dashboard', '/pages/management/dashboard.html'],
  ['', 'Classes and subjects', '/pages/management/classes-subjects.html'],
  ['', 'Teachers', '/pages/management/teachers.html'],
  ['', 'Students', '/pages/management/students.html'],
  ['', 'Student files', '/pages/management/student-files.html'],
  ['', 'Import', '/pages/management/import.html'],
  ['', 'Print lists', '/pages/management/print-lists.html'],
  ['', 'Assignments', '/pages/management/assignments.html'],
  ['', 'Academic terms', '/pages/management/terms.html'],
  ['', 'Timetable', '/pages/management/timetable.html'],
  ['', 'Marks approval', '/pages/management/marks-monitor.html'],
  ['', 'Reports', '/pages/management/reports.html'],
  ['', 'Rank', '/pages/management/rank.html'],
  ['', 'Class requests', '/pages/management/promotions.html'],
  ['', 'Attendance', '/pages/management/attendance.html'],
  ['', 'Announcements', '/pages/management/announcements.html'],
  ['', 'New applicants', '/pages/management/applicants.html'],
  ['', 'Backups', '/pages/management/backups.html'],
  ['', 'Security', '/pages/management/security.html']
];

const nav = document.getElementById('nav');
if (nav) {
  nav.replaceChildren(); // the server already drew the same menu: rebuild it here
  MENU.forEach(([icon, label, href]) => {
    const a = document.createElement('a');
    a.href = href;
    const iconSpan = document.createElement('span');
    iconSpan.className = 'icon';
    iconSpan.textContent = icon;
    iconSpan.setAttribute('aria-hidden', 'true');
    a.append(iconSpan, document.createTextNode(label));
    if (location.pathname === href) a.className = 'active';
    nav.append(a);
  });
}
// ---------- Group the menu links under headings ----------
if (nav) {
  const GROUPS = [
    ['People', ['Teachers', 'Students', 'Student files', 'Import', 'New applicants']],
    ['Teaching', ['Classes and subjects', 'Assignments', 'Academic terms', 'Timetable', 'Attendance']],
    ['Results', ['Marks approval', 'Reports', 'Rank', 'Class requests', 'Print lists']],
    ['System', ['Announcements', 'Backups', 'Security']]
  ];
  const links = [...nav.querySelectorAll('a')];
  GROUPS.forEach(([title, labels]) => {
    const heading = document.createElement('span');
    heading.className = 'nav-group';
    heading.textContent = title;
    nav.append(heading);
    labels.forEach(label => {
      const link = links.find(a => a.textContent === label);
      if (link) nav.append(link);
    });
  });
}
api('/api/auth/me').then(user => {
  if (user.role !== 'management') { location.href = '/login.html'; return; }
  const who = document.getElementById('who');
  if (who) who.textContent = user.loginId;
});

// ---------- Class order: by the number in the name, then A to Z ----------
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

// ---------- Circular action menu ----------
function closeMenus(except) {
  document.querySelectorAll('.radial.open').forEach(r => {
    if (r !== except) {
      r.classList.remove('open');
      r.firstElementChild.setAttribute('aria-expanded', 'false');
    }
  });
}
document.addEventListener('click', () => closeMenus());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });

// items: [{ icon, label, className, onClick }]
function actionMenu(items) {
  const wrap = document.createElement('div');
  wrap.className = 'radial';

  const main = document.createElement('button');
  main.type = 'button';
  main.className = 'radial-main';
  main.textContent = '+';
  main.title = 'Actions';
  main.setAttribute('aria-label', 'Actions');
  main.setAttribute('aria-expanded', 'false');
  main.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !wrap.classList.contains('open');
    closeMenus(wrap);
    wrap.classList.toggle('open', open);
    main.setAttribute('aria-expanded', String(open));
  });
  wrap.append(main);

  const radius = 84;
  items.forEach((item, i) => {
    const angle = items.length === 1 ? 180 : 140 + (80 * i) / (items.length - 1);
    const rad = (angle * Math.PI) / 180;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'radial-item ' + item.className;
    b.textContent = item.icon;
    b.title = item.label;
    b.setAttribute('aria-label', item.label);
    b.dataset.label = item.label;
    b.style.setProperty('--x', Math.round(radius * Math.cos(rad)) + 'px');
    b.style.setProperty('--y', Math.round(-radius * Math.sin(rad)) + 'px');
    b.style.setProperty('--i', i);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenus();
      item.onClick();
    });
    wrap.append(b);
  });
  return wrap;
}

// Sets a teacher or student back to the default password.
async function resetPassword(userId, name) {
  if (!confirm('Reset the password of ' + name + ' to the default password? They must choose a new one at their next login.')) return;
  try {
    await api('/api/management/users/' + userId + '/password', { method: 'PATCH' });
    alert('Done. ' + name + ' can log in with the default password and must change it.');
  } catch (err) {
    alert(err.message);
  }
}

// ---------- "All students" button (top right) and full-screen list ----------
(function allStudentsWindow() {
  const right = document.querySelector('.topbar > span');
  if (!right) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'all-btn';
  btn.textContent = ' All students';
  right.prepend(btn);

  const overlay = document.createElement('dialog');
  overlay.className = 'all-overlay';
  overlay.setAttribute('aria-label', 'All students');
  overlay.innerHTML =
    '<button type="button" class="all-close" aria-label="Close">Close</button>' +
    '<div class="all-body"><h1>All students</h1>' +
    '<div class="all-search">' +
    '<input type="search" placeholder="Search by name or ID" aria-label="Search all students"></div>' +
    '<p class="all-summary"></p><div class="all-content"></div></div>';
  document.body.append(overlay);

  const closeBtn = overlay.querySelector('.all-close');
  const searchInput = overlay.querySelector('input');
  const summary = overlay.querySelector('.all-summary');
  const content = overlay.querySelector('.all-content');
  let rows = [];

  function make(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function render() {
    const q = searchInput.value.trim().toLowerCase();
    const list = rows.filter(r =>
      !q || r.full_name.toLowerCase().includes(q) || r.login_id.toLowerCase().includes(q));
    content.replaceChildren();
    summary.textContent = list.length + ' student record(s) shown. Students are grouped by academic year and class.';

    if (!list.length) {
      content.textContent = 'No students found.';
      return;
    }

    const years = new Map();
    list.forEach(r => {
      if (!years.has(r.year_name)) years.set(r.year_name, []);
      years.get(r.year_name).push(r);
    });

    years.forEach((items, yearName) => {
      const card = make('section', undefined, 'year-card');
      const head = make('div', undefined, 'year-head');
      head.append(make('h2', yearName), make('span', items.length + ' students', 'count-badge'));
      card.append(head);

      const byClass = new Map();
      items.forEach(r => {
        if (!byClass.has(r.class_name)) byClass.set(r.class_name, []);
        byClass.get(r.class_name).push(r);
      });

      sortClasses([...byClass.keys()].map(name => ({ name }))).forEach(({ name }) => {
        const students = byClass.get(name);
        const block = make('div', undefined, 'class-block');
        const line = make('div', undefined, 'class-line');
        line.append(make('h3', name), make('span', students.length, 'count-badge'));
        const pills = make('div', undefined, 'pill-list');
        students.forEach(s => {
          pills.append(make('span', s.full_name + ' (' + s.login_id + ')', 'pill' + (s.is_active ? '' : ' off')));
        });
        block.append(line, pills);
        card.append(block);
      });
      content.append(card);
    });
  }

  async function open() {
    if (overlay.open) return;
    document.body.classList.add('no-scroll');
    overlay.showModal();
    overlay.scrollTop = 0;
    closeBtn.focus({ preventScroll: true });
    searchInput.value = '';
    summary.textContent = '';
    content.textContent = 'Loading...';
    try {
      rows = await api('/api/management/students/all');
      render();
    } catch (err) {
      content.textContent = err.message;
    }
  }

  btn.addEventListener('click', open);
  closeBtn.addEventListener('click', () => overlay.close());
  // The browser fires "close" for the X button and for the Esc key
  overlay.addEventListener('close', () => {
    document.body.classList.remove('no-scroll');
    btn.focus({ preventScroll: true });
  });
  searchInput.addEventListener('input', render);
})();
// ---------- One "Account" button: All students, Password, Log out ----------
(function accountMenu() {
  const right = document.querySelector('.topbar > span');
  if (!right) return;
  const items = right.querySelectorAll('.all-btn, .pw-link, #logoutBtn');
  if (!items.length) return;

  const menu = document.createElement('details');
  menu.className = 'account';
  const button = document.createElement('summary');
  button.textContent = 'Account ';
  const list = document.createElement('div');
  list.className = 'account-menu';
  list.append(...items);
  menu.append(button, list);
  right.append(menu);

  // Close after choosing, clicking outside or pressing Esc
  list.addEventListener('click', () => { menu.open = false; });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.open = false; });
})(); 
// ---------- Keep the sidebar scrolled where you left it ----------
if (nav) {
  nav.scrollTop = Number(sessionStorage.getItem('menuScroll')) || 0;
  nav.addEventListener('scroll', () => sessionStorage.setItem('menuScroll', nav.scrollTop));
}
// ---------- The mouse wheel over the sidebar moves ONLY the sidebar ----------
if (nav) {
  nav.addEventListener('wheel', (e) => {
    if (e.ctrlKey || !window.matchMedia('(min-width: 961px)').matches) return; // zoom and phones: unchanged
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? nav.clientHeight : 1;
    nav.scrollTop += e.deltaY * unit;
  }, { passive: false });
}
// The menu and buttons are ready: show the page
document.body.classList.remove('booting');
