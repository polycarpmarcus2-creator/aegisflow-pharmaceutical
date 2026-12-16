const splash = document.createElement('div');
splash.className = 'app-splash';
splash.setAttribute('role', 'status');
splash.setAttribute('aria-label', 'Opening Aegisflow');
splash.innerHTML = `<div class="splash-card"><img src="${document.body.dataset.page ? 'aegisflow-brand.jpeg' : 'pages/aegisflow-brand.jpeg'}" alt="Aegisflow"><span>Preparing your workspace</span><i></i></div>`;
document.body.prepend(splash);
const dismiss = () => {
  if (splash.classList.contains('leaving')) return;
  splash.classList.add('leaving');
  window.setTimeout(() => splash.remove(), 320);
};
window.addEventListener('load', () => window.setTimeout(dismiss, 320), { once: true });
window.setTimeout(dismiss, 1800);
