import { useState, useRef } from 'react';
import {
  isDriveConfigured, isDriveReady, requestDriveAccess, uploadFile,
} from '../services/drive';

const CATS = [
  { id: 'Contratos', label: 'Contratos / Cotizaciones', icon: 'CT' },
  { id: 'Ordenes_Servicio', label: 'Órdenes de Servicio', icon: 'OS' },
  { id: 'Adendas', label: 'Adendas', icon: 'AD' },
  { id: 'Facturas_Emitidas', label: 'Facturas Emitidas', icon: 'FE' },
  { id: 'Comprobantes_Cobro', label: 'Comprobantes de Cobro', icon: 'CC' },
  { id: 'Facturas_Recibidas', label: 'Facturas Recibidas', icon: 'FR' },
  { id: 'Comprobantes_Pago', label: 'Comprobantes de Pago', icon: 'CP' },
  { id: 'Otros', label: 'Otros', icon: 'OT' },
];

function fmtSize(b) {
  if (!b) return '';
  const n = Number(b);
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}

const fI = {
  background: '#101118', border: '1px solid #1e2030', borderRadius: 5,
  color: '#e2e8f0', fontSize: 11, padding: '7px 10px', outline: 'none',
  width: '100%', boxSizing: 'border-box', cursor: 'pointer',
};

export default function QuickUpload({
  empresaId, empresaNombre, proyecto, proyectos,
  categoria, onClose, onUploaded,
}) {
  const [proj, setProj] = useState(proyecto || '');
  const [cat, setCat] = useState(categoria || 'Contratos');
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');
  const [error, setError] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploaded, setUploaded] = useState([]);
  const [connecting, setConnecting] = useState(false);
  const inputRef = useRef(null);

  const ready = isDriveReady(empresaId);

  const handleUpload = async (fileList) => {
    if (!proj || !cat || !fileList.length) return;
    setUploading(true);
    setError(null);
    const newUploaded = [];
    for (let i = 0; i < fileList.length; i++) {
      setUploadMsg(`Subiendo ${i + 1}/${fileList.length}: ${fileList[i].name}`);
      try {
        const result = await uploadFile(fileList[i], empresaNombre, proj, cat, empresaId);
        newUploaded.push(result);
      } catch (err) {
        if (err.message.includes('401') || err.message.includes('expirada')) {
          setError('Sesión expirada. Reconectando...');
          requestDriveAccess(empresaId, async () => {
            setError(null);
            try {
              const result = await uploadFile(fileList[i], empresaNombre, proj, cat, empresaId);
              newUploaded.push(result);
            } catch (e2) { setError(e2.message); }
            setUploading(false);
            setUploadMsg('');
            if (newUploaded.length) {
              setUploaded(prev => [...prev, ...newUploaded]);
              onUploaded?.(newUploaded);
            }
          }, (e) => { setError('Error al reconectar: ' + e); setUploading(false); setUploadMsg(''); });
          return;
        }
        setError(err.message);
        break;
      }
    }
    setUploading(false);
    setUploadMsg('');
    if (newUploaded.length) {
      setUploaded(prev => [...prev, ...newUploaded]);
      onUploaded?.(newUploaded);
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length) handleUpload(e.dataTransfer.files);
  };

  const handleConnect = () => {
    setConnecting(true);
    setError(null);
    requestDriveAccess(empresaId, () => setConnecting(false), (err) => {
      setError(String(err));
      setConnecting(false);
    });
  };

  const needsProject = !proyecto;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        background: 'rgba(0,0,0,0.7)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', zIndex: 1000,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: '#101118', border: '1px solid #1e2030', borderRadius: 10,
          padding: '18px 20px', width: 440, maxHeight: '80vh', overflowY: 'auto',
          boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#e8eaf0' }}>
              Adjuntar Documento
            </div>
            {proyecto && (
              <div style={{ fontSize: 10, color: '#c4b5fd', marginTop: 2 }}>
                Proyecto: {proyecto}
              </div>
            )}
          </div>
          <span onClick={onClose} style={{ cursor: 'pointer', color: '#6b7280', fontSize: 16 }}>{'\u2715'}</span>
        </div>

        {/* Not configured */}
        {!isDriveConfigured() && (
          <div style={{ textAlign: 'center', padding: 20, color: '#6b7280', fontSize: 11 }}>
            Google Drive no configurado. Configura VITE_GOOGLE_CLIENT_ID en .env
          </div>
        )}

        {/* Not connected */}
        {isDriveConfigured() && !ready && (
          <div style={{ textAlign: 'center', padding: 20 }}>
            <div style={{ fontSize: 16, marginBottom: 8, color: '#6b7280' }}>{'\u25A0'}</div>
            <div style={{ fontSize: 12, color: '#e2e8f0', marginBottom: 12 }}>
              Conecta Google Drive para subir archivos
            </div>
            <button
              onClick={handleConnect}
              disabled={connecting}
              style={{
                padding: '8px 18px', background: '#7c3aed', color: '#fff', border: 'none',
                borderRadius: 6, fontSize: 12, fontWeight: 600,
                cursor: connecting ? 'wait' : 'pointer', opacity: connecting ? 0.6 : 1,
              }}
            >
              {connecting ? 'Conectando...' : 'Conectar Drive'}
            </button>
          </div>
        )}

        {/* Connected — upload UI */}
        {isDriveConfigured() && ready && <>
          {/* Selectors */}
          <div style={{ display: 'grid', gridTemplateColumns: needsProject ? '1fr 1fr' : '1fr', gap: 8, marginBottom: 12 }}>
            {needsProject && (
              <div>
                <div style={{ fontSize: 9.5, fontWeight: 600, color: '#7b8294', marginBottom: 3 }}>Proyecto</div>
                <select value={proj} onChange={e => setProj(e.target.value)} style={fI}>
                  <option value="">Seleccionar...</option>
                  {(proyectos || []).map(p => (
                    <option key={p.c} value={p.c}>{p.c} {'\u2014'} {p.cl}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <div style={{ fontSize: 9.5, fontWeight: 600, color: '#7b8294', marginBottom: 3 }}>Categoría</div>
              <select value={cat} onChange={e => setCat(e.target.value)} style={fI}>
                {CATS.map(c => (
                  <option key={c.id} value={c.id}>{c.icon} {c.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Drop zone */}
          {proj ? (
            <div
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => !uploading && inputRef.current?.click()}
              style={{
                border: `2px dashed ${dragOver ? '#7c3aed' : '#1e2030'}`,
                background: dragOver ? '#7c3aed10' : '#0d0e16',
                borderRadius: 8, textAlign: 'center', padding: '22px 16px',
                cursor: uploading ? 'wait' : 'pointer', transition: 'all 0.2s',
                marginBottom: 10,
              }}
            >
              <input
                ref={inputRef}
                type="file"
                multiple
                style={{ display: 'none' }}
                onChange={e => { if (e.target.files.length) handleUpload(e.target.files); e.target.value = ''; }}
              />
              {uploading ? (
                <>
                  <div style={{ fontSize: 14, marginBottom: 4, display: 'inline-block', color: '#c4b5fd' }}>{'...'}</div>
                  <div style={{ fontSize: 11, color: '#c4b5fd' }}>{uploadMsg}</div>
                </>
              ) : (
                <>
                  <div style={{ fontSize: 14, marginBottom: 4, color: '#c4b5fd' }}>{'\u2191'}</div>
                  <div style={{ fontSize: 11, color: '#e2e8f0' }}>
                    Arrastra archivos o <span style={{ color: '#c4b5fd', textDecoration: 'underline' }}>haz clic</span>
                  </div>
                  <div style={{ fontSize: 9, color: '#4a5060', marginTop: 3 }}>
                    {empresaNombre} / {proj} / {CATS.find(c => c.id === cat)?.label || cat}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: 16, color: '#4a5060', fontSize: 11 }}>
              Selecciona un proyecto para subir archivos
            </div>
          )}

          {/* Error */}
          {error && (
            <div style={{ color: '#fca5a5', fontSize: 11, marginBottom: 8, padding: '6px 8px', background: '#1c0c0c', border: '1px solid #3b1515', borderRadius: 4 }}>
              {error}
            </div>
          )}

          {/* Uploaded files */}
          {uploaded.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 9.5, fontWeight: 600, color: '#4ade80', marginBottom: 4 }}>
                {'\u2713'} {uploaded.length} archivo(s) subido(s)
              </div>
              {uploaded.map((f, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px',
                  background: '#0b3018', border: '1px solid #1a3d26', borderRadius: 4,
                  marginBottom: 2, fontSize: 10,
                }}>
                  <span style={{ color: '#4ade80' }}>{'\u2713'}</span>
                  <span style={{ color: '#e2e8f0', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                  <span style={{ color: '#6b8a6b', flexShrink: 0 }}>{fmtSize(f.size)}</span>
                  {f.webViewLink && (
                    <a href={f.webViewLink} target="_blank" rel="noopener noreferrer"
                      style={{ color: '#60a5fa', textDecoration: 'none', flexShrink: 0 }}>
                      Abrir
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </>}

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
          <button onClick={onClose} style={{
            padding: '7px 16px', background: '#1e2030', color: '#9ca3af',
            border: 'none', borderRadius: 5, fontSize: 11, cursor: 'pointer',
          }}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
