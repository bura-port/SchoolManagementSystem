// "Documents from previous years": upload places for Grade 9, 10, 11 and 12.
(function () {
  const card = document.getElementById('docsCard');
  if (!card) return;

  const list = document.getElementById('docsList');
  const intro = document.getElementById('docsIntro');

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function sizeText(n) {
    return n < 1048576
      ? Math.max(1, Math.round(n / 1024)) + ' KB'
      : (n / 1048576).toFixed(1) + ' MB';
  }

  async function sendFiles(kind, files) {
    const form = new FormData();
    Array.from(files).forEach(f => form.append('files', f));

    const res = await fetch('/api/student/documents/' + encodeURIComponent(kind), {
      method: 'POST',
      body: form
    });

    let data = {};
    try { data = await res.json(); } catch (e) {}
    if (res.status === 401) { location.href = '/login.html'; return; }
    if (!res.ok) throw new Error(data.error || 'The upload failed.');
  }

  function slotBlock(slot, maxFiles) {
    const box = el('div', undefined, 'doc-slot');

    const head = el('div', undefined, 'doc-slot-head');
    head.append(el('strong', slot.label));
    head.append(slot.files.length
      ? el('span', '✅ Uploaded', 'doc-status ok')
      : el('span', 'Not uploaded yet', 'doc-status missing'));
    box.append(head);

    if (slot.files.length) {
      const files = el('div', undefined, 'doc-files');
      slot.files.forEach(f => {
        const row = el('div', undefined, 'file-row');
        const view = el('a', '👁 View', 'pill-link');
        view.href = '/api/student/documents/file/' + f.id;
        view.target = '_blank';
        view.rel = 'noopener';
        row.append(
          el('span', f.original_name + ' · ' + sizeText(f.size), 'muted'),
          view
        );
        files.append(row);
      });
      box.append(files);
    }

    const form = el('div', undefined, 'doc-upload');
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf';
    input.setAttribute('aria-label', slot.label);
    if (slot.multi) input.multiple = true;

    const btn = el('button', slot.files.length ? 'Replace' : 'Upload');
    btn.type = 'button';
    btn.style.width = 'auto';

    const msg = el('p', '', 'doc-msg');

    btn.addEventListener('click', async () => {
      msg.className = 'doc-msg';
      msg.textContent = '';

      if (!input.files.length) {
        msg.className = 'doc-msg err';
        msg.textContent = 'Choose a file first.';
        return;
      }
      if (input.files.length > maxFiles) {
        msg.className = 'doc-msg err';
        msg.textContent = 'Choose at most ' + maxFiles + ' files.';
        return;
      }
      for (const f of input.files) {
        if (f.size > 5 * 1024 * 1024) {
          msg.className = 'doc-msg err';
          msg.textContent = f.name + ' is bigger than 5 MB.';
          return;
        }
      }

      btn.disabled = true;
      msg.textContent = 'Uploading…';
      try {
        await sendFiles(slot.kind, input.files);
        await load();
      } catch (err) {
        btn.disabled = false;
        msg.className = 'doc-msg err';
        msg.textContent = err.message;
      }
    });

    form.append(input, btn);
    box.append(form, msg);
    if (slot.multi) {
      box.append(el('p', 'You can choose up to ' + maxFiles +
        ' files (for example the pages of the transcript). JPG, PNG, WebP or PDF, 5 MB each.', 'muted'));
    } else {
      box.append(el('p', 'JPG, PNG, WebP or PDF, 5 MB at most.', 'muted'));
    }
    return box;
  }

  async function load() {
    let data;
    try {
      data = await api('/api/student/documents');
    } catch (err) {
      card.hidden = true;
      return;
    }

    if (!data.slots.length) {
      card.hidden = true;
      return;
    }

    intro.textContent = (data.pending ? 'You asked to join ' : 'Your class: ') +
      data.class_name +
      (data.year_name ? ' (' + data.year_name + ')' : '') +
      '. Please upload your documents from the previous years. ' +
      'The school office keeps them in your file.';

    list.replaceChildren(...data.slots.map(s => slotBlock(s, data.max_files)));
    card.hidden = false;
  }

  // After the student sends a class request, the places for the new grade appear.
  const regForm = document.getElementById('regForm');
  if (regForm) regForm.addEventListener('submit', () => setTimeout(load, 1500));

  load();
})();
