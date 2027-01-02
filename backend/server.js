require('dotenv').config();

const initializeMoreSchema = require('./config/more-schema');
const initDb = require('./config/initDb');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const path = require('path');
const fs = require('fs');

const db = require('./config/database');
const backups = require('./services/backupService');
const errorHandler = require('./middleware/errorHandler');

// ---------- Refuse to start with a weak session secret ----------
const secret = String(process.env.SESSION_SECRET || '');
if (secret.length < 20 || /^change-this/i.test(secret)) {
  console.error(
    'Set your own long random SESSION_SECRET (at least 20 characters) in .env. ' +
    'The example value from .env.example is not allowed.'
  );
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;

// Number of proxies in front of this server (tunnel / reverse proxy).
// Express then works out the real client IP from X-Forwarded-For correctly.
// Set TRUST_PROXY=0 if people connect straight to this server.
const trustProxy = Number(process.env.TRUST_PROXY === undefined ? 1 : process.env.TRUST_PROXY);
app.set('trust proxy', Number.isFinite(trustProxy) ? trustProxy : 1);

// Security and request parsing
// "upgrade-insecure-requests" and HSTS make browsers fetch the CSS/JS over
// https. If the site is opened over plain http (or through a proxy that
// does not forward https), every stylesheet, script and API call then fails.
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: { 'upgrade-insecure-requests': null }
  },
  strictTransportSecurity: false
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Session configuration
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: 'auto',
    maxAge: 1000 * 60 * 60 * 2
  }
}));

// ---------- CSRF defence ----------
// Browsers label every request with Sec-Fetch-Site. A change (POST, PATCH,
// DELETE...) that comes from ANOTHER website is refused, even though the
// person is logged in here.
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

app.use('/api', (req, res, next) => {
  if (!SAFE_METHODS.has(req.method) && req.get('sec-fetch-site') === 'cross-site') {
    return res.status(403).json({ error: 'Cross-site requests are not allowed.' });
  }
  next();
});

// ---------- Session checks on every request ----------
// - Students and teachers: one active device at a time.
// - Management: the account must still exist and be active, so a
//   deactivated or deleted admin loses access immediately.
async function trackSession(req, res, next) {
  try {
    const user = req.session.user;

    if (!user) {
      return next();
    }

    const [rows] = await db.execute(
      'SELECT active_session_id, is_active, role FROM users WHERE id = ?',
      [user.id]
    );

    const row = rows[0];
    const isManager = user.role === 'management';

    const invalid =
      !row ||
      !row.is_active ||
      row.role !== user.role ||
      (!isManager && row.active_session_id !== req.sessionID);

    if (invalid) {
      return req.session.destroy(() => {
        if (req.path.startsWith('/api/')) {
          return res.status(401).json({
            error: 'You were signed out. Please log in again.'
          });
        }

        return res.redirect('/login.html');
      });
    }

    if (!isManager) {
      // Update last_seen at most once every 20 seconds
      await db.execute(
        `UPDATE users
         SET last_seen = NOW()
         WHERE id = ?
         AND (
           last_seen IS NULL
           OR last_seen < DATE_SUB(NOW(), INTERVAL 20 SECOND)
         )`,
        [user.id]
      );
    }

    next();

  } catch (error) {
    next(error);
  }
}

app.use(trackSession);

// ---------- Default password must be changed first ----------
// The pages already redirect, but the API must refuse too; otherwise
// someone could use the account without ever changing the default password.
const OPEN_BEFORE_PASSWORD_CHANGE = ['/auth/', '/health', '/public/'];

app.use('/api', (req, res, next) => {
  const user = req.session && req.session.user;

  if (
    user &&
    user.mustChange &&
    !OPEN_BEFORE_PASSWORD_CHANGE.some(p => req.path.startsWith(p))
  ) {
    return res.status(403).json({
      error: 'Please change your password first.',
      redirect: '/pages/shared/change-password.html'
    });
  }

  next();
});

// Logged-in pages must never be saved by the browser, so that Back after
// logout asks the server again (and gets sent to the login page).
app.use('/pages', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Page access protection
function pageGuard(role) {
  return (req, res, next) => {
    const user = req.session.user;

    if (!user || (role && user.role !== role)) {
      return res.redirect('/login.html');
    }

    if (role && user.mustChange) {
      return res.redirect('/pages/shared/change-password.html');
    }

    next();
  };
}

app.use('/pages/management', pageGuard('management'));
app.use('/pages/teacher', pageGuard('teacher'));
app.use('/pages/student', pageGuard('student'));
app.use('/pages/shared', pageGuard());
// Put the styles into every management page BEFORE the browser draws it,
// so the old layout never flashes while loading.
const MANAGEMENT_HEAD = ['theme', 'extras', 'features', 'responsive', 'admin-frame']
  .map(name => '<link rel="stylesheet" href="/css/' + name + '.css">')
  .join('') +
  '<style>body.booting .topbar>span{visibility:hidden;animation:reveal 0s 8s forwards}' +
  '@keyframes reveal{to{visibility:visible}}</style>';

// Colours drawn at once, before any stylesheet arrives, so no frame is white.
const FIRST_PAINT = '<style>@media screen{html{min-height:100%;background:#eef2ff}}' +
  '@media screen and (min-width:961px){html{background:linear-gradient(90deg,#1e1b4b 190px,#eef2ff 190px)}}</style>';

// The sidebar is sent already built, so the first frame is a complete page.
// frontend/js/management.js has the same list: change both together.
const MENU_GROUPS = [
  ['', [['Dashboard', 'dashboard']]],
  ['People', [['Teachers', 'teachers'], ['Students', 'students'], ['Student files', 'student-files'], ['Import', 'import'], ['New applicants', 'applicants']]],
  ['Teaching', [['Classes and subjects', 'classes-subjects'], ['Assignments', 'assignments'], ['Academic terms', 'terms'], ['Timetable', 'timetable'], ['Attendance', 'attendance']]],
  ['Results', [['Marks approval', 'marks-monitor'], ['Reports', 'reports'], ['Rank', 'rank'], ['Class requests', 'promotions'], ['Print lists', 'print-lists']]],
  ['System', [['Announcements', 'announcements'], ['Backups', 'backups'], ['Security', 'security']]]
];

function menuHtml(current) {
  return MENU_GROUPS.map(([title, links]) =>
    (title ? '<span class="nav-group">' + title + '</span>' : '') +
    links.map(([label, page]) =>
      '<a href="/pages/management/' + page + '.html"' + (current === '/' + page + '.html' ? ' class="active"' : '') +
      '><span class="icon" aria-hidden="true"></span>' + label + '</a>').join('')
  ).join('');
}

app.use('/pages/management', (req, res, next) => {
  if (!req.path.endsWith('.html')) return next();
  const file = path.join(__dirname, '..', 'frontend', 'pages', 'management', path.basename(req.path));
  fs.readFile(file, 'utf8', (err, html) => {
    if (err) return next();
    let page = html
      .replace('<head>', '<head>' + FIRST_PAINT)
      .replace('</head>', MANAGEMENT_HEAD +
        '<link rel="expect" blocking="render" href="#page-ready">' +
        '</head>')
      .replace('</body>', '<div id="page-ready"></div></body>')
      .replace('<nav id="nav"></nav>', '<nav id="nav">' + menuHtml(req.path) + '</nav>');
    // Hide only the account buttons until the script has arranged them
    if (html.includes('/js/management.js')) {
      page = page.replace(/<body(?: class="([^"]*)")?>/, (match, name) =>
        '<body class="' + (name ? name + ' ' : '') + 'booting" data-portal="management">');
    }
    res.type('html').send(page);
  });
});
// Serve frontend
const frontendDir = path.join(__dirname, '..', 'frontend');
console.log('Frontend folder:', frontendDir);
console.log('Folder exists:', fs.existsSync(frontendDir));
console.log('style.css exists:', fs.existsSync(path.join(frontendDir, 'css', 'style.css')));
app.use(express.static(frontendDir));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// API routes
app.use('/api/public', require('./routes/public.routes'));
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/management', require('./routes/management.routes'));
app.use('/api/student', require('./routes/student.routes'));
app.use('/api/teacher', require('./routes/teacher.routes'));

// Start server only after database initialization

async function startServer() {
  try {
    console.log('Connecting to MySQL...');

    // Step 0: Create the base tables and the first admin if they are missing
        for (let attempt = 1; ; attempt++) {
      try {
        await initDb();
        break;
      } catch (error) {
        if (error.code !== 'ER_CON_COUNT_ERROR' || attempt >= 10) throw error;
        console.log('Database is busy, trying again in 10 seconds...');
        await new Promise(resolve => setTimeout(resolve, 10000));
      }
    }

    // Step 1: Reset active sessions
    await db.execute(
      'UPDATE users SET active_session_id = NULL'
    );

    console.log('MySQL connected successfully.');

    // Step 2: Initialize additional database tables
    await initializeMoreSchema();

    console.log('Additional database schema initialized.');

    // Step 3: Register feature routes
    app.use('/api', require('./routes/features.routes'));

    // Step 4: Unknown API paths and errors.
    // These MUST come after every route, otherwise errors from the
    // feature routes skip the handler and Express prints stack traces
    // to the browser.
    app.use('/api', (req, res) => {
      res.status(404).json({ error: 'Not found' });
    });

    app.use(errorHandler);

    // Step 5: Start Express
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running at http://localhost:${PORT}`);

      backups.start();
    });

  } catch (error) {
    console.error('SERVER STARTUP FAILED:', error);
    process.exit(1);
  }
}

startServer();
process.on('SIGTERM', () => {
  db.close().finally(() => process.exit(0));
});
