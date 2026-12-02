async function api(url, options = {}) {
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  let data = {};
  try { data = await res.json(); } catch (e) {}

  if (res.status === 401 && location.pathname !== '/' && location.pathname !== '/index.html') {
    location.href = '/';
  }
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}