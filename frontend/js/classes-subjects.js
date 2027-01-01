function setup(kind, url) {
  const form = document.getElementById(kind + 'Form');
  const input = document.getElementById(kind + 'Name');
  const list = document.getElementById(kind + 'List');
  const count = document.getElementById(kind + 'Count');
  const error = document.getElementById(kind + 'Error');

  async function run(task) {
    error.textContent = '';
    try { await task(); } catch (err) { error.textContent = err.message; }
  }

  function tile(item) {
    const name = document.createElement('span');
    name.textContent = item.name;

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'tc-del';
    del.textContent = 'Delete';
    del.setAttribute('aria-label', 'Delete ' + item.name);
    del.addEventListener('click', () => {
      if (!confirm('Delete "' + item.name + '"?')) return;
      run(async () => {
        await api(url + '/' + item.id, { method: 'DELETE' });
        await load();
      });
    });

    const li = document.createElement('li');
    li.className = 'tc-tile';
    li.append(name, del);
    return li;
  }

  async function load() {
    let items = await api(url);
    if (kind === 'class') items = sortClasses(items);
    count.textContent = items.length;

    if (!items.length) {
      const empty = document.createElement('li');
      empty.className = 'muted';
      empty.textContent = 'Nothing added yet.';
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(...items.map(tile));
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      await api(url, { method: 'POST', body: { name: input.value } });
      input.value = '';
      input.focus();
      await load();
    });
  });

  run(load);
}

setup('class', '/api/management/classes');
setup('subject', '/api/management/subjects');
