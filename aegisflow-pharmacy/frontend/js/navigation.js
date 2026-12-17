export function mountNavigation() {
  const rail = document.querySelector('.rail');
  const toggle = document.querySelector('#navToggle');
  const backdrop = document.querySelector('#navBackdrop');
  if (!rail || !toggle || !backdrop) return;

  const close = () => {
    document.body.classList.remove('nav-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open navigation');
    backdrop.hidden = true;
  };
  const open = () => {
    document.body.classList.add('nav-open');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Close navigation');
    backdrop.hidden = false;
    rail.querySelector('.rail-link.active')?.focus({ preventScroll: true });
  };

  toggle.addEventListener('click', () => document.body.classList.contains('nav-open') ? close() : open());
  backdrop.addEventListener('click', close);
  rail.querySelector('[data-nav-close]')?.addEventListener('click', close);
  rail.querySelectorAll('a').forEach((link) => link.addEventListener('click', close));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
    if (event.key === 'Tab' && document.body.classList.contains('nav-open')) {
      const focusable = [...rail.querySelectorAll('a, button')].filter((element) => element.offsetParent !== null);
      if (!focusable.length) return;
      if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault(); toggle.focus();
      } else if (!event.shiftKey && document.activeElement === focusable.at(-1)) {
        event.preventDefault(); toggle.focus();
      }
    }
  });
}
