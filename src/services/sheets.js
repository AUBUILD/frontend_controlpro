/**
 * sheets.js — All data operations routed through ControlPro backend API.
 * Replaces direct Google Sheets API calls with apiFetch() to the backend.
 */
import { apiFetch } from './api';
import { DEMO_DATA } from '../config';

// empresa_id query param helper
const eq = (empresaId) => `?empresa_id=${encodeURIComponent(empresaId)}`;

// ── Bulk data fetch (replaces fetchAllData) ──

export async function fetchAllData(empresaId) {
  if (!empresaId) {
    console.warn('No empresaId — usando datos demo');
    return { ...DEMO_DATA, clientes: [], parametros: null, cxcCols: null, cxpCols: null, adicCols: null, isDemo: true };
  }
  try {
    return await apiFetch(`/data/all${eq(empresaId)}`);
  } catch (err) {
    console.warn('Error al cargar datos, usando demo:', err.message);
    return { ...DEMO_DATA, clientes: [], parametros: null, cxcCols: null, cxpCols: null, adicCols: null, isDemo: true };
  }
}

// ── Proyectos ──

export async function addProyecto(fields, authId) {
  return apiFetch(`/proyectos${eq(authId)}`, {
    method: 'POST',
    body: fields,
  });
}

export async function updateProyecto(codigoOriginal, fields, authId) {
  return apiFetch(`/proyectos/${encodeURIComponent(codigoOriginal)}${eq(authId)}`, {
    method: 'PUT',
    body: fields,
  });
}

// ── CxC (Cobros) ──

export async function syncArmadas(codigoProyecto, armadas, opts, authId) {
  return apiFetch(`/cxc/sync-armadas${eq(authId)}`, {
    method: 'PUT',
    body: { codigoProyecto, armadas, ...opts },
  });
}

export async function addArmadas(armadas, opts, authId) {
  return apiFetch(`/cxc/armadas${eq(authId)}`, {
    method: 'POST',
    body: { armadas, ...opts },
  });
}

export async function updateCxCCell(sheetRow, colIdx, value, authId) {
  return apiFetch(`/cxc/${sheetRow}/cell${eq(authId)}`, {
    method: 'PATCH',
    body: { colIdx, value },
  });
}

export async function ensureCxcDetracCols(authId) {
  return apiFetch(`/cxc/ensure-detrac-cols${eq(authId)}`, {
    method: 'POST',
  });
}

// ── CxP (Pagos) ──

export async function addCxP(entries, authId) {
  return apiFetch(`/cxp${eq(authId)}`, {
    method: 'POST',
    body: entries,
  });
}

export async function updateCxPCell(sheetRow, colIdx, value, authId) {
  return apiFetch(`/cxp/${sheetRow}/cell${eq(authId)}`, {
    method: 'PATCH',
    body: { colIdx, value },
  });
}

export async function deleteSheetRow(sheetName, sheetRow, authId) {
  return apiFetch(`/cxp/${sheetRow}${eq(authId)}&sheet=${encodeURIComponent(sheetName)}`, {
    method: 'DELETE',
  });
}

export async function ensureCxpDetCols(authId) {
  return apiFetch(`/cxp/ensure-cols${eq(authId)}`, {
    method: 'POST',
  });
}

// ── Clientes ──

export async function addCliente({ cliente, ruc, razon }, authId) {
  return apiFetch(`/clientes${eq(authId)}`, {
    method: 'POST',
    body: { cliente, ruc, razon },
  });
}

// ── Adicionales / Deductivos ──

export async function addAdicDeduct(entry, authId) {
  return apiFetch(`/adic-deduct${eq(authId)}`, {
    method: 'POST',
    body: entry,
  });
}

export async function updateAdicAndRecalc(sheetRow, colIndex, value, proyecto, authId) {
  return apiFetch(`/adic-deduct/${sheetRow}/cell${eq(authId)}`, {
    method: 'PATCH',
    body: { colIdx: colIndex, value, proyecto },
  });
}

export async function deleteAdicDeduct(sheetRow, proyecto, authId) {
  return apiFetch(`/adic-deduct/${sheetRow}${eq(authId)}&proyecto=${encodeURIComponent(proyecto)}`, {
    method: 'DELETE',
  });
}

// backward compat alias
export const updateAdicDeductCell = updateAdicAndRecalc;

// ── Bancos ──

export async function fetchBancosData(empresaId) {
  try {
    return await apiFetch(`/bancos${eq(empresaId)}`);
  } catch {
    return [];
  }
}

export async function saveBancoCell(cuentaId, anio, campo, valor, empresaId) {
  return apiFetch(`/bancos/cell${eq(empresaId)}`, {
    method: 'PATCH',
    body: { cuentaId, anio, campo, valor },
  });
}

export async function ensureBancosSheet(empresaId) {
  return apiFetch(`/bancos/ensure-sheet${eq(empresaId)}`, {
    method: 'POST',
  });
}

// ── Tickets ──

export async function getTickets(empresaId) {
  try {
    return await apiFetch(`/tickets${eq(empresaId)}`);
  } catch {
    return [];
  }
}

export function getTicketCols() {
  // Column detection is now server-side; return null for backward compat
  return null;
}

export async function getNextTicketId(empresaId) {
  const res = await apiFetch(`/tickets/next-id${eq(empresaId)}`);
  return res.id;
}

export async function appendTicket(ticket, empresaId) {
  return apiFetch(`/tickets${eq(empresaId)}`, {
    method: 'POST',
    body: ticket,
  });
}

export async function updateTicketCell(sheetRow, colIdx, value, empresaId) {
  return apiFetch(`/tickets/${sheetRow}/cell${eq(empresaId)}`, {
    method: 'PATCH',
    body: { colIdx, value },
  });
}

export async function ensureTicketsSheet(empresaId) {
  return apiFetch(`/tickets/ensure-sheet${eq(empresaId)}`, {
    method: 'POST',
  });
}

// ── Spreadsheet management ──

export const SHEET_TABS = [
  { title: 'PROYECTOS', headers: ['CÓDIGO','EMPRESA','CLIENTE','DESCRIPCIÓN','E.COMERCIAL','E.OPERATIVO','PRESUPUESTO','ADICIONALES','DEDUCTIVOS','IDENTIFICADOR','TIPO SERVICIO','%DETRACCIÓN','E.ADMIN','ITEM','AÑO','REV','DÍAS PAGO','MONTO VIGENTE','MONEDA'] },
  { title: 'CxC', headers: ['N°','PROYECTO','EMPRESA','CLIENTE','N° FACTURA','TIPO PAGO','MONTO BRUTO','% DETRACCIÓN','DETRACCIÓN','MONTO NETO','FECHA PROG.','FECHA REAL','DÍAS ATRASO','ESTADO','FECHA PROG. DETRAC.','FECHA REAL DETRAC.','ESTADO DETRAC.'] },
  { title: 'CxP', headers: ['N°','RUC/DNI','PROVEEDOR','EMPRESA','DESCRIPCIÓN','CENTRO COSTO','COMPROBANTE','CÓDIGO','FECHA EMISIÓN','FECHA VENCIMIENTO','AFECTO','MONTO BRUTO','MONTO NETO','ESTADO','DÍAS ATRASO','MEDIO PAGO','CTA DESTINO','CTA ORIGEN','MES DEVENGADO','MONTO RET/DET','FECHA REAL PAGO','FECHA PROG. RET/DET','FECHA REAL RET/DET','ESTADO RET/DET','PROYECTO','CONTACTO','COMENTARIO','FUENTE PAGO'] },
  { title: 'CLIENTES', headers: ['CLIENTE','RUC','RAZÓN SOCIAL'] },
  { title: 'PARÁMETROS', headers: ['E.COMERCIAL','E.OPERATIVO','E.ADMIN','TIPO SERVICIO','%DETRACCIÓN','MONEDA','CENTRO COSTO','MEDIO PAGO','COMPROBANTE'] },
  { title: 'ADIC_DEDUCT', headers: ['PROYECTO','TIPO','DESCRIPCIÓN','MONTO','FECHA','ESTADO','DOCUMENTO','OBSERVACIÓN'] },
  { title: 'BANCOS', headers: ['CUENTA_ID','AÑO','SALDO_INICIAL','ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'] },
  { title: 'TICKETS', headers: ['ID','TIPO','PRIORIDAD','ESTADO','TITULO','DESCRIPCION','VISTA_ORIGEN','SCREENSHOT','REPORTADO_POR','FECHA_CREACION','FECHA_UPDATE','FECHA_CIERRE','VERSION','NOTAS','ETIQUETAS'] },
];

export async function createSpreadsheet(title, _token) {
  const res = await apiFetch('/spreadsheets', {
    method: 'POST',
    body: { title },
  });
  return res.spreadsheetId;
}

// ── Legacy helpers kept for backward compatibility (no-ops) ──

export async function fetchRange(_sheetName, _sid) {
  console.warn('fetchRange() is deprecated — use backend API endpoints instead');
  return [];
}

export async function fetchRangeSafe(_sheetName, _sid) {
  return [];
}
