const semSelect = document.getElementById('semester');
const tabsBox = document.getElementById('classTabs');
const box = document.getElementById('rankBox');
const errorBox = document.getElementById('error');
let classes = [];
let selectedClass = null;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function podium(list, detail) {
  const wrap = el('div', undefined, 'rs-podium');
  list.forEach(r => {
    const card = el('div', undefined, 'rs-place p' + Math.min(r.rank, 3));
    card.append(
      el('span', 'Rank ' + r.rank, 'rs-rank'),
      el('strong', r.full_name),
      el('span', r.login_id),
      el('span', detail(r))
    );
    wrap.append(card);
  });
  return wrap;
}

function table(headers, rowsData) {
  const wrap = el('div', undefined, 'rs-scroll');
  const t = el('table', undefined, 'rs-table');
  const head = el('tr');
  headers.forEach(h => head.append(el('th', h)));
  t.append(head);
  rowsData.forEach(cells => {
    const ranked = headers[0] === 'Rank' && cells[0] <= 3;
    const tr = el('tr', undefined, ranked ? 'p' + cells[0] : undefined);
    cells.forEach(c => tr.append(el('td', c)));
    t.append(tr);
  });
  wrap.append(t);
  return wrap;
}
function render(data) {
  box.replaceChildren();
  const title = data.class.name + ' · ' + data.yearName + ' · ' + data.semester.name;

  // Top 3 of the semester
  const top = el('section', undefined, 'card');
  top.style.marginTop = '1rem';
  top.append(el('h2', 'Top 3 : ' + title));
  if (data.top3.length) {
    top.append(podium(data.top3, r => 'Total ' + r.total + ' · Average ' + r.average));
  } else if (!data.subjects.length) {
    top.append(el('p', 'No subjects are assigned to this class yet (Assignments page).', 'muted'));
  } else {
    top.append(el('p', 'Not ready yet. ' + data.waiting.length + ' student(s) still have marks that are not approved.', 'muted'));
  }
  box.append(top);

  // Top 3 of the academic year
  const yearCard = el('section', undefined, 'card');
  yearCard.style.marginTop = '1rem';
  yearCard.append(el('h2', ' Top 3 of the academic year ' + data.yearName + ' (both semesters)'));
  if (data.year.available) {
    yearCard.append(podium(data.year.top3, r => 'Year average ' + r.average + '  (' + r.semAverages.join(' and ') + ')'));
    yearCard.append(el('h3', 'Year ranking'));
    yearCard.append(table(
      ['Rank', 'Student', 'ID', 'Semester averages', 'Year average'],
      data.year.ranked.map(r => [r.rank, r.full_name, r.login_id, r.semAverages.join(' · '), r.average])
    ));
  } else {
    yearCard.append(el('p', data.year.reason, 'muted'));
  }
  box.append(yearCard);

  // Full class ranking for the semester
  const full = el('section', undefined, 'card');
  full.style.marginTop = '1rem';
  full.append(el('h2', 'Class ranking · ' + title));
  if (data.ranked.length) {
    full.append(table(
      ['Rank', 'Student', 'ID', ...data.subjects.map(s => s.name), 'Total', 'Average'],
      data.ranked.map(r => [
         r.rank,
        r.full_name,
        r.login_id,
        ...data.subjects.map(s => r.totals[s.id]),
        r.total,
        r.average
      ])
    ));
  } else {
    full.append(el('p', 'No student is ranked yet.', 'muted'));
  }
  box.append(full);

  // Students whose marks are not complete
  if (data.waiting.length) {
    const waiting = el('section', undefined, 'card');
    waiting.style.marginTop = '1rem';
    waiting.append(el('h2', 'Waiting for approved marks'));
    waiting.append(table(
      ['Student', 'ID', 'Subjects complete'],
      data.waiting.map(w => [w.full_name, w.login_id, w.done + ' of ' + w.expected])
    ));
    box.append(waiting);
  }
}

async function load() {
  errorBox.textContent = '';
  if (!semSelect.value || !selectedClass) {
    box.textContent = 'Choose a semester and a class.';
    return;
  }
  try {
    const data = await api('/api/management/rank?semesterId=' + semSelect.value + '&classId=' + selectedClass);
    render(data);
  } catch (err) {
    box.replaceChildren();
    errorBox.textContent = err.message;
  }
}

function renderTabs() {
  tabsBox.replaceChildren();
  classes.forEach(c => {
    const b = el('button', c.name, 'class-tab' + (c.id === selectedClass ? ' on' : ''));
    b.type = 'button';
    b.addEventListener('click', () => {
      selectedClass = c.id;
      renderTabs();
      load();
    });
    tabsBox.append(b);
  });
}

async function start() {
  const [classList, terms] = await Promise.all([
    api('/api/management/classes'),
    api('/api/management/terms')
  ]);
  classes = sortClasses(classList);
  selectedClass = classes.length ? classes[0].id : null;

  terms.semesters.forEach(s => {
    const option = el('option', s.year_name + ' · ' + s.name + (s.is_current ? ' (current)' : ''));
    option.value = s.id;
    if (s.is_current) option.selected = true;
    semSelect.append(option);
  });
  if (!semSelect.value && semSelect.options.length) semSelect.options[0].selected = true;

  semSelect.addEventListener('change', load);
  renderTabs();
  load();
}
start();
