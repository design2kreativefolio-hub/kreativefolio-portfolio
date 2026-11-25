import { absUrl } from './util.js?v=36';

const TOKEN_KEY = 'kg_admin_token';
const ADMIN_KEY = 'kg_admin_user';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function getAdmin() {
  try {
    return JSON.parse(localStorage.getItem(ADMIN_KEY) || 'null');
  } catch {
    return null;
  }
}

export function setSession(token, admin) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  if (admin) localStorage.setItem(ADMIN_KEY, JSON.stringify(admin));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ADMIN_KEY);
}

let apiBase = '';

export async function api(path, options = {}) {
  const { method = 'GET', body, form } = options;
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!form && body != null) headers['Content-Type'] = 'application/json';

  const urls = apiBase
    ? [absUrl(`${apiBase}${path}`)]
    : [absUrl(`api${path}`), absUrl(`api/index.php${path}`)];
  let res = null;
  let text = '';
  for (const url of urls) {
    res = await fetch(url, {
      method,
      headers,
      body: form ? form : body != null ? JSON.stringify(body) : undefined,
    });
    text = await res.text();
    if (res.ok || res.status !== 404) {
      apiBase = url.includes('/api/index.php') ? 'api/index.php' : 'api';
      break;
    }
  }
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    const err = new Error('API unavailable');
    err.status = res.status;
    throw err;
  }
  if (res.status === 401) {
    clearSession();
    if (!path.startsWith('/auth/login')) {
      const err = new Error(data.message || 'Unauthorized');
      err.status = 401;
      throw err;
    }
  }
  if (!res.ok) {
    const err = new Error(data.message || 'Request failed');
    err.status = res.status;
    throw err;
  }
  return data;
}
