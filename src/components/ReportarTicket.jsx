import { useState, useRef, useEffect, useCallback } from 'react';
import { appendTicket, getNextTicketId, ensureTicketsSheet } from '../services/sheets';
import { getOAuthToken, findFolder, createFolder, getDriveEmail } from '../services/drive';
import { apiFetch } from '../services/api';
import { APP_VERSION } from '../config';

const TIPOS = ['Bug', 'Mejora', 'Correccion'];
const PRIOS = ['Alta', 'Media', 'Baja'];
const VISTAS = { da:'Dashboard', cf:'Flujo Caja', al:'Alertas', ct:'Proyectos', cc:'CxC', cx:'CxP', ar:'Archivos', bk:'Backups', tk:'Tickets', flujograma:'Flujograma', controlpro:'Panel' };

export default function ReportarTicket({ empresaId, currentView, onCreated, openTrigger }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [ssData, setSsData] = useState(null);
  const bgRef = useRef(null);
  const ovRef = useRef(null);
  const [drawing, setDrawing] = useState(false);
  const [tool, setTool] = useState('pen');
  const [lastPt, setLastPt] = useState(null);
  const [rectStart, setRectStart] = useState(null);
  const canvasState = useRef(null);
  const imgSize = useRef({ w: 0, h: 0 });
  const [form, setForm] = useState({ tipo: 'Bug', prioridad: 'Media', titulo: '', descripcion: '', etiquetas: '' });
  const [aiData, setAiData] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState(null);
  const [done, setDone] = useState(false);

  const openModal = useCallback(async () => {
    // Reset state
    setDone(false); setErr(null); setAiData(null);
    setForm({ tipo: 'Bug', prioridad: 'Media', titulo: '', descripcion: '', etiquetas: '' });
    // Capture screenshot BEFORE opening modal (so modal is not visible in capture)
    let captured = null;
    try {
      const { default: html2canvas } = await import('html2canvas');
      const el = document.getElementById('root');
      const canvas = await html2canvas(el, { scale: 0.5, useCORS: true, backgroundColor: '#090a0f' });
      captured = canvas.toDataURL('image/png', 0.8);
    } catch (e) {
      console.error('Screenshot failed:', e);
    }
    setSsData(captured);
    setStep(captured ? 0 : 1);
    setOpen(true); // Open AFTER capture
  }, []);

  // External trigger from sidebar button
  useEffect(() => {
    if (openTrigger > 0) openModal();
  }, [openTrigger, openModal]);

  // Keyboard shortcut Ctrl+Shift+B
  useEffect(() => {
    const handler = (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'B' || e.key === 'b')) {
        e.preventDefault(); openModal();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [openModal]);

  // Init canvases when screenshot ready
  useEffect(() => {
    if (!ssData || step !== 0 || !bgRef.current || !ovRef.current) return;
    const img = new Image();
    img.onload = () => {
      const container = bgRef.current.parentElement;
      const maxW = container.clientWidth - 20;
      const maxH = container.clientHeight - 10;
      const s = Math.min(maxW / img.width, maxH / img.height, 1);
      const w = Math.round(img.width * s);
      const h = Math.round(img.height * s);
      imgSize.current = { w, h };
      bgRef.current.width = w; bgRef.current.height = h;
      ovRef.current.width = w; ovRef.current.height = h;
      bgRef.current.getContext('2d').drawImage(img, 0, 0, w, h);
    };
    img.src = ssData;
  }, [ssData, step]);

  // Drawing handlers
  const getPos = (e) => {
    const r = ovRef.current.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (ovRef.current.width / r.width),
      y: (e.clientY - r.top) * (ovRef.current.height / r.height),
    };
  };

  const onDown = (e) => {
    setDrawing(true);
    const p = getPos(e);
    if (tool === 'rect') {
      // Save canvas state for rectangle preview
      if (ovRef.current) canvasState.current = ovRef.current.getContext('2d').getImageData(0, 0, ovRef.current.width, ovRef.current.height);
      setRectStart(p);
    } else {
      setLastPt(p);
    }
  };

  const onMove = (e) => {
    if (!drawing || !ovRef.current) return;
    const p = getPos(e);
    const ctx = ovRef.current.getContext('2d');
    if (tool === 'pen' && lastPt) {
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(lastPt.x, lastPt.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      setLastPt(p);
    } else if (tool === 'rect' && rectStart && canvasState.current) {
      // Preview rectangle while dragging
      ctx.putImageData(canvasState.current, 0, 0);
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2; ctx.setLineDash([6, 3]);
      ctx.strokeRect(Math.min(rectStart.x, p.x), Math.min(rectStart.y, p.y), Math.abs(p.x - rectStart.x), Math.abs(p.y - rectStart.y));
      ctx.setLineDash([]);
    }
  };

  const onUp = (e) => {
    if (!drawing) return;
    setDrawing(false);
    if (tool === 'rect' && rectStart && ovRef.current) {
      const p = getPos(e);
      const ctx = ovRef.current.getContext('2d');
      // Restore clean state (remove preview), then draw final solid rect
      if (canvasState.current) ctx.putImageData(canvasState.current, 0, 0);
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2;
      ctx.strokeRect(Math.min(rectStart.x, p.x), Math.min(rectStart.y, p.y), Math.abs(p.x - rectStart.x), Math.abs(p.y - rectStart.y));
      setRectStart(null);
      canvasState.current = null;
    }
    setLastPt(null);
  };

  const clearAnnotations = () => {
    if (!ovRef.current) return;
    ovRef.current.getContext('2d').clearRect(0, 0, ovRef.current.width, ovRef.current.height);
  };

  const getMergedImage = () => {
    if (!bgRef.current || !ovRef.current) return ssData;
    const c = document.createElement('canvas');
    c.width = bgRef.current.width; c.height = bgRef.current.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(bgRef.current, 0, 0); ctx.drawImage(ovRef.current, 0, 0);
    return c.toDataURL('image/png', 0.8);
  };

  const uploadScreenshot = async (dataUrl, ticketId) => {
    try {
      const token = getOAuthToken(empresaId);
      if (!token) return '';
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      let root = await findFolder('_Tickets', null, empresaId);
      if (!root) root = await createFolder('_Tickets', null, empresaId);
      let ssFolder = await findFolder('screenshots', root.id, empresaId);
      if (!ssFolder) ssFolder = await createFolder('screenshots', root.id, empresaId);
      const metadata = { name: `${ticketId}.png`, parents: [ssFolder.id] };
      const fd = new FormData();
      fd.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
      fd.append('file', blob, `${ticketId}.png`);
      const upRes = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
        { method: 'POST', headers: { 'Authorization': `Bearer ${token}` }, body: fd },
      );
      if (!upRes.ok) return '';
      const d = await upRes.json();
      return d.webViewLink || '';
    } catch { return ''; }
  };

  const runAiReview = async () => {
    if (!form.titulo.trim()) { setStep(2); setAiData(null); return; }
    setAiLoading(true); setStep(2);
    try {
      const prompt = `Eres un asistente de QA para ControlPro, una app financiera.
El usuario reporta un ticket:
- Tipo: ${form.tipo}
- Prioridad: ${form.prioridad}
- Titulo: ${form.titulo}
- Descripcion: ${form.descripcion || '(vacio)'}
- Vista: ${VISTAS[currentView] || currentView}
- Etiquetas: ${form.etiquetas || '(ninguna)'}

Mejora el reporte:
1. Reescribe el titulo mas claro y conciso (max 80 chars)
2. Mejora la descripcion con mas detalle tecnico
3. Sugiere la prioridad correcta
4. Sugiere etiquetas relevantes (max 4, separadas por coma)

RESPONDE SOLO en este formato JSON:
{"titulo":"...","descripcion":"...","prioridad":"Alta|Media|Baja","etiquetas":"tag1,tag2"}
NUNCA uses emojis. Solo el JSON.`;
      const d = await apiFetch('/chat/review-ticket', {
        method: 'POST',
        body: { prompt },
      });
      if (d.error) throw new Error(d.error);
      const txt = d.content?.[0]?.text || '';
      setAiData(JSON.parse(txt.match(/\{[\s\S]*\}/)?.[0] || '{}'));
    } catch (e) { console.error('AI review error:', e); setAiData(null); }
    setAiLoading(false);
  };

  const acceptAi = () => {
    if (!aiData) return;
    setForm(p => ({
      ...p,
      titulo: aiData.titulo || p.titulo, descripcion: aiData.descripcion || p.descripcion,
      prioridad: aiData.prioridad || p.prioridad, etiquetas: aiData.etiquetas || p.etiquetas,
    }));
  };

  const submit = async () => {
    if (!form.titulo.trim()) { setErr('Titulo requerido'); return; }
    setSaving(true); setErr(null);
    try {
      await ensureTicketsSheet(empresaId);
      const nextId = await getNextTicketId(empresaId);
      let screenshotUrl = '';
      if (ssData) { screenshotUrl = await uploadScreenshot(getMergedImage(), nextId); }
      const email = getDriveEmail(empresaId) || '';
      const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
      await appendTicket({
        id: nextId, tipo: form.tipo, prioridad: form.prioridad, estado: 'Abierto',
        titulo: form.titulo, descripcion: form.descripcion,
        vistaOrigen: VISTAS[currentView] || currentView || '',
        screenshot: screenshotUrl, reportadoPor: email, fechaCreacion: now,
        version: APP_VERSION || '', notas: '', etiquetas: form.etiquetas,
      }, empresaId);
      setDone(true);
      if (onCreated) onCreated();
    } catch (e) { setErr(e.message); }
    setSaving(false);
  };

  const close = () => { setOpen(false); setSsData(null); setStep(0); setDone(false); setErr(null); setAiData(null); };

  // Styles
  const S = {
    overlay: {
      position: 'fixed', inset: 0, zIndex: 200,
      background: 'rgba(0,0,0,0.7)', display: 'flex',
      alignItems: 'center', justifyContent: 'center',
    },
    modal: {
      background: '#0c0d13', border: '1px solid #1e2030',
      borderRadius: 10, width: 720, maxWidth: '90vw',
      maxHeight: '85vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
    },
    hdr: {
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '12px 16px', borderBottom: '1px solid #1e2030',
    },
    body: { flex: 1, overflow: 'auto', padding: 16 },
    ftr: {
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '10px 16px', borderTop: '1px solid #1e2030',
    },
    btn: (pri) => ({
      padding: '7px 18px', borderRadius: 6, fontSize: 11, fontWeight: 600,
      cursor: 'pointer', border: pri ? 'none' : '1px solid #374151',
      background: pri ? '#7c3aed' : 'transparent', color: pri ? '#fff' : '#9ca3af',
    }),
    inp: {
      width: '100%', padding: '8px 10px', background: '#101118',
      border: '1px solid #1e2030', borderRadius: 6, color: '#e2e4e9',
      fontSize: 12, outline: 'none', fontFamily: 'inherit',
    },
    lbl: { fontSize: 10, fontWeight: 600, color: '#8b8fa3', marginBottom: 4, display: 'block' },
    sel: {
      padding: '7px 10px', background: '#101118', border: '1px solid #1e2030',
      borderRadius: 6, color: '#e2e4e9', fontSize: 11, outline: 'none',
    },
  };

  if (!open) return null;

  return (
    <div style={S.overlay} onClick={e => e.target === e.currentTarget && close()}>
      <div style={S.modal}>
        {/* Header */}
        <div style={S.hdr}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#e8eaf0' }}>Reportar Ticket</span>
            <div style={{ display: 'flex', gap: 4 }}>
              {['Captura', 'Datos', 'Revision IA'].map((label, i) => (
                <span key={i} style={{
                  fontSize: 9, padding: '2px 8px', borderRadius: 10,
                  background: step === i ? '#7c3aed' : step > i ? '#1a1a2e' : '#1e2030',
                  color: step === i ? '#fff' : step > i ? '#7c3aed' : '#6b7280',
                  fontWeight: step === i ? 600 : 400,
                }}>{i + 1}. {label}</span>
              ))}
            </div>
          </div>
          <span onClick={close} style={{ cursor: 'pointer', color: '#6b7280', fontSize: 14, padding: '2px 6px' }}>{'\u2715'}</span>
        </div>

        {/* Body */}
        <div style={S.body}>
          {done ? (
            <div style={{ textAlign: 'center', padding: 40 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#4ade80', marginBottom: 8 }}>Ticket creado</div>
              <div style={{ fontSize: 11, color: '#6b7280' }}>El ticket ha sido registrado correctamente.</div>
              <button onClick={close} style={{ ...S.btn(true), marginTop: 16 }}>Cerrar</button>
            </div>
          ) : step === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 350 }}>
              {ssData ? (
                <>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                    {['pen', 'rect'].map(t => (
                      <button key={t} onClick={() => setTool(t)} style={{ ...S.btn(tool === t), fontSize: 10, padding: '4px 10px' }}>
                        {t === 'pen' ? 'Dibujar' : 'Rectangulo'}
                      </button>
                    ))}
                    <button onClick={clearAnnotations} style={{ ...S.btn(false), fontSize: 10, padding: '4px 10px' }}>Limpiar</button>
                    <span style={{ flex: 1 }} />
                    <span style={{ fontSize: 9, color: '#6b7280', alignSelf: 'center' }}>Dibuja sobre la captura para resaltar el problema</span>
                  </div>
                  <div style={{ flex: 1, position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', overflow: 'auto', background: '#080810', borderRadius: 6, border: '1px solid #1e2030' }}>
                    <canvas ref={bgRef} style={{ position: 'absolute', borderRadius: 4 }} />
                    <canvas ref={ovRef}
                      style={{ position: 'absolute', cursor: 'crosshair', borderRadius: 4 }}
                      onMouseDown={onDown} onMouseMove={onMove} onMouseUp={onUp} onMouseLeave={onUp}
                    />
                  </div>
                </>
              ) : (
                <div style={{ textAlign: 'center', padding: 40, color: '#6b7280', fontSize: 11 }}>
                  No se pudo capturar la pantalla. Puedes continuar sin captura.
                </div>
              )}
            </div>
          ) : step === 1 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <label style={S.lbl}>Tipo</label>
                  <select value={form.tipo} onChange={e => setForm(p => ({ ...p, tipo: e.target.value }))} style={{ ...S.sel, width: '100%' }}>
                    {TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div style={{ flex: 1 }}>
                  <label style={S.lbl}>Prioridad</label>
                  <select value={form.prioridad} onChange={e => setForm(p => ({ ...p, prioridad: e.target.value }))} style={{ ...S.sel, width: '100%' }}>
                    {PRIOS.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label style={S.lbl}>Titulo *</label>
                <input value={form.titulo} onChange={e => setForm(p => ({ ...p, titulo: e.target.value }))} placeholder="Describe brevemente el problema o mejora" style={S.inp} />
              </div>
              <div>
                <label style={S.lbl}>Descripcion</label>
                <textarea value={form.descripcion} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))} placeholder="Pasos para reproducir, comportamiento esperado, etc." rows={4} style={{ ...S.inp, resize: 'vertical' }} />
              </div>
              <div>
                <label style={S.lbl}>Etiquetas (separadas por coma)</label>
                <input value={form.etiquetas} onChange={e => setForm(p => ({ ...p, etiquetas: e.target.value }))} placeholder="ej: ui, datos, urgente" style={S.inp} />
              </div>
              <div style={{ fontSize: 10, color: '#6b7280' }}>
                Vista origen: <strong style={{ color: '#9ca3af' }}>{VISTAS[currentView] || currentView || '\u2014'}</strong>
              </div>
              {ssData && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <img src={ssData} alt="captura" style={{ width: 80, height: 50, objectFit: 'cover', borderRadius: 4, border: '1px solid #1e2030' }} />
                  <span style={{ fontSize: 10, color: '#4ade80' }}>Captura adjunta</span>
                </div>
              )}
            </div>
          ) : (
            <div>
              {aiLoading ? (
                <div style={{ textAlign: 'center', padding: 30 }}>
                  <div style={{ fontSize: 11, color: '#6b7280', animation: 'pulse 1.5s infinite' }}>Analizando ticket con IA...</div>
                </div>
              ) : aiData && aiData.titulo ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: '#8b8fa3' }}>La IA sugiere las siguientes mejoras:</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <div style={{ fontSize: 9, color: '#6b7280', marginBottom: 4 }}>Original</div>
                      <div style={{ background: '#101118', borderRadius: 6, padding: 10, fontSize: 11, color: '#9ca3af' }}>
                        <div style={{ marginBottom: 6 }}><strong style={{ color: '#e2e4e9' }}>Titulo:</strong> {form.titulo}</div>
                        <div style={{ marginBottom: 6 }}><strong style={{ color: '#e2e4e9' }}>Descripcion:</strong> {form.descripcion || '\u2014'}</div>
                        <div style={{ marginBottom: 6 }}><strong style={{ color: '#e2e4e9' }}>Prioridad:</strong> {form.prioridad}</div>
                        <div><strong style={{ color: '#e2e4e9' }}>Etiquetas:</strong> {form.etiquetas || '\u2014'}</div>
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 9, color: '#7c3aed', marginBottom: 4 }}>Sugerencia IA</div>
                      <div style={{ background: '#14111f', border: '1px solid #7c3aed30', borderRadius: 6, padding: 10, fontSize: 11, color: '#c4b5fd' }}>
                        <div style={{ marginBottom: 6 }}><strong style={{ color: '#e2e4e9' }}>Titulo:</strong> {aiData.titulo}</div>
                        <div style={{ marginBottom: 6 }}><strong style={{ color: '#e2e4e9' }}>Descripcion:</strong> {aiData.descripcion || '\u2014'}</div>
                        <div style={{ marginBottom: 6 }}><strong style={{ color: '#e2e4e9' }}>Prioridad:</strong> {aiData.prioridad}</div>
                        <div><strong style={{ color: '#e2e4e9' }}>Etiquetas:</strong> {aiData.etiquetas || '\u2014'}</div>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button onClick={() => { acceptAi(); setStep(1); }} style={S.btn(true)}>Aplicar sugerencias</button>
                    <button onClick={() => setStep(1)} style={S.btn(false)}>Mantener original</button>
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: 20, color: '#6b7280', fontSize: 11 }}>
                  No se pudo obtener la revision de IA. Puedes enviar el ticket tal como esta.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {!done && (
          <div style={S.ftr}>
            <div>{err && <span style={{ fontSize: 10, color: '#f87171' }}>{err}</span>}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {step > 0 && <button onClick={() => setStep(step - 1)} style={S.btn(false)}>Atras</button>}
              {step === 0 && <button onClick={() => setStep(1)} style={S.btn(true)}>Siguiente</button>}
              {step === 1 && (
                <>
                  <button onClick={runAiReview} style={S.btn(false)}>Revisar con IA</button>
                  <button onClick={submit} disabled={saving} style={{ ...S.btn(true), opacity: saving ? 0.5 : 1 }}>
                    {saving ? 'Guardando...' : 'Enviar ticket'}
                  </button>
                </>
              )}
              {step === 2 && !aiLoading && (
                <button onClick={submit} disabled={saving} style={{ ...S.btn(true), opacity: saving ? 0.5 : 1 }}>
                  {saving ? 'Guardando...' : 'Enviar ticket'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
