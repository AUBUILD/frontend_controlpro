import { useState, useEffect, useMemo, useCallback } from 'react';
import { getTickets, updateTicketCell, getTicketCols, ensureTicketsSheet } from '../services/sheets';

const EST = ['Abierto', 'En Progreso', 'Resuelto', 'Cerrado'];
const EST_C = { Abierto: '#3b82f6', 'En Progreso': '#f59e0b', Resuelto: '#22c55e', Cerrado: '#6b7280' };
const EST_BG = { Abierto: '#172554', 'En Progreso': '#422006', Resuelto: '#052e16', Cerrado: '#1f2937' };
const TIP_C = { Bug: '#ef4444', Mejora: '#8b5cf6', Correccion: '#f59e0b' };
const PRI_C = { Alta: '#ef4444', Media: '#f59e0b', Baja: '#22c55e' };

export default function TicketsView({ empresaId, onRefresh }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('kanban');
  const [sel, setSel] = useState(null);
  const [filt, setFilt] = useState({ estado: '', tipo: '', prioridad: '' });
  const [dragId, setDragId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await ensureTicketsSheet(empresaId);
      const data = await getTickets(empresaId);
      setTickets(data);
    } catch (e) { console.error('Load tickets:', e); }
    setLoading(false);
  }, [empresaId]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => tickets.filter(t => {
    if (filt.estado && t.estado !== filt.estado) return false;
    if (filt.tipo && t.tipo !== filt.tipo) return false;
    if (filt.prioridad && t.prioridad !== filt.prioridad) return false;
    return true;
  }), [tickets, filt]);

  const metrics = useMemo(() => ({
    total: tickets.length,
    abiertos: tickets.filter(t => t.estado === 'Abierto' || t.estado === 'En Progreso').length,
    resueltos: tickets.filter(t => t.estado === 'Resuelto' || t.estado === 'Cerrado').length,
    bugs: tickets.filter(t => t.tipo === 'Bug').length,
  }), [tickets]);

  const updateEstado = async (ticket, nuevoEstado) => {
    const tc = getTicketCols();
    if (!tc) return;
    try {
      await updateTicketCell(ticket.ri, tc.estado, nuevoEstado, empresaId);
      const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
      if (nuevoEstado === 'Cerrado' && tc.fechaCierre >= 0) await updateTicketCell(ticket.ri, tc.fechaCierre, now, empresaId);
      if (tc.fechaUpdate >= 0) await updateTicketCell(ticket.ri, tc.fechaUpdate, now, empresaId);
      await load();
    } catch (e) { console.error('Update ticket:', e); }
  };

  const onDragStart = (e, id) => { setDragId(id); e.dataTransfer.effectAllowed = 'move'; };
  const onDragOver = (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; };
  const onDrop = (e, estado) => {
    e.preventDefault();
    if (!dragId) return;
    const ticket = tickets.find(t => t.id === dragId);
    if (ticket && ticket.estado !== estado) updateEstado(ticket, estado);
    setDragId(null);
  };

  const selTicket = sel ? tickets.find(t => t.id === sel) : null;

  const badge = (color, bg) => ({
    fontSize: 9, padding: '1px 6px', borderRadius: 4,
    color, background: bg || color + '20', fontWeight: 600, display: 'inline-block',
  });
  const kpi = { background: '#101118', border: '1px solid #1e2030', borderRadius: 7, padding: '10px 14px', flex: 1 };
  const card = (t) => ({
    background: '#101118', border: '1px solid #1e2030', borderRadius: 6,
    padding: '8px 10px', cursor: 'pointer', marginBottom: 6,
    borderLeft: `3px solid ${TIP_C[t.tipo] || '#6b7280'}`,
  });

  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}><span style={{ fontSize: 11, color: '#6b7280' }}>Cargando tickets...</span></div>;

  return (
    <div style={{ display: 'flex', height: '100%', gap: 0 }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Metrics */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexShrink: 0 }}>
          {[
            { label: 'Total', value: metrics.total, color: '#c4b5fd' },
            { label: 'Abiertos', value: metrics.abiertos, color: '#3b82f6' },
            { label: 'Resueltos', value: metrics.resueltos, color: '#22c55e' },
            { label: 'Bugs', value: metrics.bugs, color: '#ef4444' },
          ].map(m => (
            <div key={m.label} style={kpi}>
              <div style={{ fontSize: 9, color: '#6b7280', marginBottom: 2 }}>{m.label}</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: m.color }}>{m.value}</div>
            </div>
          ))}
        </div>

        {/* Filters + Mode toggle */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexShrink: 0, alignItems: 'center', flexWrap: 'wrap' }}>
          {[
            { key: 'estado', label: 'Estado', opts: EST },
            { key: 'tipo', label: 'Tipo', opts: ['Bug', 'Mejora', 'Correccion'] },
            { key: 'prioridad', label: 'Prioridad', opts: ['Alta', 'Media', 'Baja'] },
          ].map(f => (
            <select key={f.key} value={filt[f.key]} onChange={e => setFilt(p => ({ ...p, [f.key]: e.target.value }))}
              style={{ padding: '4px 8px', background: '#101118', border: '1px solid #1e2030', borderRadius: 4, color: '#9ca3af', fontSize: 10 }}>
              <option value="">{f.label}: Todos</option>
              {f.opts.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          ))}
          <span style={{ flex: 1 }} />
          <div style={{ display: 'flex', gap: 2, background: '#101118', border: '1px solid #1e2030', borderRadius: 4, padding: 1 }}>
            {['kanban', 'list'].map(m => (
              <button key={m} onClick={() => setMode(m)} style={{
                padding: '3px 10px', fontSize: 10, borderRadius: 3, border: 'none',
                background: mode === m ? '#7c3aed' : 'transparent',
                color: mode === m ? '#fff' : '#6b7280', cursor: 'pointer', fontWeight: 600,
              }}>{m === 'kanban' ? 'Kanban' : 'Lista'}</button>
            ))}
          </div>
          <button onClick={load} style={{ padding: '3px 8px', background: 'transparent', border: '1px solid #1e2030', borderRadius: 4, color: '#6b7280', fontSize: 11, cursor: 'pointer' }}>{'\u21BB'}</button>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto' }}>
          {mode === 'kanban' ? (
            <div style={{ display: 'flex', gap: 10, height: '100%' }}>
              {EST.map(estado => {
                const items = filtered.filter(t => t.estado === estado);
                return (
                  <div key={estado} onDragOver={onDragOver} onDrop={e => onDrop(e, estado)}
                    style={{ flex: 1, minWidth: 160, display: 'flex', flexDirection: 'column', background: '#0a0b10', border: '1px solid #1e2030', borderRadius: 8 }}>
                    <div style={{ padding: '8px 10px', borderBottom: '1px solid #1e2030', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 10, fontWeight: 700, color: EST_C[estado] }}>{estado}</span>
                      <span style={{ fontSize: 9, color: '#4a5060' }}>{items.length}</span>
                    </div>
                    <div style={{ flex: 1, overflow: 'auto', padding: 6 }}>
                      {items.map(t => (
                        <div key={t.id} draggable onDragStart={e => onDragStart(e, t.id)} onClick={() => setSel(t.id)} style={card(t)}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <span style={{ fontSize: 9, color: '#6b7280', fontWeight: 600 }}>{t.id}</span>
                            <span style={badge(PRI_C[t.prioridad] || '#6b7280')}>{t.prioridad}</span>
                          </div>
                          <div style={{ fontSize: 11, fontWeight: 600, color: '#e2e4e9', marginBottom: 4, lineHeight: 1.3 }}>{t.titulo}</div>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            <span style={badge(TIP_C[t.tipo] || '#6b7280')}>{t.tipo}</span>
                            {t.vistaOrigen && <span style={badge('#6b7280', '#1f2937')}>{t.vistaOrigen}</span>}
                          </div>
                        </div>
                      ))}
                      {items.length === 0 && <div style={{ fontSize: 10, color: '#4a5060', textAlign: 'center', padding: 20 }}>Sin tickets</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
              <thead>
                <tr>
                  {['ID', 'Tipo', 'Prioridad', 'Estado', 'Titulo', 'Vista', 'Fecha', 'Reportado'].map(h => (
                    <th key={h} style={{ padding: '6px 8px', textAlign: 'left', fontSize: 9, fontWeight: 600, color: '#6b7280', borderBottom: '1px solid #1e2030' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(t => (
                  <tr key={t.id} onClick={() => setSel(t.id)} style={{ cursor: 'pointer', borderBottom: '1px solid #151620' }}
                    onMouseEnter={e => e.currentTarget.style.background = '#14151e'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <td style={{ padding: '6px 8px', fontWeight: 600, color: '#c4b5fd' }}>{t.id}</td>
                    <td style={{ padding: '6px 8px' }}><span style={badge(TIP_C[t.tipo] || '#6b7280')}>{t.tipo}</span></td>
                    <td style={{ padding: '6px 8px' }}><span style={badge(PRI_C[t.prioridad] || '#6b7280')}>{t.prioridad}</span></td>
                    <td style={{ padding: '6px 8px' }}><span style={badge(EST_C[t.estado] || '#6b7280', EST_BG[t.estado])}>{t.estado}</span></td>
                    <td style={{ padding: '6px 8px', color: '#e2e4e9', maxWidth: 250, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.titulo}</td>
                    <td style={{ padding: '6px 8px', color: '#6b7280', fontSize: 10 }}>{t.vistaOrigen || '\u2014'}</td>
                    <td style={{ padding: '6px 8px', color: '#6b7280', fontSize: 10 }}>{t.fechaCreacion?.slice(0, 10) || '\u2014'}</td>
                    <td style={{ padding: '6px 8px', color: '#6b7280', fontSize: 10, maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.reportadoPor || '\u2014'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {filtered.length === 0 && !loading && (
            <div style={{ textAlign: 'center', padding: 40, color: '#4a5060', fontSize: 11 }}>No hay tickets que mostrar</div>
          )}
        </div>
      </div>

      {/* Detail panel */}
      {selTicket && (
        <div style={{ width: 320, borderLeft: '1px solid #1e2030', background: '#0a0b10', display: 'flex', flexDirection: 'column', overflow: 'hidden', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderBottom: '1px solid #1e2030' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#c4b5fd' }}>{selTicket.id}</span>
            <span onClick={() => setSel(null)} style={{ cursor: 'pointer', color: '#6b7280', fontSize: 13 }}>{'\u2715'}</span>
          </div>
          <div style={{ flex: 1, overflow: 'auto', padding: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#e8eaf0', marginBottom: 10, lineHeight: 1.4 }}>{selTicket.titulo}</div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
              <span style={badge(TIP_C[selTicket.tipo] || '#6b7280')}>{selTicket.tipo}</span>
              <span style={badge(PRI_C[selTicket.prioridad] || '#6b7280')}>{selTicket.prioridad}</span>
              <span style={badge(EST_C[selTicket.estado] || '#6b7280', EST_BG[selTicket.estado])}>{selTicket.estado}</span>
            </div>
            {selTicket.descripcion && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 9, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>Descripcion</div>
                <div style={{ fontSize: 11, color: '#9ca3af', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{selTicket.descripcion}</div>
              </div>
            )}
            {selTicket.screenshot && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 9, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>Captura</div>
                <a href={selTicket.screenshot} target="_blank" rel="noopener noreferrer" style={{ fontSize: 10, color: '#7c3aed' }}>Ver en Drive</a>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 10 }}>
              {[
                ['Vista', selTicket.vistaOrigen], ['Reportado', selTicket.reportadoPor],
                ['Creado', selTicket.fechaCreacion?.slice(0, 10)], ['Actualizado', selTicket.fechaUpdate?.slice(0, 10)],
                ['Cerrado', selTicket.fechaCierre?.slice(0, 10)], ['Version', selTicket.version],
              ].map(([label, val]) => val ? (
                <div key={label}>
                  <div style={{ color: '#4a5060', fontSize: 9 }}>{label}</div>
                  <div style={{ color: '#9ca3af' }}>{val}</div>
                </div>
              ) : null)}
            </div>
            {selTicket.etiquetas && (
              <div style={{ marginTop: 10, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {selTicket.etiquetas.split(',').map(t => t.trim()).filter(Boolean).map(tag => (
                  <span key={tag} style={{ fontSize: 9, padding: '1px 6px', borderRadius: 3, background: '#1e2030', color: '#9ca3af' }}>{tag}</span>
                ))}
              </div>
            )}
            {selTicket.notas && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 9, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>Notas</div>
                <div style={{ fontSize: 10, color: '#9ca3af', whiteSpace: 'pre-wrap' }}>{selTicket.notas}</div>
              </div>
            )}
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 9, fontWeight: 600, color: '#6b7280', marginBottom: 6 }}>Cambiar estado</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {EST.filter(e => e !== selTicket.estado).map(e => (
                  <button key={e} onClick={() => updateEstado(selTicket, e)} style={{
                    padding: '4px 10px', fontSize: 9, fontWeight: 600, borderRadius: 4,
                    border: `1px solid ${EST_C[e]}40`, background: EST_BG[e],
                    color: EST_C[e], cursor: 'pointer',
                  }}>{e}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
