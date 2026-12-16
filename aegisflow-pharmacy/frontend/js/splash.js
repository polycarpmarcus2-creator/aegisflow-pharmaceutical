let playSplash = true;
try {
  playSplash = sessionStorage.getItem('aegisflow-splash-seen') !== '1';
  if (playSplash) sessionStorage.setItem('aegisflow-splash-seen', '1');
} catch {
  // Storage may be blocked; still show the intro for this page load.
}
if (playSplash) {
const splash = document.createElement('div');
splash.className = 'app-splash';
splash.setAttribute('role', 'status');
splash.setAttribute('aria-label', 'Opening Aegisflow');
splash.innerHTML = `<div class="splash-card"><div class="splash-art" aria-hidden="true"><img class="splash-raster" src="${document.body.dataset.page ? '../assets/images/aegisflow-brand.jpeg' : 'assets/images/aegisflow-brand.jpeg'}" alt=""><svg class="splash-line-art" viewBox="0 0 400 400" role="presentation"><path class="splash-draw splash-shield" d="M200 103 271 128 268 184C266 231 222 261 200 277 178 261 134 231 132 184L129 128Z"/><path class="splash-draw splash-rim" d="M200 111 263 133 260 181C258 222 220 250 200 265 180 250 142 222 140 181L137 133Z"/><path class="splash-draw splash-monogram" d="M155 237 197 135Q200 127 203 135L246 237M172 205H230"/><path class="splash-draw splash-swoosh" d="M117 205C133 231 179 219 224 184 253 161 280 163 283 180 286 197 266 208 244 213"/></svg></div><span>Preparing your workspace</span><i></i></div>`;
document.body.prepend(splash);
const dismiss = () => {
  if (splash.classList.contains('leaving')) return;
  splash.classList.add('leaving');
  window.setTimeout(() => splash.remove(), 320);
};
window.addEventListener('load', () => window.setTimeout(dismiss, 2700), { once: true });
window.setTimeout(dismiss, 3400);
}
