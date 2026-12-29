const MESSAGES = {
  pending: 'Waiting for review · በመታየት ላይ',
  accepted: '✅ Accepted · ተቀባይነት አግኝተዋል',
  registered: '🎓 Registered · ተመዝግበዋል',
  rejected: 'Not accepted · ተቀባይነት አላገኙም'
};

document.getElementById('trackForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const error = document.getElementById('error');
  const result = document.getElementById('result');
  error.textContent = '';
  result.textContent = '';
  try {
    const res = await fetch('/api/public/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference: document.getElementById('reference').value,
        phone: document.getElementById('phone').value
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    result.textContent = data.fullName + ': ' + (MESSAGES[data.status] || data.status);
  } catch (err) {
    error.textContent = err.message || 'Something went wrong. Please try again.';
  }
});
