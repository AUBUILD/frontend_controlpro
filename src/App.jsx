import { useState, useEffect, useCallback, useRef } from 'react';
import Login from './components/Login';
import ControlPro from './components/ControlPro';
import Flujograma from './components/Flujograma';
import ChatAsistente from './components/ChatAsistente';
import ReportarTicket from './components/ReportarTicket';
import { fetchAllData } from './services/sheets';
import { restoreSession, clearSession, getDriveEmail, getActiveGroup, getEmpresasForGroup } from './services/drive';

export default function App() {
  const [auth, setAuth] = useState(() => restoreSession());
  const [view, setView] = useState('controlpro');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const loaded = useRef(false);

  const debounceRef = useRef(null);
  const fetchingRef = useRef(false);

  // Grupo activo y empresas permitidas
  const activeGroup = getActiveGroup();
  const allowedEmpresas = getEmpresasForGroup(activeGroup);
  const defaultEmpresa = allowedEmpresas[0] || 'mi';
  const [selectedEmpresa, setSelectedEmpresa] = useState(defaultEmpresa);
  const [chatOpen, setChatOpen] = useState(false);
  const [ticketTrigger, setTicketTrigger] = useState(0);

  const loadData = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    if (!loaded.current) setLoading(true);
    setError(null);
    try {
      const result = await fetchAllData(defaultEmpresa);
      setData(result);
      loaded.current = true;
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      fetchingRef.current = false;
    }
  }, [defaultEmpresa]);

  // Debounced refresh: colapsa múltiples onRefresh en uno solo (2s)
  const debouncedRefresh = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      loadData();
    }, 2000);
  }, [loadData]);

  useEffect(() => {
    if (auth) loadData();
  }, [auth, loadData]);

  if (!auth) return <Login onSuccess={() => setAuth(true)} />;

  // Email del grupo activo
  const email = getDriveEmail(defaultEmpresa);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#090a0f' }}>
      {/* Top Navbar */}
      <nav style={{
        height: 44, display: 'flex', alignItems: 'center',
        background: '#0c0d13', borderBottom: '1px solid #1e2030',
        padding: '0 16px', flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 24 }}>
          <span style={{ fontSize: 16 }}>&#x2B21;</span>
          <span style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>ControlPro</span>
        </div>

        {[['flujograma', 'Flujograma'], ['controlpro', 'Finanzas']].map(([id, label]) => (
          <div key={id} onClick={() => setView(id)} style={{
            padding: '10px 16px', fontSize: 12, fontWeight: view === id ? 700 : 400,
            color: view === id ? '#fff' : '#6b7280', cursor: 'pointer',
            borderBottom: view === id ? '2px solid #7c3aed' : '2px solid transparent',
            marginBottom: -1,
          }}>
            {label}
          </div>
        ))}

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
          {data?.isDemo && (
            <span style={{
              fontSize: 9, color: '#f59e0b', background: '#2d2208',
              padding: '2px 8px', borderRadius: 4, fontWeight: 600,
            }}>DEMO</span>
          )}
          {activeGroup && (
            <span style={{
              fontSize: 9, color: '#a78bfa', background: '#1e1638',
              padding: '2px 8px', borderRadius: 4, fontWeight: 600,
            }}>Mascon</span>
          )}
          <span
            onClick={loadData}
            title="Refrescar datos"
            style={{ cursor: 'pointer', fontSize: 15, color: '#6b7280', padding: '4px 8px', userSelect: 'none' }}
          >
            &#8635;
          </span>
          {email && <span style={{ fontSize: 9, color: '#6b7280' }}>{email}</span>}
          <span
            onClick={() => { clearSession(); setAuth(false); setData(null); loaded.current = false; }}
            title="Cerrar sesión"
            style={{ cursor: 'pointer', fontSize: 11, color: '#6b7280', padding: '4px 8px' }}
          >
            Salir
          </span>
        </div>
      </nav>

      {/* Content */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>
        <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 28, marginBottom: 12, animation: 'spin 1s linear infinite', display: 'inline-block' }}>&#x2B21;</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Cargando datos...</div>
              </div>
            </div>
          ) : error ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
              <div style={{ textAlign: 'center', maxWidth: 420, padding: 20 }}>
                <div style={{ fontSize: 28, marginBottom: 8 }}>&#9888;</div>
                <div style={{ fontSize: 13, color: '#f87171', marginBottom: 12, lineHeight: 1.5 }}>{error}</div>
                <button onClick={loadData} style={{
                  padding: '8px 24px', background: '#7c3aed', color: '#fff',
                  border: 'none', borderRadius: 6, fontSize: 12, cursor: 'pointer', fontWeight: 600,
                }}>
                  Reintentar
                </button>
              </div>
            </div>
          ) : (
            <>
              <div style={{ display: view === 'controlpro' ? 'block' : 'none', height: '100%', overflow: 'hidden' }}>
                <ControlPro data={{ ...data, onRefresh: debouncedRefresh, allowedEmpresas, onEmpresaChange: setSelectedEmpresa, onToggleChat: () => setChatOpen(p => !p), onOpenTicket: () => setTicketTrigger(p => p + 1) }} />
              </div>
              <div style={{ display: view === 'flujograma' ? 'block' : 'none', height: '100%', overflow: 'auto' }}>
                <Flujograma />
              </div>
            </>
          )}
        </div>
        {!loading && !error && data && (
          <ChatAsistente data={data} empresaId={selectedEmpresa} onRefresh={loadData} isOpen={chatOpen} onClose={() => setChatOpen(false)} />
        )}
      </div>
      {!loading && !error && data && (
        <ReportarTicket empresaId={selectedEmpresa} currentView={view} onCreated={debouncedRefresh} openTrigger={ticketTrigger} />
      )}
    </div>
  );
}
