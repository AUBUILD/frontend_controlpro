/**
 * API client for ControlPro backend.
 * Manages JWT tokens, auto-refresh on 401, and provides apiFetch() wrapper.
 */

const API_URL = import.meta.env.VITE_API_URL || '';

const STORAGE_KEY = 'cp_auth';

// ── Token management ──

function getStoredAuth() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
  } catch { return null; }
}

function storeAuth(data) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function clearAuth() {
  sessionStorage.removeItem(STORAGE_KEY);
}

export function getAccessToken() {
  return getStoredAuth()?.access_token || null;
}

export function getRefreshToken() {
  return getStoredAuth()?.refresh_token || null;
}

export function getGoogleToken() {
  return getStoredAuth()?.google_token || null;
}

export function getStoredUser() {
  return getStoredAuth()?.user || null;
}

export function setTokens(tokenResponse) {
  storeAuth(tokenResponse);
}

export function isAuthenticated() {
  return !!getAccessToken();
}

// ── API fetch with auto-refresh ──

let refreshPromise = null;

async function refreshAccessToken() {
  const rt = getRefreshToken();
  if (!rt) throw new Error('No refresh token');

  const resp = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: rt }),
  });

  if (!resp.ok) {
    clearAuth();
    throw new Error('Sesión expirada. Inicia sesión nuevamente.');
  }

  const data = await resp.json();
  storeAuth(data);
  return data.access_token;
}

export async function apiFetch(path, options = {}) {
  const { isFormData, ...fetchOpts } = options;
  const url = `${API_URL}${path}`;

  const headers = { ...fetchOpts.headers };
  const token = getAccessToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (!isFormData && fetchOpts.body && typeof fetchOpts.body === 'object' && !(fetchOpts.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    fetchOpts.body = JSON.stringify(fetchOpts.body);
  }

  let resp = await fetch(url, { ...fetchOpts, headers });

  // Auto-refresh on 401
  if (resp.status === 401 && getRefreshToken()) {
    if (!refreshPromise) {
      refreshPromise = refreshAccessToken().finally(() => { refreshPromise = null; });
    }
    try {
      const newToken = await refreshPromise;
      headers['Authorization'] = `Bearer ${newToken}`;
      resp = await fetch(url, { ...fetchOpts, headers });
    } catch {
      throw new Error('Sesión expirada. Inicia sesión nuevamente.');
    }
  }

  if (!resp.ok) {
    const errBody = await resp.json().catch(() => ({}));
    throw new Error(errBody.detail || `Error ${resp.status}`);
  }

  return resp.json();
}

// ── Google login via backend ──

export async function loginWithGoogle(googleAccessToken) {
  const resp = await fetch(`${API_URL}/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ google_access_token: googleAccessToken }),
  });

  if (!resp.ok) {
    const errBody = await resp.json().catch(() => ({}));
    throw new Error(errBody.detail || `Error ${resp.status}`);
  }

  const data = await resp.json();
  storeAuth(data);
  return data;
}
