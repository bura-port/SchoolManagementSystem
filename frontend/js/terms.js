const error = document.getElementById('error');
const yearSelect = document.getElementById('yearId');
const timeline = document.getElementById('termList');

function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, className, onClick) {
  const b = el('button', text, className);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

async function run(task) {
  error.textContent = '';
  try { await task(); } catch (err) { error.textContent = err.message; }
}

function act(path, options) {
  run(async () => {
    await api(path, options);
    await load();
  });
}

function remove(label, path) {
  if (confirm('Delete ' + label + '?')) act(path, { method: 'DELETE' });
}

function semesterRow(s) {
  const actions = el('div', '', 'tc-actions');
  if (s.is_current) {
    actions.append(el('span', 'Current semester', 'tc-now'));
  } else {
    actions.append(button('Set as current', 'tc-set', () =>
      act('/api/management/terms/semesters/' + s.id + '/current', { method: 'PATCH' })));
  }
  actions.append(button('Delete', 'tc-remove', () =>
    remove('"' + s.name + '"', '/api/management/terms/semesters/' + s.id)));

  const row = el('div', '', 'tc-row');
  row.append(el('strong', s.name), actions);
  return row;
}

function yearCard(y, semesters) {
  const head = el('div', '', 'tc-year-head');
  head.append(el('h2', y.name));
  if (y.is_current) head.append(el('span', 'Current year', 'tc-now'));
  head.append(button('Delete year', 'tc-remove', () =>
    remove('academic year "' + y.name + '"', '/api/management/terms/years/' + y.id)));

  const card = el('section', '', 'tc-year' + (y.is_current ? ' current' : ''));
  card.append(head);
  if (!semesters.length) card.append(el('p', 'No semesters yet.', 'muted'));
  card.append(...semesters.map(semesterRow));
  return card;
}

async function load() {
  const data = await api('/api/management/terms');
  const chosen = Number(yearSelect.value);

  yearSelect.replaceChildren(...data.years.map(y => {
    const option = el('option', y.name);
    option.value = y.id;
    return option;
  }));
  const keep = data.years.find(y => y.id === chosen) || data.years.find(y => y.is_current);
  if (keep) yearSelect.value = keep.id;

  document.getElementById('summary').textContent =
    data.years.length + ' year(s), ' + data.semesters.length + ' semester(s)';

  timeline.replaceChildren(...data.years.map(y =>
    yearCard(y, data.semesters.filter(s => s.academic_year_id === y.id))));
  if (!data.years.length) timeline.append(el('p', 'No academic years yet. Add one above.', 'muted'));
}

document.getElementById('yearForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('yearName');
  run(async () => {
    await api('/api/management/terms/years', { method: 'POST', body: { name: input.value } });
    input.value = '';
    await load();
  });
});

document.getElementById('semesterForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('semesterName');
  run(async () => {
    await api('/api/management/terms/semesters', {
      method: 'POST',
      body: { yearId: Number(yearSelect.value), name: input.value }
    });
    input.value = '';
    await load();
  });
});

run(load);
