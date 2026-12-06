(function () {
  const btn = document.getElementById('aboutBtn');
  const dialog = document.getElementById('aboutDialog');
  const closeBtn = document.getElementById('aboutClose');
  if (!btn || !dialog || !closeBtn) return;

  const native = typeof dialog.showModal === 'function';
  const scroller = dialog.querySelector('.about-scroll');

  // If the photo is missing, show the initials instead of a broken image
  const photo = document.getElementById('aboutPhoto');
  function useInitials() {
    if (!photo || !photo.parentNode) return;
    const box = document.createElement('div');
    box.className = 'about-initials';
    box.textContent = 'HJ';
    box.setAttribute('aria-hidden', 'true');
    photo.replaceWith(box);
  }
  if (photo) {
    photo.addEventListener('error', useInitials);
    if (photo.complete && photo.naturalWidth === 0) useInitials();
  }

  function afterClose() {
    document.body.classList.remove('no-scroll');
    btn.focus({ preventScroll: true });
  }

  function open() {
    document.body.classList.add('no-scroll');
    if (native) dialog.showModal();
    else dialog.setAttribute('open', '');
    scroller.scrollTop = 0;
    closeBtn.focus({ preventScroll: true });
  }

  function close() {
    if (native) {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
      afterClose();
    }
  }

  // The browser fires "close" for the ✕ button and for the Esc key
  dialog.addEventListener('close', afterClose);
  btn.addEventListener('click', open);
  closeBtn.addEventListener('click', close);

  // Very old browsers without <dialog>: Esc closes it too
  if (!native) {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dialog.hasAttribute('open')) close();
    });
  }
})();