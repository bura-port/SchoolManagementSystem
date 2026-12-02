const error = document.getElementById('error');

async function act(promise) {
  error.textContent = '';
  try {
    await promise;
    load();
  } catch (err) { error.textContent = err.message; }
}

function button(text, className, onClick) {
  const b = document.createElement('button');
  b.textContent = text;
  if (className) b.className = className;
  b.addEventListener('click', onClick);
  return b;
}

async function load() {
  const data = await api('/api/management/terms');

  const select = document.getElementById('yearId');
  select.replaceChildren();
  data.years.forEach(y => {
    const option = document.createElement('option');
    option.value = y.id;
    option.textContent = y.name;
    select.append(option);
  });

  const box = document.getElementById('termList');
  box.replaceChildren();
  if (!data.years.length) {
    box.textContent = 'No academic years yet. Add one above.';
    return;
  }

  data.years.forEach(y => {
    const card = document.createElement('section');
    card.className = 'card';
    card.style.marginTop = '1rem';

    const head = document.createElement('div');
    head.className = 'row-head';
    const title = document.createElement('h2');
    title.textContent = y.name;
    head.append(title);
    if (y.is_current) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = 'Current year';
      head.append(badge);
    }
    head.append(button('Delete year', 'danger', () => {
      if (!confirm('Delete academic year "' + y.name + '"?')) return;
      act(api('/api/management/terms/years/' + y.id, { method: 'DELETE' }));
    }));
    card.append(head);

    const list = document.createElement('ul');
    list.className = 'items';
    const semesters = data.semesters.filter(s => s.academic_year_id === y.id);
    if (!semesters.length) {
      const li = document.createElement('li');
      li.textContent = 'No semesters yet.';
      list.append(li);
    }
    semesters.forEach(s => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = s.name;
      const actions = document.createElement('div');
      actions.className = 'row-actions';
      if (s.is_current) {
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = 'Current semester';
        actions.append(badge);
      } else {
        actions.append(button('Set as current', '', () =>
          act(api('/api/management/terms/semesters/' + s.id + '/current', { method: 'PATCH' }))));
      }
      actions.append(button('Delete', 'danger', () => {
        if (!confirm('Delete "' + s.name + '"?')) return;
        act(api('/api/management/terms/semesters/' + s.id, { method: 'DELETE' }));
      }));
      li.append(name, actions);
      list.append(li);
    });
    card.append(list);
    box.append(card);
  });
}

document.getElementById('yearForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('yearName');
  act(api('/api/management/terms/years', { method: 'POST', body: { name: input.value } }));
  input.value = '';
});

document.getElementById('semesterForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('semesterName');
  act(api('/api/management/terms/semesters', {
    method: 'POST',
    body: { yearId: Number(document.getElementById('yearId').value), name: input.value }
  }));
  input.value = '';
});

load();