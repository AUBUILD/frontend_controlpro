import { useState, useMemo, useEffect, useRef } from "react";

const fm=n=>n==null?"\u2014":(n<0?"-S/":"S/")+Math.abs(n).toLocaleString("es-PE",{minimumFractionDigits:2,maximumFractionDigits:2});
const MESES=["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];

// 6 cuentas bancarias (2 por empresa)
const CUENTAS=[
  {id:"mi-op",banco:"Interbank",titular:"Mascon Ing.",tipo:"Operativa",empresa:"mi",isDet:false},
  {id:"mi-bn",banco:"BN",titular:"Mascon Ing.",tipo:"Detracciones",empresa:"mi",isDet:true},
  {id:"ab-op",banco:"Interbank",titular:"Aubuild",tipo:"Operativa",empresa:"ab",isDet:false},
  {id:"ab-bn",banco:"BN",titular:"Aubuild",tipo:"Detracciones",empresa:"ab",isDet:true},
  {id:"mt-op",banco:"Interbank",titular:"Mascon Tech",tipo:"Operativa",empresa:"mt",isDet:false},
  {id:"mt-bn",banco:"BN",titular:"Mascon Tech",tipo:"Detracciones",empresa:"mt",isDet:true},
];

// ── Helpers para leer bancosData (array de Sheets) ──
function getBancoVal(bancosData, cuentaId, anio, campo) {
  if (!bancosData || !bancosData.length) return null;
  const row = bancosData.find(r => r.cuentaId === cuentaId && r.anio === anio);
  if (!row) return null;
  if (campo === 'saldoInicial') return row.saldoInicial;
  if (typeof campo === 'number' && campo >= 1 && campo <= 12) return row.meses[campo - 1];
  return null;
}

// ── localStorage fallback (legacy) ──
const LS_KEY="controlpro_conciliacion";
function loadLsData(){try{return JSON.parse(localStorage.getItem(LS_KEY))||{};}catch{return{};}}

// Diagnóstico según signo de la diferencia y tipo de cuenta
function getDiagnostico(diff,tipoCuenta){
  if(diff==null||Math.abs(diff)<=1)return[];
  const recs=[];
  if(diff>0){
    recs.push({causa:"Cobro no registrado",accion:"Revisa depósitos del extracto bancario y compáralos con tus CxC pendientes. Si encuentras el pago, actualiza la CxC a 'Pagado'.",pri:1});
    recs.push({causa:"Depósito no facturado",accion:"\u00bfEs un adelanto, aporte de capital, o devolución? Regístralo en la categoría correcta.",pri:2});
    recs.push({causa:"Error en monto de cobro",accion:"Compara montos de CxC 'Pagado' de este mes con los vouchers reales de depósito.",pri:3});
    if(tipoCuenta==="Operativa")recs.push({causa:"Intereses o devolución bancaria",accion:"Revisa movimientos automáticos del banco (intereses, devoluciones, notas de abono).",pri:4});
  }else{
    if(Math.abs(diff)<=100){
      recs.push({causa:"Gastos bancarios no registrados",accion:"Interbank cobra ~S/50/mes por mantenimiento + ITF por cada transacción. Revisa tu extracto y regístralos como gasto en CxP.",pri:1});
    }else{
      recs.push({causa:"Pago registrado pero no debitado",accion:"Verifica si la transferencia ya salió del banco. Si no salió, cambia el estado del CxP a 'Pendiente'.",pri:1});
      recs.push({causa:"Registro duplicado",accion:"Filtra CxP de este mes y busca montos repetidos. Elimina el duplicado.",pri:2});
      if(tipoCuenta==="Operativa")recs.push({causa:"Detracción no separada",accion:"\u00bfRegistraste cobros por el bruto en vez del neto? La detracción va a cuenta BN, no a Interbank.",pri:3});
      recs.push({causa:"Retiro o transferencia entre cuentas",accion:"Revisa transferencias salientes en tu extracto. \u00bfMoviste dinero a otra cuenta?",pri:4});
    }
    recs.push({causa:"Gastos bancarios (comisiones, ITF, portes)",accion:"Revisa cargos automáticos del banco y regístralos como CxP.",pri:5});
  }
  return recs.sort((a,b)=>a.pri-b.pri);
}

function calcFlowForMonth(cta,anio,mes,PG,CP){
  const mesKey=anio+"-"+String(mes).padStart(2,"0");
  let ingresos=0,egresos=0;
  if(cta.isDet){
    PG.filter(r=>r[0]===cta.empresa).forEach(r=>{
      const est=r[12]||(r[5]>0?"Programado":"");
      if(est!=="Pagado")return;
      const f=r[11];if(!f||!f.startsWith(mesKey))return;
      ingresos+=r[5]||0;
    });
    CP.filter(r=>r[0]===cta.empresa).forEach(r=>{
      if(r[19]==="BN"&&r[7]==="Pagado"){const f=r[16];if(f&&f.startsWith(mesKey))egresos+=r[5]||0;}
      if((r[19]||'')!=="Libre"){
        const af=r[15];const isAf=af==="Si"||af==="Sí";
        const mrd=r[11]||(isAf&&r[4]>0&&r[5]>0&&r[4]>r[5]?Math.round((r[4]-r[5])*100)/100:0);
        if(mrd>0){const est=r[14]||(mrd>0?"Programado":"");if(est==="Pagado"){const f=r[18];if(f&&f.startsWith(mesKey))egresos+=mrd;}}
      }
    });
  }else{
    PG.filter(r=>r[0]===cta.empresa).forEach(r=>{if(r[9]!=="Pagado")return;const f=r[8];if(!f||!f.startsWith(mesKey))return;ingresos+=r[6]||0;});
    CP.filter(r=>r[0]===cta.empresa&&(r[19]||'')!=="BN"&&r[7]==="Pagado").forEach(r=>{const f=r[16];if(f&&f.startsWith(mesKey))egresos+=r[5]||0;});
    CP.filter(r=>r[0]===cta.empresa&&r[19]==="Libre").forEach(r=>{
      const af=r[15];const isAf=af==="Si"||af==="Sí";
      const mrd=r[11]||(isAf&&r[4]>0&&r[5]>0&&r[4]>r[5]?Math.round((r[4]-r[5])*100)/100:0);
      if(mrd>0){const est=r[14]||(mrd>0?"Programado":"");if(est==="Pagado"){const f=r[18];if(f&&f.startsWith(mesKey))egresos+=mrd;}}
    });
  }
  return{ingresos,egresos};
}

// Saldo acumulado (saldo inicial + flujos ene..mesFin)
function calcSaldoAcumulado(cta,anio,mesFin,PG,CP,bancosData){
  let total=0;
  const si=getBancoVal(bancosData,cta.id,anio,'saldoInicial');
  total+=si!=null?si:0;
  for(let m=1;m<=mesFin;m++){
    const{ingresos,egresos}=calcFlowForMonth(cta,anio,m,PG,CP);
    total+=ingresos-egresos;
  }
  return Math.round(total*100)/100;
}

export function getConciliacionStatus(cobros,pagos,bancosData){
  const now=new Date();const mesIdx=now.getMonth()+1;const anio=now.getFullYear();
  let worst="ok";
  for(const cta of CUENTAS){
    const sb=getBancoVal(bancosData,cta.id,anio,mesIdx);
    if(sb==null){worst="pending";continue;}
    const sys=calcSaldoAcumulado(cta,anio,mesIdx,cobros||[],pagos||[],bancosData);
    const diff=sb-sys;
    if(Math.abs(diff)>100){return"bad";}
    if(Math.abs(diff)>1&&worst!=="bad")worst="minor";
  }
  return worst;
}

export default function Conciliacion({cobros,pagos,empresaId,bancosData,onSaveBanco}){
const PG=cobros||[];
const CP=pagos||[];
const bd=bancosData||[];
const now=new Date();
const[anio,setAnio]=useState(now.getFullYear());
const[mes,setMes]=useState(now.getMonth()+1);
const[open,setOpen]=useState(true);
const[expandedDiag,setExpandedDiag]=useState(null);
const[savingCell,setSavingCell]=useState(null);
const migratedRef=useRef(false);

// ── Migrar localStorage → Sheets (una sola vez) ──
useEffect(()=>{
  if(migratedRef.current||!onSaveBanco)return;
  migratedRef.current=true;
  const ls=loadLsData();
  if(!Object.keys(ls).length)return;
  // Si ya hay datos en Sheets, no sobrescribir
  if(bd.length>0)return;
  (async()=>{
    try{
      for(const[key,val] of Object.entries(ls)){
        // SI format: "mi-op|SI|2026" => saldoInicial
        const siMatch=key.match(/^(.+)\|SI\|(\d+)$/);
        if(siMatch){
          const[,ctaId,yr]=siMatch;
          if(val!=null&&val!=="")await onSaveBanco(ctaId,Number(yr),'saldoInicial',Number(val));
          continue;
        }
        // SB format: "mi-op|2026-02" => {saldoBanco: ...}
        const sbMatch=key.match(/^(.+)\|(\d{4})-(\d{2})$/);
        if(sbMatch&&val?.saldoBanco!=null){
          const[,ctaId,yr,mo]=sbMatch;
          await onSaveBanco(ctaId,Number(yr),Number(mo),Number(val.saldoBanco));
        }
      }
      localStorage.removeItem(LS_KEY);
      console.log('[ControlPro] Conciliación migrada de localStorage a Sheets');
    }catch(e){console.warn('Error migrando conciliación:',e);}
  })();
},[onSaveBanco,bd]);

const cuentas=useMemo(()=>CUENTAS.filter(c=>c.empresa===empresaId),[empresaId]);

const saveBanco=async(ctaId,yr,campo,valor)=>{
  if(!onSaveBanco)return;
  const cellKey=`${ctaId}|${yr}|${campo}`;
  setSavingCell(cellKey);
  try{await onSaveBanco(ctaId,yr,campo,valor);}catch(e){console.warn('Error guardando banco:',e);}
  setSavingCell(null);
};

const cuentaData=useMemo(()=>cuentas.map(cta=>{
  const saldoBancoRaw=getBancoVal(bd,cta.id,anio,mes);
  const saldoBanco=saldoBancoRaw!=null?Number(saldoBancoRaw):null;
  const saldoSistema=calcSaldoAcumulado(cta,anio,mes,PG,CP,bd);
  const diff=saldoBanco!=null?Math.round((saldoBanco-saldoSistema)*100)/100:null;
  const estado=diff==null?"pendiente":Math.abs(diff)<=1?"conciliado":Math.abs(diff)<=100?"menor":"descuadre";
  const si=getBancoVal(bd,cta.id,anio,'saldoInicial');
  return{...cta,saldoBanco,saldoSistema,diff,estado,saldoInicial:si!=null?si:""};
}),[cuentas,bd,PG,CP,anio,mes]);

// Historial 12 meses
const historial=useMemo(()=>cuentas.map(cta=>{
  const rows=[];
  for(let m=1;m<=12;m++){
    const sb=getBancoVal(bd,cta.id,anio,m);
    const ss=calcSaldoAcumulado(cta,anio,m,PG,CP,bd);
    const d=sb!=null?Math.round((Number(sb)-ss)*100)/100:null;
    rows.push({mes:MESES[m-1],sb:sb!=null?Number(sb):null,ss,d,estado:d==null?"pendiente":Math.abs(d)<=1?"conciliado":Math.abs(d)<=100?"menor":"descuadre"});
  }
  return{id:cta.id,rows};
}),[cuentas,anio,bd,PG,CP]);

const estadoColor={conciliado:"#4ade80",menor:"#fbbf24",descuadre:"#f87171",pendiente:"#7b8294"};
const estadoIcon={conciliado:"\u2713",menor:"\u25B2",descuadre:"\u2717",pendiente:"\u2014"};
const estadoLabel={conciliado:"Conciliado",menor:"Dif. menor",descuadre:"Descuadre",pendiente:"Sin conciliar"};

const card={background:"#101118",border:"1px solid #1e2030",borderRadius:7};
const S={th:{padding:"5px 8px",textAlign:"left",fontSize:9,fontWeight:600,color:"#7b8294",borderBottom:"1px solid #1e2030"},td:{padding:"4px 8px",fontSize:9,color:"#c9cdd4",borderBottom:"1px solid #1e203066"}};

return(<div style={{marginTop:14}}>
<div onClick={()=>setOpen(!open)} style={{...card,padding:"10px 14px",cursor:"pointer",display:"flex",alignItems:"center",gap:8,borderLeftWidth:3,borderLeftStyle:"solid",borderLeftColor:cuentaData.some(c=>c.estado==="descuadre")?"#f87171":cuentaData.some(c=>c.estado==="menor")?"#fbbf24":cuentaData.every(c=>c.estado==="conciliado")?"#4ade80":"#7b8294"}}>
<span style={{fontSize:11,fontWeight:700,color:"#7b8294"}}>BK</span>
<span style={{fontSize:11,fontWeight:700,color:"#e8eaf0",flex:1}}>Conciliación Bancaria</span>
{cuentaData.map(c=>(<span key={c.id} style={{fontSize:9,padding:"2px 8px",borderRadius:10,background:estadoColor[c.estado]+"18",color:estadoColor[c.estado],fontWeight:600}}>{estadoIcon[c.estado]} {c.banco}</span>))}
<select value={mes} onChange={e=>{e.stopPropagation();setMes(Number(e.target.value));}} onClick={e=>e.stopPropagation()} style={{background:"#0c0d13",border:"1px solid #1e2030",borderRadius:5,color:"#c9cdd4",fontSize:9,padding:"3px 6px"}}>{MESES.map((m,i)=><option key={i} value={i+1}>{m}</option>)}</select>
<select value={anio} onChange={e=>{e.stopPropagation();setAnio(Number(e.target.value));}} onClick={e=>e.stopPropagation()} style={{background:"#0c0d13",border:"1px solid #1e2030",borderRadius:5,color:"#c9cdd4",fontSize:9,padding:"3px 6px"}}>{[now.getFullYear()-1,now.getFullYear(),now.getFullYear()+1].map(y=><option key={y} value={y}>{y}</option>)}</select>
<span style={{color:"#7b8294",fontSize:11,transform:open?"rotate(180deg)":"rotate(0deg)",transition:"transform .2s"}}>{"\u25BC"}</span>
</div>

{open&&<div style={{marginTop:8,display:"grid",gap:10}}>
{cuentaData.map((cta,ci)=>{
const diag=getDiagnostico(cta.diff,cta.tipo);
const hist=historial.find(h=>h.id===cta.id)?.rows||[];
const isExpDiag=expandedDiag===cta.id;
const borderColor=estadoColor[cta.estado];
return(<div key={cta.id} style={{...card,borderLeft:"3px solid "+borderColor,padding:0}}>
{/* Header */}
<div style={{padding:"10px 14px",display:"flex",alignItems:"center",gap:8,borderBottom:"1px solid #1e2030"}}>
<span style={{fontSize:11,fontWeight:700,color:"#e8eaf0"}}>{cta.banco} {cta.titular}</span>
<span style={{fontSize:9,padding:"2px 8px",borderRadius:10,background:cta.isDet?"#7c3aed22":"#22c55e22",color:cta.isDet?"#c4b5fd":"#4ade80",fontWeight:600}}>{cta.tipo}</span>
<span style={{marginLeft:"auto",fontSize:9,fontWeight:700,color:borderColor}}>{estadoIcon[cta.estado]} {estadoLabel[cta.estado]}</span>
</div>

{/* Body */}
<div style={{padding:"12px 14px"}}>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,marginBottom:10}}>

{/* Saldo Inicial */}
<div>
<div style={{fontSize:9,color:"#7b8294",marginBottom:4}}>Saldo Inicial {anio}</div>
<input type="number" step="0.01" value={cta.saldoInicial} onChange={e=>{const v=e.target.value===""?"":Number(e.target.value);saveBanco(cta.id,anio,'saldoInicial',v===""?0:v);}} placeholder="0.00" style={{width:"100%",background:"#0c0d13",border:"1px solid #1e2030",borderRadius:5,color:"#fbbf24",fontSize:12,fontWeight:700,padding:"6px 10px",outline:"none",boxSizing:"border-box",opacity:savingCell===`${cta.id}|${anio}|saldoInicial`?0.5:1}}/>
</div>

{/* Saldo Banco */}
<div>
<div style={{fontSize:9,color:"#7b8294",marginBottom:4}}>Saldo según banco ({MESES[mes-1]})</div>
<input type="number" step="0.01" value={cta.saldoBanco!=null?cta.saldoBanco:""} onChange={e=>{const v=e.target.value===""?null:Number(e.target.value);saveBanco(cta.id,anio,mes,v!=null?v:0);}} placeholder="Ingresa saldo del extracto" style={{width:"100%",background:"#0c0d13",border:"1px solid "+borderColor+"55",borderRadius:5,color:"#e8eaf0",fontSize:12,fontWeight:700,padding:"6px 10px",outline:"none",boxSizing:"border-box",opacity:savingCell===`${cta.id}|${anio}|${mes}`?0.5:1}}/>
</div>

{/* Saldo Sistema */}
<div>
<div style={{fontSize:9,color:"#7b8294",marginBottom:4}}>Saldo según sistema ({MESES[mes-1]})</div>
<div style={{fontSize:12,fontWeight:700,color:"#c4b5fd",padding:"6px 0"}}>{fm(cta.saldoSistema)}</div>
</div>
</div>

{/* Diferencia + Estado */}
{cta.diff!=null&&<div style={{display:"flex",alignItems:"center",gap:14,padding:"8px 12px",borderRadius:6,background:cta.estado==="conciliado"?"#0b301822":cta.estado==="menor"?"#2d220822":"#2d080822",marginBottom:diag.length?8:0}}>
<div><span style={{fontSize:9,color:"#7b8294"}}>Diferencia: </span><span style={{fontSize:13,fontWeight:800,color:borderColor}}>{cta.diff>0?"+":""}{fm(cta.diff)}</span></div>
<div style={{fontSize:10,color:borderColor,flex:1}}>{cta.estado==="conciliado"?"Los saldos coinciden.":cta.diff>0?"El banco tiene MÁS dinero que tu sistema.":"El banco tiene MENOS dinero que tu sistema."}</div>
{diag.length>0&&<span onClick={()=>setExpandedDiag(isExpDiag?null:cta.id)} style={{fontSize:9,color:"#60a5fa",cursor:"pointer",whiteSpace:"nowrap"}}>{isExpDiag?"Ocultar":"Ver"} diagnóstico</span>}
</div>}

{/* Diagnóstico */}
{isExpDiag&&diag.length>0&&<div style={{background:"#0c0d1388",border:"1px solid #1e2030",borderRadius:6,padding:12,marginBottom:8}}>
<div style={{fontSize:10,fontWeight:700,color:"#e8eaf0",marginBottom:8}}>Diagn\u00f3stico {"\u2014"} Diferencia: {cta.diff>0?"+":""}{fm(cta.diff)}</div>
<div style={{fontSize:10,color:cta.diff>0?"#4ade80":"#f87171",marginBottom:10}}>{cta.diff>0?"Hay ingresos en el banco que no registraste en el sistema.":"Hay salidas del banco que no registraste en el sistema."}</div>
{diag.map((d,i)=>(<div key={i} style={{marginBottom:10,paddingLeft:8,borderLeft:"2px solid "+borderColor+"44"}}>
<div style={{fontSize:10,fontWeight:600,color:"#e8eaf0",marginBottom:2}}>{d.causa}</div>
<div style={{fontSize:9,color:"#9ca3af",lineHeight:1.5}}>{d.accion}</div>
</div>))}
</div>}

{/* Historial mini */}
<div style={{overflowX:"auto"}}>
<table style={{width:"100%",borderCollapse:"collapse"}}>
<thead><tr>
{hist.map((h,i)=>(<th key={i} style={{...S.th,textAlign:"center",fontWeight:i===mes-1?700:400,color:i===mes-1?"#e8eaf0":"#7b8294",background:i===mes-1?"#1e203044":"transparent"}}>{h.mes}</th>))}
</tr></thead>
<tbody>
<tr>{hist.map((h,i)=>(<td key={i} style={{...S.td,textAlign:"center",background:i===mes-1?"#1e203044":"transparent"}}>
<span style={{fontSize:10,fontWeight:600,color:estadoColor[h.estado]}}>{estadoIcon[h.estado]}</span>
{h.d!=null&&<div style={{fontSize:8,color:estadoColor[h.estado]}}>{h.d>0?"+":""}{h.d.toLocaleString("es-PE")}</div>}
</td>))}</tr>
</tbody>
</table>
</div>
</div>
</div>);})}
</div>}
</div>);
}
