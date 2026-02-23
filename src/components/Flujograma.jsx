import { useState } from "react";

const STEPS = [
  {
    num: 1, color: "#3b82f6", label: "Parametrización",
    desc: "Configuras las listas maestras del sistema: empresas (Mascon Tech, Mascon Ingeniería, Aubuild), estados por área, tipos de servicio, centros de costo, medios de pago, % detracciones.",
    register: "Empresas, estados comercial/operativo/administrativo, 6 tipos servicio, 24 centros de costo, monedas, comprobantes, cuentas bancarias.",
    sheets: [
      { name: "PARÁMETROS", action: "Listas maestras + dropdowns", color: "#3b82f6", bg: "#0e1824", border: "#1e3a5f", icon: "PM" },
      { name: "ESTADOS", action: "12 estados × 3 áreas con descripción", color: "#60a5fa", bg: "#0e1824", border: "#1e3a5f", icon: "ES" },
      { name: "CCOSTO", action: "24 centros de costo categorizados", color: "#60a5fa", bg: "#0e1824", border: "#1e3a5f", icon: "CC" },
      { name: "SERVICIOS", action: "6 tipos con descripción detallada", color: "#60a5fa", bg: "#0e1824", border: "#1e3a5f", icon: "SV" },
    ],
  },
  {
    num: 2, color: "#a855f7", label: "Registro de Proyectos",
    desc: "Cada proyecto se registra con su código, empresa, cliente, tipo de servicio, 3 estados (comercial, operativo, administrativo), presupuesto, adicionales y deductivos. El Monto Vigente se calcula automáticamente: Presupuesto + Adicionales - Deductivos.",
    register: "Código (auto: Item_Año_Identificador.rRev), empresa, cliente, descripción, tipo servicio, 3 estados, responsable, moneda, presupuesto, adicionales, deductivos \u2192 Monto Vigente (fórmula automática), % detracción, días de pago.",
    sheets: [
      { name: "PROYECTOS", action: "18 columnas con fórmulas y validaciones", color: "#c084fc", bg: "#1a1028", border: "#2e1a4a", icon: "PR" },
    ],
    estados: [
      { name: "Comercial: Por confirmar", color: "#c084fc", desc: "El proyecto está en evaluación comercial. Aún no se ha confirmado si procede o no." },
      { name: "Comercial: Procede", color: "#4ade80", desc: "El proyecto fue aprobado comercialmente. Se puede iniciar la planificación operativa." },
      { name: "Comercial: No procede", color: "#f87171", desc: "El proyecto fue rechazado o descartado. No se ejecutará." },
      { name: "Operativo: Por asignar", color: "#c4b5fd", desc: "Proyecto aprobado, pendiente de asignar equipo de trabajo." },
      { name: "Operativo: Ejecución", color: "#60a5fa", desc: "El proyecto está en desarrollo activo con equipo asignado." },
      { name: "Operativo: Finalizado", color: "#86efac", desc: "El proyecto terminó su fase operativa. Falta cierre administrativo." },
      { name: "Administrativo: No concluido", color: "#fbbf24", desc: "Faltan documentos, pagos o liquidación del proyecto." },
      { name: "Administrativo: Concluido", color: "#4ade80", desc: "Proyecto completo con todos los documentos y pagos al día." },
      { name: "Administrativo: Liquidado", color: "#86efac", desc: "Proyecto cerrado formalmente. Acta de conformidad firmada." },
    ],
    howTo: [
      "Ir a Finanzas \u2192 Proyectos \u2192 clic en '+ Nuevo Proyecto'.",
      "Llenar: Item, Año, Identificador (obligatorio), seleccionar Cliente (o crear nuevo).",
      "Ingresar Presupuesto base. Si aplica IGV/Detracción, activar los toggles.",
      "Definir los 3 estados: Comercial, Operativo, Administrativo.",
      "En 'Pagos (Armadas)': agregar las cuotas del cobro con concepto, % y fecha.",
      "Guardar. El código se genera automático: ej. 0375_2026_STL.r01.",
      "Para Adicionales/Deductivos: seleccionar el proyecto \u2192 sección Adic/Deduct.",
    ],
  },
  {
    num: 3, color: "#22c55e", label: "Facturaci\u00f3n y Cobros (CxC)",
    desc: "Emites facturas y programas cobros. Cada cobro tiene monto bruto, % detracci\u00f3n (autom\u00e1tico desde proyecto), detracci\u00f3n calculada, monto neto. Se registra fecha programada y luego fecha real cuando pagan.",
    register: "C\u00f3digo proyecto \u2192 empresa y cliente (autom\u00e1tico), N\u00b0 factura, monto bruto, detracci\u00f3n (f\u00f3rmula), monto neto, fecha programada, estado, medio pago, cuenta bancaria (autom\u00e1tica).",
    sheets: [
      { name: "CxC", action: "Cuentas por Cobrar \u2014 18 columnas + lookup autom\u00e1tico", color: "#6ee7a0", bg: "#0c1a10", border: "#1a3d26", icon: "CxC" },
    ],
    estados: [
      { name: "Programado", color: "#60a5fa", desc: "Cobro planificado con fecha futura. A\u00fan no se ha emitido la factura o no se ha notificado al cliente." },
      { name: "Pendiente", color: "#fbbf24", desc: "Factura emitida y enviada al cliente. Se espera el pago en la fecha programada." },
      { name: "Pagado", color: "#4ade80", desc: "El cliente realiz\u00f3 el pago. Se registra fecha real, medio de pago y N\u00b0 de operaci\u00f3n." },
      { name: "Vencido", color: "#f87171", desc: "Estado autom\u00e1tico: cobro Pendiente cuya fecha programada ya pas\u00f3. Requiere gesti\u00f3n de cobranza." },
      { name: "Anulado", color: "#9ca3af", desc: "Cobro cancelado o anulado. No se considera en los c\u00e1lculos de facturaci\u00f3n ni pendientes." },
    ],
    howTo: [
      "Los cobros se crean desde Proyectos: al crear un proyecto, agregas las 'Armadas' (cuotas de cobro).",
      "Cada armada tiene: concepto, % del presupuesto, monto calculado, y fecha programada.",
      "Los cobros aparecen en Finanzas \u2192 CxC con estado inicial 'Programado'.",
      "Cuando emites la factura: cambia estado a 'Pendiente' (clic en el estado).",
      "Cuando el cliente paga: cambia estado a 'Pagado' y registra la fecha real.",
      "Si la fecha programada pasa sin pago: el sistema cambia automáticamente a 'Vencido'.",
      "La detracción se maneja por separado: tiene sus propias columnas de fecha y estado.",
    ],
  },
  {
    num: 4, color: "#f59e0b", label: "Recepción del Pago",
    desc: "El cliente paga. Actualizas estado \u2192 'Pagado', fecha real, medio de pago. Los días de atraso se calculan automáticamente. Aquí el dinero se divide...",
    register: "Estado \u2192 Pagado, fecha real pago, medio pago, N° operación. Días atraso = fecha real - fecha programada (automático).",
    sheets: [
      { name: "CxC", action: "Actualizar: estado \u2192 Pagado", color: "#fbbf24", bg: "#1a1708", border: "#3d3210", icon: "\u2713" },
    ],
    hasSplit: true,
  },
  {
    num: 5, color: "#ef4444", label: "Gastos y Pagos (CxP)",
    desc: "Registras cada gasto: honorarios, subcontratos, materiales, servicios, sueldos. Con RUC/DNI, proveedor, centro de costo, comprobante, fecha vencimiento. La cuenta origen se asigna automáticamente según el tipo de comprobante y si está afecto a detracción.",
    register: "RUC, proveedor, empresa, descripción, centro costo, comprobante (RxH/Boleta/Factura), montos bruto/retención/neto, estado, fecha emisión, fecha vencimiento, proyecto (opcional), fuente de pago. Días atraso (fórmula).",
    sheets: [
      { name: "CxP", action: "Cuentas por Pagar \u2014 19 columnas + validaciones", color: "#f87171", bg: "#1f0d0d", border: "#3b1515", icon: "CxP" },
    ],
    estados: [
      { name: "Programado", color: "#60a5fa", desc: "Pago planificado con fecha futura. No se ha generado la obligación de pago aún." },
      { name: "Pendiente", color: "#fbbf24", desc: "Obligación registrada. El comprobante fue recibido y se debe pagar en la fecha indicada." },
      { name: "Pagado", color: "#4ade80", desc: "El pago fue realizado. Se registra fecha real de pago y medio de pago." },
      { name: "Vencido", color: "#f87171", desc: "Estado automático: pago Pendiente cuya fecha de vencimiento ya pasó. Requiere atención inmediata." },
      { name: "Anulado", color: "#9ca3af", desc: "Pago cancelado o anulado. No se considera en los cálculos." },
    ],
    howTo: [
      "Ir a Finanzas \u2192 CxP \u2192 clic en '+ Nuevo Pago'.",
      "Llenar: Proveedor, RUC/DNI, Descripción, Centro de Costo.",
      "Seleccionar Comprobante: RxH (retención 8%), Boleta (sin retención), Factura (con IGV, detracción si afecto).",
      "Ingresar Monto Base. Si es Factura, el sistema calcula IGV automáticamente.",
      "Marcar 'Afecto' si el pago está sujeto a detracción. Si afecto: la fuente de pago será Detracciones BN.",
      "Para pagos recurrentes: seleccionar 'Recurrente', frecuencia y N° de cuotas.",
      "Guardar. El sistema genera las cuotas automáticamente con fechas escalonadas.",
      "Para marcar como pagado: clic en el estado \u2192 cambiar a 'Pagado'.",
    ],
  },
  {
    num: 6, color: "#f59e0b", label: "Flujo de Caja Diario",
    desc: "Vista diaria de 90 días. Seleccionas empresa y ves automáticamente: cobros netos, detracciones, egresos, flujo neto del día, saldo acumulado cuenta libre y detracciones. Con columnas de conciliación bancaria.",
    register: "Empresa (dropdown), saldo inicial cuenta libre, saldo inicial detracciones \u2192 90 días con SUMPRODUCT automático desde CxC y CxP. Saldo real banco + diferencia para conciliación.",
    sheets: [
      { name: "FLUJO_CAJA", action: "90 días × 12 columnas \u2014 todo automático", color: "#fbbf24", bg: "#1a1708", border: "#3d3210", icon: "FC" },
    ],
  },
  {
    num: 7, color: "#14b8a6", label: "Conciliación Bancaria",
    desc: "Comparas el saldo real del banco (extracto Interbank / BN) contra el saldo calculado por el sistema. La diferencia revela movimientos no registrados. 4 cuentas: 2 Mascon (operativa + detracciones) + 2 Aubuild.",
    register: "Catálogo de 4 cuentas, saldo banco (manual), saldo sistema (fórmula SUMPRODUCT), diferencia, estado de conciliación (automático: \u2713 / \u2248 / \u26A0).",
    sheets: [
      { name: "BANCOS", action: "4 cuentas + conciliación automática", color: "#5eead4", bg: "#0a1a1a", border: "#1a3d3d", icon: "BK" },
    ],
  },
  {
    num: 8, color: "#ec4899", label: "Toma de Decisiones",
    desc: "Con toda la información consolidada, puedes responder las preguntas clave del negocio en tiempo real.",
    register: null,
    sheets: [],
    isDecision: true,
    questions: [
      "¿Tengo liquidez para cubrir la planilla de este mes?",
      "¿A qué cliente debo presionar por el pago?",
      "¿Puedo asumir un nuevo proyecto o debo esperar cobros?",
      "¿Cuánto tengo en detracciones? ¿Pido liberación SUNAT?",
      "¿Mi saldo real del banco coincide con mis registros?",
      "¿Cuál es mi proyección de flujo para los próximos 60 días?",
    ],
  },
];

const ACCOUNTS = [
  { id: "CTA-01", bank: "Interbank", type: "Operativa", owner: "Mascon Tech / Ingeniería", color: "#22c55e" },
  { id: "CTA-02", bank: "Banco de la Nación", type: "Detracciones", owner: "Mascon Tech / Ingeniería", color: "#ef4444" },
  { id: "CTA-03", bank: "Interbank", type: "Operativa", owner: "Aubuild", color: "#22c55e" },
  { id: "CTA-04", bank: "Banco de la Nación", type: "Detracciones", owner: "Aubuild", color: "#ef4444" },
];

const ALL_SHEETS = [
  { name: "PARÁMETROS", icon: "PM", color: "#8b949e", role: "Listas maestras" },
  { name: "ESTADOS", icon: "ES", color: "#60a5fa", role: "12 estados × 3 áreas" },
  { name: "CCOSTO", icon: "CC", color: "#60a5fa", role: "24 centros de costo" },
  { name: "SERVICIOS", icon: "SV", color: "#60a5fa", role: "6 tipos de servicio" },
  { name: "BANCOS", icon: "BK", color: "#5eead4", role: "4 cuentas + conciliación" },
  { name: "PROYECTOS", icon: "PR", color: "#a855f7", role: "Registro de proyectos" },
  { name: "CxC", icon: "CxC", color: "#22c55e", role: "Cuentas por Cobrar" },
  { name: "CxP", icon: "CxP", color: "#ef4444", role: "Cuentas por Pagar" },
  { name: "FLUJO_CAJA", icon: "FC", color: "#f59e0b", role: "Flujo diario 90 días" },
];

export default function Flujograma() {
  const [activeStep, setActiveStep] = useState(null);
  const [showAccounts, setShowAccounts] = useState(false);

  return (
    <div style={{ fontFamily: "'Segoe UI',system-ui,sans-serif", background: "#08090e", color: "#e2e4e9", padding: "32px 16px" }}>
      <div style={{ maxWidth: 960, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.12em", color: "#f59e0b", marginBottom: 8 }}>
            ControlPro — Sistema Financiero
          </div>
          <h1 style={{ fontSize: "1.7rem", fontWeight: 800, color: "#fff", letterSpacing: "-0.03em", margin: "0 0 8px" }}>
            Flujograma del Proceso Financiero
          </h1>
          <p style={{ color: "#5a5f70", fontSize: "0.82rem", maxWidth: 560, margin: "0 auto", lineHeight: 1.6 }}>
            Ciclo completo desde la parametrizaci&oacute;n hasta la toma de decisiones. 9 hojas, 2,807 f&oacute;rmulas, 0 errores. Haz clic en cada paso para ver el detalle.
          </p>
        </div>

        {/* Steps */}
        <div style={{ position: "relative" }}>
          <div style={{ position: "absolute", left: 27, top: 40, bottom: 40, width: 2, background: "linear-gradient(to bottom, #3b82f6, #a855f7, #22c55e, #f59e0b, #ef4444, #14b8a6, #ec4899)", opacity: 0.25, borderRadius: 1 }} />

          {STEPS.map((step, i) => {
            const isOpen = activeStep === i;
            return (
              <div key={i}>
                <div
                  onClick={() => setActiveStep(isOpen ? null : i)}
                  style={{ display: "grid", gridTemplateColumns: "56px 1fr", gap: 0, cursor: "pointer", position: "relative", zIndex: 2, marginBottom: isOpen ? 0 : 4, transition: "all 0.2s" }}
                >
                  <div style={{ display: "flex", justifyContent: "center", paddingTop: 16 }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                      fontWeight: 800, fontSize: "0.85rem", border: `2px solid ${step.color}`, color: step.color, background: isOpen ? step.color + "20" : "#08090e",
                      transition: "all 0.2s", boxShadow: isOpen ? `0 0 20px ${step.color}30` : "none"
                    }}>
                      {step.num}
                    </div>
                  </div>

                  <div style={{
                    padding: "14px 20px", borderLeft: `2px solid ${isOpen ? step.color + "40" : "#1a1c26"}`,
                    background: isOpen ? "#0e101740" : "transparent", borderRadius: isOpen ? "0 8px 0 0" : 0, transition: "all 0.2s"
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ fontSize: "0.95rem", fontWeight: 700, color: isOpen ? "#fff" : "#c0c4cc", letterSpacing: "-0.01em" }}>
                        {step.label}
                      </span>
                      <span style={{ fontSize: 10, color: step.color, fontWeight: 600, opacity: 0.7 }}>
                        {isOpen ? "\u25BC" : "\u25B6"}
                      </span>
                      {step.sheets.map((s, j) => (
                        <span key={j} style={{ fontSize: "0.65rem", fontWeight: 700, padding: "2px 8px", borderRadius: 4, background: s.bg, color: s.color, border: `1px solid ${s.border}` }}>
                          {s.name}
                        </span>
                      ))}
                    </div>
                    {!isOpen && (
                      <p style={{ fontSize: "0.75rem", color: "#4a4f5c", marginTop: 4, lineHeight: 1.5 }}>
                        {step.desc.slice(0, 100)}...
                      </p>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div style={{ marginLeft: 56, borderLeft: `2px solid ${step.color}40`, padding: "0 20px 20px", background: "#0e101740", borderRadius: "0 0 8px 0" }}>
                    <p style={{ fontSize: "0.8rem", color: "#8b90a0", lineHeight: 1.65, marginBottom: 14 }}>{step.desc}</p>

                    {step.register && (
                      <div style={{ background: "#0a0c14", border: "1px solid #1a1c26", borderRadius: 8, padding: "12px 16px", marginBottom: 14 }}>
                        <div style={{ fontSize: "0.6rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: step.color, marginBottom: 6 }}>
                          Qu&eacute; registras / Qu&eacute; se calcula
                        </div>
                        <p style={{ fontSize: "0.75rem", color: "#6b7080", lineHeight: 1.55 }}>{step.register}</p>
                      </div>
                    )}

                    {step.estados && (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
                        {step.estados.map((e, j) => (
                          <div key={j} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "10px 14px", borderRadius: 8, background: "#0a0c14", border: "1px solid #1a1c26" }}>
                            <div style={{ width: 8, height: 8, borderRadius: "50%", background: e.color, flexShrink: 0, marginTop: 4 }} />
                            <div>
                              <div style={{ fontSize: "0.78rem", fontWeight: 700, color: e.color }}>{e.name}</div>
                              <div style={{ fontSize: "0.68rem", color: "#6b7080", lineHeight: 1.5, marginTop: 2 }}>{e.desc}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {step.hasSplit && (
                      <div style={{ border: `2px dashed ${step.color}30`, borderRadius: 10, padding: 18, background: "#0c0d12", marginBottom: 14, position: "relative" }}>
                        <div style={{ position: "absolute", top: -9, left: 16, background: "#0c0d12", padding: "0 8px", fontSize: "0.65rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "#f59e0b" }}>
                          El dinero se divide
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                          <div style={{ padding: 14, borderRadius: 8, background: "#0a1a10", border: "1px solid #1a3d26" }}>
                            <div style={{ fontWeight: 700, fontSize: "0.8rem", color: "#4ade80", marginBottom: 2 }}>Cuenta Interbank (Libre)</div>
                            <div style={{ fontFamily: "monospace", fontSize: "1.2rem", fontWeight: 800, color: "#22c55e", margin: "6px 0" }}>88% – 96%</div>
                            <p style={{ fontSize: "0.72rem", color: "#4a5c4a", lineHeight: 1.5 }}>Dinero disponible para operaciones, planillas, proveedores, gastos.</p>
                          </div>
                          <div style={{ padding: 14, borderRadius: 8, background: "#1a0d0a", border: "1px solid #3b1515" }}>
                            <div style={{ fontWeight: 700, fontSize: "0.8rem", color: "#f87171", marginBottom: 2 }}>Cuenta BN (Detracciones)</div>
                            <div style={{ fontFamily: "monospace", fontSize: "1.2rem", fontWeight: 800, color: "#ef4444", margin: "6px 0" }}>4% – 12%</div>
                            <p style={{ fontSize: "0.72rem", color: "#5c4a4a", lineHeight: 1.5 }}>Solo para tributos SUNAT: IGV, Renta, ONP, EsSalud. Solicitar liberaci&oacute;n.</p>
                          </div>
                        </div>
                      </div>
                    )}

                    {step.howTo && (
                      <div style={{ background: "#0a0c14", border: "1px solid #1a1c26", borderRadius: 8, padding: "12px 16px", marginBottom: 14 }}>
                        <div style={{ fontSize: "0.6rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "#c4b5fd", marginBottom: 8 }}>
                          Paso a paso
                        </div>
                        {step.howTo.map((h, j) => (
                          <div key={j} style={{ display: "flex", gap: 8, marginBottom: 4, alignItems: "flex-start" }}>
                            <span style={{ fontSize: "0.65rem", fontWeight: 800, color: step.color, minWidth: 14, textAlign: "right" }}>{j + 1}.</span>
                            <span style={{ fontSize: "0.72rem", color: "#6b7080", lineHeight: 1.5 }}>{h}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {step.isDecision && (
                      <div style={{ display: "grid", gap: 6, marginBottom: 14 }}>
                        {step.questions.map((q, j) => (
                          <div key={j} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", borderRadius: 6, background: "#0a0c14", border: "1px solid #1a1c26" }}>
                            <span style={{ color: "#ec4899", fontSize: "0.8rem" }}>{"\u2192"}</span>
                            <span style={{ fontSize: "0.78rem", color: "#8b90a0" }}>{q}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {step.sheets.length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {step.sheets.map((s, j) => (
                          <div key={j} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderRadius: 8, background: s.bg, border: `1px solid ${s.border}`, flex: step.sheets.length > 2 ? "1 1 calc(50% - 4px)" : "1 1 auto" }}>
                            <span style={{ fontSize: "1.1rem" }}>{s.icon}</span>
                            <div>
                              <div style={{ fontSize: "0.75rem", fontWeight: 700, color: s.color }}>{s.name}</div>
                              <div style={{ fontSize: "0.65rem", color: s.color, opacity: 0.6, marginTop: 1 }}>{s.action}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {i < STEPS.length - 1 && (
                  <div style={{ textAlign: "center", padding: "2px 0", marginLeft: 56, color: "#1f2230", fontSize: "0.9rem" }}>{"\u2193"}</div>
                )}
              </div>
            );
          })}
        </div>

        {/* Accounts Section */}
        <div style={{ marginTop: 36 }}>
          <div
            onClick={() => setShowAccounts(!showAccounts)}
            style={{ cursor: "pointer", padding: "16px 20px", background: "#0e1017", border: "1px solid #1a1c26", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "space-between" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#5a5f70" }}>BK</span>
              <div>
                <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "#fff" }}>Estructura Bancaria</div>
                <div style={{ fontSize: "0.7rem", color: "#5a5f70" }}>4 cuentas: 2 Mascon + 2 Aubuild — Interbank + BN</div>
              </div>
            </div>
            <span style={{ color: "#5a5f70", fontSize: "0.8rem" }}>{showAccounts ? "\u25B2" : "\u25BC"}</span>
          </div>

          {showAccounts && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 10 }}>
              {ACCOUNTS.map((a, i) => (
                <div key={i} style={{ padding: "14px 18px", borderRadius: 8, background: "#0a0c14", border: `1px solid ${a.color}25` }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: "0.7rem", fontWeight: 800, padding: "2px 8px", borderRadius: 4, background: a.color + "15", color: a.color, border: `1px solid ${a.color}30` }}>
                      {a.id}
                    </span>
                    <span style={{ fontSize: "0.72rem", fontWeight: 700, color: a.color }}>{a.type}</span>
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#8b90a0" }}>{a.bank}</div>
                  <div style={{ fontSize: "0.68rem", color: "#4a4f5c", marginTop: 2 }}>{a.owner}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sheet Map */}
        <div style={{ marginTop: 36, padding: "20px 24px", background: "#0e1017", border: "1px solid #1a1c26", borderRadius: 12 }}>
          <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#fff", marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
            Mapa de Hojas — 9 hojas, 2,807 f&oacute;rmulas
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
            {ALL_SHEETS.map((s, i) => (
              <div key={i} style={{ padding: "12px 14px", borderRadius: 8, border: `1px solid ${s.color}20`, background: `${s.color}08`, textAlign: "center" }}>
                <div style={{ fontSize: "1.3rem", marginBottom: 4 }}>{s.icon}</div>
                <div style={{ fontSize: "0.72rem", fontWeight: 700, color: s.color }}>{s.name}</div>
                <div style={{ fontSize: "0.62rem", color: "#5a5f70", marginTop: 2 }}>{s.role}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Guía: Cómo usar Flujo de Caja para Liquidez */}
        <div style={{ marginTop: 36, padding: "24px 28px", background: "#0e1017", border: "1px solid #1a1c26", borderRadius: 12 }}>
          <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#fff", marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
            An\u00e1lisis de Liquidez con Flujo de Caja
          </h3>
          <p style={{ fontSize: "0.75rem", color: "#5a5f70", lineHeight: 1.6, marginBottom: 16 }}>
            La liquidez es la capacidad de tu empresa para cumplir con sus obligaciones de pago a corto plazo.
            El Flujo de Caja en la pestaña <strong style={{ color: "#c4b5fd" }}>Finanzas → Flujo Caja</strong> te permite monitorearla en tiempo real.
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
            <div style={{ padding: 14, borderRadius: 8, background: "#0a0c14", border: "1px solid #1a1c26" }}>
              <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#c4b5fd", marginBottom: 6 }}>1. Revisa el KPI "Saldo Proyectado"</div>
              <p style={{ fontSize: "0.68rem", color: "#6b7080", lineHeight: 1.55 }}>
                Este indicador suma tus ingresos reales + proyectados menos tus egresos reales + proyectados.
                Si es <strong style={{ color: "#4ade80" }}>positivo</strong>, tienes cobertura. Si es <strong style={{ color: "#f87171" }}>negativo</strong>, necesitas accionar.
              </p>
            </div>
            <div style={{ padding: 14, borderRadius: 8, background: "#0a0c14", border: "1px solid #1a1c26" }}>
              <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#c4b5fd", marginBottom: 6 }}>2. Usa la vista "Acumulado"</div>
              <p style={{ fontSize: "0.68rem", color: "#6b7080", lineHeight: 1.55 }}>
                La <strong style={{ color: "#4ade80" }}>línea verde</strong> (Saldo Real) muestra tu caja basada en cobros y pagos ejecutados.
                La <strong style={{ color: "#c4b5fd" }}>línea púrpura</strong> (Saldo Proyectado) incluye lo pendiente.
                Si baja a cero → <strong style={{ color: "#f87171" }}>alerta de liquidez</strong>.
              </p>
            </div>
            <div style={{ padding: 14, borderRadius: 8, background: "#0a0c14", border: "1px solid #1a1c26" }}>
              <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#c4b5fd", marginBottom: 6 }}>3. Analiza por períodos cortos</div>
              <p style={{ fontSize: "0.68rem", color: "#6b7080", lineHeight: 1.55 }}>
                Usa vista <strong style={{ color: "#fbbf24" }}>Diaria</strong> para los próximos 7-15 días (liquidez inmediata).
                Vista <strong style={{ color: "#fbbf24" }}>Semanal</strong> para el mes actual.
                Vista <strong style={{ color: "#fbbf24" }}>Mensual</strong> para planificación trimestral/anual.
              </p>
            </div>
            <div style={{ padding: 14, borderRadius: 8, background: "#0a0c14", border: "1px solid #1a1c26" }}>
              <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#c4b5fd", marginBottom: 6 }}>4. Identifica cuellos de botella</div>
              <p style={{ fontSize: "0.68rem", color: "#6b7080", lineHeight: 1.55 }}>
                El gráfico <strong style={{ color: "#fbbf24" }}>Centro de Costo / Tipo Servicio</strong> revela qué áreas consumen más recursos
                y cuáles generan más ingresos. Usa "Por Período" para ver la tendencia.
              </p>
            </div>
          </div>

          <div style={{ background: "#0a0c14", border: "1px solid #22c55e25", borderRadius: 8, padding: "14px 18px" }}>
            <div style={{ fontSize: "0.7rem", fontWeight: 700, color: "#4ade80", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Acciones seg\u00fan el resultado
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {[
                ["Saldo proyectado negativo", "Acelerar cobranzas (CxC): contactar clientes con pagos vencidos o próximos a vencer.", "#f87171"],
                ["Egresos superan ingresos", "Diferir pagos (CxP) no urgentes: renegociar plazos con proveedores.", "#fbbf24"],
                ["Flujo neto positivo estable", "Oportunidad de inversión: puedes asumir nuevos proyectos o adelantar compras.", "#4ade80"],
                ["Detracciones acumuladas", "Evaluar solicitud de liberación ante SUNAT si el saldo de detracciones es alto.", "#60a5fa"],
              ].map(([titulo, desc, color]) => (
                <div key={titulo} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: color, flexShrink: 0, marginTop: 5 }} />
                  <div>
                    <div style={{ fontSize: "0.7rem", fontWeight: 700, color }}>{titulo}</div>
                    <div style={{ fontSize: "0.65rem", color: "#5a5f70", lineHeight: 1.5 }}>{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Guía Operativa para Auxiliar Administrativo */}
        <div style={{ marginTop: 36, padding: "24px 28px", background: "#0e1017", border: "1px solid #1a1c26", borderRadius: 12 }}>
          <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#fff", marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
            Gu\u00eda para el Auxiliar Administrativo
          </h3>
          <p style={{ fontSize: "0.75rem", color: "#5a5f70", lineHeight: 1.6, marginBottom: 16 }}>
            Referencia rápida de las tareas diarias, semanales y mensuales que debes realizar en ControlPro.
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 16 }}>
            {[
              ["Diario", "#4ade80", [
                "Revisar Alertas: pagos vencidos y cobros pendientes",
                "Actualizar estados de CxC cuando lleguen pagos",
                "Registrar nuevos gastos/pagos en CxP",
                "Verificar que el backup automático se haya creado",
              ]],
              ["Semanal", "#fbbf24", [
                "Revisar Flujo de Caja: liquidez próximos 15 días",
                "Conciliación Bancaria: comparar saldos con extracto",
                "Actualizar estados de proyectos en ejecución",
                "Subir documentos faltantes (contratos, facturas, OdS)",
              ]],
              ["Mensual", "#60a5fa", [
                "Conciliación completa de las 4 cuentas bancarias",
                "Revisar proyectos con estado administrativo pendiente",
                "Verificar adicionales/deductivos de proyectos activos",
                "Exportar reporte de flujo mensual para gerencia",
              ]],
            ].map(([titulo, color, items]) => (
              <div key={titulo} style={{ padding: 14, borderRadius: 8, background: "#0a0c14", border: `1px solid ${color}20` }}>
                <div style={{ fontSize: "0.72rem", fontWeight: 700, color, marginBottom: 8 }}>{titulo}</div>
                {items.map((item, j) => (
                  <div key={j} style={{ fontSize: "0.65rem", color: "#6b7080", lineHeight: 1.5, marginBottom: 4, paddingLeft: 8, borderLeft: `2px solid ${color}30` }}>
                    {item}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Módulo: Alertas */}
        <div style={{ marginTop: 16, padding: "24px 28px", background: "#0e1017", border: "1px solid #1a1c26", borderRadius: 12 }}>
          <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#fff", marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
            M\u00f3dulo: Alertas
          </h3>
          <p style={{ fontSize: "0.75rem", color: "#5a5f70", lineHeight: 1.6, marginBottom: 14 }}>
            El módulo de Alertas muestra 3 columnas con información crítica que requiere atención.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
            {[
              ["CxP (Pagos)", "#f87171", "Pagos vencidos y pr\u00f3ximos a vencer. Muestra proveedor, monto, d\u00edas de atraso. Priorizar los marcados en rojo (vencidos)."],
              ["CxC (Cobros)", "#fbbf24", "Cobros pendientes y vencidos. Muestra cliente, proyecto, monto, d\u00edas. Contactar clientes con cobros vencidos."],
              ["Datos / Docs", "#fb923c", "Proyectos con informaci\u00f3n incompleta: faltan campos obligatorios (cliente, descripci\u00f3n, tipo) o documentos (contratos, OdS, facturas)."],
            ].map(([titulo, color, desc]) => (
              <div key={titulo} style={{ padding: 14, borderRadius: 8, background: "#0a0c14", border: `1px solid ${color}20` }}>
                <div style={{ fontSize: "0.75rem", fontWeight: 700, color, marginBottom: 6 }}>{titulo}</div>
                <p style={{ fontSize: "0.68rem", color: "#6b7080", lineHeight: 1.55 }}>{desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Módulo: Archivos */}
        <div style={{ marginTop: 16, padding: "24px 28px", background: "#0e1017", border: "1px solid #1a1c26", borderRadius: 12 }}>
          <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#fff", marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
            M\u00f3dulo: Archivos (Google Drive)
          </h3>
          <p style={{ fontSize: "0.75rem", color: "#5a5f70", lineHeight: 1.6, marginBottom: 14 }}>
            Gestión documental integrada con Google Drive. Los archivos se organizan automáticamente por empresa, proyecto y categoría.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
            <div style={{ padding: 14, borderRadius: 8, background: "#0a0c14", border: "1px solid #1a1c26" }}>
              <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#c4b5fd", marginBottom: 6 }}>Estructura en Drive</div>
              <div style={{ fontSize: "0.65rem", color: "#6b7080", lineHeight: 1.6, fontFamily: "monospace" }}>
                {"ControlPro_Mascon/"}<br/>
                {"  \u251C\u2500 Mascon Tech/"}<br/>
                {"  \u2502  \u251C\u2500 0374_STL/"}<br/>
                {"  \u2502  \u2502  \u251C\u2500 Contratos/"}<br/>
                {"  \u2502  \u2502  \u251C\u2500 Ordenes_Servicio/"}<br/>
                {"  \u2502  \u2502  \u251C\u2500 Facturas_Emitidas/"}<br/>
                {"  \u2502  \u2502  \u251C\u2500 Comprobantes_Pago/"}<br/>
                {"  \u2502  \u2502  \u2514\u2500 Otros/"}<br/>
                {"  \u2514\u2500 Mascon Ingeniería/"}<br/>
                {"     \u2514\u2500 ..."}
              </div>
            </div>
            <div style={{ padding: 14, borderRadius: 8, background: "#0a0c14", border: "1px solid #1a1c26" }}>
              <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#c4b5fd", marginBottom: 6 }}>Cómo subir archivos</div>
              <div style={{ fontSize: "0.65rem", color: "#6b7080", lineHeight: 1.8 }}>
                {"1. Ir a Finanzas \u2192 Archivos"}<br/>
                {"2. Seleccionar el proyecto en la columna izquierda"}<br/>
                {"3. Seleccionar la categoría (Contratos, OdS, etc.)"}<br/>
                {"4. Arrastrar el archivo o clic en 'Subir archivo'"}<br/>
                {"5. El archivo se guarda en Drive automáticamente"}<br/>
                <br/>
                {"Tip: Tambi\u00e9n puedes subir desde CxC o CxP."}
              </div>
            </div>
          </div>
          <div style={{ fontSize: "0.68rem", color: "#5a5f70", padding: "8px 12px", background: "#0a0c14", borderRadius: 6, border: "1px solid #22c55e20" }}>
            <strong style={{ color: "#4ade80" }}>{"\u2713"} Categorías:</strong> Contratos, Ordenes_Servicio, Facturas_Emitidas, Comprobantes_Pago, Planos, Presupuestos, Informes, Otros
          </div>
        </div>

        {/* Módulo: Backups */}
        <div style={{ marginTop: 16, padding: "24px 28px", background: "#0e1017", border: "1px solid #1a1c26", borderRadius: 12 }}>
          <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#fff", marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
            M\u00f3dulo: Backups y Restauraci\u00f3n
          </h3>
          <p style={{ fontSize: "0.75rem", color: "#5a5f70", lineHeight: 1.6, marginBottom: 14 }}>
            Sistema de respaldo automático y manual para proteger los datos contra errores humanos, borrados accidentales o problemas del sistema.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
            {[
              ["Backup Automático", "#4ade80", "Se crea un backup diario automáticamente al iniciar sesión. Se guarda en Drive como un spreadsheet completo en la carpeta ControlPro_Backups."],
              ["Backup Manual", "#60a5fa", "Clic en 'Crear Backup' en Finanzas \u2192 Backups. Útil antes de hacer cambios masivos o importaciones de datos."],
              ["Restaurar", "#fbbf24", "Seleccionar un backup de la lista \u2192 clic 'Restaurar' \u2192 confirmar con tu correo corporativo. CUIDADO: sobreescribe TODOS los datos actuales."],
              ["Eliminar", "#f87171", "Solo elimina backups antiguos innecesarios. No afecta los datos actuales. Mantener al menos los últimos 7 días."],
            ].map(([titulo, color, desc]) => (
              <div key={titulo} style={{ padding: 14, borderRadius: 8, background: "#0a0c14", border: `1px solid ${color}20` }}>
                <div style={{ fontSize: "0.72rem", fontWeight: 700, color, marginBottom: 6 }}>{titulo}</div>
                <p style={{ fontSize: "0.68rem", color: "#6b7080", lineHeight: 1.55 }}>{desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Glosario Rápido */}
        <div style={{ marginTop: 16, padding: "24px 28px", background: "#0e1017", border: "1px solid #1a1c26", borderRadius: 12 }}>
          <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#fff", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
            Glosario R\u00e1pido
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {[
              ["CxC", "Cuentas por Cobrar. Dinero que los clientes nos deben."],
              ["CxP", "Cuentas por Pagar. Dinero que debemos a proveedores."],
              ["Detracción", "% del pago que va directo a BN para tributos SUNAT (4-12%)."],
              ["Retención", "8% que retiene el pagador en RxH (Recibo por Honorarios)."],
              ["Monto Vigente", "Presupuesto + Adicionales - Deductivos del proyecto."],
              ["Armadas", "Cuotas de cobro de un proyecto (ej: 3 armadas de 33%)."],
              ["Centro de Costo", "Categoría del gasto: Sueldos, Honorarios, Servicios, etc."],
              ["Conciliación", "Comparar saldo del banco vs saldo calculado por el sistema."],
              ["Flujo Neto", "Ingresos - Egresos de un período. Positivo = superávit."],
              ["Fuente de Pago", "Cuenta desde la cual se paga: Cta. Libre o Detracciones BN."],
            ].map(([term, def]) => (
              <div key={term} style={{ display: "flex", gap: 8, padding: "6px 10px", borderRadius: 4, background: "#0a0c1480" }}>
                <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "#c4b5fd", minWidth: 90 }}>{term}</span>
                <span style={{ fontSize: "0.65rem", color: "#6b7080", lineHeight: 1.4 }}>{def}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div style={{ textAlign: "center", marginTop: 28, padding: "14px 0" }}>
          <div style={{ fontSize: "0.65rem", color: "#2a2e3a" }}>
            ControlPro v3 — Mascon Tech &middot; Mascon Ingenier&iacute;a &middot; Aubuild — Excel → Google Sheets → App
          </div>
        </div>
      </div>
    </div>
  );
}
