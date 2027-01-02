async function logout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch (e) {}
  location.replace('/');
}

// If the browser brings back a page from its memory (Back button), load it
// again so the server can check whether you are still logged in.
window.addEventListener('pageshow', (e) => {
  if (e.persisted && location.pathname.startsWith('/pages/')) location.reload();
});

const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = document.getElementById('error');
    errorBox.textContent = '';
    try {
      const result = await api('/api/auth/login', {
        method: 'POST',
        body: {
          loginId: document.getElementById('loginId').value,
          password: document.getElementById('password').value
        }
      });
      location.href = result.redirect;
    } catch (err) {
      errorBox.textContent = err.message;
    }
  });
}

const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) logoutBtn.addEventListener('click', logout);

// While a page is open it tells the server "still here" every minute.
// If the account was used somewhere else, this page is signed out.
if (!loginForm) {
  setInterval(() => { api('/api/auth/me').catch(() => {}); }, 60000);
}

// ---------- Responsive layer: loaded last so it wins over the other styles ----------
(function responsiveLayer() {
  if (!location.pathname.startsWith('/pages/')) return;

  function addMenuButton() {
      // ☰ Menu button for tablets and phones (only pages that have a menu)
      const bar = document.querySelector('.topbar');
      const menu = bar && bar.querySelector('nav');
      if (!bar || !menu || !menu.children.length) return;
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'nav-toggle';
      toggle.textContent = ' Menu';
      toggle.setAttribute('aria-expanded', 'false');
      toggle.addEventListener('click', () => {
        const open = bar.classList.toggle('nav-open');
        toggle.setAttribute('aria-expanded', String(open));
      });
      bar.insertBefore(toggle, bar.firstChild);
  }

  function apply() {
    // The server already adds this file to admin pages: do not load it twice
    if (document.querySelector('link[href="/css/responsive.css"]')) return addMenuButton();
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/css/responsive.css';
    css.addEventListener('load', addMenuButton);
    document.head.append(css);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
})();

// ---------- Extras on every logged-in page ----------
(function sharedExtras() {
  const path = location.pathname;
  if (!path.startsWith('/pages/')) return;

  if (!document.querySelector('link[href="/css/features.css"]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/css/features.css';
    document.head.append(css);
  }

  // 🔑 Password link: everyone can change their own password
  const right = document.querySelector('.topbar > span');
  const logoutButton = document.getElementById('logoutBtn');
  if (right && logoutButton && !path.startsWith('/pages/shared/')) {
    const pw = document.createElement('a');
    pw.href = '/pages/shared/change-password.html';
    pw.className = 'pw-link';
    pw.textContent = ' Password';
    right.insertBefore(pw, logoutButton);
  }

  // 📢 Announcements card at the top of the teacher and student home pages
  async function announcements() {
    const main = document.querySelector('main');
    if (!main) return;
    let rows;
    try { rows = await api('/api/announcements'); } catch (e) { return; }
    if (!rows.length) return;

    const box = document.createElement('section');
    box.className = 'card announce no-print';
    const h = document.createElement('h2');
    h.textContent = '📢 Announcements';
    box.append(h);
    rows.forEach(a => {
      const item = document.createElement('div');
      item.className = 'announce-item';
      const title = document.createElement('strong');
      title.textContent = a.title;
      const date = document.createElement('span');
      date.className = 'muted';
      date.textContent = ' · ' + String(a.created_at).slice(0, 10);
      const body = document.createElement('p');
      body.textContent = a.body;
      item.append(title, date, body);
      box.append(item);
    });
    main.prepend(box);
  }

  // 🗓 The student's own attendance
  async function attendance() {
    const main = document.querySelector('main');
    if (!main) return;
    let data;
    try { data = await api('/api/student/attendance'); } catch (e) { return; }
    if (!data || !data.total) return;

    const box = document.createElement('section');
    box.className = 'card no-print';
    box.style.marginTop = '1rem';
    const h = document.createElement('h2');
    h.textContent = '🗓 My attendance';
    const sum = document.createElement('p');
    sum.textContent = 'Present ' + data.present + ' · Absent ' + data.absent + ' · Late ' + data.late +
      ' · Excused ' + data.excused + '  (' + data.percent + '% attendance)';
    box.append(h, sum);

    const wrap = document.createElement('div');
    wrap.style.overflowX = 'auto';
    const table = document.createElement('table');
    const head = document.createElement('tr');
    ['Subject', 'Present', 'Absent', 'Late', 'Excused'].forEach(t => {
      const th = document.createElement('th');
      th.textContent = t;
      head.append(th);
    });
    table.append(head);
    data.subjects.forEach(s => {
      const tr = document.createElement('tr');
      [s.name, s.present, s.absent, s.late, s.excused].forEach(v => {
        const td = document.createElement('td');
        td.textContent = v;
        tr.append(td);
      });
      table.append(tr);
    });
    wrap.append(table);
    box.append(wrap);

    if (data.recent.length) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'Recent absences and late arrivals: ' +
        data.recent.map(r => r.date + ' ' + r.subject + ' (' + r.status + ')').join(' · ');
      box.append(p);
    }
    main.append(box);
  }

  if (path === '/pages/teacher/my-classes.html' || path === '/pages/student/results.html') announcements();
  if (path === '/pages/student/results.html') attendance();
})();
