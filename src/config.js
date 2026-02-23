export const APP_VERSION = '5.0.0';
export const API_URL = import.meta.env.VITE_API_URL || '';

// Extraer ID si el usuario pega la URL completa del Sheet
function parseSheetId(raw) {
  if (!raw) return '';
  const m = raw.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return m ? m[1] : raw;
}
export const SHEETS_ID = parseSheetId(import.meta.env.VITE_SHEETS_ID);
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

// ── Multi-sheet config por grupo (mascon / aubuild) ──
const LS_SHEETS = 'cp_sheets_config';

export function getSheetsId(empresaId) {
  const group = 'mascon'; // All empresas use mascon account for now
  try {
    const stored = JSON.parse(localStorage.getItem(LS_SHEETS) || '{}');
    return stored[group] || SHEETS_ID;
  } catch { return SHEETS_ID; }
}

export function setSheetsId(group, id) {
  try {
    const stored = JSON.parse(localStorage.getItem(LS_SHEETS) || '{}');
    stored[group] = id;
    localStorage.setItem(LS_SHEETS, JSON.stringify(stored));
  } catch {}
}

// Datos demo (fallback cuando Google Sheets no está configurado)
export const DEMO_DATA = {
  proyectos: [
    ["0373","mi","CIRNA","Eval.San Agustín","Procede","Ejecución",5800,0,0],
    ["0374","mi","STL","Obras STL","Procede","Ejecución",150000,12000,3500],
    ["0375","mi","LMIng","Baranda+Nave","Procede","Por asignar",4000,0,0],
    ["MT01","mt","IR","Opt.Pardo","Procede","Finalizado",3200,0,0],
    ["MT02","mt","IR","Opt.Higuereta","Procede","Finalizado",2800,500,0],
    ["MT03","mt","STL","Ing.Choque","Procede","Finalizado",4500,0,0],
    ["AB02","ab","TMGI","Opt.JardinesSB","Procede","Ejecución",5044,0,0],
    ["AB03","ab","PDK","Opt.Grau","Procede","Ejecución",3500,800,0],
  ],
  cobros: [
    ["mi","STL","0374","Val.1",8260,330,7930,"2026-02-04","2026-02-02","Pagado"],
    ["mi","STL","0374","Val.2",8260,330,7930,"2026-02-04","2026-02-06","Pagado"],
    ["mi","STL","0374","Val.3",7884,315,7568,"2026-02-20",null,"Pendiente"],
    ["mi","STL","0374","Val.4",7965,956,7009,"2026-03-15",null,"Programado"],
    ["mi","CIRNA","0373","Pago",5800,696,5104,"2026-02-25",null,"Pendiente"],
    ["mt","IR","MT01","Pago",3200,384,2816,"2026-02-10","2026-02-10","Pagado"],
    ["mt","IR","MT02","Pago",3300,396,2904,"2026-02-15",null,"Pendiente"],
    ["ab","TMGI","AB02","Adelanto",5045,605,4439,"2026-02-18",null,"Pendiente"],
    ["ab","PDK","AB03","Pago1",4300,516,3784,"2026-01-28","2026-01-28","Pagado"],
  ],
  pagos: [
    ["mi","Rosa Elvira","Admin.Ene","Sueldos",1250,1250,"2026-02-05","Pagado",0],
    ["mi","Jens C.","Gerente Op.","Honorarios",2000,2000,"2026-02-05","Pagado",0],
    ["mi","Luz del Sur","Luz Ene","Servicios",1136,1136,"2026-02-05","Pagado",0],
    ["ab","Albert H.","Asist.estr.","Honorarios",500,500,"2026-02-05","Pagado",0],
    ["ab","Jens C.","Gerente Op.","Honorarios",4000,4000,"2026-02-13","Pendiente",6],
    ["ab","G.Mascon","Outsrc.admin","Outsourcing",1150,1150,"2026-02-13","Pendiente",6],
    ["ab","AECODE","Sponsor IA","Subcontratos",1859,1635,"2026-02-05","Pendiente",14],
    ["mi","Rosa E.","Caja chica","Viáticos",500,500,"2026-02-09","Vencido",10],
    ["ab","G.Mascon","Outsrc.técn.","Outsourcing",2000,2000,"2026-02-05","Pagado",0],
    ["mi","Aldoradin","Contabilidad","Outsourcing",800,736,"2026-02-13","Pagado",0],
  ],
};
