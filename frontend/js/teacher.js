// Colour theme for the teacher portal
document.body.dataset.portal = 'teacher';
const themeLink = document.createElement('link');
themeLink.rel = 'stylesheet';
themeLink.href = '/css/theme.css';
document.head.append(themeLink);

const MENU = [
  ['🏫', 'My classes', '/pages/teacher/my-classes.html'],
  ['📅', 'Timetable', '/pages/teacher/timetable.html'],
  ['🗓', 'Attendance', '/pages/teacher/attendance.html'],
  ['📋', 'Submissions', '/pages/teacher/submissions.html']
];

const nav = document.getElementById('nav');
if (nav) {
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

api('/api/auth/me').then(user => {
  if (user.role !== 'teacher') { location.href = '/login.html'; return; }
  const who = document.getElementById('who');
  if (who) who.textContent = user.loginId;
});