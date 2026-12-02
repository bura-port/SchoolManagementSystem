function setup(kind, url) {
  const form = document.getElementById(kind + 'Form');
  const input = document.getElementById(kind + 'Name');
  const list = document.getElementById(kind + 'List');
  const error = document.getElementById(kind + 'Error');

  async function load() {
    const items = await api(url);
    list.replaceChildren();
    items.forEach(item => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = item.name;
      const del = document.createElement('button');
      del.textContent = 'Delete';
      del.className = 'danger';
      del.addEventListener('click', async () => {
        if (!confirm('Delete "' + item.name + '"?')) return;
        error.textContent = '';
        try {
          await api(url + '/' + item.id, { method: 'DELETE' });
          load();
        } catch (err) { error.textContent = err.message; }
      });
      li.append(name, del);
      list.append(li);
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    try {
      await api(url, { method: 'POST', body: { name: input.value } });
      input.value = '';
      load();
    } catch (err) { error.textContent = err.message; }
  });

  load();
}

setup('class', '/api/management/classes');
setup('subject', '/api/management/subjects');