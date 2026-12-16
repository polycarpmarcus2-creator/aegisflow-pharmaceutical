const THEME_KEY = 'aegisflow-theme';

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#111c2c' : '#f4f6f8';
  document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
    const dark = theme === 'dark';
    button.setAttribute('aria-pressed', String(dark));
    button.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
    button.title = `Switch to ${dark ? 'light' : 'dark'} theme`;
    button.innerHTML = `${dark ? '☀' : '☾'}<span>${dark ? 'Light' : 'Dark'} theme</span>`;
  });
}

export function mountThemeToggle(target) {
  const container = typeof target === 'string' ? document.querySelector(target) : target;
  if (!container || container.querySelector('[data-theme-toggle]')) return;

  const button = document.createElement('button');
  button.className = 'theme-toggle';
  button.type = 'button';
  button.dataset.themeToggle = '';
  button.addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });
  container.append(button);
  applyTheme(localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light');
}
