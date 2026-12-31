const errBox = document.getElementById('error');
const pasteBox = document.getElementById('paste');
const previewCard = document.getElementById('previewCard');
const resultCard = document.getElementById('resultCard');
let classNames = new Map();
let validRows = [];
let created = [];

// Splits one line, understanding "quoted, values"
function parseLine(line, delim) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map(s => s.trim());
}

function parseText(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter(l => l.trim() !== '');
  if (!lines.length) return [];
  let delim = ',';
  if (clean.includes('\t')) delim = '\t';
  else if ((clean.match(/;/g) || []).length > (clean.match(/,/g) || []).length) delim = ';';

  const rows = lines.map(l => parseLine(l, delim));
  // Skip a header row such as "Full name, Class"
  const first = rows[0];
  if (first && (/^(full\s*)?name$/i.test(first[0]) || /^class/i.test(first[1] || ''))) rows.shift();
  return rows.map(r => ({ fullName: r[0] || '', className: r[1] || '' }));
}

function checkRow(r) {
  const name = r.fullName.replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 80) return 'The name must be 2 to 80 characters';
  if (!classNames.has(r.className.trim().toLowerCase())) return 'Class "' + r.className + '" not found';
  return '';
}

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text;
  return td;
}

function preview() {
  errBox.textContent = '';
  resultCard.hidden = true;
  const rows = parseText(pasteBox.value);
  if (!rows.length) {
    errBox.textContent = 'Paste the two columns, or choose a CSV file, first.';
    previewCard.hidden = true;
    return;
  }
  if (rows.length > 500) {
    errBox.textContent = 'Import at most 500 students at a time.';
    return;
  }

  const body = document.getElementById('previewRows');
  body.replaceChildren();
  validRows = [];
  rows.forEach((r, i) => {
    const problem = checkRow(r);
    const tr = document.createElement('tr');
    tr.className = problem ? 'bad-row' : 'ok-row';
      const result = cell('');
    const badge = document.createElement('span');
    badge.className = 'tp-status' + (problem ? ' bad' : '');
    badge.textContent = problem || 'Ready';
    result.append(badge);
    tr.append(cell(i + 1), cell(r.fullName), cell(r.className), result);
    body.append(tr);
    if (!problem) validRows.push(r);
  });

  document.getElementById('previewSummary').textContent =
    validRows.length + ' valid and ' + (rows.length - validRows.length) + ' with a problem.';
  document.getElementById('importBtn').disabled = validRows.length === 0;
  previewCard.hidden = false;
}

document.getElementById('previewBtn').addEventListener('click', preview);

document.getElementById('csvFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 1024 * 1024) {
    errBox.textContent = 'The file is too large. Use a list of at most 500 students.';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => { pasteBox.value = String(reader.result); preview(); };
  reader.readAsText(file);
});

document.getElementById('importBtn').addEventListener('click', async (e) => {
  const button = e.currentTarget;
  errBox.textContent = '';
  if (!validRows.length) return;
  if (!confirm('Register ' + validRows.length + ' student(s)?')) return;
  button.disabled = true;
  try {
    const result = await api('/api/management/students/import', { method: 'POST', body: { rows: validRows } });
    created = result.created;

    const body = document.getElementById('resultRows');
    body.replaceChildren();
    created.forEach(s => {
      const tr = document.createElement('tr');
      tr.append(cell(s.loginId), cell(s.fullName), cell(s.className));
      body.append(tr);
    });
    document.getElementById('resultSummary').textContent =
      created.length + ' student(s) registered.' + (result.skipped.length ? ' ' + result.skipped.length + ' row(s) were skipped.' : '');
    resultCard.hidden = false;
    previewCard.hidden = true;
    pasteBox.value = '';
    validRows = [];
  } catch (err) {
    errBox.textContent = err.message;
    button.disabled = false;
  }
});

document.getElementById('downloadBtn').addEventListener('click', () => {
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const csv = ['Student ID,Full name,Class']
    .concat(created.map(s => [s.loginId, s.fullName, s.className].map(q).join(',')))
    .join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'new-students.csv';
  document.body.append(a);
  a.click();
  a.remove();
});

async function start() {
  const classes = await api('/api/management/classes');
  classNames = new Map(classes.map(c => [c.name.trim().toLowerCase(), c.name]));
}
start();
