async function logout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch (e) {}
  location.href = '/';
}

const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = document.getElementById('error');
    errorBox.textContent = '';
    try {
      const result = await api('/api/auth/login', {
        method: 'POST',
        body: {
          loginId: document.getElementById('loginId').value,
          password: document.getElementById('password').value
        }
      });
      location.href = result.redirect;
    } catch (err) {
      errorBox.textContent = err.message;
    }
  });
}

const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) logoutBtn.addEventListener('click', logout);

// While a page is open it tells the server "still here" every minute.
// If the account was used somewhere else, this page is signed out.
if (!loginForm) {
  setInterval(() => { api('/api/auth/me').catch(() => {}); }, 60000);
}