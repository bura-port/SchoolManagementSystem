const form = document.getElementById('applyForm');
const errorBox = document.getElementById('error');
const submitBtn = document.getElementById('submitBtn');
const MAX = 5 * 1024 * 1024;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

function checkFiles(input, label, maxCount) {
  const files = [...input.files];
  if (!files.length) return label + ': please choose a file.';
  if (files.length > maxCount) return label + ': choose at most ' + maxCount + ' file(s).';
  for (const f of files) {
    if (f.size > MAX) return label + ': "' + f.name + '" is larger than 5 MB.';
    if (f.type && !OK_TYPES.includes(f.type)) return label + ': "' + f.name + '" is not a photo or PDF.';
  }
  return '';
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.textContent = '';

  const problem =
    checkFiles(document.getElementById('cert8'), 'Grade 8 certificate', 1) ||
    checkFiles(document.getElementById('cert6'), 'Grade 6 certificate', 1) ||
    checkFiles(document.getElementById('transcript'), 'Grade 7 and 8 transcript', 4);
  if (problem) {
    errorBox.textContent = problem;
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Sending... please wait';
  try {
    const res = await fetch('/api/public/apply', { method: 'POST', body: new FormData(form) });
    let data = {};
    try { data = await res.json(); } catch (x) {}
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');

    document.getElementById('formCard').hidden = true;
    document.getElementById('reference').textContent = data.reference;
    document.getElementById('doneCard').hidden = false;
    window.scrollTo(0, 0);
  } catch (err) {
    errorBox.textContent = err.message;
    submitBtn.disabled = false;
    submitBtn.textContent = 'Send application';
  }
});
// Show the form or the "closed" message only after asking the server
fetch('/api/public/apply/status', { cache: 'no-store' })
  .then(res => res.json())
  .then(data => data.open !== false)
  .catch(() => true) // the server still refuses submissions when closed
  .then(open => {
    document.getElementById('loadingNote').hidden = true;
    document.getElementById(open ? 'formCard' : 'closedCard').hidden = false;
  });
