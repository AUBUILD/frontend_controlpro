/**
 * drive.js — Drive operations routed through ControlPro backend API.
 * Authentication is now via JWT (api.js), not direct Google OAuth.
 * File/folder operations go through backend service account.
 */
import { apiFetch, isAuthenticated, getStoredUser, clearAuth } from './api';

// ── Multi-account mapping ──

const GROUP_MAP = { mt: 'mascon', mi: 'mascon', ab: 'mascon' };
const GROUP_LABELS = { mascon: 'Mascon Tech / Ingeniería', aubuild: 'Aubuild' };

export function getGroup(empresaId) { return GROUP_MAP[empresaId] || 'mascon'; }
export function getGroupLabel(empresaId) { return GROUP_LABELS[getGroup(empresaId)]; }
export function isDriveConfigured() { return true; }
export function isDriveReady() { return isAuthenticated(); }
export function getDriveEmail() {
  const user = getStoredUser();
  return user?.email || null;
}
export function getOAuthToken() {
  return isAuthenticated() ? 'backend-jwt' : null;
}
export function isAnyAccountReady() { return isAuthenticated(); }
export function getActiveGroup() { return isAuthenticated() ? 'mascon' : null; }
export function getEmpresasForGroup(group) {
  if (group === 'mascon') return ['mt', 'mi', 'ab'];
  return [];
}
export function invalidateToken() { clearAuth(); }

// ── Root folder config (kept for backward compat) ──

const LS_DRIVE_CFG = 'cp_drive_config';
export function setRootFolder(group, name) {
  try {
    const stored = JSON.parse(localStorage.getItem(LS_DRIVE_CFG) || '{}');
    stored[group] = name;
    localStorage.setItem(LS_DRIVE_CFG, JSON.stringify(stored));
  } catch {}
}
export function getRootFolderName(empresaId) {
  const group = getGroup(empresaId);
  try {
    const stored = JSON.parse(localStorage.getItem(LS_DRIVE_CFG) || '{}');
    return stored[group] || (group === 'aubuild' ? 'ControlPro_Aubuild' : 'ControlPro_Mascon');
  } catch {
    return group === 'aubuild' ? 'ControlPro_Aubuild' : 'ControlPro_Mascon';
  }
}

// ── Session management (now via JWT in api.js) ──

export function restoreSession() {
  return isAuthenticated();
}

export function clearSession() {
  clearAuth();
}

// ── Auth flow — uses Google Identity Services to get token, then sends to backend ──

export function requestDriveAccess(empresaId, onSuccess, onError) {
  import('./api').then(({ loginWithGoogle: loginFn }) => {
    if (!window.google?.accounts?.oauth2) {
      onError?.('Google Identity Services no disponible');
      return;
    }

    const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: 'openid email profile',
      callback: async (resp) => {
        if (resp.error) {
          onError?.(resp.error);
          return;
        }
        try {
          await loginFn(resp.access_token);
          onSuccess?.('mascon');
        } catch (err) {
          onError?.(err.message);
        }
      },
    });
    client.requestAccessToken({ prompt: 'consent' });
  });
}

export function disconnectDrive() {
  clearAuth();
}

// ── Drive API — all through backend ──

export async function api(url, opts, empresaId) {
  throw new Error('Direct Drive API calls are no longer supported. Use backend endpoints.');
}

export async function findFolder(name, parentId, eId) {
  return null;
}

export async function createFolder(name, parentId, eId) {
  return null;
}

export async function getFolderPath(empresa, proyecto, categoria, empresaId) {
  return { id: 'backend' };
}

export async function uploadFile(file, empresa, proyecto, categoria, empresaId) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('empresa_name', empresa);
  formData.append('proyecto', proyecto);
  formData.append('categoria', categoria || '');

  return apiFetch(`/files/upload?empresa_id=${encodeURIComponent(empresaId)}`, {
    method: 'POST',
    body: formData,
    isFormData: true,
  });
}

export async function listProjectFiles(empresa, proyecto, empresaId) {
  try {
    return await apiFetch(
      `/files?empresa_id=${encodeURIComponent(empresaId)}&empresa_name=${encodeURIComponent(empresa)}&proyecto=${encodeURIComponent(proyecto)}`
    );
  } catch {
    return {};
  }
}

export async function getProjectFileCounts(empresa, proyecto, empresaId) {
  try {
    return await apiFetch(
      `/files/counts?empresa_id=${encodeURIComponent(empresaId)}&empresa_name=${encodeURIComponent(empresa)}&proyecto=${encodeURIComponent(proyecto)}`
    );
  } catch {
    return {};
  }
}

export async function deleteFile(fileId, empresaId) {
  return apiFetch(`/files/${fileId}?empresa_id=${encodeURIComponent(empresaId)}`, {
    method: 'DELETE',
  });
}
