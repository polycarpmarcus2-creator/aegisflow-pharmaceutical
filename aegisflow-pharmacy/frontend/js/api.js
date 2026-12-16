// Hosted deployments use their own origin. Only local frontend dev servers
// need to send API traffic to Express on port 5000. Set AEGISFLOW_API_URL
// before this module loads when the production API lives on another origin.
const localHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
const configuredApi = window.AEGISFLOW_API_URL?.trim();
const API = configuredApi
  ? configuredApi.replace(/\/$/, '')
  : localHost && window.location.port && window.location.port !== '5000'
    ? `${window.location.protocol}//${window.location.hostname}:5000/api`
    : !localHost
      ? 'https://aegisflow-pharmaceutical.onrender.com/api'
      : '/api';

export const getApiBase = () => API;

export const getToken = () => localStorage.getItem('token');
export const getUser = () => JSON.parse(localStorage.getItem('user') || 'null');

export const logout = () => {
  localStorage.clear();
  location.href = 'index.html';
};

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;

  const res = await fetch(API + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && path !== '/auth/login') logout();
  if (res.status === 405) {
    throw new Error(`The server does not allow this API request. Check the backend route and deployment settings. (${method} ${API + path})`);
  }
  if (!res.ok) throw new Error(data.message || data.error || `Request failed (${res.status})`);
  return data;
}
