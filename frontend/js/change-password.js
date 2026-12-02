const form = document.getElementById('changeForm');
const error = document.getElementById('error');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  error.textContent = '';
  const newPassword = document.getElementById('newPassword').value;
  if (newPassword !== document.getElementById('confirmPassword').value) {
    error.textContent = 'The two new passwords do not match';
    return;
  }
  try {
    const result = await api('/api/auth/change-password', {
      method: 'POST',
      body: {
        currentPassword: document.getElementById('currentPassword').value,
        newPassword
      }
    });
    location.href = result.redirect;
  } catch (err) { error.textContent = err.message; }
});

document.getElementById('logoutLink').addEventListener('click', (e) => {
  e.preventDefault();
  logout();
});