import { useState } from 'react';
import { requestDriveAccess, getOAuthToken } from '../services/drive';
import { getSheetsId, setSheetsId } from '../config';
import { createSpreadsheet, ensureBancosSheet } from '../services/sheets';

export default function Login({ onSuccess }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [setupMsg, setSetupMsg] = useState(null);

  const handleLogin = () => {
    setLoading(true);
    setError(null);
    setSetupMsg(null);
    requestDriveAccess(null,
      async (targetGroup) => {
        // Verificar si el grupo ya tiene un spreadsheet configurado
        const refEmpresa = 'mt';
        const existingSid = getSheetsId(refEmpresa);

        if (existingSid) {
          // Asegurar que la tab BANCOS exista
          try { await ensureBancosSheet(refEmpresa); } catch {}
          setLoading(false);
          onSuccess(targetGroup);
          return;
        }

        // No hay spreadsheet → crear uno automáticamente
        setSetupMsg('Creando base de datos para Mascon...');
        try {
          const token = getOAuthToken(refEmpresa);
          const title = 'ControlPro_Mascon';
          const newId = await createSpreadsheet(title, token);
          setSheetsId(targetGroup, newId);
          setSetupMsg(null);
          setLoading(false);
          onSuccess(targetGroup);
        } catch (err) {
          setSetupMsg(null);
          setLoading(false);
          setError('Error al crear base de datos: ' + err.message);
        }
      },
      (err) => { setLoading(false); setError(String(err)); }
    );
  };

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      minHeight: '100vh', background: '#090a0f',
    }}>
      <div style={{
        background: '#0c0d13', border: '1px solid #1e2030', borderRadius: 12,
        padding: '40px 36px', width: 360, textAlign: 'center',
      }}>
        <div style={{ fontSize: 36, marginBottom: 8 }}>&#x2B21;</div>
        <div style={{ fontSize: 20, fontWeight: 800, color: '#fff', marginBottom: 4 }}>
          ControlPro
        </div>
        <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 28 }}>
          Control Financiero
        </div>

        {setupMsg ? (
          <div style={{ padding: 16 }}>
            <div style={{ fontSize: 24, marginBottom: 10, animation: 'spin 1s linear infinite', display: 'inline-block' }}>&#x2B21;</div>
            <div style={{ fontSize: 12, color: '#a78bfa' }}>{setupMsg}</div>
          </div>
        ) : (
          <button onClick={handleLogin} disabled={loading} style={{
            width: '100%', padding: '11px', background: '#7c3aed',
            color: '#fff', border: 'none', borderRadius: 8, fontSize: 13,
            fontWeight: 600, cursor: loading ? 'wait' : 'pointer',
            opacity: loading ? 0.6 : 1,
          }}>
            {loading ? 'Conectando...' : 'Iniciar sesión con Google'}
          </button>
        )}

        {error && (
          <div style={{ color: '#f87171', fontSize: 11, marginTop: 10, lineHeight: 1.4 }}>
            {error}
          </div>
        )}

        <div style={{ fontSize: 10, color: '#4a5060', marginTop: 16 }}>
          Usa tu cuenta @masconc.org o @aubuild.ai
        </div>
      </div>
    </div>
  );
}
