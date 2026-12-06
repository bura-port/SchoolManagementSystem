(function () {
  fetch('/api/public/announcements')
    .then(res => (res.ok ? res.json() : []))
    .then(rows => {
      const notices = rows.filter(a => a.audience === 'applicants');
      const form = document.getElementById('formCard');
      if (!notices.length || !form) return;

      const card = document.createElement('section');
      card.className = 'card';
      const h = document.createElement('h2');
      h.textContent = '📢 Notices for new applicants';
      card.append(h);
      notices.forEach(a => {
        const item = document.createElement('div');
        item.className = 'news-item';
        const title = document.createElement('h3');
        title.textContent = a.title;
        const date = document.createElement('span');
        date.className = 'news-date';
        date.textContent = String(a.created_at).slice(0, 10);
        const body = document.createElement('p');
        body.textContent = a.body;
        item.append(title, date, body);
        card.append(item);
      });
      form.parentNode.insertBefore(card, form);
    })
    .catch(() => {});
})();