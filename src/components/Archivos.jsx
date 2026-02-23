import { useState, useEffect, useRef, useCallback } from 'react';
import {
  isDriveConfigured, isDriveReady, getDriveEmail, getGroupLabel,
  requestDriveAccess, disconnectDrive,
  uploadFile, listProjectFiles, deleteFile,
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

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function fileIcon(mime) {
  if (!mime) return '\u25A0';
  if (mime.includes('pdf')) return 'PDF';
  if (mime.includes('image')) return 'IMG';
  if (mime.includes('spreadsheet') || mime.includes('excel')) return 'XLS';
  if (mime.includes('document') || mime.includes('word')) return 'DOC';
  return '\u25A0';
}

const btnStyle = (bg) => ({
  padding: '8px 18px', background: bg, color: '#fff', border: 'none',
  borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer',
});

export default function Archivos({ empresaId, empresaNombre, proyectos, defaultProyecto }) {
  const [authVer, setAuthVer] = useState(0);
  const [proyecto, setProyecto] = useState('');
  const [cat, setCat] = useState('');
  const [files, setFiles] = useState({});
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const ready = isDriveReady(empresaId);
  const email = getDriveEmail(empresaId);
  const groupLabel = getGroupLabel(empresaId);

  // Auto-select project (from prop or first in list)
  useEffect(() => {
    if (defaultProyecto) {
      setProyecto(defaultProyecto);
    } else if (proyectos.length && !proyecto) {
      setProyecto(proyectos[0].c);
    }
  }, [proyectos, defaultProyecto]);

  // Reset when empresa changes
  useEffect(() => {
    if (defaultProyecto) setProyecto(defaultProyecto);
    else setProyecto(proyectos.length ? proyectos[0].c : '');
    setFiles({});
    setCat('');
  }, [empresaId]);

  const loadFiles = useCallback(async () => {
    if (!ready || !proyecto) return;
    setLoading(true);
    setError(null);
    try {
      const result = await listProjectFiles(empresaNombre, proyecto, empresaId);
      setFiles(result);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }, [ready, proyecto, empresaNombre, empresaId]);

  useEffect(() => { loadFiles(); }, [loadFiles]);

  const handleConnect = () => {
    setError(null);
    requestDriveAccess(empresaId, () => setAuthVer(v => v + 1), (err) => setError(String(err)));
  };

  const handleDisconnect = () => {
    disconnectDrive(empresaId);
    setAuthVer(v => v + 1);
    setFiles({});
  };

  const handleUpload = async (fileList) => {
    const uploadCat = cat || 'Otros';
    if (!proyecto || !fileList.length) return;
    setUploading(true);
    setError(null);
    for (let i = 0; i < fileList.length; i++) {
      setUploadMsg(`Subiendo ${i + 1}/${fileList.length}: ${fileList[i].name}`);
      try {
        await uploadFile(fileList[i], empresaNombre, proyecto, uploadCat, empresaId);
      } catch (err) {
        setError(err.message);
        break;
      }
    }
    setUploading(false);
    setUploadMsg('');
    loadFiles();
  };

  const handleDelete = async (fileId) => {
    try {
      await deleteFile(fileId, empresaId);
      loadFiles();
    } catch (err) {
      setError(err.message);
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length) handleUpload(e.dataTransfer.files);
  };

  const totalFiles = Object.values(files).reduce((s, arr) => s + arr.length, 0);
  const visibleFiles = cat ? (files[cat] || []) : Object.entries(files).flatMap(([k, arr]) => arr.map(f => ({ ...f, _cat: k })));

  // ── No configurado ──
  if (!isDriveConfigured()) {
    return (
      <div>
        <div style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>Archivos</div>
        <div style={{ background: '#101118', border: '1px solid #1e2030', borderRadius: 7, padding: 30, marginTop: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 20, marginBottom: 10, color: '#6b7280' }}>{'\u25A1'}</div>
          <div style={{ fontSize: 13, color: '#e2e8f0', marginBottom: 6 }}>Google Drive no configurado</div>
          <p style={{ fontSize: 11, color: '#6b7280', lineHeight: 1.6, maxWidth: 400, margin: '0 auto' }}>
            Configura <span style={{ color: '#f59e0b', fontFamily: 'monospace' }}>VITE_GOOGLE_CLIENT_ID</span> en tu archivo <span style={{ color: '#f59e0b', fontFamily: 'monospace' }}>.env</span>.
          </p>
        </div>
      </div>
    );
  }

  // ── No autenticado ──
  if (!ready) {
    return (
      <div>
        <div style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>Archivos {'\u2014'} {empresaNombre}</div>
        <div style={{ background: '#101118', border: '1px solid #1e2030', borderRadius: 7, padding: 30, marginTop: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 20, marginBottom: 10, color: '#6b7280' }}>{'\u25A0'}</div>
          <div style={{ fontSize: 13, color: '#e2e8f0', marginBottom: 6 }}>
            Conecta el Drive de <strong style={{ color: '#c4b5fd' }}>{groupLabel}</strong>
          </div>
          <p style={{ fontSize: 11, color: '#6b7280', marginBottom: 16, lineHeight: 1.5 }}>
            Se creará la carpeta <strong style={{ color: '#c4b5fd' }}>ControlPro_Evidencias</strong> en ese Drive.
          </p>
          <button onClick={handleConnect} style={btnStyle('#7c3aed')}>
            Conectar Drive {'\u2014'} {groupLabel}
          </button>
          {error && <div style={{ color: '#f87171', fontSize: 11, marginTop: 8 }}>{error}</div>}
        </div>
      </div>
    );
  }

  // ── Vista principal 3 columnas ──
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexShrink: 0 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>
            Archivos {'\u2014'} {empresaNombre}
          </div>
          <p style={{ fontSize: 11, color: '#7b8294', margin: '2px 0 0' }}>
            Evidencia documental {'\u00B7'} Google Drive
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 10 }}>
          <span style={{ color: '#4ade80' }}>{'\u25CF'}</span>
          <span style={{ color: '#86efac', fontWeight: 600 }}>{groupLabel}</span>
          {email && <span style={{ color: '#6b8a6b' }}>{email}</span>}
          <span onClick={handleDisconnect} style={{ color: '#6b8a6b', cursor: 'pointer', marginLeft: 4 }}>Desconectar</span>
        </div>
      </div>

      {error && (
        <div style={{ background: '#1c0c0c', border: '1px solid #3b1515', borderRadius: 6, padding: '7px 11px', marginBottom: 8, fontSize: 11, color: '#fca5a5', flexShrink: 0 }}>
          {error}
        </div>
      )}

      {/* 3 columns */}
      <div style={{ display: 'flex', flex: 1, gap: 0, minHeight: 0, overflow: 'hidden' }}>

        {/* Column 1: Navigation */}
        <div style={{
          width: 210, flexShrink: 0, borderRight: '1px solid #1e2030',
          background: '#0c0d13', overflowY: 'auto', padding: '10px 0',
        }}>
          {/* Projects */}
          <div style={{ padding: '0 8px', marginBottom: 14 }}>
            <div style={{ fontSize: 9, fontWeight: 700, color: '#4a5060', textTransform: 'uppercase', letterSpacing: '0.08em', padding: '0 6px', marginBottom: 6 }}>
              Proyectos
            </div>
            {proyectos.map(p => (
              <div
                key={p.c}
                onClick={() => { setProyecto(p.c); setCat(''); }}
                style={{
                  padding: '5px 8px', borderRadius: 4, cursor: 'pointer', marginBottom: 1,
                  background: proyecto === p.c ? '#7c3aed12' : 'transparent',
                  borderLeft: proyecto === p.c ? '2px solid #7c3aed' : '2px solid transparent',
                }}
              >
                <div style={{ fontSize: 10, fontWeight: 600, color: proyecto === p.c ? '#c4b5fd' : '#7b8294', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.c}</div>
                <div style={{ fontSize: 9, color: '#4a5060', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.cl} {'\u2014'} {p.d}</div>
              </div>
            ))}
          </div>

          {/* Categories */}
          {proyecto && (
            <div style={{ padding: '0 8px' }}>
              <div style={{ fontSize: 9, fontWeight: 700, color: '#4a5060', textTransform: 'uppercase', letterSpacing: '0.08em', padding: '0 6px', marginBottom: 6 }}>
                Categorías
              </div>
              <div
                onClick={() => setCat('')}
                style={{
                  padding: '4px 8px', borderRadius: 4, cursor: 'pointer', marginBottom: 1,
                  fontSize: 10, color: !cat ? '#e2e8f0' : '#6b7280',
                  background: !cat ? '#7c3aed12' : 'transparent',
                  borderLeft: !cat ? '2px solid #7c3aed' : '2px solid transparent',
                  fontWeight: !cat ? 600 : 400,
                }}
              >
                Todos ({totalFiles})
              </div>
              {CATS.map(c => {
                const count = files[c.id]?.length || 0;
                return (
                  <div
                    key={c.id}
                    onClick={() => setCat(c.id)}
                    style={{
                      padding: '4px 8px', borderRadius: 4, cursor: 'pointer', marginBottom: 1,
                      fontSize: 10, display: 'flex', alignItems: 'center', gap: 5,
                      color: cat === c.id ? '#e2e8f0' : '#6b7280',
                      background: cat === c.id ? '#7c3aed12' : 'transparent',
                      borderLeft: cat === c.id ? '2px solid #7c3aed' : '2px solid transparent',
                      fontWeight: cat === c.id ? 600 : 400,
                    }}
                  >
                    <span>{c.icon}</span>
                    <span style={{ flex: 1 }}>{c.label}</span>
                    {count > 0 && <span style={{ color: '#4ade80', fontSize: 9, fontWeight: 700 }}>{count}</span>}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Column 2: File list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px', minWidth: 0 }}>
          {/* Breadcrumb */}
          <div style={{ fontSize: 10, color: '#4a5060', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>{empresaNombre}</span>
            <span>{'\u203A'}</span>
            <span style={{ color: '#7b8294' }}>{proyecto || '...'}</span>
            {cat && <><span>{'\u203A'}</span><span style={{ color: '#c4b5fd' }}>{CATS.find(c => c.id === cat)?.label || cat}</span></>}
            <span onClick={loadFiles} style={{ marginLeft: 'auto', cursor: 'pointer', color: '#6b7280', fontSize: 12 }} title="Recargar">{'\u21BB'}</span>
          </div>

          {!proyecto ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#4a5060', fontSize: 11 }}>
              {'\u2190'} Selecciona un proyecto
            </div>
          ) : loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#6b7280', fontSize: 11 }}>Cargando archivos...</div>
          ) : visibleFiles.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#4a5060', fontSize: 11 }}>
              {cat ? `Sin archivos en ${CATS.find(c => c.id === cat)?.label || cat}` : 'Sin archivos. Sube el primer documento.'}
            </div>
          ) : (
            <div>
              {/* If showing all, group by category */}
              {!cat ? (
                CATS.filter(c => files[c.id]?.length).map(c => (
                  <div key={c.id} style={{ marginBottom: 12 }}>
                    <div style={{ fontSize: 10, fontWeight: 600, color: '#7b8294', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }} onClick={() => setCat(c.id)}>
                      <span>{c.icon}</span> {c.label} ({files[c.id].length})
                    </div>
                    {files[c.id].map(f => (
                      <FileRow key={f.id} f={f} onDelete={handleDelete} />
                    ))}
                  </div>
                ))
              ) : (
                (files[cat] || []).map(f => (
                  <FileRow key={f.id} f={f} onDelete={handleDelete} />
                ))
              )}
            </div>
          )}
        </div>

        {/* Column 3: Upload + Info */}
        <div style={{
          width: 260, flexShrink: 0, borderLeft: '1px solid #1e2030',
          background: '#0c0d13', overflowY: 'auto', padding: '12px',
        }}>
          {/* Upload zone */}
          {proyecto && (
            <>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#7b8294', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Subir archivo
              </div>

              {/* Category for upload */}
              <select
                value={cat || 'Otros'}
                onChange={e => setCat(e.target.value)}
                style={{
                  background: '#101118', border: '1px solid #1e2030', borderRadius: 5,
                  color: '#e2e8f0', fontSize: 10, padding: '5px 8px', outline: 'none',
                  width: '100%', boxSizing: 'border-box', cursor: 'pointer', marginBottom: 8,
                }}
              >
                {CATS.map(c => (
                  <option key={c.id} value={c.id}>{c.icon} {c.label}</option>
                ))}
              </select>

              <div
                onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                onClick={() => !uploading && inputRef.current?.click()}
                style={{
                  border: `2px dashed ${dragOver ? '#7c3aed' : '#1e2030'}`,
                  background: dragOver ? '#7c3aed10' : '#101118',
                  borderRadius: 7, textAlign: 'center', padding: '20px 10px',
                  cursor: uploading ? 'wait' : 'pointer', transition: 'all 0.2s',
                  marginBottom: 12,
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
                    <div style={{ fontSize: 12, marginBottom: 4, color: '#c4b5fd' }}>{'...'}</div>
                    <div style={{ fontSize: 10, color: '#c4b5fd' }}>{uploadMsg}</div>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 14, marginBottom: 4, color: '#c4b5fd' }}>{'\u2191'}</div>
                    <div style={{ fontSize: 10, color: '#e2e8f0' }}>
                      Arrastra o <span style={{ color: '#c4b5fd', textDecoration: 'underline' }}>selecciona</span>
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {/* Stats */}
          {proyecto && (
            <div style={{ background: '#101118', border: '1px solid #1e2030', borderRadius: 6, padding: '10px 12px' }}>
              <div style={{ fontSize: 9, fontWeight: 700, color: '#4a5060', textTransform: 'uppercase', marginBottom: 6 }}>
                Resumen
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#c4b5fd' }}>{totalFiles}</div>
                  <div style={{ fontSize: 9, color: '#6b7280' }}>archivos</div>
                </div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#60a5fa' }}>{CATS.filter(c => files[c.id]?.length).length}</div>
                  <div style={{ fontSize: 9, color: '#6b7280' }}>categorías</div>
                </div>
              </div>
              {/* Per-category mini summary */}
              <div style={{ marginTop: 8, borderTop: '1px solid #1e2030', paddingTop: 6 }}>
                {CATS.filter(c => files[c.id]?.length).map(c => (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, marginBottom: 2 }}>
                    <span style={{ color: '#6b7280' }}>{c.icon} {c.label}</span>
                    <span style={{ color: '#4ade80', fontWeight: 600 }}>{files[c.id].length}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Folder path */}
          <div style={{ fontSize: 9, color: '#2a2e3a', marginTop: 10, textAlign: 'center', lineHeight: 1.5 }}>
            Drive: ControlPro_Evidencias / {empresaNombre} / {proyecto || '...'} / {cat || 'Todos'}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── File Row Component ──
function FileRow({ f, onDelete }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8, padding: '5px 10px',
      borderRadius: 5, background: '#0d0e16', marginBottom: 2, fontSize: 11,
    }}>
      <span style={{ fontSize: 14 }}>{fileIcon(f.mimeType)}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</div>
      </div>
      <span style={{ color: '#4a5060', fontSize: 9, flexShrink: 0 }}>{fmtDate(f.createdTime)}</span>
      <span style={{ color: '#4a5060', fontSize: 9, flexShrink: 0, width: 48, textAlign: 'right' }}>{fmtSize(f.size)}</span>
      {f.webViewLink && (
        <a href={f.webViewLink} target="_blank" rel="noopener noreferrer"
          style={{ color: '#60a5fa', fontSize: 9, textDecoration: 'none', flexShrink: 0 }}
          onClick={e => e.stopPropagation()}>
          Abrir
        </a>
      )}
      <span
        onClick={() => { if (confirm('¿Eliminar ' + f.name + '?')) onDelete(f.id); }}
        style={{ color: '#4a5060', fontSize: 10, cursor: 'pointer', flexShrink: 0 }}
        title="Eliminar"
      >
        {'\u2715'}
      </span>
    </div>
  );
}
