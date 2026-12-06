// Pages anyone can open. On these, a 401 just means "wrong password".
const PUBLIC_PAGES = ['/', '/index.html', '/login.html', '/apply.html'];

async function api(url, options = {}) {
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  let data = {};
  try { data = await res.json(); } catch (e) {}

  if (res.status === 401 && !PUBLIC_PAGES.includes(location.pathname)) {
    location.href = '/login.html';
  }
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}