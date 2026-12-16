import { getUser } from './api.js';

const user = getUser();
const userKey = user?.id ?? user?.username ?? user?.full_name ?? 'user';
const storageKey = `aegisflow:profile-picture:${userKey}`;

export function attachProfilePicture() {
  const avatars = [...document.querySelectorAll('[data-profile-avatar]')];
  if (!avatars.length) return;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp,image/gif';
  input.hidden = true;
  input.setAttribute('aria-label', 'Choose profile picture');
  document.body.append(input);

  const initials = String(user?.full_name || user?.name || user?.username || 'AF')
    .split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
  const render = () => {
    let picture = null;
    try { picture = localStorage.getItem(storageKey); } catch {}
    avatars.forEach((avatar) => {
      avatar.innerHTML = picture
        ? `<img class="profile-picture-image" src="${picture}" alt="Profile picture">`
        : initials;
      avatar.title = picture ? 'Change display picture' : 'Add display picture';
      avatar.setAttribute('aria-label', avatar.title);
    });
  };

  avatars.forEach((avatar) => {
    avatar.type = 'button';
    avatar.addEventListener('click', () => input.click());
  });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) return window.alert('Choose a PNG, JPEG, WebP, or GIF image.');
    if (file.size > 2 * 1024 * 1024) return window.alert('Choose an image smaller than 2 MB.');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        localStorage.setItem(storageKey, String(reader.result));
        render();
      } catch {
        window.alert('This browser could not save the picture. Try a smaller image.');
      }
    };
    reader.readAsDataURL(file);
    input.value = '';
  });
  render();
}
