const aboutBtn = document.getElementById('aboutBtn');
const overlay = document.getElementById('aboutOverlay');
const closeBtn = document.getElementById('aboutClose');

function openAbout() {
  overlay.classList.add('open');
  overlay.setAttribute('aria-hidden', 'false');
  document.body.classList.add('no-scroll');
  setTimeout(() => closeBtn.focus({ preventScroll: true }), 60);
}

function closeAbout() {
  overlay.classList.remove('open');
  overlay.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('no-scroll');
  aboutBtn.focus();
}

aboutBtn.addEventListener('click', openAbout);
closeBtn.addEventListener('click', closeAbout);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && overlay.classList.contains('open')) closeAbout();
});