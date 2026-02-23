import { useState, useEffect } from 'react';
import { createBackup, listBackups, restoreFromBackup, deleteBackup } from '../services/backup';
import { getDriveEmail } from '../services/drive';

const fd = d => {
  if (!d) return '—';
  const dt = new Date(d);
  return dt.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ' ' + dt.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
};

export default function Backups({ empresaId, onRefresh }) {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState(null); // backupId being restored
  const [confirmEmail, setConfirmEmail] = useState('');
  const [msg, setMsg] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const email = getDriveEmail(empresaId);

  const load = async () => {
    setLoading(true);
    try {
      const list = await listBackups(empresaId);
      setBackups(list);
    } catch { setBackups([]); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [empresaId]);

  const handleCreate = async () => {
    setCreating(true);
    setMsg(null);
    try {
      const result = await createBackup(empresaId);
      setMsg({ type: 'ok', text: 'Backup creado: ' + result.title });
      await load();
    } catch (err) {
      setMsg({ type: 'err', text: 'Error: ' + err.message });
    }
    setCreating(false);
  };

  const handleRestore = async (backupId) => {
    if (confirmEmail !== email) {
      setMsg({ type: 'err', text: 'El correo no coincide con la cuenta autenticada.' });
      return;
    }
    setMsg(null);
    setRestoring(backupId);
    try {
      const result = await restoreFromBackup(backupId, empresaId);
      setMsg({ type: 'ok', text: `Restaurado exitosamente (${result.tabsRestored} tabs). Recargando datos...` });
      setRestoring(null);
      setConfirmEmail('');
      if (onRefresh) onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: 'Error al restaurar: ' + err.message });
      setRestoring(null);
    }
  };

  const handleDelete = async (backupId) => {
    if (!window.confirm('¿Eliminar este backup permanentemente?')) return;
    setDeleting(backupId);
    try {
      await deleteBackup(backupId, empresaId);
      setMsg({ type: 'ok', text: 'Backup eliminado.' });
      await load();
    } catch (err) {
      setMsg({ type: 'err', text: 'Error al eliminar: ' + err.message });
    }
    setDeleting(null);
  };

  const S = {
    card: { background: '#101118', border: '1px solid #1e2030', borderRadius: 7, padding: 12, marginBottom: 8 },
    btn: (bg, c) => ({ padding: '6px 14px', background: bg, color: c, border: 'none', borderRadius: 6, fontSize: 11, fontWeight: 600, cursor: 'pointer' }),
  };

  return (
    <div>
      <div style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>Backups</div>
      <p style={{ fontSize: 11, color: '#7b8294', margin: '2px 0 14px' }}>
        Respaldo y restauración de datos · Backup diario automático
      </p>

      {msg && (
        <div style={{
          background: msg.type === 'ok' ? '#0b3018' : '#2d0808',
          border: '1px solid ' + (msg.type === 'ok' ? '#1a3d26' : '#3b1515'),
          borderRadius: 6, padding: '8px 12px', marginBottom: 10, fontSize: 11,
          color: msg.type === 'ok' ? '#4ade80' : '#fca5a5',
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <span>{msg.type === 'ok' ? '\u2713' : '\u26A0'}</span>
          <span style={{ flex: 1 }}>{msg.text}</span>
          <span onClick={() => setMsg(null)} style={{ cursor: 'pointer', color: '#6b7280' }}>{'\u2715'}</span>
        </div>
      )}

      <div style={{ ...S.card, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#e8eaf0' }}>Crear backup manual</div>
          <div style={{ fontSize: 10, color: '#7b8294', marginTop: 2 }}>
            Copia completa de todas las hojas del spreadsheet activo
          </div>
        </div>
        <button
          onClick={handleCreate}
          disabled={creating}
          style={{ ...S.btn('#7c3aed', '#fff'), opacity: creating ? 0.6 : 1, cursor: creating ? 'wait' : 'pointer' }}
        >
          {creating ? 'Creando...' : '+ Crear Backup'}
        </button>
      </div>

      <div style={{ ...S.card }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#e8eaf0', marginBottom: 10 }}>
          Backups disponibles
          <span style={{ fontSize: 9, fontWeight: 400, color: '#7b8294', marginLeft: 8 }}>
            {backups.length} backup{backups.length !== 1 ? 's' : ''}
          </span>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 20, color: '#6b7280', fontSize: 11 }}>
            Cargando backups...
          </div>
        ) : backups.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 20, color: '#4a5060', fontSize: 11 }}>
            No hay backups disponibles. Crea el primero.
          </div>
        ) : (
          <div style={{ maxHeight: 400, overflowY: 'auto' }}>
            {backups.map(b => (
              <div key={b.id} style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '10px 12px', borderBottom: '1px solid #1e2030',
                background: restoring === b.id ? '#1e1828' : 'transparent',
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#e2e8f0', marginBottom: 2 }}>
                    {b.title}
                  </div>
                  <div style={{ fontSize: 9, color: '#7b8294' }}>{fd(b.date)}</div>
                </div>

                {restoring === b.id ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="email"
                      placeholder="Confirma tu correo"
                      value={confirmEmail}
                      onChange={e => setConfirmEmail(e.target.value)}
                      style={{
                        background: '#101118', border: '1px solid #1e2030', borderRadius: 5,
                        color: '#e2e8f0', fontSize: 10, padding: '5px 8px', width: 180,
                        outline: 'none',
                      }}
                    />
                    <button
                      onClick={() => handleRestore(b.id)}
                      style={S.btn('#ef4444', '#fff')}
                    >
                      Confirmar
                    </button>
                    <span
                      onClick={() => { setRestoring(null); setConfirmEmail(''); setMsg(null); }}
                      style={{ cursor: 'pointer', color: '#6b7280', fontSize: 11 }}
                    >{'\u2715'}</span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      onClick={() => { setRestoring(b.id); setConfirmEmail(''); setMsg(null); }}
                      style={S.btn('#1e2030', '#c4b5fd')}
                    >
                      Restaurar
                    </button>
                    <button
                      onClick={() => handleDelete(b.id)}
                      disabled={deleting === b.id}
                      style={{ ...S.btn('#1e2030', '#f87171'), opacity: deleting === b.id ? 0.5 : 1 }}
                    >
                      {deleting === b.id ? '...' : '\u2715'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ ...S.card, borderColor: '#1e203066' }}>
        <div style={{ fontSize: 10, fontWeight: 600, color: '#7b8294', marginBottom: 6 }}>Seguridad</div>
        <ul style={{ fontSize: 10, color: '#4a5060', margin: 0, paddingLeft: 16, lineHeight: 1.8 }}>
          <li>Los backups se guardan como spreadsheets en tu Drive (carpeta <strong>ControlPro_Backups</strong>)</li>
          <li>Se crea un backup automático diario al iniciar sesión</li>
          <li>Para restaurar, debes confirmar con tu correo corporativo ({email || '—'})</li>
          <li>La restauración sobreescribe TODOS los datos actuales con los del backup</li>
        </ul>
      </div>
    </div>
  );
}
