import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { updateCxCCell, updateCxPCell, updateProyecto, saveBancoCell, getTickets, updateTicketCell, getTicketCols } from '../services/sheets';
import { apiFetch } from '../services/api';

const MODEL_FAST = 'claude-haiku-4-5-20251001';
const MODEL_POWERFUL = 'claude-sonnet-4-20250514';

const SONNET_TRIGGERS = [
  'analiza', 'análisis', 'compara', 'comparación',
  'explica en detalle', 'por qué', 'diagnostica',
  'proyecta', 'proyección', 'escenario',
  'qué debería hacer', 'recomienda', 'estrategia',
  'conciliación', 'descuadre', 'break-even',
  'cash flow', 'flujo de caja completo',
  'resumen ejecutivo', 'reporte',
];

const chooseModel = (msg) => {
  const t = msg.toLowerCase();
  for (const trigger of SONNET_TRIGGERS) {
    if (t.includes(trigger)) return MODEL_POWERFUL;
  }
  return MODEL_FAST;
};

const CACHE_TTL = 5 * 60 * 1000;
const DAILY_LIMIT = 50;
const LIMIT_KEY = 'controlpro_chat_uso';

const checkDailyLimit = () => {
  const raw = localStorage.getItem(LIMIT_KEY);
  const uso = raw ? JSON.parse(raw) : {};
  const hoy = new Date().toISOString().slice(0, 10);
  if (uso.fecha !== hoy) return { allowed: true, remaining: DAILY_LIMIT, used: 0 };
  if (uso.mensajes >= DAILY_LIMIT) return { allowed: false, remaining: 0, used: uso.mensajes };
  return { allowed: true, remaining: DAILY_LIMIT - uso.mensajes, used: uso.mensajes };
};

const recordUsage = (tokens) => {
  const raw = localStorage.getItem(LIMIT_KEY);
  const uso = raw ? JSON.parse(raw) : {};
  const hoy = new Date().toISOString().slice(0, 10);
  if (uso.fecha !== hoy) { uso.fecha = hoy; uso.mensajes = 0; uso.tokens = 0; }
  uso.mensajes += 1;
  uso.tokens += (tokens || 500);
  localStorage.setItem(LIMIT_KEY, JSON.stringify(uso));
};

const genCacheKey = (msg, empresa) => {
  const norm = msg.toLowerCase().trim().replace(/[¿¡?!.,;:]/g, '').replace(/\s+/g, ' ');
  return `${norm}__${empresa}`;
};

const fm = n => {
  if (n == null || isNaN(n)) return '\u2014';
  return (n < 0 ? '-S/ ' : 'S/ ') + Math.abs(n).toLocaleString('es-PE', { minimumFractionDigits: 0 });
};

const EMPRESAS = { mt: 'Mascon Tech', mi: 'Mascon Ingeniería', ab: 'Aubuild' };

const CHIPS = [
  '¿Cuánto nos deben?',
  '¿Qué pagos vencen esta semana?',
  'Resumen financiero',
  '¿Cómo van los proyectos?',
];

// Simple markdown -> React renderer
const renderMd = (text) => {
  if (!text) return null;
  const lines = text.split('\n');
  const elements = [];
  lines.forEach((line, li) => {
    if (li > 0) elements.push(<br key={'br' + li} />);
    const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    parts.forEach((p, pi) => {
      if (p.startsWith('**') && p.endsWith('**')) {
        elements.push(<strong key={li + '-' + pi} style={{ color: '#fff' }}>{p.slice(2, -2)}</strong>);
      } else if (p.startsWith('*') && p.endsWith('*') && p.length > 2) {
        elements.push(<em key={li + '-' + pi}>{p.slice(1, -1)}</em>);
      } else {
        elements.push(<span key={li + '-' + pi}>{p}</span>);
      }
    });
  });
  return elements;
};

export default function ChatAsistente({ data, empresaId, onRefresh, isOpen, onClose }) {
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const cacheRef = useRef(new Map());

  const scroll = () => { setTimeout(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, 60); };
  useEffect(scroll, [msgs, loading]);
  useEffect(() => { if (isOpen && inputRef.current) inputRef.current.focus(); }, [isOpen]);
  // Reset chat + cache when empresa changes
  useEffect(() => { setMsgs([]); cacheRef.current.clear(); }, [empresaId]);

  // Tickets context
  const [tickets, setTickets] = useState([]);
  useEffect(() => { getTickets(empresaId).then(t => setTickets(t)).catch(() => {}); }, [empresaId]);

  // -- Map raw data --
  const { prs, cxc, cxp, cxcCols, cxpCols } = useMemo(() => {
    if (!data) return { prs: [], cxc: [], cxp: [], cxcCols: {}, cxpCols: {} };
    const ei = empresaId;
    return {
      prs: (data.proyectos || []).filter(r => r[1] === ei).map(r => ({
        c: r[0], cl: r[2], d: r[3], eC: r[4], eO: r[5],
        p: r[6] || 0, a: r[7] || 0, x: r[8] || 0, dp: r[11]
      })),
      cxc: (data.cobros || []).filter(r => r[0] === ei).map(r => ({
        cl: r[1], pr: r[2], t: r[3], b: r[4], dt: r[5], n: r[6],
        fp: r[7], fr: r[8], s: r[9], fpd: r[10], frd: r[11], sd: r[12], ri: r[13]
      })),
      cxp: (data.pagos || []).filter(r => r[0] === ei).map(r => ({
        pv: r[1], d: r[2], cc: r[3], b: r[4], n: r[5],
        fv: r[6], s: r[7], di: r[8], pr: r[9], ri: r[10],
        mrd: r[11], comp: r[12], dEst: r[14], frp: r[16], fuente: r[19]
      })),
      cxcCols: data.cxcCols || {},
      cxpCols: data.cxpCols || {}
    };
  }, [data, empresaId]);

  // -- Smart context: only send relevant data per query --
  const buildSmartContext = useCallback((msg) => {
    const hoy = new Date().toISOString().slice(0, 10);
    const empresa = EMPRESAS[empresaId] || empresaId;
    const texto = msg.toLowerCase();

    // Summary calculations
    const cobrado = cxc.filter(c => c.s === 'Pagado').reduce((s, c) => s + c.n, 0);
    const pendCxC = cxc.filter(c => c.s === 'Pendiente' || c.s === 'Programado').reduce((s, c) => s + c.n, 0);
    const vencCxC = cxc.filter(c => c.s === 'Pendiente' && c.fp && c.fp < hoy);
    const pendCxP = cxp.filter(c => c.s !== 'Pagado' && c.s !== 'Anulado').reduce((s, c) => s + c.n, 0);
    const vencCxP = cxp.filter(c => c.s === 'Pendiente' && c.fv && c.fv < hoy);

    // -- Header + Summary (always, ~150 tokens) --
    let ctx = `Eres el asistente financiero de ControlPro, app de control financiero para empresas de ingeniería en Perú.
FECHA: ${hoy}. EMPRESA: ${empresa}.

RESUMEN:
- ${prs.length} proyectos: ${prs.map(p => p.c + ' (' + (p.cl || '?') + ')').join(', ') || 'ninguno'}
- CxC: ${fm(cobrado)} cobrado, ${fm(pendCxC)} pendiente, ${vencCxC.length} vencidos${vencCxC.length > 0 ? ' (' + vencCxC.map(c => c.pr).join(', ') + ')' : ''}
- CxP: ${fm(pendCxP)} por pagar, ${vencCxP.length} vencidos${vencCxP.length > 0 ? ' (' + vencCxP.map(c => c.pv || '').join(', ') + ')' : ''}
`;

    // -- Detect project mention --
    const detectProy = () => {
      for (const p of prs) {
        if (texto.includes(p.c.toLowerCase())) return p;
        if (p.cl && texto.includes(p.cl.toLowerCase())) return p;
        const id = p.c.split('_').pop()?.split('.')[0]?.toLowerCase();
        if (id && id.length > 2 && texto.includes(id)) return p;
      }
      return null;
    };

    const proy = detectProy();

    if (proy) {
      const cxcP = cxc.filter(c => c.pr === proy.c);
      const cxpP = cxp.filter(c => c.pr === proy.c);
      ctx += `
PROYECTO ${proy.c}:
- Cliente: ${proy.cl || '\u2014'} | Desc: ${proy.d || '\u2014'} | Vigente: ${fm(proy.p + proy.a - proy.x)}
- E.Com: ${proy.eC || '\u2014'} | E.Op: ${proy.eO || '\u2014'}
- CxC (${cxcP.length}):
${cxcP.map(c => `  [ri:${c.ri}] ${c.t || '\u2014'} | N:${fm(c.n)} | ${c.s} | Prog:${c.fp || '\u2014'} Real:${c.fr || '\u2014'}${c.dt > 0 ? ` | Det:${fm(c.dt)} EstDet:${c.sd || '\u2014'}` : ''}`).join('\n') || '  (ninguno)'}
- CxP (${cxpP.length}):
${cxpP.map(c => `  [ri:${c.ri}] ${c.pv || '\u2014'} | ${c.d || '\u2014'} | N:${fm(c.n)} | ${c.s} | Vence:${c.fv || '\u2014'}`).join('\n') || '  (ninguno)'}
`;
    } else if (texto.match(/cob|cxc|debe|pag.*client|factur|venci.*cobr|pendiente.*cobr/)) {
      ctx += `
CxC DETALLE (${cxc.length}):
${cxc.map(c => `[ri:${c.ri}] ${c.pr} | ${c.t || '\u2014'} | N:${fm(c.n)} | ${c.s} | Prog:${c.fp || '\u2014'} Real:${c.fr || '\u2014'}${c.dt > 0 ? ` | Det:${fm(c.dt)} EstDet:${c.sd || '\u2014'}` : ''}`).join('\n') || '(sin registros)'}
`;
    } else if (texto.match(/pagar|cxp|proveed|gasto|factura.*prov|venci.*pag/)) {
      ctx += `
CxP DETALLE (${cxp.length}):
${cxp.map(c => `[ri:${c.ri}] ${c.pv || '\u2014'} | ${c.d || '\u2014'} | N:${fm(c.n)} | ${c.s} | Vence:${c.fv || '\u2014'} | Proy:${c.pr || '\u2014'}${c.mrd > 0 ? ` | Ret:${fm(c.mrd)} EstDet:${c.dEst || '\u2014'}` : ''}`).join('\n') || '(sin registros)'}
`;
    } else if (texto.match(/flujo|caja|liquid|saldo|banco|concili|interbank/)) {
      ctx += `
FLUJO DE CAJA:
- Cuentas: CTA-01 Interbank Mascon (operativa), CTA-02 BN Mascon (detracciones), CTA-03 Interbank Aubuild, CTA-04 BN Aubuild.
- Mascon Tech y Mascon Ingeniería comparten RUC y cuentas bancarias.
- Detracciones SUNAT: El % se retiene y va al BN. Solo sirve para pagar tributos.
`;
    } else if (texto.match(/ticket|bug|error|mejora|reporte|tk-/i)) {
      const tOpen = tickets.filter(t => t.estado === 'Abierto' || t.estado === 'En Progreso');
      ctx += `
TICKETS ABIERTOS (${tOpen.length}):
${tOpen.map(t => `${t.id} | ${t.tipo} | ${t.prioridad} | ${t.titulo} (${t.estado})`).join('\n') || '(ninguno)'}
`;
    }

    // -- Actions format (always) --
    ctx += `
CAPACIDAD DE ACCIONES:
Puedes proponer acciones que el usuario confirma con click.

FORMATO:
---ACCIONES---
[{"label":"Confirmar","tipo":"marcar_cxc_pagada","datos":{"ri":5,"proyecto":"0374","concepto":"Val.3","fechaPago":"${hoy}","montoNeto":7568,"detraccion":315}},{"label":"Cancelar","tipo":"cancelar","datos":null}]
---FIN_ACCIONES---

TIPOS: marcar_cxc_pagada (datos: ri,proyecto,concepto,fechaPago,montoNeto,detraccion), marcar_cxp_pagada (ri,proveedor,descripcion,fechaPago), cambiar_estado_proyecto (codigo,nuevoEstado), registrar_saldo_banco (cuenta,mes,saldo), cerrar_ticket (id,motivo), cancelar.

REGLAS:
- Muestra detalle completo ANTES de botones. SIEMPRE incluye Cancelar.
- Max 1 acción principal. Usa [ri:X] para referenciar filas.
- Si no encuentras el registro exacto, NO propongas acción. Pregunta.
- Si el usuario menciona fecha ("ayer", "el viernes"), calcúlala respecto a ${hoy}.

INSTRUCCIONES:
- Español, breve y directo. Max 150 palabras salvo que pidan detalle.
- NUNCA uses emojis. Tono profesional.
- Montos exactos, formato "S/ X,XXX". NUNCA inventes números.
- Si no tienes el dato, di "no tengo esa información en los datos actuales".
- Si detectas problemas (vencidos, descuadres), menciónalo.`;

    return ctx;
  }, [prs, cxc, cxp, empresaId, tickets]);

  // -- Parse response (separate text from actions) --
  const parseResponse = (text) => {
    if (text.includes('---ACCIONES---')) {
      const parts = text.split('---ACCIONES---');
      const visible = parts[0].trim();
      try {
        const jsonStr = parts[1].split('---FIN_ACCIONES---')[0].trim();
        return { text: visible, actions: JSON.parse(jsonStr) };
      } catch { return { text: visible, actions: null }; }
    }
    return { text, actions: null };
  };

  // -- Send message (with cache, model selection, daily limit) --
  const send = async (text) => {
    const t = (text || input).trim();
    if (!t || loading) return;

    // Check daily limit
    const limit = checkDailyLimit();
    if (!limit.allowed) {
      setMsgs(prev => [...prev,
        { role: 'user', text: t, ts: Date.now() },
        { role: 'assistant', text: `Límite diario alcanzado (${DAILY_LIMIT} consultas). Se reinicia mañana.`, ts: Date.now() + 1 }
      ]);
      setInput('');
      return;
    }

    // Check cache
    const cacheKey = genCacheKey(t, empresaId);
    const cached = cacheRef.current.get(cacheKey);
    if (cached && (Date.now() - cached.ts < CACHE_TTL)) {
      setMsgs(prev => [...prev,
        { role: 'user', text: t, ts: Date.now() },
        { role: 'assistant', text: cached.text, actions: cached.actions, ts: Date.now() + 1, fromCache: true }
      ]);
      setInput('');
      return;
    }

    // Add user message
    const userMsg = { role: 'user', text: t, ts: Date.now() };
    setMsgs(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    // Choose model
    const modelo = chooseModel(t);

    try {
      // History: last 4 non-cached messages
      const hist = [...msgs.filter(m => !m.fromCache).slice(-4), userMsg].map(m => ({ role: m.role, content: m.text }));
      const d = await apiFetch('/chat/message', {
        method: 'POST',
        body: {
          model: modelo,
          max_tokens: modelo === MODEL_FAST ? 512 : 1024,
          system: buildSmartContext(t),
          messages: hist,
        },
      });
      if (d.error) throw new Error(d.error);
      const raw = d.content?.[0]?.text || 'Sin respuesta';
      const { text: vis, actions } = parseResponse(raw);
      const tokensUsed = (d.usage?.input_tokens || 0) + (d.usage?.output_tokens || 0);

      setMsgs(prev => [...prev, {
        role: 'assistant', text: vis, actions, ts: Date.now(),
        modelo, tokens: tokensUsed
      }]);

      // Save to cache
      cacheRef.current.set(cacheKey, { text: vis, actions, ts: Date.now() });
      if (cacheRef.current.size > 50) {
        const firstKey = cacheRef.current.keys().next().value;
        cacheRef.current.delete(firstKey);
      }

      // Record daily usage
      recordUsage(tokensUsed);
    } catch (err) {
      setMsgs(prev => [...prev, { role: 'assistant', text: `Error al conectar: ${err.message}`, ts: Date.now() }]);
    }
    setLoading(false);
  };

  // -- Execute action --
  const execAction = async (action, msgTs) => {
    if (action.tipo === 'cancelar') {
      setMsgs(prev => [
        ...prev.map(m => m.ts === msgTs ? { ...m, done: true } : m),
        { role: 'assistant', text: 'Entendido, no se realizó ningún cambio.', ts: Date.now() }
      ]);
      return;
    }

    setLoading(true);
    try {
      const d = action.datos;

      if (action.tipo === 'marcar_cxc_pagada') {
        if (cxcCols.estado >= 0) await updateCxCCell(d.ri, cxcCols.estado, 'Pagado', empresaId);
        if (cxcCols.fechaReal >= 0 && d.fechaPago) await updateCxCCell(d.ri, cxcCols.fechaReal, d.fechaPago, empresaId);
        if (d.detraccion > 0 && cxcCols.estadoDet >= 0) await updateCxCCell(d.ri, cxcCols.estadoDet, 'Pendiente', empresaId);
        setMsgs(prev => [
          ...prev.map(m => m.ts === msgTs ? { ...m, done: true } : m),
          { role: 'assistant', text: `${d.concepto || 'Cobro'} de ${d.proyecto || '?'} marcado como Pagado (${d.fechaPago}). Neto ${fm(d.montoNeto)}.${d.detraccion > 0 ? ` Detraccion ${fm(d.detraccion)} - pendiente BN.` : ''}`, ts: Date.now() }
        ]);
      }

      else if (action.tipo === 'marcar_cxp_pagada') {
        if (cxpCols.estado >= 0) await updateCxPCell(d.ri, cxpCols.estado, 'Pagado', empresaId);
        if (cxpCols.fechaRealPago >= 0 && d.fechaPago) await updateCxPCell(d.ri, cxpCols.fechaRealPago, d.fechaPago, empresaId);
        setMsgs(prev => [
          ...prev.map(m => m.ts === msgTs ? { ...m, done: true } : m),
          { role: 'assistant', text: `Pago a ${d.proveedor || '?'} (${d.descripcion || ''}) marcado como Pagado (${d.fechaPago}).`, ts: Date.now() }
        ]);
      }

      else if (action.tipo === 'cambiar_estado_proyecto') {
        await updateProyecto(d.codigo, { eOperativo: d.nuevoEstado }, empresaId);
        setMsgs(prev => [
          ...prev.map(m => m.ts === msgTs ? { ...m, done: true } : m),
          { role: 'assistant', text: `Proyecto ${d.codigo} actualizado a estado operativo: ${d.nuevoEstado}.`, ts: Date.now() }
        ]);
      }

      else if (action.tipo === 'cerrar_ticket') {
        const tk = tickets.find(t => t.id === d.id);
        if (tk) {
          const tc = getTicketCols();
          if (tc && tc.estado >= 0) await updateTicketCell(tk.ri, tc.estado, 'Cerrado', empresaId);
          const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
          if (tc && tc.fechaCierre >= 0) await updateTicketCell(tk.ri, tc.fechaCierre, now, empresaId);
          if (tc && tc.fechaUpdate >= 0) await updateTicketCell(tk.ri, tc.fechaUpdate, now, empresaId);
          setMsgs(prev => [
            ...prev.map(m => m.ts === msgTs ? { ...m, done: true } : m),
            { role: 'assistant', text: `Ticket ${d.id} cerrado.${d.motivo ? ' Motivo: ' + d.motivo : ''}`, ts: Date.now() }
          ]);
          getTickets(empresaId).then(t => setTickets(t)).catch(() => {});
        }
      }

      else if (action.tipo === 'registrar_saldo_banco') {
        const anio = new Date().getFullYear();
        const mes = new Date().getMonth() + 1;
        await saveBancoCell(d.cuenta, anio, d.mes || mes, d.saldo, empresaId);
        setMsgs(prev => [
          ...prev.map(m => m.ts === msgTs ? { ...m, done: true } : m),
          { role: 'assistant', text: `Saldo de ${d.cuenta} registrado: ${fm(d.saldo)}.`, ts: Date.now() }
        ]);
      }

      // Invalidate cache after any data modification
      cacheRef.current.clear();

      if (onRefresh) onRefresh();
    } catch (err) {
      setMsgs(prev => [...prev, { role: 'assistant', text: `Error: ${err.message}. Intenta hacerlo manualmente.`, ts: Date.now() }]);
    }
    setLoading(false);
  };

  // -- Daily usage for render --
  const usage = checkDailyLimit();
  const usageColor = usage.used > 48 ? '#ef4444' : usage.used > 40 ? '#f59e0b' : '#4a5060';

  // -- Styles --
  const S = {
    panel: {
      width: 380, height: '100%', display: 'flex', flexDirection: 'column',
      background: '#0a0b10', borderLeft: '1px solid #1e2030',
    },
    header: {
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '10px 14px', borderBottom: '1px solid #1e2030', flexShrink: 0,
    },
    msgArea: { flex: 1, overflowY: 'auto', padding: '12px 14px' },
    userBubble: {
      background: '#1e1b4b', color: '#e2e4e9', borderRadius: '12px 12px 0 12px',
      padding: '8px 12px', fontSize: 12, lineHeight: 1.5, maxWidth: '85%',
      marginLeft: 'auto', marginBottom: 8, wordBreak: 'break-word',
    },
    aiBubble: {
      background: '#111827', color: '#e2e4e9', borderRadius: '12px 12px 12px 0',
      padding: '8px 12px', fontSize: 12, lineHeight: 1.5, maxWidth: '85%',
      marginBottom: 2, wordBreak: 'break-word', whiteSpace: 'pre-wrap',
    },
    chip: {
      background: 'transparent', border: '1px solid #374151', color: '#9ca3af',
      borderRadius: 20, padding: '5px 12px', fontSize: 10, cursor: 'pointer',
    },
    inputBar: {
      display: 'flex', gap: 6, padding: '10px 14px',
      borderTop: '1px solid #1e2030', flexShrink: 0,
    },
    input: {
      flex: 1, background: '#111827', border: '1px solid #1e2030', color: '#e2e4e9',
      borderRadius: 8, padding: '8px 12px', fontSize: 12, outline: 'none',
      fontFamily: 'inherit',
    },
    sendBtn: {
      background: '#8b5cf6', color: '#fff', border: 'none', borderRadius: 8,
      padding: '8px 14px', fontSize: 11, fontWeight: 600, cursor: 'pointer',
    },
    actionBtn: (primary) => ({
      background: primary ? '#1e1b4b' : 'transparent',
      border: '1px solid ' + (primary ? '#8b5cf6' : '#374151'),
      color: primary ? '#c4b5fd' : '#9ca3af',
      borderRadius: 8, padding: '6px 14px', fontSize: 10, fontWeight: 600,
      cursor: 'pointer',
    }),
    badge: {
      fontSize: 9, marginTop: 1, marginBottom: 8, paddingLeft: 4,
    },
  };

  // -- Render --
  return (
    <div style={{ width: isOpen ? 380 : 0, flexShrink: 0, overflow: 'hidden', transition: 'width 0.3s ease', height: '100%' }}>
      {/* Panel */}
      {isOpen && (
        <div style={S.panel}>
          {/* Header */}
          <div style={S.header}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 14 }}>{'\u2B21'}</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#e8eaf0' }}>Asistente ControlPro</span>
            </div>
            <span
              onClick={onClose}
              style={{ cursor: 'pointer', color: '#6b7280', fontSize: 14, padding: '2px 6px' }}
            >{'\u2715'}</span>
          </div>

          {/* Messages */}
          <div ref={scrollRef} style={S.msgArea}>
            {/* Welcome */}
            <div style={S.aiBubble}>
              Soy el asistente de ControlPro.{'\n\n'}Puedo ayudarte con:{'\n'}{'\u2022'} Consultar saldos, cobros y pagos{'\n'}{'\u2022'} Guiarte paso a paso en tareas{'\n'}{'\u2022'} Marcar cobros/pagos como pagados{'\n'}{'\u2022'} Analizar el flujo de caja{'\n\n'}{'\u00BF'}En qu{'\u00E9'} te puedo ayudar?
            </div>
            <div style={{ ...S.badge, color: '#4a5060', marginBottom: 10 }}>Haiku</div>

            {/* Chips */}
            {msgs.length === 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {CHIPS.map(c => (
                  <span key={c} onClick={() => send(c)} style={S.chip}
                    onMouseEnter={e => e.currentTarget.style.borderColor = '#8b5cf6'}
                    onMouseLeave={e => e.currentTarget.style.borderColor = '#374151'}
                  >{c}</span>
                ))}
              </div>
            )}

            {/* Message history */}
            {msgs.map((m, i) => (
              <div key={i}>
                <div style={m.role === 'user' ? S.userBubble : S.aiBubble}>
                  {m.role === 'assistant' ? renderMd(m.text) : m.text}
                </div>
                {/* Model / cache badge */}
                {m.role === 'assistant' && (
                  <div style={{ ...S.badge, color: m.fromCache ? '#4ade80' : m.modelo === MODEL_POWERFUL ? '#c4b5fd' : '#4a5060' }}>
                    {m.fromCache ? 'Cache' : m.modelo === MODEL_POWERFUL ? 'Sonnet' : m.modelo === MODEL_FAST ? 'Haiku' : ''}
                    {m.tokens > 0 && !m.fromCache ? ` \u00b7 ${m.tokens} tk` : ''}
                  </div>
                )}
                {/* Action buttons */}
                {m.role === 'assistant' && m.actions && !m.done && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10, paddingLeft: 4 }}>
                    {m.actions.map((a, j) => (
                      <button
                        key={j}
                        onClick={() => execAction(a, m.ts)}
                        disabled={loading}
                        style={{ ...S.actionBtn(a.tipo !== 'cancelar'), opacity: loading ? 0.5 : 1 }}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                )}
                {m.role === 'assistant' && m.actions && m.done && (
                  <div style={{ fontSize: 9, color: '#4a5060', marginBottom: 8, paddingLeft: 4 }}>
                    Acci{'\u00F3'}n ejecutada
                  </div>
                )}
              </div>
            ))}

            {/* Loading indicator */}
            {loading && (
              <div style={{ ...S.aiBubble, color: '#6b7280' }}>
                <span style={{ animation: 'pulse 1.5s ease-in-out infinite' }}>{'\u25CF\u25CF\u25CF'}</span>
              </div>
            )}
          </div>

          {/* Usage counter */}
          <div style={{ fontSize: 9, color: usageColor, padding: '0 14px 2px', textAlign: 'right' }}>
            {usage.used}/{DAILY_LIMIT} hoy
          </div>

          {/* Input */}
          <div style={S.inputBar}>
            <input
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="Escribe tu consulta..."
              style={S.input}
              disabled={loading}
            />
            <button onClick={() => send()} disabled={loading || !input.trim()} style={{ ...S.sendBtn, opacity: loading || !input.trim() ? 0.5 : 1 }}>
              Enviar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
