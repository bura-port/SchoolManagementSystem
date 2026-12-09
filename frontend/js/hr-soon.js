// Human Resource buttons: show a floating "Coming soon" message.
(function () {
  const buttons = document.querySelectorAll('[data-hr-soon]');
  if (!buttons.length) return;

  const toast = document.createElement('div');
  toast.className = 'hr-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.textContent = 'Coming soon';
  document.body.append(toast);

  let timer = null;
  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      toast.classList.add('show');
      clearTimeout(timer);
      timer = setTimeout(() => toast.classList.remove('show'), 2200);
    });
  });
})();
