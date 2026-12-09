// Printable file of ONE student: details, class history and documents.
const sheet = document.getElementById('sheet');
const errorBox = document.getElementById('error');
const printBtn = document.getElementById('printBtn');

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function metaItem(label, value) {
  const box = el('div');
  box.append(el('span', label), el('strong', value || '—'));
  return box;
}

function table(headers, rows) {
  const t = el('table', undefined, 'pf-table');
  const head = document.createElement('tr');
  headers.forEach(h => head.append(el('th', h)));
  t.append(head);
  rows.forEach(r => {
    const tr = document.createElement('tr');
    r.forEach(v => tr.append(el('td', v)));
    t.append(tr);
  });
  return t;
}

function waitForImages() {
  const imgs = Array.from(document.images);
  return Promise.all(imgs.map(img =>
    img.complete ? null : new Promise(done => {
      img.addEventListener('load', done);
      img.addEventListener('error', done);
    })
  ));
}

async function start() {
  const id = Number(new URLSearchParams(location.search).get('studentId'));
  if (!Number.isSafeInteger(id) || id <= 0) {
    errorBox.textContent = 'No student chosen.';
    return;
  }

  let data;
  try {
    data = await api('/api/management/student-files/student/' + id);
  } catch (err) {
    errorBox.textContent = err.message;
    return;
  }

  const head = el('div', undefined, 'pf-head');
  head.append(el('h1', 'Buraticho School'), el('p', 'Student File'));
  sheet.append(head);

  const meta = el('div', undefined, 'pf-meta');
  meta.append(
    metaItem('Student name', data.student.full_name),
    metaItem('Student ID', data.student.login_id),
    metaItem('Current class', data.student.class_name),
    metaItem('Academic year', data.student.year_name)
  );
  sheet.append(meta);

  if (data.history.length) {
    sheet.append(el('h3', 'Class history'));
    sheet.append(table(
      ['Academic year', 'Class'],
      data.history.map(h => [h.year_name, h.class_name])
    ));
  }

  sheet.append(el('h3', 'Documents'));
  if (!data.files.length) {
    sheet.append(el('p', 'No documents have been uploaded for this student.'));
  } else {
    sheet.append(table(
      ['Document', 'File', 'Registered for', 'Uploaded'],
      data.files.map(f => [
        f.label,
        f.original_name,
        (f.year_name || '—') + ' · ' + (f.class_name || '—'),
        String(f.uploaded_at).slice(0, 10)
      ])
    ));

    data.files.forEach(f => {
      const box = el('div', undefined, 'pf-doc');
      box.append(el('strong', f.label + ' — ' + f.original_name));
      const url = '/api/management/student-files/file/' + f.id;

      if (f.mime.startsWith('image/')) {
        const img = document.createElement('img');
        img.src = url;
        img.alt = f.label;
        box.append(img);
      } else {
        // A PDF cannot be placed on this page when printing: open it and print it there.
        const note = el('p', 'PDF file. ', 'muted');
        const link = el('a', 'Open the PDF to print it', 'pill-link no-print');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener';
        note.append(link);
        box.append(note);
        box.append(el('p', 'This document is a PDF kept in the system.', 'pf-print-only'));
      }
      sheet.append(box);
    });
  }

  sheet.append(el('p', 'Printed on ' + new Date().toLocaleDateString(), 'muted'));
  sheet.hidden = false;
  await waitForImages();
  printBtn.hidden = false;
}

printBtn.addEventListener('click', () => window.print());
start();
