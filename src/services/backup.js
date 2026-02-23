/**
 * backup.js — Backup operations routed through ControlPro backend API.
 */
import { apiFetch } from './api';
import { getGroup } from './drive';

const LS_KEY = 'cp_last_backup';

function getBackupLsKey(empresaId) {
  return LS_KEY + '_' + getGroup(empresaId);
}

export async function createBackup(empresaId) {
  const result = await apiFetch(`/backups?empresa_id=${encodeURIComponent(empresaId)}`, {
    method: 'POST',
  });

  // Update last backup timestamp
  localStorage.setItem(getBackupLsKey(empresaId), new Date().toISOString().slice(0, 10));

  return result;
}

export async function listBackups(empresaId) {
  try {
    return await apiFetch(`/backups?empresa_id=${encodeURIComponent(empresaId)}`);
  } catch {
    return [];
  }
}

export async function restoreFromBackup(backupId, empresaId) {
  // Restore is not yet implemented in the backend
  // For now, return a placeholder
  return { success: false, message: 'Restore from backup not yet implemented in backend' };
}

export async function deleteBackup(backupId, empresaId) {
  return apiFetch(`/backups/${backupId}?empresa_id=${encodeURIComponent(empresaId)}`, {
    method: 'DELETE',
  });
}

export async function checkDailyBackup(empresaId) {
  const key = getBackupLsKey(empresaId);
  const last = localStorage.getItem(key);
  const today = new Date().toISOString().slice(0, 10);
  if (last === today) return null;
  try {
    return await createBackup(empresaId);
  } catch (err) {
    console.warn('Auto-backup failed:', err.message);
    return null;
  }
}
