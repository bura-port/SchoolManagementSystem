(function () {
  function make(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function fill(box, rows) {
    rows.forEach(a => {
      const item = make('div', undefined, 'news-item');
      item.append(
        make('h3', a.title),
        make('span', String(a.created_at).slice(0, 10), 'news-date'),
        make('p', a.body)
      );
      box.append(item);
    });
  }

  fetch('/api/public/announcements')
    .then(res => (res.ok ? res.json() : []))
    .then(rows => {
      const news = rows.filter(a => a.audience === 'public');
      const notices = rows.filter(a => a.audience === 'applicants');

      const newsCard = document.getElementById('newsCard');
      if (news.length && newsCard) {
        fill(document.getElementById('newsList'), news);
        newsCard.hidden = false;
      }
      const noticeBox = document.getElementById('applicantNewsBox');
      if (notices.length && noticeBox) {
        fill(document.getElementById('applicantNews'), notices);
        noticeBox.hidden = false;
      }
    })
    .catch(() => {});
})();