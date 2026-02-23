import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import Archivos from './Archivos';
import QuickUpload from './QuickUpload';
import FlujoCaja from './FlujoCaja';
import { getConciliacionStatus } from './Conciliacion';
import Backups from './Backups';
import TicketsView from './TicketsView';
import { addProyecto, updateProyecto, syncArmadas, addCliente, addArmadas, updateCxCCell, addCxP, updateCxPCell, deleteSheetRow, ensureCxcDetracCols, ensureCxpDetCols, addAdicDeduct, updateAdicAndRecalc, deleteAdicDeduct, fetchBancosData, saveBancoCell } from '../services/sheets';
import { isDriveReady, requestDriveAccess, listProjectFiles, getProjectFileCounts } from '../services/drive';
import { checkDailyBackup } from '../services/backup';

const EM=[{id:"mt",n:"Mascon Tech",c:"#8b5cf6",cl:"#a78bfa",i:"MT"},{id:"mi",n:"Mascon Ingenier\u00eda",c:"#22c55e",cl:"#4ade80",i:"MI"},{id:"ab",n:"Aubuild",c:"#3b82f6",cl:"#60a5fa",i:"AB"}];

const fm=n=>n==null?"\u2014":"S/"+n.toLocaleString("es-PE",{minimumFractionDigits:0});
const fp=n=>(n*100).toFixed(1)+"%";
const fd=d=>{if(!d)return"\u2014";const s=d.split("-");return s[2]+"/"+s[1];};
const dd=(a,b)=>(!a||!b)?null:Math.round((new Date(b)-new Date(a))/864e5);

const sC={Pagado:"#4ade80",Pendiente:"#fbbf24",Programado:"#60a5fa",Vencido:"#f87171",Anulado:"#9ca3af",Parcial:"#fb923c",Aprobado:"#4ade80",Rechazado:"#f87171",Procede:"#4ade80","Ejecución":"#60a5fa",Finalizado:"#86efac","Por asignar":"#c4b5fd","Por confirmar":"#c084fc","No procede":"#f87171","Planificación":"#93bbfd","Revisión":"#fbbf24","Paralizado":"#fb923c","No concluido":"#fbbf24",Concluido:"#4ade80",Liquidado:"#86efac"};
const sB={Pagado:"#0b3018",Pendiente:"#2d2208",Programado:"#0e1828",Vencido:"#2d0808",Anulado:"#1a1a1a",Parcial:"#2d1a08",Aprobado:"#0b3018",Rechazado:"#2d0808",Procede:"#0b3018","Ejecución":"#0e1828",Finalizado:"#1a2d1a","Por asignar":"#1e1828","Por confirmar":"#1e1828","No procede":"#2d0808","Planificación":"#0e1828","Revisión":"#2d2208","Paralizado":"#2d1a08","No concluido":"#2d2208",Concluido:"#0b3018",Liquidado:"#1a2d1a"};
const B=({s})=>s?<span style={{padding:"2px 7px",borderRadius:10,fontSize:10,fontWeight:600,background:sB[s]||"#1e2030",color:sC[s]||"#9ca3af"}}>{s}</span>:null;
const OB=({f,c})=>(<div style={{position:"relative",height:7,background:"#1e2030",borderRadius:4,overflow:"hidden"}}><div style={{position:"absolute",top:0,left:0,height:"100%",width:Math.min(f*100,100)+"%",background:"#7c3aed55",borderRadius:4}}/><div style={{position:"absolute",top:0,left:0,height:"100%",width:Math.min(c*100,100)+"%",background:"#22c55e",borderRadius:4}}/></div>);
const CTip=({active,payload,label})=>{if(!active||!payload?.length)return null;return(<div style={{background:"#101118",border:"1px solid #1e2030",borderRadius:6,padding:"8px 12px",fontSize:10,boxShadow:"0 4px 12px rgba(0,0,0,.5)"}}>{label&&<div style={{color:"#e8eaf0",fontWeight:600,marginBottom:4}}>{label}</div>}{payload.map((p,i)=>(<div key={i} style={{color:p.color||p.fill,marginBottom:2}}>{p.name}: <strong>{fm(p.value)}</strong></div>))}</div>);};

export default function ControlPro({ data }){
const T=new Date().toISOString().slice(0,10);
const PR=data.proyectos;
const PG=data.cobros;
const CP=data.pagos;
const AD=data.adicDeduct||[];
const pm=data.parametros||{};
const cxcCols=data.cxcCols||{};
const cxpCols=data.cxpCols||{};
const adicCols=data.adicCols||null;
const TIPOS_SERV=pm.tiposServicio||['IN-1 Optimización Estructural','IN-2 Detallado Estructural','IN-3 Ingeniería Estructural','IN-4 Ingeniería General','IN-5 Construcción','IN-6 Desarrollo Software'];
const E_COMERCIAL=pm.estadosComercial||['Por confirmar','No procede','Procede'];
const E_OPERATIVO=pm.estadosOperativo||['Por asignar','Planificación','Ejecución','Revisión','Paralizado','Finalizado'];
const E_ADMIN=pm.estadosAdmin||['No concluido','Concluido','Liquidado'];
const DET_PCTS=(pm.pctDetraccion||[12,4]).filter(p=>p>0);
const CENTROS_COSTO=pm.centrosCosto||[];
const allowedEm=data.allowedEmpresas||['mt','mi','ab'];
const emFilt=EM.filter(e=>allowedEm.includes(e.id));

const[v,sv]=useState("da");
const[sel,ss]=useState(null);
const[ei,se0]=useState(()=>emFilt[0]?.id||'mi');
const se=(id)=>{se0(id);if(data.onEmpresaChange)data.onEmpresaChange(id);};
const[dp,sd]=useState(false);
const[showForm,setShowForm]=useState(false);
const[editingCode,setEditingCode]=useState(null);
const[saving,setSaving]=useState(false);
const[savingCli,setSavingCli]=useState(false);
const[formErr,setFormErr]=useState(null);
const[localClientes,setLocalClientes]=useState([]);
const[quickUpload,setQuickUpload]=useState(null);
const[docCounts,setDocCounts]=useState({});
const[docLoading,setDocLoading]=useState(false);
const[justCreated,setJustCreated]=useState(null);
const[archivoProyecto,setArchivoProyecto]=useState(null);
const[flujoMode,setFlujoMode]=useState("libre");
const[editCxC,setEditCxC]=useState(null);
const[cxcEdits,setCxcEdits]=useState({});
const[showAddAD,setShowAddAD]=useState(false);
const[adForm,setAdForm]=useState({tipo:'Adicional',descripcion:'',monto:'',fecha:'',estado:'Pendiente',documento:'',observacion:''});
const[editAD,setEditAD]=useState(null);
const[adEdits,setAdEdits]=useState({});
const[savingAD,setSavingAD]=useState(false);
const[bancosData,setBancosData]=useState([]);
useEffect(()=>{fetchBancosData(ei).then(d=>setBancosData(d)).catch(()=>{});},[ei]);
useEffect(()=>{if(data.onEmpresaChange)data.onEmpresaChange(ei);},[]);
useEffect(()=>{if(isDriveReady(ei))checkDailyBackup(ei).catch(()=>{});},[]);
const handleSaveBanco=async(ctaId,yr,campo,valor)=>{await saveBancoCell(ctaId,yr,campo,valor,ei);const d=await fetchBancosData(ei);setBancosData(d);};
const[cxcFilt,setCxcFilt]=useState({est:'',proy:'',cli:''});
const[cxpFilt,setCxpFilt]=useState({est:'',proy:'',pv:''});
const[expandedGrp,setExpandedGrp]=useState({});
const[selGrp,setSelGrp]=useState(null);
const CATS_S=[{id:'Contratos',s:'Contratos',i:'CT'},{id:'Ordenes_Servicio',s:'OdS',i:'OS'},{id:'Adendas',s:'Adendas',i:'AD'},{id:'Facturas_Emitidas',s:'Fact.Em',i:'FE'},{id:'Comprobantes_Cobro',s:'Comp.Cob',i:'CC'},{id:'Facturas_Recibidas',s:'Fact.Rec',i:'FR'},{id:'Comprobantes_Pago',s:'Comp.Pag',i:'CP'},{id:'Otros',s:'Otros',i:'OT'}];
const emptyForm={item:'',anio:String(new Date().getFullYear()),rev:'01',codigo:'',clienteSel:'',rucSel:'',newCliente:false,newCliNombre:'',newRuc:'',newRazon:'',descripcion:'',tipoServ:'',presupuesto:'',conIgv:false,detraccionPct:'',diasPago:'',eComercial:'',eOperativo:'',eAdmin:'',armadas:[],adicTotal:0,dedTotal:0};
const nextItem=useMemo(()=>{let max=0;PR.forEach(r=>{const n=parseInt(r[13])||0;if(n>max)max=n;});return String(max+1).padStart(4,'0');},[PR]);
const[fm2,setFm2]=useState(emptyForm);
const uf=(k,vl)=>setFm2(p=>({...p,[k]:vl}));
const allClientes=useMemo(()=>{const seen=new Set();const list=[];const add=c=>{const cl=(c.cliente||'').trim();if(!cl)return;const key=cl+'||'+(c.ruc||'').trim();if(!seen.has(key)){seen.add(key);list.push({...c,cliente:cl});}};(data.clientes||[]).forEach(add);localClientes.forEach(add);return list;},[data.clientes,localClientes]);
const clienteNames=useMemo(()=>[...new Set(allClientes.map(c=>c.cliente))].sort(),[allClientes]);
const selClienteRucs=useMemo(()=>fm2.clienteSel?allClientes.filter(c=>c.cliente===fm2.clienteSel&&c.ruc):[], [allClientes,fm2.clienteSel]);
const[cliOpen,setCliOpen]=useState(false);
const[cliFilter,setCliFilter]=useState('');
const filteredCli=useMemo(()=>{const f=cliFilter.toLowerCase();return f?clienteNames.filter(n=>n.toLowerCase().includes(f)):clienteNames;},[clienteNames,cliFilter]);
const pickCliente=(n)=>{uf("clienteSel",n);const rucs=allClientes.filter(c=>c.cliente===n&&c.ruc);uf("rucSel",rucs.length===1?rucs[0].ruc:'');setCliOpen(false);setCliFilter('');};

const doSaveCliente=useCallback(async()=>{
setSavingCli(true);setFormErr(null);
const run=async()=>{
await addCliente({cliente:fm2.newCliNombre,ruc:fm2.newRuc,razon:fm2.newRazon},ei);
setLocalClientes(prev=>[...prev,{cliente:fm2.newCliNombre,ruc:fm2.newRuc,razon:fm2.newRazon}]);
setFm2(p=>({...p,clienteSel:p.newCliNombre,rucSel:p.newRuc,newCliente:false,newCliNombre:'',newRuc:'',newRazon:''}));
if(data.onRefresh)data.onRefresh();
};
try{await run();}catch(e){
if(e.message.includes('expirada')){requestDriveAccess(ei,async()=>{try{await run();}catch(e2){setFormErr(e2.message);}setSavingCli(false);},(err)=>{setFormErr('Error al reconectar: '+err);setSavingCli(false);});return;}
setFormErr(e.message);}
setSavingCli(false);
},[fm2.newCliNombre,fm2.newRuc,fm2.newRazon,ei,data]);

const handleSaveCliente=useCallback(()=>{
if(!fm2.newCliNombre){setFormErr('Ingresa el nombre del cliente');return;}
if(!isDriveReady(ei)){
setSavingCli(true);setFormErr(null);
requestDriveAccess(ei,()=>doSaveCliente(),(err)=>{setFormErr('Error al conectar: '+err);setSavingCli(false);});
return;}
doSaveCliente();
},[fm2.newCliNombre,ei,doSaveCliente]);

const doSaveProyecto=useCallback(async()=>{
const cli=fm2.newCliente?fm2.newCliNombre:fm2.clienteSel;
setSaving(true);setFormErr(null);
const run=async()=>{
const pctDet=fm2.conIgv?Number(fm2.detraccionPct)||0:0;
const codigoGen=`${(fm2.item||'').padStart(4,'0')}_${fm2.anio}_${fm2.codigo}.r${fm2.rev}`;
await addProyecto({item:fm2.item,anio:fm2.anio,rev:fm2.rev,identificador:fm2.codigo,empresaId:ei,clienteAbrev:cli,descripcion:fm2.descripcion,tipoServ:fm2.tipoServ,presupuesto:Number(fm2.presupuesto),pctDetraccion:pctDet,eComercial:fm2.eComercial,eOperativo:fm2.eOperativo,eAdmin:fm2.eAdmin,diasPago:fm2.diasPago},ei);
if(fm2.armadas.length>0){const vig=(Number(fm2.presupuesto)||0)+(fm2.adicTotal||0)-(fm2.dedTotal||0);
const armadasConMonto=fm2.armadas.map(a=>({...a,monto:Math.round(vig*Number(a.pct||0)/100*100)/100}));
await addArmadas(armadasConMonto,{codigoProyecto:codigoGen,empresaId:ei,clienteAbrev:cli,conIgv:fm2.conIgv,pctDetraccion:pctDet},ei);}
setJustCreated(codigoGen);setQuickUpload({proyecto:codigoGen,categoria:'Contratos'});setFm2(emptyForm);setShowForm(false);
if(data.onRefresh)data.onRefresh();
};
try{await run();}catch(e){
if(e.message.includes('expirada')){requestDriveAccess(ei,async()=>{try{await run();}catch(e2){setFormErr(e2.message);}setSaving(false);},(err)=>{setFormErr('Error al reconectar: '+err);setSaving(false);});return;}
setFormErr(e.message);}
setSaving(false);
},[fm2,ei,data]);

const doUpdateProyecto=useCallback(async()=>{
const cli=fm2.newCliente?fm2.newCliNombre:fm2.clienteSel;
setSaving(true);setFormErr(null);
const run=async()=>{
const pctDet=fm2.conIgv?Number(fm2.detraccionPct)||0:0;
const newCodigo=`${(fm2.item||'').padStart(4,'0')}_${fm2.anio}_${fm2.codigo}.r${fm2.rev}`;
await updateProyecto(editingCode,{item:fm2.item,anio:fm2.anio,rev:fm2.rev,identificador:fm2.codigo,clienteAbrev:cli,descripcion:fm2.descripcion,tipoServ:fm2.tipoServ,presupuesto:Number(fm2.presupuesto),detraccionPct:pctDet>0?pctDet+'%':'',eComercial:fm2.eComercial,eOperativo:fm2.eOperativo,eAdmin:fm2.eAdmin,diasPago:fm2.diasPago},ei);
if(fm2.armadas.length>0){const vig=(Number(fm2.presupuesto)||0)+(fm2.adicTotal||0)-(fm2.dedTotal||0);const armadasConMonto=fm2.armadas.map(a=>({...a,monto:Math.round(vig*Number(a.pct||0)/100*100)/100}));await syncArmadas(newCodigo,armadasConMonto,{empresaId:ei,clienteAbrev:cli,conIgv:fm2.conIgv,pctDetraccion:pctDet},ei);}
setFm2(emptyForm);setShowForm(false);setEditingCode(null);ss(null);
if(data.onRefresh)data.onRefresh();
};
try{await run();}catch(e){
if(e.message.includes('expirada')){requestDriveAccess(ei,async()=>{try{await run();}catch(e2){setFormErr(e2.message);}setSaving(false);},(err)=>{setFormErr('Error al reconectar: '+err);setSaving(false);});return;}
setFormErr(e.message);}
setSaving(false);
},[fm2,ei,editingCode,data]);

const startEdit=(p)=>{
const detPct=p.dp>0?p.dp:0;
const origPres=p.p||0;
const origVig=origPres+(p.a||0)-(p.x||0);
const hasIgv=detPct>0;
const baseDiv=origVig>0?origVig:origPres;
const armadas=p.px.map(c=>({concepto:c.t,pct:baseDiv>0?String(parseFloat(((c.b/(hasIgv?baseDiv*1.18:baseDiv))*100).toFixed(2))):'',fecha:c.fp||'',fechaRealNeto:c.fr||'',fechaProgDetrac:c.fpd||'',fechaRealDetrac:c.frd||'',estado:c.s||'Programado',estadoDetrac:c.sd||(c.dt>0?'Programado':'')}));
const clTrim=(p.cl||'').trim();
const rucMatch=allClientes.find(c=>c.cliente===clTrim&&c.ruc);
// Recuperar año/rev del código si no hay columnas dedicadas
let itemVal=p.item||'',anioVal=p.anio||'',revVal=p.rev||'';
if((!anioVal||!revVal)&&p.c){const m=p.c.match(/^(.+?)_(\d{4})_(.+)\.r(.+)$/);if(m){if(!itemVal)itemVal=m[1];if(!anioVal)anioVal=m[2];if(!revVal)revVal=m[4];}}
if(!anioVal)anioVal=String(new Date().getFullYear());
if(!revVal)revVal='01';
// Matchear tipo servicio: exacto o por prefijo
const tsRaw=p.ts||'';
const tsMatch=TIPOS_SERV.find(t=>t===tsRaw)||TIPOS_SERV.find(t=>tsRaw&&t.startsWith(tsRaw+' '))||TIPOS_SERV.find(t=>tsRaw&&t.startsWith(tsRaw))||tsRaw;
setFm2({...emptyForm,item:itemVal,anio:anioVal,rev:revVal,codigo:p.iden||'',clienteSel:clTrim,rucSel:rucMatch?.ruc||'',descripcion:p.d,tipoServ:tsMatch,presupuesto:String(p.p||''),conIgv:detPct>0,detraccionPct:detPct>0?String(detPct):'',diasPago:p.diasPago||'',eComercial:p.eC||'',eOperativo:p.eO||'',eAdmin:p.eA||'',armadas,adicTotal:p.a||0,dedTotal:p.x||0});
setEditingCode(p.c);setShowForm(true);setFormErr(null);
};

const handleSaveProyecto=useCallback(()=>{
const cli=fm2.newCliente?fm2.newCliNombre:fm2.clienteSel;
if(!fm2.codigo||!cli||!fm2.presupuesto){setFormErr('Completa identificador, cliente y presupuesto');return;}
const doSave=editingCode?doUpdateProyecto:doSaveProyecto;
if(!isDriveReady(ei)){
setSaving(true);setFormErr(null);
requestDriveAccess(ei,()=>doSave(),(err)=>{setFormErr('Error al conectar: '+err);setSaving(false);});
return;}
doSave();
},[fm2,ei,editingCode,doSaveProyecto,doUpdateProyecto]);
const eo=EM.find(x=>x.id===ei);
const pr=useMemo(()=>PR.filter(r=>r[1]===ei).map(r=>({c:r[0],cl:r[2],d:r[3],eC:r[4],eO:r[5],p:r[6],a:r[7],x:r[8],iden:r[9],ts:r[10],dp:r[11],eA:r[12],item:r[13],anio:r[14],rev:r[15],diasPago:r[16]})),[ei,PR]);
const pg=useMemo(()=>PG.filter(r=>r[0]===ei).map(r=>({cl:r[1],pr:r[2],t:r[3],b:r[4],dt:r[5],n:r[6],fp:r[7],fr:r[8],s:r[9],fpd:r[10],frd:r[11],sd:r[12]||(r[5]>0?'Programado':''),ri:r[13]})),[ei,PG]);
const cx=useMemo(()=>CP.filter(r=>r[0]===ei).map(r=>{const af=r[15];const isAf=af==='Si'||af==='Sí';const mrd=r[11]||(isAf&&r[4]>0&&r[5]>0&&r[4]>r[5]?Math.round((r[4]-r[5])*100)/100:0);return{pv:r[1],d:r[2],cc:r[3],b:r[4],n:r[5],fv:r[6],s:r[7],di:r[8],pr:r[9],ri:r[10],mrd,comp:r[12],doc:r[13],dEst:r[14]||(mrd>0?'Programado':''),af,frp:r[16],fvrd:r[17],frrd:r[18],fuente:r[19]||''};}),[ei,CP]);

const ps=useMemo(()=>pr.map(p=>{const px=pg.filter(g=>g.pr===p.c);const ad=AD.filter(a=>a[0]===p.c).map(a=>({proy:a[0],tipo:a[1],desc:a[2],monto:a[3],fecha:a[4],estado:a[5],doc:a[6],obs:a[7],ri:a[8]}));const mv=p.p+p.a-p.x;const mvF=p.dp>0?Math.round(mv*1.18*100)/100:mv;const tF=px.reduce((s,g)=>s+g.b,0);const cN=px.filter(g=>g.s==="Pagado").reduce((s,g)=>s+g.n,0);const cD=px.filter(g=>g.sd==="Pagado").reduce((s,g)=>s+g.dt,0);return{...p,mv,mvF,tF,cN,cD,pC:tF-cN-cD,pF:mvF>0?tF/mvF:0,pCo:mvF>0?(cN+cD)/mvF:0,px,ad};}),[pr,pg,AD]);

useEffect(()=>{if(!sel||!isDriveReady(ei))return;setDocLoading(true);listProjectFiles(eo.n,sel,ei).then(files=>{const counts={};for(const[cat,arr]of Object.entries(files))counts[cat]=arr.length;setDocCounts(prev=>({...prev,[sel]:counts}));}).catch(()=>{}).finally(()=>setDocLoading(false));},[sel,ei]);
// Guards para evitar que auto-effects corran múltiples veces
const colsCxcDone=useRef({});const colsCxpDone=useRef({});const backfillDone=useRef({});
// Auto-crear columnas detracción CxC si faltan
useEffect(()=>{if(!isDriveReady(ei)||!cxcCols||colsCxcDone.current[ei])return;if(cxcCols.estadoDet>=0&&cxcCols.fechaProgDet>=0&&cxcCols.fechaRealDet>=0)return;colsCxcDone.current[ei]=true;ensureCxcDetracCols(ei).then(r=>{if(r&&data.onRefresh)data.onRefresh();}).catch(()=>{colsCxcDone.current[ei]=false;});},[ei,cxcCols]);
// Auto-crear columnas CxP faltantes (monto ret/det, fechas, estado)
useEffect(()=>{if(!isDriveReady(ei)||!cxpCols||colsCxpDone.current[ei])return;if(cxpCols.montoRetDet>=0&&cxpCols.detEstado>=0&&cxpCols.fechaRealPago>=0&&cxpCols.fechaProgRetDet>=0&&cxpCols.fechaRealRetDet>=0&&cxpCols.proyecto>=0&&cxpCols.fuente>=0)return;colsCxpDone.current[ei]=true;ensureCxpDetCols(ei).then(r=>{if(r&&data.onRefresh)data.onRefresh();}).catch(()=>{colsCxpDone.current[ei]=false;});},[ei,cxpCols]);
// Auto-backfill MONTO RET/DET solo para entradas afectas (Si/Sí) donde bruto>neto pero celda vacía
useEffect(()=>{if(!isDriveReady(ei)||!cxpCols||cxpCols.montoRetDet<0||backfillDone.current[ei])return;const toFix=CP.filter(r=>{if(r[0]!==ei)return false;const af=r[15];if(af!=='Si'&&af!=='Sí')return false;const b=r[4],n=r[5],mrd=r[11];return b>0&&n>0&&b>n&&!mrd;});
// Auto-cleanup: boletas/no-afectas que tienen mrd incorrecto → limpiar mrd y corregir neto=bruto
const toClean=CP.filter(r=>{if(r[0]!==ei)return false;const af=r[15];if(af==='Si'||af==='Sí')return false;return r[11]>0||(r[4]>0&&r[5]>0&&r[5]!==r[4]);});
if(!toFix.length&&!toClean.length)return;backfillDone.current[ei]=true;Promise.all([...toFix.map(r=>{const diff=Math.round((r[4]-r[5])*100)/100;return updateCxPCell(r[10],cxpCols.montoRetDet,diff,ei).catch(()=>{});}),...toClean.flatMap(r=>{const ops=[];if(r[11]>0)ops.push(updateCxPCell(r[10],cxpCols.montoRetDet,'',ei).catch(()=>{}));if(cxpCols.montoNeto>=0&&r[4]>0&&r[5]>0&&r[5]!==r[4])ops.push(updateCxPCell(r[10],cxpCols.montoNeto,r[4],ei).catch(()=>{}));return ops;})]).then(()=>{if(data.onRefresh)data.onRefresh();});},[ei,CP,cxpCols]);

const fl=useMemo(()=>{const f=s=>pg.filter(p=>p.s===s);
const cxCL=cx.filter(c=>c.fuente!=='BN');const cxBN=cx.filter(c=>c.fuente==='BN');
const cxRetBN=cx.filter(c=>c.fuente!=='Libre');const cxRetCL=cx.filter(c=>c.fuente==='Libre');
return{
cN:f("Pagado").reduce((s,p)=>s+p.n,0),peN:f("Pendiente").reduce((s,p)=>s+p.n,0),prN:f("Programado").reduce((s,p)=>s+p.n,0),
cD:pg.filter(p=>p.sd==="Pagado").reduce((s,p)=>s+p.dt,0),peD:pg.filter(p=>p.sd==="Pendiente").reduce((s,p)=>s+p.dt,0),prD:pg.filter(p=>p.sd==="Programado").reduce((s,p)=>s+p.dt,0),
// CxP ya pagados Cuenta Libre (neto CL + retenciones CL)
xPa:cxCL.filter(c=>c.s==="Pagado").reduce((s,c)=>s+c.n,0)+cxRetCL.filter(c=>c.mrd>0&&c.dEst==="Pagado").reduce((s,c)=>s+c.mrd,0),
// CxP pendientes/vencidos Cuenta Libre
xPe:cxCL.filter(c=>c.s==="Pendiente"||c.s==="Vencido").reduce((s,c)=>s+c.n,0)+cxRetCL.filter(c=>c.mrd>0&&(c.dEst==="Pendiente"||c.dEst==="Vencido")).reduce((s,c)=>s+c.mrd,0),
xPr:cxCL.filter(c=>c.s==="Programado").reduce((s,c)=>s+c.n,0)+cxRetCL.filter(c=>c.mrd>0&&c.dEst==="Programado").reduce((s,c)=>s+c.mrd,0),
// CxP ya pagados BN (retenciones BN + tributos BN)
xPaD:cxRetBN.filter(c=>c.mrd>0&&c.dEst==="Pagado").reduce((s,c)=>s+c.mrd,0)+cxBN.filter(c=>c.s==="Pagado").reduce((s,c)=>s+c.n,0),
// CxP pendientes/vencidos BN
xPeD:cxRetBN.filter(c=>c.mrd>0&&(c.dEst==="Pendiente"||c.dEst==="Vencido")).reduce((s,c)=>s+c.mrd,0)+cxBN.filter(c=>c.s==="Pendiente"||c.s==="Vencido").reduce((s,c)=>s+c.n,0),
xPrD:cxRetBN.filter(c=>c.mrd>0&&c.dEst==="Programado").reduce((s,c)=>s+c.mrd,0)+cxBN.filter(c=>c.s==="Programado").reduce((s,c)=>s+c.n,0),
};},[pg,cx]);

// ── Chart data ──
const dEst=useMemo(()=>{const ks=["Pagado","Pendiente","Programado","Vencido"];const gc=(arr,sf)=>ks.map(s=>{const it=arr.filter(sf(s));return{name:s,value:it.reduce((a,x)=>a+(x.n||0),0),count:it.length};}).filter(d=>d.value>0||d.count>0);return{cxc:gc(pg,s=>p=>p.s===s),cxp:gc(cx,s=>c=>c.s===s)};},[pg,cx]);


const alCxC=useMemo(()=>{const l=[];pg.forEach(p=>{if(p.s==="Pendiente"&&p.fp<T)l.push({sev:1,prov:p.cl,desc:p.t,dias:dd(p.fp,T),monto:p.n,fecha:p.fp,pr:p.pr,cli:p.cl});else if(p.s==="Pendiente"&&dd(T,p.fp)<=7)l.push({sev:0,prov:p.cl,desc:p.t,dias:dd(T,p.fp),monto:p.n,fecha:p.fp,pr:p.pr,cli:p.cl});});return l.sort((a,b)=>b.sev-a.sev);},[pg,T]);
const alCxP=useMemo(()=>{const l=[];cx.forEach(c=>{if(c.s==="Vencido")l.push({sev:1,prov:c.pv,desc:c.d,dias:c.di,monto:c.n,fecha:c.fv,pr:c.pr,pvF:c.pv});else if(c.s==="Pendiente")l.push({sev:0,prov:c.pv,desc:c.d,dias:c.di,monto:c.n,fecha:c.fv,pr:c.pr,pvF:c.pv});});return l.sort((a,b)=>b.sev-a.sev);},[cx,T]);
const hA=alCxC.filter(a=>a.sev).length+alCxP.filter(a=>a.sev).length;
const concSt=useMemo(()=>getConciliacionStatus(PG,CP,bancosData),[PG,CP,bancosData]);
const datosFaltantes=useMemo(()=>ps.map(p=>{const issues=[];if(!p.cl)issues.push({t:'d',l:'Sin cliente'});if(!p.d)issues.push({t:'d',l:'Sin descripci\u00f3n'});if(!p.ts)issues.push({t:'d',l:'Sin tipo servicio'});if(!p.p)issues.push({t:'d',l:'Sin presupuesto'});if(!p.eC)issues.push({t:'d',l:'Sin estado comercial'});if(!p.eO)issues.push({t:'d',l:'Sin estado operativo'});if(!p.dp)issues.push({t:'d',l:'Sin % detracci\u00f3n'});const hasCxC=p.px.length>0;const hasPagado=p.px.some(x=>x.s==="Pagado");const enEjec=["Ejecuci\u00f3n","Revisi\u00f3n","Finalizado"].includes(p.eO);const etapa=hasPagado?"Cobros":hasCxC?"Facturaci\u00f3n":enEjec?"Ejecuci\u00f3n":"Registro";const dc=docCounts[p.c]||null;if(dc!==null){if(!dc.Contratos)issues.push({t:'f',l:'Sin contrato/cotizaci\u00f3n'});if(hasCxC&&!dc.Facturas_Emitidas)issues.push({t:'f',l:'Sin facturas emitidas'});if(hasPagado&&!dc.Comprobantes_Cobro)issues.push({t:'f',l:'Sin comprobantes cobro'});if(enEjec&&!dc.Ordenes_Servicio)issues.push({t:'f',l:'Sin orden de servicio'});}return issues.length?{code:p.c,cliente:p.cl,etapa,issues}:null;}).filter(Boolean),[ps,docCounts]);
useEffect(()=>{if(v!=="al"||!isDriveReady(ei))return;let cancelled=false;(async()=>{for(const p of ps){if(cancelled||docCounts[p.c])continue;try{const counts=await getProjectFileCounts(eo.n,p.c,ei);if(!cancelled)setDocCounts(prev=>({...prev,[p.c]:counts}));}catch{}}})();return()=>{cancelled=true;};},[v,ei,ps.length]);

const S={th:{padding:"7px 9px",textAlign:"left",fontWeight:600,fontSize:9.5,color:"#7b8294",borderBottom:"1px solid #1e2030",background:"#0d0e16"},td:{padding:"8px 9px",borderBottom:"1px solid #181c28",color:"#c0c8d8"},tw:{background:"#101118",border:"1px solid #1e2030",borderRadius:7,overflow:"hidden",marginBottom:14},kc:a=>({background:"#101118",border:"1px solid #1e2030",borderRadius:7,padding:"12px",borderTop:"2px solid "+a}),fc:c=>({background:"#101118",border:"1px solid #1e2030",borderRadius:7,padding:"14px 15px",borderLeft:"3px solid "+c})};
const tR={...S.th,textAlign:"right"};const dR={...S.td,textAlign:"right"};

const Sec=({title,children,defaultOpen=true,extra})=>{const[open,setOpen]=useState(defaultOpen);return(<div style={{background:"#101118",border:"1px solid #1e2030",borderRadius:7,marginBottom:10,overflow:"hidden"}}><div onClick={()=>setOpen(!open)} style={{padding:"8px 12px",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"space-between",borderBottom:open?"1px solid #1e2030":"none",background:"#0d0e16"}}><span style={{fontSize:11,fontWeight:700,color:"#e8eaf0"}}>{title}</span><div style={{display:"flex",alignItems:"center",gap:8}}>{extra}{<span style={{fontSize:9,color:"#6b7280",transform:open?"rotate(0)":"rotate(-90deg)",transition:"transform .2s",display:"inline-block"}}>{"\u25BC"}</span>}</div></div>{open&&<div style={{padding:12,overflowX:"auto"}}>{children}</div>}</div>);};

const Da=()=>(<div>
<div style={{fontSize:16,fontWeight:800,color:"#fff"}}>{eo.i} {eo.n}</div>
<p style={{fontSize:11,color:"#7b8294",margin:"2px 0 14px"}}>Dashboard al {fd(T)}</p>
<Sec title="Resumen">
<div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:8}}>
{[["Proy.",ps.length,"#60a5fa","#3b82f6"],["Cobrado",fm(fl.cN),"#4ade80","#22c55e"],["Pend.",fm(fl.peN+fl.prN),"#fbbf24","#f59e0b"],["Detrac.",fm(fl.cD),"#f87171","#ef4444"],["CxP pend.",fm(fl.xPe),"#fb923c","#ea580c"]].map(([l,vl,c,a],i)=>(<div key={i} style={S.kc(a)}><div style={{fontSize:9.5,fontWeight:600,color:"#7b8294",marginBottom:3}}>{l}</div><div style={{fontSize:16,fontWeight:800,color:c}}>{vl}</div></div>))}
</div>
</Sec>
<Sec title={"Distribuci\u00f3n CxC / CxP"}>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
<div style={{background:"#0d0e16",border:"1px solid #1e2030",borderRadius:7,padding:12}}>
<div style={{fontSize:11,fontWeight:700,color:"#e8eaf0",marginBottom:8}}>CxC</div>
{dEst.cxc.length>0?<><ResponsiveContainer width="100%" height={170}><PieChart><Pie data={dEst.cxc} cx="50%" cy="50%" innerRadius={38} outerRadius={65} paddingAngle={2} dataKey="value" label={({name,percent})=>percent>0.08?name:""} labelLine={false} style={{fontSize:9}}>{dEst.cxc.map((e,i)=><Cell key={i} fill={sC[e.name]||"#6b7280"} stroke="none"/>)}</Pie><Tooltip content={<CTip/>}/></PieChart></ResponsiveContainer>
<div style={{display:"flex",flexWrap:"wrap",gap:8,justifyContent:"center",marginTop:4}}>{dEst.cxc.map((d,i)=>(<div key={i} style={{display:"flex",alignItems:"center",gap:4,fontSize:9}}><span style={{width:8,height:8,borderRadius:"50%",background:sC[d.name],display:"inline-block"}}/><span style={{color:"#7b8294"}}>{d.name}</span><span style={{color:sC[d.name],fontWeight:600}}>{fm(d.value)}</span><span style={{color:"#4a5060"}}>({d.count})</span></div>))}</div></>:<div style={{height:170,display:"flex",alignItems:"center",justifyContent:"center",color:"#4a5060",fontSize:11}}>Sin datos CxC</div>}
</div>
<div style={{background:"#0d0e16",border:"1px solid #1e2030",borderRadius:7,padding:12}}>
<div style={{fontSize:11,fontWeight:700,color:"#e8eaf0",marginBottom:8}}>CxP</div>
{dEst.cxp.length>0?<><ResponsiveContainer width="100%" height={170}><PieChart><Pie data={dEst.cxp} cx="50%" cy="50%" innerRadius={38} outerRadius={65} paddingAngle={2} dataKey="value" label={({name,percent})=>percent>0.08?name:""} labelLine={false} style={{fontSize:9}}>{dEst.cxp.map((e,i)=><Cell key={i} fill={sC[e.name]||"#6b7280"} stroke="none"/>)}</Pie><Tooltip content={<CTip/>}/></PieChart></ResponsiveContainer>
<div style={{display:"flex",flexWrap:"wrap",gap:8,justifyContent:"center",marginTop:4}}>{dEst.cxp.map((d,i)=>(<div key={i} style={{display:"flex",alignItems:"center",gap:4,fontSize:9}}><span style={{width:8,height:8,borderRadius:"50%",background:sC[d.name],display:"inline-block"}}/><span style={{color:"#7b8294"}}>{d.name}</span><span style={{color:sC[d.name],fontWeight:600}}>{fm(d.value)}</span><span style={{color:"#4a5060"}}>({d.count})</span></div>))}</div></>:<div style={{height:170,display:"flex",alignItems:"center",justifyContent:"center",color:"#4a5060",fontSize:11}}>Sin datos CxP</div>}
</div>
</div>
</Sec>
{hA>0&&<div style={{background:"#1c0c0c",border:"1px solid #3b1515",borderRadius:7,padding:"7px 11px",marginBottom:10,display:"flex",alignItems:"center",gap:7,fontSize:11}}>
<span style={{color:"#fca5a5",fontWeight:600}}>{"\u26A0"} {hA} alerta(s)</span><span onClick={()=>sv("al")} style={{marginLeft:"auto",color:"#f87171",cursor:"pointer"}}>Ver{"\u2192"}</span></div>}
<Sec title="Proyectos" extra={<span style={{fontSize:9,color:"#7b8294"}}>{"\u25A0"}Fact <span style={{color:"#22c55e"}}>{"\u25A0"}Cobro</span></span>}>
<table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}><thead><tr><th style={S.th}>Cód</th><th style={S.th}>Cli</th><th style={S.th}>Desc.</th><th style={tR}>Presup.</th><th style={tR}>+Adic</th><th style={tR}>-Ded</th><th style={tR}>Vigente</th><th style={{...S.th,width:110}}>Avance</th><th style={S.th}>E.Com</th><th style={S.th}>E.Op</th></tr></thead>
<tbody>{ps.map(c=>(<tr key={c.c} style={{cursor:"pointer"}} onClick={()=>{ss(c.c);sv("ct");}}>
<td style={{...S.td,color:"#c4b5fd",fontWeight:600,fontSize:10}}>{c.c}</td><td style={{...S.td,color:"#e8eaf0",fontWeight:600}}>{c.cl}</td><td style={S.td}>{c.d}</td>
<td style={{...dR,color:"#93bbfd"}}>{fm(c.p)}</td><td style={{...dR,color:c.a>0?"#4ade80":"#4a5060"}}>{c.a>0?"+"+fm(c.a):"\u2014"}</td><td style={{...dR,color:c.x>0?"#f87171":"#4a5060"}}>{c.x>0?"-"+fm(c.x):"\u2014"}</td><td style={{...dR,color:"#e2e8f0",fontWeight:600}}>{fm(c.mv)}</td>
<td style={S.td}><OB f={c.pF} c={c.pCo}/><div style={{display:"flex",justifyContent:"space-between",marginTop:2,fontSize:8,color:"#7b8294"}}><span>{fp(c.pCo)}</span><span>{fp(c.pF)}</span></div></td>
<td style={S.td}><B s={c.eC}/></td><td style={S.td}><B s={c.eO}/></td>
</tr>))}</tbody></table>
</Sec></div>);

const AlCard=({a,onClick})=>(<div onClick={onClick} style={{display:"flex",gap:8,padding:"8px 10px",background:a.sev?"#1c0c0c":"#1a1508",border:"1px solid "+(a.sev?"#3b1515":"#3b3210"),borderRadius:6,marginBottom:4,cursor:"pointer"}}>
<span style={{color:a.sev?"#f87171":"#fbbf24",fontSize:13}}>{"\u26A0"}</span>
<div style={{flex:1,minWidth:0}}><div style={{fontSize:11,color:"#d8dce6",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{a.prov}{"\u2014"}{a.desc}</div>
<div style={{fontSize:10,color:"#7b8294"}}>{fm(a.monto)} {"\u00B7"} {a.sev?("vencido "+a.dias+"d"):("en "+a.dias+"d")} {"\u00B7"} {fd(a.fecha)}</div></div></div>);
const eBadge={Registro:"#a855f7","Facturaci\u00f3n":"#22c55e",Cobros:"#f59e0b","Ejecuci\u00f3n":"#3b82f6"};
const Al=()=>(<div>
<div style={{fontSize:16,fontWeight:800,color:"#fff"}}>Alertas {"\u2014"} {eo.i} {eo.n}</div>
<p style={{fontSize:11,color:"#7b8294",margin:"2px 0 14px"}}>{alCxP.length+alCxC.length} alertas financieras {"\u00B7"} {datosFaltantes.length} proyectos incompletos</p>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,alignItems:"start"}}>
<Sec title={"CxP"} extra={<span style={{fontSize:9,color:"#7b8294"}}>{alCxP.filter(a=>a.sev).length} venc. {"\u00B7"} {alCxP.filter(a=>!a.sev).length} pend.</span>}>
<div style={{maxHeight:500,overflowY:"auto"}}>
{alCxP.map((a,i)=><AlCard key={i} a={a} onClick={()=>{setCxpFilt({est:a.sev?'Vencido':'Pendiente',proy:a.pr||'',pv:a.pvF||''});sv("cx");}}/>)}
{!alCxP.length&&<p style={{textAlign:"center",color:"#4a5060",padding:16,fontSize:11}}>{"\u2713"} Sin alertas CxP</p>}
</div></Sec>
<Sec title={"CxC"} extra={<span style={{fontSize:9,color:"#7b8294"}}>{alCxC.filter(a=>a.sev).length} venc. {"\u00B7"} {alCxC.filter(a=>!a.sev).length} próx.</span>}>
<div style={{maxHeight:500,overflowY:"auto"}}>
{alCxC.map((a,i)=><AlCard key={i} a={a} onClick={()=>{setCxcFilt({est:'',proy:a.pr||'',cli:a.cli||''});sv("cc");}}/>)}
{!alCxC.length&&<p style={{textAlign:"center",color:"#4a5060",padding:16,fontSize:11}}>{"\u2713"} Sin alertas CxC</p>}
</div></Sec>
<Sec title={"Datos / Docs"} extra={<span style={{fontSize:9,color:"#7b8294"}}>{datosFaltantes.length} proy.</span>}>
<div style={{maxHeight:500,overflowY:"auto"}}>
{datosFaltantes.map((p,i)=>(<div key={i} style={{background:"#0d0e16",border:"1px solid #1e2030",borderRadius:6,padding:"8px 10px",marginBottom:4}}>
<div style={{display:"flex",alignItems:"center",gap:6,marginBottom:4}}>
<span onClick={()=>{ss(p.code);sv("ct");}} style={{fontSize:10,fontWeight:700,color:"#c4b5fd",cursor:"pointer"}}>{p.code}</span>
{p.cliente&&<span style={{fontSize:9,color:"#7b8294",flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.cliente}</span>}
<span style={{fontSize:8.5,padding:"1px 6px",borderRadius:8,fontWeight:600,background:eBadge[p.etapa]+"20",color:eBadge[p.etapa]||"#9ca3af"}}>{p.etapa}</span>
</div>
{p.issues.map((is,j)=>(<div key={j} style={{fontSize:10,color:is.t==='d'?"#fbbf24":"#fb923c",paddingLeft:4,marginBottom:1}}>
<span style={{marginRight:4}}>{is.t==='d'?"\u25B2":"\u25A0"}</span>{is.l}
</div>))}
</div>))}
{!datosFaltantes.length&&<p style={{textAlign:"center",color:"#4a5060",padding:16,fontSize:11}}>{"\u2713"} Todos los proyectos completos</p>}
{!isDriveReady(ei)&&datosFaltantes.length>0&&<div style={{fontSize:9,color:"#4a5060",textAlign:"center",padding:"6px 0",borderTop:"1px solid #1e2030",marginTop:4}}>Conectar Drive para verificar documentos</div>}
</div></Sec>
</div></div>);

const CF=()=>{const isL=flujoMode==="libre";const sel=c=>({...S.fc(c),cursor:"pointer",boxShadow:"0 0 0 2px "+c+"55",transition:"box-shadow .2s"});const uns=c=>({...S.fc(c),cursor:"pointer",opacity:.55,transition:"opacity .2s"});return(<div>
<div style={{fontSize:16,fontWeight:800,color:"#fff"}}>Flujo Caja {"\u2014"} {eo.i} {eo.n}</div>
<p style={{fontSize:11,color:"#7b8294",margin:"2px 0 14px"}}>Al {fd(T)}</p>
<Sec title="Balance">
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
<div onClick={()=>setFlujoMode("libre")} style={isL?sel("#22c55e"):uns("#22c55e")}><div style={{fontSize:11,fontWeight:600,color:"#4ade80",marginBottom:5}}>Cuenta Libre {isL&&<span style={{fontSize:8,background:"#22c55e33",padding:"1px 6px",borderRadius:8,marginLeft:6}}>Activo</span>}</div><div style={{fontSize:22,fontWeight:800,color:"#22c55e"}}>{fm(fl.cN)}</div><div style={{fontSize:10,color:"#4a7a4a",marginBottom:8}}>Disponible</div><div style={{borderTop:"1px solid #1a3020",paddingTop:6}}>{[["(+) CxC pend.",fl.peN,"#fbbf24"],["(+) CxC prog.",fl.prN,"#60a5fa"],["(-) CxP pagado",fl.xPa,"#f87171"],["(-) CxP pend.",fl.xPe,"#fb923c"],["(-) CxP prog.",fl.xPr,"#60a5fa"]].map(([l,vl,c])=>(<div key={l} style={{display:"flex",justifyContent:"space-between",fontSize:10,marginBottom:2}}><span style={{color:"#6b8a6b"}}>{l}</span><span style={{color:c}}>{fm(vl)}</span></div>))}<div style={{borderTop:"1px solid #1a3020",marginTop:3,paddingTop:3,display:"flex",justifyContent:"space-between",fontSize:11,fontWeight:700}}><span style={{color:"#86efac"}}>Proyección</span><span style={{color:"#4ade80"}}>{fm(fl.cN+fl.peN+fl.prN-fl.xPa-fl.xPe-fl.xPr)}</span></div></div></div>
<div onClick={()=>setFlujoMode("detracciones")} style={!isL?sel("#ef4444"):uns("#ef4444")}><div style={{fontSize:11,fontWeight:600,color:"#f87171",marginBottom:5}}>Detracciones BN {!isL&&<span style={{fontSize:8,background:"#ef444433",padding:"1px 6px",borderRadius:8,marginLeft:6}}>Activo</span>}</div><div style={{fontSize:22,fontWeight:800,color:"#ef4444"}}>{fm(fl.cD)}</div><div style={{fontSize:10,color:"#7a4a4a",marginBottom:8}}>Solo tributos</div><div style={{borderTop:"1px solid #301a1a",paddingTop:6}}>{[["(+) Det. pend.",fl.peD,"#fbbf24"],["(+) Det. prog.",fl.prD,"#60a5fa"],["(-) Ret. pagada",fl.xPaD,"#f87171"],["(-) Ret. pend.",fl.xPeD,"#fb923c"],["(-) Ret. prog.",fl.xPrD,"#60a5fa"]].map(([l,vl,c])=>(<div key={l} style={{display:"flex",justifyContent:"space-between",fontSize:10,marginBottom:2}}><span style={{color:"#8a6b6b"}}>{l}</span><span style={{color:c}}>{fm(vl)}</span></div>))}<div style={{borderTop:"1px solid #301a1a",marginTop:3,paddingTop:3,display:"flex",justifyContent:"space-between",fontSize:11,fontWeight:700}}><span style={{color:"#fca5a5"}}>Proyección</span><span style={{color:"#f87171"}}>{fm(fl.cD+fl.peD+fl.prD-fl.xPaD-fl.xPeD-fl.xPrD)}</span></div></div></div>
</div>
</Sec>
<FlujoCaja data={data} empresaId={ei} flujoMode={flujoMode} bancosData={bancosData} onSaveBanco={handleSaveBanco}/>
</div>);};


const CXC_COL={fp:cxcCols.fechaProg??-1,fr:cxcCols.fechaReal??-1,s:cxcCols.estado??-1,fpd:cxcCols.fechaProgDet??-1,frd:cxcCols.fechaRealDet??-1,sd:cxcCols.estadoDet??-1};
const cxcVal=(p,f)=>{const k=p.ri+'_'+f;return k in cxcEdits?cxcEdits[k]:p[f];};
const saveCxC=async(p,field,value)=>{if(CXC_COL[field]<0)return;const key=p.ri+'_'+field;setCxcEdits(prev=>({...prev,[key]:value||null}));setEditCxC(null);
// Auto: Est.N→Pagado => Est.D→Pendiente (solo si detracción está en Programado)
const autoSD=field==='s'&&value==='Pagado'&&p.dt>0&&CXC_COL.sd>=0&&cxcVal(p,'sd')==='Programado';
if(autoSD){const sdKey=p.ri+'_sd';setCxcEdits(prev=>({...prev,[sdKey]:'Pendiente'}));}
try{if(!isDriveReady(ei)){requestDriveAccess(ei,async()=>{try{await updateCxCCell(p.ri,CXC_COL[field],value||'',ei);}catch{}if(autoSD){try{await updateCxCCell(p.ri,CXC_COL.sd,'Pendiente',ei);}catch{}}if(data.onRefresh)data.onRefresh();});return;}await updateCxCCell(p.ri,CXC_COL[field],value||'',ei);if(autoSD){try{await updateCxCCell(p.ri,CXC_COL.sd,'Pendiente',ei);}catch{}}if(data.onRefresh)data.onRefresh();}catch(e){setCxcEdits(prev=>{const n={...prev};delete n[key];return n;});}};
const eIC=(i,f)=>editCxC?.i===i&&editCxC?.f===f;
const dIC=(i,f,v)=>setEditCxC({i,f,v:v||''});

// ── CxP form + inline edit ──
const CXP_COL={fv:cxpCols.fechaVenc??-1,s:cxpCols.estado??-1,dEst:cxpCols.detEstado??-1,comp:cxpCols.comprobante??-1,pv:cxpCols.proveedor??-1,d:cxpCols.descripcion??-1,cc:cxpCols.centroCosto??-1,b:cxpCols.montoBruto??-1,mrd:cxpCols.montoRetDet??-1,n:cxpCols.montoNeto??-1,pr:cxpCols.proyecto??-1,doc:cxpCols.documento??-1,af:cxpCols.afecto??-1,fe:cxpCols.fechaEmision??-1,frp:cxpCols.fechaRealPago??-1,fvrd:cxpCols.fechaProgRetDet??-1,frrd:cxpCols.fechaRealRetDet??-1,fuente:cxpCols.fuente??-1};
const AD_COL=adicCols?{tipo:adicCols.tipo??-1,desc:adicCols.descripcion??-1,monto:adicCols.monto??-1,fecha:adicCols.fecha??-1,estado:adicCols.estado??-1,doc:adicCols.documento??-1,obs:adicCols.observacion??-1}:null;
const adVal=(a,f)=>{const k=a.ri+'_'+f;return k in adEdits?adEdits[k]:a[f];};
const saveADField=async(a,field,value)=>{if(!AD_COL||AD_COL[field]<0)return;const key=a.ri+'_'+field;setAdEdits(prev=>({...prev,[key]:value??null}));setEditAD(null);try{if(!isDriveReady(ei)){requestDriveAccess(ei,async()=>{try{await updateAdicAndRecalc(a.ri,AD_COL[field],value||'',a.proy,ei);if(data.onRefresh)data.onRefresh();}catch{}});return;}await updateAdicAndRecalc(a.ri,AD_COL[field],value||'',a.proy,ei);if(data.onRefresh)data.onRefresh();}catch(e){setAdEdits(prev=>{const n={...prev};delete n[key];return n;});}};
const handleAddAD=async(proyCode)=>{if(!adForm.descripcion||!adForm.monto){return;}setSavingAD(true);try{const run=async()=>{await addAdicDeduct({proyecto:proyCode,...adForm,monto:Number(adForm.monto)||0},ei);setAdForm({tipo:'Adicional',descripcion:'',monto:'',fecha:'',estado:'Pendiente',documento:'',observacion:''});setShowAddAD(false);if(data.onRefresh)data.onRefresh();};if(!isDriveReady(ei)){requestDriveAccess(ei,async()=>{try{await run();}catch{}setSavingAD(false);});return;}await run();}catch(e){alert('Error: '+e.message);}setSavingAD(false);};
const delAD=async(a)=>{if(!window.confirm(`¿Eliminar ${a.tipo} "${a.desc}" (${fm(a.monto)})?`))return;try{if(!isDriveReady(ei)){requestDriveAccess(ei,async()=>{try{await deleteAdicDeduct(a.ri,a.proy,ei);if(data.onRefresh)data.onRefresh();}catch(e){alert('Error: '+e.message);}});return;}await deleteAdicDeduct(a.ri,a.proy,ei);if(data.onRefresh)data.onRefresh();}catch(e){alert('Error: '+e.message);}};
const eIAD=(i,f)=>editAD?.i===i&&editAD?.f===f;
const dIAD=(i,f,v)=>setEditAD({i,f,v:v||''});
const COMP_TIPOS=pm.comprobantes&&pm.comprobantes.length?pm.comprobantes:['RxH','Boleta','Factura'];
const[showCxPForm,setShowCxPForm]=useState(false);
const[savingCxP,setSavingCxP]=useState(false);
const[cxpErr,setCxpErr]=useState(null);
const[editCxP,setEditCxP]=useState(null);
const[cxpEdits,setCxpEdits]=useState({});
const emptyCxPForm={documento:'',proveedor:'',contacto:'',descripcion:'',centroCosto:'',comprobante:'RxH',codigo:'',fechaEmision:'',fechaVenc:'',afecto:'No',conIgv:false,pctDet:'12',bruto:'',proyecto:'',tipo:'unico',frecuencia:'mensual',cuotas:'1',comentario:'',fuente:''};
const[cxpFm,setCxpFm]=useState(emptyCxPForm);
const ucf=(k,vl)=>setCxpFm(p=>({...p,[k]:vl}));
const cxpVal=(c,f)=>{const k=c.ri+'_'+f;return k in cxpEdits?cxpEdits[k]:c[f];};
const eIP=(i,f)=>editCxP?.i===i&&editCxP?.f===f;
const dIP=(i,f,v)=>setEditCxP({i,f,v:v||''});
// Cálculo automático retención/detracción
const cxpBase=Number(cxpFm.bruto)||0;
const cxpBruto=cxpFm.conIgv&&cxpFm.comprobante==='Factura'?Math.round(cxpBase*1.18*100)/100:cxpBase;
const cxpRetDet=cxpFm.afecto==='Si'||cxpFm.afecto==='Sí'?(cxpFm.comprobante==='RxH'?Math.round(cxpBruto*0.08*100)/100:cxpFm.comprobante==='Factura'?Math.round(cxpBruto*(Number(cxpFm.pctDet)||0)/100*100)/100:0):0;
const cxpNeto=Math.round((cxpBruto-cxpRetDet)*100)/100;

const saveCxPField=async(c,field,value)=>{if(CXP_COL[field]<0)return;const key=c.ri+'_'+field;setCxpEdits(prev=>({...prev,[key]:value||null}));setEditCxP(null);
// Auto: Est.→Pagado => Est.R/D→Pendiente (solo si está en Programado)
const autoDE=field==='s'&&value==='Pagado'&&c.mrd>0&&CXP_COL.dEst>=0&&cxpVal(c,'dEst')==='Programado';
if(autoDE){const deKey=c.ri+'_dEst';setCxpEdits(prev=>({...prev,[deKey]:'Pendiente'}));}
try{if(!isDriveReady(ei)){requestDriveAccess(ei,async()=>{try{await updateCxPCell(c.ri,CXP_COL[field],value||'',ei);}catch{}if(autoDE){try{await updateCxPCell(c.ri,CXP_COL.dEst,'Pendiente',ei);}catch{}}if(data.onRefresh)data.onRefresh();});return;}
await updateCxPCell(c.ri,CXP_COL[field],value||'',ei);if(autoDE){try{await updateCxPCell(c.ri,CXP_COL.dEst,'Pendiente',ei);}catch{}}if(data.onRefresh)data.onRefresh();}catch(e){setCxpEdits(prev=>{const n={...prev};delete n[key];return n;});}};

const doSaveCxP=useCallback(async()=>{
setSavingCxP(true);setCxpErr(null);
const run=async()=>{
const bruto=cxpBruto;
const retDet=cxpRetDet;
const neto=cxpNeto;
const cuotas=cxpFm.tipo==='recurrente'?Math.max(1,parseInt(cxpFm.cuotas)||1):1;
const entries=[];
for(let i=0;i<cuotas;i++){
let fv=cxpFm.fechaVenc||cxpFm.fechaEmision;
if(fv&&i>0){const d=new Date(fv);
if(cxpFm.frecuencia==='mensual')d.setMonth(d.getMonth()+i);
else if(cxpFm.frecuencia==='quincenal')d.setDate(d.getDate()+15*i);
else if(cxpFm.frecuencia==='semanal')d.setDate(d.getDate()+7*i);
fv=d.toISOString().slice(0,10);}
entries.push({documento:cxpFm.documento,proveedor:cxpFm.proveedor,contacto:cxpFm.contacto,empresa:ei,descripcion:cuotas>1?cxpFm.descripcion+' ('+(i+1)+'/'+cuotas+')':cxpFm.descripcion,centroCosto:cxpFm.centroCosto,comprobante:cxpFm.comprobante,codigo:cxpFm.codigo,fechaEmision:cxpFm.fechaEmision,fechaVenc:fv,afecto:cxpFm.afecto,bruto,neto,montoRetDet:retDet,estado:'Programado',proyecto:cxpFm.proyecto,comentario:cxpFm.comentario,fuente:cxpFm.fuente});}
await addCxP(entries,ei);
setCxpFm(emptyCxPForm);setShowCxPForm(false);
if(data.onRefresh)data.onRefresh();
};
try{await run();}catch(e){
if(e.message.includes('expirada')){requestDriveAccess(ei,async()=>{try{await run();}catch(e2){setCxpErr(e2.message);}setSavingCxP(false);},(err)=>{setCxpErr('Error: '+err);setSavingCxP(false);});return;}
setCxpErr(e.message);}
setSavingCxP(false);
},[cxpFm,cxpBruto,cxpRetDet,cxpNeto,ei,data]);

const handleSaveCxP=useCallback(()=>{
if(!cxpFm.proveedor||!cxpFm.bruto){setCxpErr('Ingresa proveedor y monto');return;}
if(!isDriveReady(ei)){setSavingCxP(true);setCxpErr(null);
requestDriveAccess(ei,()=>doSaveCxP(),(err)=>{setCxpErr('Error: '+err);setSavingCxP(false);});return;}
doSaveCxP();
},[cxpFm,ei,doSaveCxP]);

const Cxc=()=>{const cxcEstVis=p=>{const s=cxcVal(p,'s');const fp=cxcVal(p,'fp');return s==="Pendiente"&&fp&&fp<T?"Vencido":s;};
const clisU=[...new Set(pg.map(p=>p.cl))].filter(Boolean).sort();
const proysU=[...new Set(pg.filter(p=>!cxcFilt.cli||p.cl===cxcFilt.cli).map(p=>p.pr))].sort();
const hasFilt=cxcFilt.est||cxcFilt.proy||cxcFilt.cli;
const pgF=pg.filter(p=>{if(cxcFilt.est&&cxcEstVis(p)!==cxcFilt.est)return false;if(cxcFilt.proy&&p.pr!==cxcFilt.proy)return false;if(cxcFilt.cli&&p.cl!==cxcFilt.cli)return false;return true;});
const src=hasFilt?pgF:pg;
return(<div>
<div style={{fontSize:16,fontWeight:800,color:"#fff"}}>CxC {"\u2014"} {eo.i} {eo.n}</div>
<p style={{fontSize:11,color:"#7b8294",margin:"2px 0 14px"}}>{hasFilt?pgF.length+" de "+pg.length+" registros (filtrado)":pg.length+" registros"} · click en fecha/estado para editar</p>
<Sec title="Resumen CxC">
<div style={{fontSize:10,fontWeight:600,color:"#7b8294",marginBottom:4}}>Neto (por estado neto)</div>
<div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:8}}>
{[["Pagado","Pagado","#4ade80","#22c55e"],["Pendiente","Pendiente","#fbbf24","#f59e0b"],["Programado","Programado","#60a5fa","#3b82f6"],["Total",null,"#c4b5fd","#7c3aed"]].map(([l,st,c,a],i)=>{const items=st?src.filter(p=>p.s===st):src;const n=items.reduce((s,p)=>s+p.n,0);return(<div key={i} style={S.kc(a)}><div style={{fontSize:9.5,fontWeight:600,color:"#7b8294",marginBottom:3}}>{l}</div><div style={{fontSize:15,fontWeight:800,color:c}}>{fm(n)}</div></div>);})}
</div>
<div style={{fontSize:10,fontWeight:600,color:"#7b8294",marginBottom:4}}>Detracción (por estado detracción)</div>
<div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8}}>
{[["Pagado","Pagado","#4ade80","#22c55e"],["Pendiente","Pendiente","#fbbf24","#f59e0b"],["Programado","Programado","#60a5fa","#3b82f6"],["Total",null,"#f87171","#ef4444"]].map(([l,st,c,a],i)=>{const items=st?src.filter(p=>p.dt>0&&p.sd===st):src.filter(p=>p.dt>0);const d=items.reduce((s,p)=>s+p.dt,0);return(<div key={i} style={S.kc(a)}><div style={{fontSize:9.5,fontWeight:600,color:"#7b8294",marginBottom:3}}>{l}</div><div style={{fontSize:15,fontWeight:800,color:c}}>{fm(d)}</div></div>);})}
</div>
</Sec>
<Sec title="Detalle CxC" extra={<span style={{fontSize:9,color:"#7b8294"}}>{pgF.length} de {pg.length}</span>}>
<div style={{padding:"8px 12px",borderBottom:"1px solid #1e2030",display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
<div style={{display:"flex",gap:4}}>
{[["","Todos","#9ca3af","#1e2030"],["Pagado","Pagado","#4ade80","#0b3018"],["Pendiente","Pend.","#fbbf24","#2d2208"],["Vencido","Venc.","#f87171","#2d0808"],["Programado","Prog.","#60a5fa","#0e1828"],["Anulado","Anul.","#9ca3af","#1a1a1a"]].map(([v,l,c,bg])=>(<span key={v} onClick={()=>setCxcFilt(f=>({...f,est:f.est===v?'':v}))} style={{padding:"3px 8px",borderRadius:10,fontSize:9,fontWeight:600,cursor:"pointer",background:cxcFilt.est===v?bg:"transparent",color:cxcFilt.est===v?c:"#4a5060",border:"1px solid "+(cxcFilt.est===v?c+"40":"#1e2030")}}>{l}</span>))}
</div>
<select value={cxcFilt.cli} onChange={e=>{const cli=e.target.value;setCxcFilt(f=>{const proysDelCli=cli?[...new Set(pg.filter(p=>p.cl===cli).map(p=>p.pr))]:[];return{...f,cli,proy:cli&&f.proy&&!proysDelCli.includes(f.proy)?'':f.proy};});}} style={{background:"#101118",border:"1px solid #1e2030",borderRadius:5,color:"#c0c8d8",fontSize:9.5,padding:"3px 6px",cursor:"pointer"}}>
<option value="">Cliente</option>{clisU.map(c=><option key={c} value={c}>{c}</option>)}
</select>
<select value={cxcFilt.proy} onChange={e=>setCxcFilt(f=>({...f,proy:e.target.value}))} style={{background:"#101118",border:"1px solid #1e2030",borderRadius:5,color:"#c0c8d8",fontSize:9.5,padding:"3px 6px",cursor:"pointer"}}>
<option value="">Proyecto</option>{proysU.map(p=><option key={p} value={p}>{p}</option>)}
</select>
{hasFilt&&<span onClick={()=>setCxcFilt({est:'',proy:'',cli:''})} style={{fontSize:9,color:"#f87171",cursor:"pointer"}}>Limpiar</span>}
</div>
<table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}><thead><tr><th style={S.th}>Proy</th><th style={S.th}>Cli</th><th style={S.th}>Tipo</th><th style={tR}>Bruto</th><th style={tR}>Detrac.</th><th style={tR}>Neto</th><th style={S.th}>P.Neto</th><th style={S.th}>R.Neto</th><th style={{...S.th,textAlign:"center"}}>Est.N</th><th style={{...S.th,textAlign:"center"}}>Días</th><th style={S.th}>P.Detrac</th><th style={S.th}>R.Detrac</th><th style={{...S.th,textAlign:"center"}}>Est.D</th><th style={{...S.th,textAlign:"center"}}>Días</th><th style={{...S.th,width:28}}></th></tr></thead>
<tbody>{pgF.map((p,i)=>{const pSt=cxcVal(p,'s');const fpv=cxcVal(p,'fp');const vc=pSt==="Pendiente"&&fpv&&fpv<T;const pSd=cxcVal(p,'sd');const fpd=cxcVal(p,'fpd');const vcD=pSd==="Pendiente"&&fpd&&fpd<T;return(<tr key={i}>
<td style={{...S.td,color:"#c4b5fd",fontWeight:600,fontSize:10}}>{p.pr}</td>
<td style={{...S.td,color:"#e2e8f0",fontWeight:500}}>{p.cl}</td>
<td style={S.td}>{p.t}</td>
<td style={{...dR,color:"#93bbfd"}}>{fm(p.b)}</td><td style={{...dR,color:"#f87171"}}>{fm(p.dt)}</td><td style={{...dR,color:"#4ade80"}}>{fm(p.n)}</td>
<td style={{...S.td,color:vc?"#f87171":"#93bbfd",cursor:"pointer"}} onClick={()=>!eIC(i,'fp')&&dIC(i,'fp',fpv)}>{eIC(i,'fp')?<input type="date" autoFocus value={editCxC.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>setEditCxC(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if((editCxC.v||'')!==(p.fp||''))saveCxC(p,'fp',editCxC.v);else setEditCxC(null);}} style={{...fI,fontSize:10,width:120}}/>:fd(fpv)}</td>
<td style={{...S.td,cursor:"pointer"}} onClick={()=>!eIC(i,'fr')&&dIC(i,'fr',cxcVal(p,'fr'))}>{eIC(i,'fr')?<input type="date" autoFocus value={editCxC.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>setEditCxC(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if((editCxC.v||'')!==(p.fr||''))saveCxC(p,'fr',editCxC.v);else setEditCxC(null);}} style={{...fI,fontSize:10,width:120}}/>:fd(cxcVal(p,'fr'))}</td>
<td style={{...S.td,textAlign:"center",cursor:"pointer"}} onClick={()=>!eIC(i,'s')&&dIC(i,'s',pSt||'Programado')}>{eIC(i,'s')?<select autoFocus value={editCxC.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>saveCxC(p,'s',e.target.value)} onBlur={()=>setEditCxC(null)} style={{...fI,fontSize:10,color:sC[editCxC.v]||"#9ca3af",background:sB[editCxC.v]||"#101118",fontWeight:600,textAlign:"center",cursor:"pointer"}}>{["Programado","Pendiente","Pagado","Anulado"].map(e=><option key={e} value={e} style={{background:"#101118",color:sC[e]}}>{e}</option>)}</select>:<B s={vc?"Vencido":pSt}/>}</td>
{(()=>{const dias=fpv?dd(fpv,T):null;return <td style={{...S.td,textAlign:"center",fontSize:10,color:pSt==="Pagado"?"#4ade80":vc?"#f87171":dias!==null&&Math.abs(dias)<=7?"#fbbf24":"#4a5060"}}>{pSt==="Pagado"?"\u2713":vc?"+"+dias:dias!==null?Math.abs(dias)+"d":"\u2014"}</td>;})()}
<td style={{...S.td,color:"#93bbfd",cursor:"pointer"}} onClick={()=>!eIC(i,'fpd')&&dIC(i,'fpd',cxcVal(p,'fpd'))}>{eIC(i,'fpd')?<input type="date" autoFocus value={editCxC.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>setEditCxC(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if((editCxC.v||'')!==(p.fpd||''))saveCxC(p,'fpd',editCxC.v);else setEditCxC(null);}} style={{...fI,fontSize:10,width:120}}/>:fd(cxcVal(p,'fpd'))}</td>
<td style={{...S.td,cursor:"pointer"}} onClick={()=>!eIC(i,'frd')&&dIC(i,'frd',cxcVal(p,'frd'))}>{eIC(i,'frd')?<input type="date" autoFocus value={editCxC.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>setEditCxC(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if((editCxC.v||'')!==(p.frd||''))saveCxC(p,'frd',editCxC.v);else setEditCxC(null);}} style={{...fI,fontSize:10,width:120}}/>:fd(cxcVal(p,'frd'))}</td>
<td style={{...S.td,textAlign:"center",cursor:p.dt>0?"pointer":"default",opacity:p.dt>0?1:0.3}} onClick={()=>p.dt>0&&!eIC(i,'sd')&&dIC(i,'sd',pSd||'Programado')}>{eIC(i,'sd')?<select autoFocus value={editCxC.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>saveCxC(p,'sd',e.target.value)} onBlur={()=>setEditCxC(null)} style={{...fI,fontSize:10,color:sC[editCxC.v]||"#9ca3af",background:sB[editCxC.v]||"#101118",fontWeight:600,textAlign:"center",cursor:"pointer"}}>{["Programado","Pendiente","Pagado","Anulado"].map(e=><option key={e} value={e} style={{background:"#101118",color:sC[e]}}>{e}</option>)}</select>:p.dt>0?<B s={vcD?"Vencido":pSd}/>:<span style={{color:"#4a5060"}}>{"\u2014"}</span>}</td>
{(()=>{const dias=fpd?dd(fpd,T):null;return <td style={{...S.td,textAlign:"center",fontSize:10,color:pSd==="Pagado"?"#4ade80":vcD?"#f87171":dias!==null&&Math.abs(dias)<=7?"#fbbf24":"#4a5060",opacity:p.dt>0?1:0.3}}>{p.dt>0?(pSd==="Pagado"?"\u2713":vcD?"+"+dias:dias!==null?Math.abs(dias)+"d":"\u2014"):"\u2014"}</td>;})()}
<td style={{...S.td,textAlign:"center",padding:"4px"}}><span onClick={()=>setQuickUpload({proyecto:p.pr,categoria:'Facturas_Emitidas'})} style={{cursor:"pointer",fontSize:13,color:"#6b7280",opacity:0.7}} title="Adjuntar documento">{"\u2197"}</span></td>
</tr>);})}</tbody></table>
</Sec></div>);};

const fI={background:"#101118",border:"1px solid #1e2030",borderRadius:5,color:"#e2e8f0",fontSize:11,padding:"7px 10px",outline:"none",width:"100%",boxSizing:"border-box",colorScheme:"dark"};
const fL={fontSize:9.5,fontWeight:600,color:"#7b8294",marginBottom:3};
const addArmada=()=>{const n=fm2.armadas.length;const concepto=n===0?'Adelanto':'Val. '+String(n).padStart(2,'0');setFm2(p=>({...p,armadas:[...p.armadas,{concepto,pct:'',fecha:'',fechaRealNeto:'',fechaProgDetrac:'',fechaRealDetrac:'',estado:editingCode?'Programado':undefined,estadoDetrac:editingCode?'Programado':undefined}]}));};
const updateArmada=(i,k,val)=>{setFm2(p=>{const a=[...p.armadas];a[i]={...a[i],[k]:val};return{...p,armadas:a};});};
const removeArmada=(i)=>{setFm2(p=>({...p,armadas:p.armadas.filter((_,j)=>j!==i)}));};
const pctDetSel=fm2.conIgv?Number(fm2.detraccionPct)||0:0;
const presNum=Number(fm2.presupuesto)||0;const vigNum=presNum+(fm2.adicTotal||0)-(fm2.dedTotal||0);const armMonto=pct=>Math.round(vigNum*Number(pct||0)/100*100)/100;const armBruto=pct=>{const b=armMonto(pct);return fm2.conIgv?Math.round(b*1.18*100)/100:b;};
const totalIgv=fm2.conIgv?Math.round(vigNum*1.18*100)/100:vigNum;
const totalDet=pctDetSel>0?Math.round(totalIgv*pctDetSel/100*100)/100:0;

const Ct=()=>{const sc=sel?ps.find(c=>c.c===sel):null;const activos=ps.filter(c=>c.eC!=="Por Confirmar");const tVig=activos.reduce((s,c)=>s+c.mv,0);const tFact=activos.reduce((s,c)=>s+c.tF,0);const tCob=activos.reduce((s,c)=>s+(c.cN+c.cD),0);const tPend=tFact-tCob;return(<div>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:2}}>
<div style={{fontSize:16,fontWeight:800,color:"#fff"}}>Proyectos {"\u2014"} {eo.i} {eo.n}</div>
<button onClick={()=>{if(showForm){setShowForm(false);setEditingCode(null);setFormErr(null);}else{setFm2({...emptyForm,item:nextItem});setEditingCode(null);setShowForm(true);setFormErr(null);}}} style={{padding:"6px 14px",background:showForm?"#1e2030":"#7c3aed",color:"#fff",border:"none",borderRadius:6,fontSize:11,fontWeight:600,cursor:"pointer"}}>
{showForm?"\u2715 Cerrar":"+ Añadir Proyecto"}
</button>
</div>
<p style={{fontSize:11,color:"#7b8294",margin:"2px 0 14px"}}>{ps.length} proyectos · {activos.length} activos (excl. Por Confirmar)</p>
<div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:12}}>
{[["Vigente",fm(tVig),"#60a5fa","#3b82f6"],["Facturado",fm(tFact),"#c4b5fd","#7c3aed"],["Cobrado",fm(tCob),"#4ade80","#22c55e"],["Pend. Cobro",fm(tPend),"#fbbf24","#f59e0b"]].map(([l,vl,c,a],i)=>(<div key={i} style={S.kc(a)}><div style={{fontSize:9.5,fontWeight:600,color:"#7b8294",marginBottom:3}}>{l}</div><div style={{fontSize:15,fontWeight:800,color:c}}>{vl}</div></div>))}
</div>

{justCreated&&<div style={{background:"#0b3018",border:"1px solid #1a3d26",borderRadius:6,padding:"8px 12px",marginBottom:10,display:"flex",alignItems:"center",gap:8,fontSize:11}}>
<span style={{color:"#4ade80"}}>{"\u2713"}</span>
<span style={{color:"#86efac"}}>Proyecto <strong>{justCreated}</strong> creado</span>
<span onClick={()=>{setQuickUpload({proyecto:justCreated,categoria:'Contratos'});setJustCreated(null);}} style={{marginLeft:"auto",color:"#c4b5fd",cursor:"pointer",fontWeight:600}}>Adjuntar contrato {"\u2192"}</span>
<span onClick={()=>setJustCreated(null)} style={{color:"#6b7280",cursor:"pointer"}}>{"\u2715"}</span>
</div>}

{showForm&&<div style={{background:"#101118",border:"1px solid #7c3aed40",borderRadius:7,padding:16,marginBottom:14}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
<div style={{fontSize:13,fontWeight:700,color:"#e8eaf0"}}>{editingCode?'Editar Proyecto':'Nuevo Proyecto'}</div>
{(fm2.item||fm2.codigo)?<div style={{fontSize:11,color:"#c4b5fd",fontFamily:"monospace",letterSpacing:0.5}}>{(fm2.item||'').padStart(4,'0')||'____'}_{fm2.anio}_{fm2.codigo||'...'}.r{fm2.rev}</div>:null}
</div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:10,marginBottom:10}}>
<div style={{position:"relative"}}><div style={fL}>Cliente *</div>{fm2.newCliente?<div style={{display:"flex",gap:4}}><input value={fm2.newCliNombre} onChange={e=>uf("newCliNombre",e.target.value)} placeholder="Nombre del cliente" style={{...fI,flex:1}}/><button onClick={()=>{uf("newCliente",false);uf("newCliNombre","");uf("newRuc","");uf("newRazon","");uf("rucSel","");}} style={{background:"none",border:"none",color:"#f87171",cursor:"pointer",fontSize:12}}>{"\u2715"}</button></div>:<><input value={cliOpen?cliFilter:fm2.clienteSel} onChange={e=>{setCliFilter(e.target.value);if(!cliOpen)setCliOpen(true);}} onFocus={()=>{setCliFilter('');setCliOpen(true);}} onBlur={()=>setTimeout(()=>{setCliOpen(false);setCliFilter('');},200)} placeholder={fm2.clienteSel||"Buscar cliente..."} style={{...fI,cursor:"pointer"}}/>{cliOpen&&<div style={{position:"absolute",top:"100%",left:0,right:0,maxHeight:200,overflowY:"auto",background:"#0d0e16",border:"1px solid #7c3aed40",borderRadius:"0 0 6px 6px",zIndex:100,boxShadow:"0 4px 12px rgba(0,0,0,.5)"}}>{filteredCli.length===0&&<div style={{padding:"8px 10px",fontSize:10,color:"#7b8294"}}>Sin resultados</div>}{filteredCli.map(n=><div key={n} onMouseDown={e=>e.preventDefault()} onClick={()=>pickCliente(n)} style={{padding:"6px 10px",cursor:"pointer",fontSize:11,color:"#e2e8f0",borderBottom:"1px solid #181c28"}}>{n}</div>)}<div onMouseDown={e=>e.preventDefault()} onClick={()=>{uf("newCliente",true);uf("clienteSel","");uf("rucSel","");setCliOpen(false);setCliFilter('');}} style={{padding:"6px 10px",cursor:"pointer",fontSize:11,color:"#c4b5fd",borderTop:"1px solid #1e2030",fontWeight:600}}>+ Nuevo cliente</div></div>}</>}</div>
<div><div style={fL}>RUC</div>{fm2.newCliente?<input value={fm2.newRuc} onChange={e=>uf("newRuc",e.target.value)} placeholder="20XXXXXXXXX" style={fI}/>:selClienteRucs.length>1?<select value={fm2.rucSel} onChange={e=>uf("rucSel",e.target.value)} style={{...fI,cursor:"pointer"}}><option value="">Seleccionar RUC...</option>{selClienteRucs.map((c,i)=><option key={i} value={c.ruc}>{c.ruc}{c.razon?' — '+c.razon:''}</option>)}</select>:<input value={selClienteRucs.length===1?(selClienteRucs[0].ruc+(selClienteRucs[0].razon?' — '+selClienteRucs[0].razon:'')):fm2.clienteSel?'Sin RUC registrado':''} readOnly style={{...fI,opacity:0.6}}/>}</div>
<div><div style={fL}>Identificador *</div><input value={fm2.codigo} onChange={e=>uf("codigo",e.target.value)} placeholder="Toribio Polo" style={fI}/></div>
<div><div style={fL}>Tipo Servicio</div><select value={fm2.tipoServ} onChange={e=>uf("tipoServ",e.target.value)} style={fI}><option value="">Seleccionar...</option>{TIPOS_SERV.map(t=><option key={t} value={t}>{t}</option>)}</select></div>
</div>
{fm2.newCliente&&<div style={{background:"#0d0e16",borderRadius:6,padding:10,marginBottom:10}}>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:8}}>
<div><div style={fL}>Razón Social</div><input value={fm2.newRazon} onChange={e=>uf("newRazon",e.target.value)} placeholder="Nombre legal completo" style={fI}/></div>
</div>
<div style={{display:"flex",justifyContent:"flex-end"}}><button onClick={handleSaveCliente} disabled={savingCli} style={{padding:"5px 14px",background:"#22c55e",color:"#fff",border:"none",borderRadius:4,fontSize:10,fontWeight:600,cursor:savingCli?"wait":"pointer",opacity:savingCli?0.6:1}}>{savingCli?"Guardando...":"Guardar cliente"}</button></div>
</div>}
<div style={{marginBottom:10}}><div style={fL}>Descripción</div><input value={fm2.descripcion} onChange={e=>uf("descripcion",e.target.value)} placeholder="Breve descripción del proyecto" style={fI}/></div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr 100px",gap:10,marginBottom:10}}>
<div><div style={fL}>Presupuesto sin IGV (S/) *</div><input type="number" step="0.01" value={fm2.presupuesto} onChange={e=>uf("presupuesto",e.target.value)} placeholder="0.00" style={fI}/></div>
<div style={{display:"flex",gap:8,alignItems:"flex-end"}}><label style={{display:"flex",alignItems:"center",gap:4,fontSize:10,color:"#c4b5fd",cursor:"pointer",whiteSpace:"nowrap",paddingBottom:7}}><input type="checkbox" checked={fm2.conIgv} onChange={e=>uf("conIgv",e.target.checked)}/> Con IGV</label>{fm2.conIgv&&<select value={fm2.detraccionPct} onChange={e=>uf("detraccionPct",e.target.value)} style={{...fI,flex:1}}><option value="">Sin detracción</option>{DET_PCTS.map(p=><option key={p} value={p}>{p}%</option>)}</select>}</div>
<div><div style={fL}>Días pago</div><input type="number" value={fm2.diasPago} onChange={e=>uf("diasPago",e.target.value)} placeholder="30" style={fI}/></div>
</div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:10}}>
<div><div style={fL}>E. Comercial</div><select value={fm2.eComercial} onChange={e=>uf("eComercial",e.target.value)} style={fI}><option value="">{"\u2014"}</option>{E_COMERCIAL.map(e=><option key={e} value={e}>{e}</option>)}</select></div>
<div><div style={fL}>E. Operativo</div><select value={fm2.eOperativo} onChange={e=>uf("eOperativo",e.target.value)} style={fI}><option value="">{"\u2014"}</option>{E_OPERATIVO.map(e=><option key={e} value={e}>{e}</option>)}</select></div>
<div><div style={fL}>E. Administrativo</div><select value={fm2.eAdmin} onChange={e=>uf("eAdmin",e.target.value)} style={fI}><option value="">{"\u2014"}</option>{E_ADMIN.map(e=><option key={e} value={e}>{e}</option>)}</select></div>
</div>
{vigNum>0&&<div style={{display:"flex",flexWrap:"wrap",gap:16,fontSize:10,padding:"0 0 8px",color:"#7b8294"}}>
<span>Presup: <strong style={{color:"#93bbfd"}}>{fm(presNum)}</strong></span>
{(fm2.adicTotal>0||fm2.dedTotal>0)&&<><span>+Adic: <strong style={{color:"#4ade80"}}>{fm(fm2.adicTotal)}</strong></span><span>-Ded: <strong style={{color:"#f87171"}}>{fm(fm2.dedTotal)}</strong></span><span>Vigente: <strong style={{color:"#e2e8f0"}}>{fm(vigNum)}</strong></span></>}
{fm2.conIgv&&<><span>Factura (100%): <strong style={{color:"#60a5fa"}}>{fm(totalIgv)}</strong></span>{pctDetSel>0&&<><span>Detracción ({pctDetSel}%): <strong style={{color:"#f87171"}}>{fm(totalDet)}</strong></span><span>Liquidez: <strong style={{color:"#4ade80"}}>{fm(totalIgv-totalDet)}</strong></span></>}</>}
</div>}
<div style={{borderTop:"1px solid #1e2030",paddingTop:10,marginTop:4}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}><span style={{fontSize:11,fontWeight:600,color:"#c4b5fd"}}>Estructura de Pagos (Armadas)</span><button onClick={addArmada} style={{padding:"3px 10px",background:"#1e2030",color:"#c4b5fd",border:"1px solid #7c3aed40",borderRadius:4,fontSize:10,cursor:"pointer"}}>+ Añadir</button></div>
{fm2.armadas.length>0&&<table style={{width:"100%",borderCollapse:"collapse",fontSize:10,marginBottom:6}}><thead><tr>
<th style={{...S.th,fontSize:9}}>Concepto</th>
<th style={{...tR,fontSize:9,width:70}}>%</th>
<th style={{...tR,fontSize:9}}>{fm2.conIgv?"Sin IGV":"Monto"}</th>
{fm2.conIgv&&<th style={{...tR,fontSize:9}}>Con IGV</th>}
<th style={{...S.th,fontSize:9}}>Prog.Neto</th>
{editingCode&&<><th style={{...S.th,fontSize:9}}>Real Neto</th><th style={{...S.th,fontSize:9,textAlign:"center"}}>Est.N</th><th style={{...S.th,fontSize:9}}>Prog.Detrac</th><th style={{...S.th,fontSize:9}}>Real Detrac</th><th style={{...S.th,fontSize:9,textAlign:"center"}}>Est.D</th></>}
<th style={{...S.th,width:24}}></th>
</tr></thead><tbody>{fm2.armadas.map((a,i)=>(<tr key={i}>
<td style={S.td}><input value={a.concepto} onChange={e=>updateArmada(i,"concepto",e.target.value)} style={{...fI,fontSize:10}}/></td>
<td style={S.td}><input type="number" value={a.pct} onChange={e=>updateArmada(i,"pct",e.target.value)} placeholder="%" style={{...fI,fontSize:10,textAlign:"right"}}/></td>
<td style={{...S.td,textAlign:"right",color:"#93bbfd",fontWeight:600}}>{fm(armMonto(a.pct))}</td>
{fm2.conIgv&&<td style={{...S.td,textAlign:"right",color:"#60a5fa",fontWeight:600}}>{fm(armBruto(a.pct))}</td>}
<td style={S.td}><input type="date" value={a.fecha} onChange={e=>updateArmada(i,"fecha",e.target.value)} style={{...fI,fontSize:10}}/></td>
{editingCode&&<><td style={S.td}><input type="date" value={a.fechaRealNeto||''} onChange={e=>updateArmada(i,"fechaRealNeto",e.target.value)} style={{...fI,fontSize:10}}/></td>
<td style={S.td}><select value={a.estado||'Programado'} onChange={e=>updateArmada(i,"estado",e.target.value)} style={{...fI,fontSize:9,color:sC[a.estado]||"#9ca3af",background:sB[a.estado]||"#101118",fontWeight:600,textAlign:"center",cursor:"pointer"}}>{["Programado","Pendiente","Pagado","Anulado"].map(e=><option key={e} value={e} style={{background:"#101118",color:sC[e]}}>{e}</option>)}</select></td>
<td style={S.td}><input type="date" value={a.fechaProgDetrac||''} onChange={e=>updateArmada(i,"fechaProgDetrac",e.target.value)} style={{...fI,fontSize:10}}/></td><td style={S.td}><input type="date" value={a.fechaRealDetrac||''} onChange={e=>updateArmada(i,"fechaRealDetrac",e.target.value)} style={{...fI,fontSize:10}}/></td>
<td style={S.td}><select value={a.estadoDetrac||''} onChange={e=>updateArmada(i,"estadoDetrac",e.target.value)} style={{...fI,fontSize:9,color:sC[a.estadoDetrac]||"#9ca3af",background:sB[a.estadoDetrac]||"#101118",fontWeight:600,textAlign:"center",cursor:"pointer"}}><option value="" style={{background:"#101118",color:"#4a5060"}}>—</option>{["Programado","Pendiente","Pagado","Anulado"].map(e=><option key={e} value={e} style={{background:"#101118",color:sC[e]}}>{e}</option>)}</select></td></>}
<td style={S.td}><span onClick={()=>removeArmada(i)} style={{cursor:"pointer",color:"#f87171",fontSize:11}}>{"\u2715"}</span></td>
</tr>))}</tbody>{fm2.armadas.length>1&&<tfoot><tr>
<td style={{...S.td,fontWeight:600,color:"#e8eaf0"}}>Total</td>
<td style={{...S.td,textAlign:"right",fontWeight:600,color:Math.abs(fm2.armadas.reduce((s,a)=>s+Number(a.pct||0),0)-100)<0.1?"#4ade80":"#fbbf24"}}>{fm2.armadas.reduce((s,a)=>s+Number(a.pct||0),0).toFixed(1)}%</td>
<td style={{...S.td,textAlign:"right",fontWeight:600,color:"#93bbfd"}}>{fm(fm2.armadas.reduce((s,a)=>s+armMonto(a.pct),0))}</td>
{fm2.conIgv&&<td style={{...S.td,textAlign:"right",fontWeight:600,color:"#60a5fa"}}>{fm(fm2.armadas.reduce((s,a)=>s+armBruto(a.pct),0))}</td>}
<td colSpan="10" style={S.td}></td>
</tr></tfoot>}</table>}
{fm2.armadas.length===0&&<p style={{fontSize:10,color:"#4a5060",textAlign:"center",padding:8}}>Sin armadas registradas</p>}
</div>
{formErr&&<div style={{color:"#fca5a5",fontSize:11,marginTop:6,marginBottom:4}}>{formErr}</div>}
<div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:8}}>
{editingCode&&<button onClick={()=>setQuickUpload({proyecto:editingCode,categoria:'Contratos'})} style={{padding:"7px 14px",background:"#1e2030",color:"#c4b5fd",border:"1px solid #7c3aed40",borderRadius:5,fontSize:11,fontWeight:600,cursor:"pointer"}}>{"\u2197"} Adjuntar</button>}
<button onClick={()=>{setFm2(emptyForm);setShowForm(false);setEditingCode(null);}} style={{padding:"7px 16px",background:"#1e2030",color:"#9ca3af",border:"none",borderRadius:5,fontSize:11,cursor:"pointer"}}>Cancelar</button>
<button onClick={handleSaveProyecto} disabled={saving} style={{padding:"7px 20px",background:"#7c3aed",color:"#fff",border:"none",borderRadius:5,fontSize:11,fontWeight:600,cursor:saving?"wait":"pointer",opacity:saving?0.6:1}}>{saving?"Guardando...":(editingCode?"Actualizar":"Guardar")}</button>
</div>
</div>}

{sc&&<Sec title={"Detalle: "+sc.c+" — "+sc.cl}>
<div style={{display:"flex",justifyContent:"space-between",marginBottom:10}}><div><div style={{fontSize:13,fontWeight:800,color:"#fff"}}>{sc.cl} {"\u2014"} {sc.d}</div><span style={{fontSize:10,color:"#c4b5fd"}}>{sc.c}{sc.iden?' \u2014 '+sc.iden:''}</span></div><div style={{display:"flex",gap:6,alignItems:"center"}}><button onClick={()=>startEdit(sc)} style={{padding:"4px 10px",background:"#7c3aed20",color:"#c4b5fd",border:"1px solid #7c3aed40",borderRadius:4,fontSize:10,cursor:"pointer",fontWeight:600}}>Editar</button><span onClick={()=>ss(null)} style={{cursor:"pointer",color:"#7b8294",fontSize:10}}>{"\u2715"}</span></div></div>
<div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:10}}>
{[["Presup.",fm(sc.p),"#93bbfd"],["+Adic.",sc.a>0?fm(sc.a):"\u2014",sc.a>0?"#4ade80":"#4a5060"],["-Ded.",sc.x>0?fm(sc.x):"\u2014",sc.x>0?"#f87171":"#4a5060"],["Vigente",fm(sc.mv),"#e2e8f0"]].map(([l,vl,c])=>(<div key={l}><div style={{fontSize:9,fontWeight:600,color:"#7b8294",marginBottom:2}}>{l}</div><div style={{fontSize:12,fontWeight:700,color:c}}>{vl}</div></div>))}
</div>
<div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:8}}>
{[["Facturado",fm(sc.tF)+" ("+fp(sc.pF)+")","#c4b5fd"],["Cobrado",fm(sc.cN+sc.cD)+" ("+fp(sc.pCo)+")","#4ade80"],["Pendiente",fm(sc.pC),"#fbbf24"]].map(([l,vl,c])=>(<div key={l}><div style={{fontSize:9,fontWeight:600,color:"#7b8294",marginBottom:2}}>{l}</div><div style={{fontSize:11,fontWeight:600,color:c}}>{vl}</div></div>))}
</div>
<OB f={sc.pF} c={sc.pCo}/>
{sc.px.length>0&&<><div style={{fontSize:11,fontWeight:700,color:"#e8eaf0",margin:"10px 0 5px"}}>Pagos</div>
<table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}><thead><tr><th style={S.th}>Tipo</th><th style={tR}>Bruto</th><th style={tR}>Neto</th><th style={S.th}>P.Neto</th><th style={S.th}>R.Neto</th><th style={{...S.th,textAlign:"center"}}>Est.N</th><th style={S.th}>P.Detrac</th><th style={S.th}>R.Detrac</th><th style={{...S.th,textAlign:"center"}}>Est.D</th></tr></thead>
<tbody>{sc.px.map((p,i)=>{const vc=p.s==="Pendiente"&&p.fp<T;return(<tr key={i}><td style={{...S.td,color:"#d8dce6"}}>{p.t}</td><td style={{...dR,color:"#93bbfd"}}>{fm(p.b)}</td><td style={{...dR,color:"#4ade80"}}>{fm(p.n)}</td><td style={{...S.td,color:vc?"#f87171":"#93bbfd"}}>{fd(p.fp)}</td><td style={S.td}>{fd(p.fr)}</td><td style={{...S.td,textAlign:"center"}}><B s={vc?"Vencido":p.s}/></td><td style={{...S.td,color:"#93bbfd"}}>{fd(p.fpd)}</td><td style={S.td}>{fd(p.frd)}</td><td style={{...S.td,textAlign:"center",opacity:p.dt>0?1:0.3}}>{p.dt>0?<B s={p.sd}/>:<span style={{color:"#4a5060"}}>—</span>}</td></tr>);})}</tbody></table></>}
{/* Adicionales / Deductivos */}
<div style={{borderTop:"1px solid #1e2030",marginTop:10,paddingTop:10}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
<span style={{fontSize:11,fontWeight:700,color:"#e8eaf0"}}>Adicionales / Deductivos</span>
<span onClick={()=>setShowAddAD(!showAddAD)} style={{padding:"3px 8px",background:showAddAD?"#1e2030":"#7c3aed20",color:"#c4b5fd",border:"1px solid #7c3aed40",borderRadius:4,fontSize:9,cursor:"pointer",fontWeight:600}}>{showAddAD?"\u2715 Cerrar":"+ Añadir"}</span>
</div>
{showAddAD&&<div style={{background:"#0d0e16",borderRadius:6,padding:10,marginBottom:8}}>
<div style={{display:"grid",gridTemplateColumns:"100px 1fr 90px 100px",gap:6,marginBottom:6}}>
<div><div style={fL}>Tipo</div><select value={adForm.tipo} onChange={e=>setAdForm(p=>({...p,tipo:e.target.value}))} style={fI}><option value="Adicional">Adicional</option><option value="Deductivo">Deductivo</option></select></div>
<div><div style={fL}>Descripción *</div><input value={adForm.descripcion} onChange={e=>setAdForm(p=>({...p,descripcion:e.target.value}))} placeholder="Concepto" style={fI}/></div>
<div><div style={fL}>Monto (S/) *</div><input type="number" step="0.01" value={adForm.monto} onChange={e=>setAdForm(p=>({...p,monto:e.target.value}))} placeholder="0.00" style={fI}/></div>
<div><div style={fL}>Fecha</div><input type="date" value={adForm.fecha} onChange={e=>setAdForm(p=>({...p,fecha:e.target.value}))} style={fI}/></div>
</div>
<div style={{display:"grid",gridTemplateColumns:"100px 1fr 1fr auto",gap:6}}>
<div><div style={fL}>Estado</div><select value={adForm.estado} onChange={e=>setAdForm(p=>({...p,estado:e.target.value}))} style={fI}><option value="Pendiente">Pendiente</option><option value="Aprobado">Aprobado</option><option value="Rechazado">Rechazado</option></select></div>
<div><div style={fL}>Documento</div><input value={adForm.documento} onChange={e=>setAdForm(p=>({...p,documento:e.target.value}))} placeholder="OC, carta, etc." style={fI}/></div>
<div><div style={fL}>Observación</div><input value={adForm.observacion} onChange={e=>setAdForm(p=>({...p,observacion:e.target.value}))} placeholder="Notas" style={fI}/></div>
<div style={{display:"flex",alignItems:"flex-end"}}><button onClick={()=>handleAddAD(sc.c)} disabled={savingAD} style={{padding:"6px 12px",background:"#7c3aed",color:"#fff",border:"none",borderRadius:4,fontSize:10,fontWeight:600,cursor:savingAD?"wait":"pointer",opacity:savingAD?0.6:1}}>{savingAD?"...":"Guardar"}</button></div>
</div>
</div>}
{sc.ad.length>0&&<table style={{width:"100%",borderCollapse:"collapse",fontSize:10,marginBottom:6}}><thead><tr>
<th style={{...S.th,fontSize:9}}>Tipo</th><th style={{...S.th,fontSize:9}}>Descripción</th><th style={{...tR,fontSize:9}}>Monto</th><th style={{...S.th,fontSize:9}}>Fecha</th><th style={{...S.th,fontSize:9,textAlign:"center"}}>Estado</th><th style={{...S.th,fontSize:9}}>Doc.</th><th style={{...S.th,fontSize:9}}>Obs.</th><th style={{...S.th,width:24,fontSize:9}}></th>
</tr></thead><tbody>{sc.ad.map((a,i)=>{const isAd=adVal(a,'tipo')==='Adicional';return(<tr key={i}>
<td style={S.td}>{eIAD(i,'tipo')?<select autoFocus value={editAD.v} onChange={e=>saveADField(a,'tipo',e.target.value)} onBlur={()=>setEditAD(null)} style={{...fI,fontSize:9,width:80,color:editAD.v==='Adicional'?"#4ade80":"#f87171"}}><option value="Adicional">Adicional</option><option value="Deductivo">Deductivo</option></select>:<span onClick={()=>dIAD(i,'tipo',adVal(a,'tipo'))} style={{cursor:"pointer",fontWeight:600,color:isAd?"#4ade80":"#f87171"}}>{adVal(a,'tipo')||'\u2014'}</span>}</td>
<td style={S.td}>{eIAD(i,'desc')?<input autoFocus value={editAD.v} onChange={e=>setEditAD(p=>({...p,v:e.target.value}))} onBlur={()=>saveADField(a,'desc',editAD.v)} onKeyDown={e=>e.key==='Enter'&&saveADField(a,'desc',editAD.v)} style={{...fI,fontSize:9}}/>:<span onClick={()=>dIAD(i,'desc',adVal(a,'desc'))} style={{cursor:"pointer",color:"#d8dce6"}}>{adVal(a,'desc')||'\u2014'}</span>}</td>
<td style={{...S.td,textAlign:"right"}}>{eIAD(i,'monto')?<input autoFocus type="number" step="0.01" value={editAD.v} onChange={e=>setEditAD(p=>({...p,v:e.target.value}))} onBlur={()=>saveADField(a,'monto',editAD.v)} onKeyDown={e=>e.key==='Enter'&&saveADField(a,'monto',editAD.v)} style={{...fI,fontSize:9,textAlign:"right",width:80}}/>:<span onClick={()=>dIAD(i,'monto',adVal(a,'monto'))} style={{cursor:"pointer",color:isAd?"#4ade80":"#f87171",fontWeight:600}}>{fm(adVal(a,'monto'))}</span>}</td>
<td style={S.td}>{eIAD(i,'fecha')?<input autoFocus type="date" value={editAD.v} onChange={e=>{saveADField(a,'fecha',e.target.value);}} style={{...fI,fontSize:9}} ref={el=>{if(el)try{el.showPicker();}catch{}}}/>:<span onClick={()=>dIAD(i,'fecha',adVal(a,'fecha'))} style={{cursor:"pointer",color:"#93bbfd"}}>{fd(adVal(a,'fecha'))}</span>}</td>
<td style={{...S.td,textAlign:"center"}}>{eIAD(i,'estado')?<select autoFocus value={editAD.v} onChange={e=>saveADField(a,'estado',e.target.value)} onBlur={()=>setEditAD(null)} style={{...fI,fontSize:9,color:sC[editAD.v]||"#9ca3af",background:sB[editAD.v]||"#101118",fontWeight:600,textAlign:"center"}} ref={el=>{if(el)try{el.showPicker();}catch{}}}><option value="Pendiente">Pendiente</option><option value="Aprobado">Aprobado</option><option value="Rechazado">Rechazado</option></select>:<span onClick={()=>dIAD(i,'estado',adVal(a,'estado'))} style={{cursor:"pointer"}}><B s={adVal(a,'estado')}/></span>}</td>
<td style={S.td}>{eIAD(i,'doc')?<input autoFocus value={editAD.v} onChange={e=>setEditAD(p=>({...p,v:e.target.value}))} onBlur={()=>saveADField(a,'doc',editAD.v)} onKeyDown={e=>e.key==='Enter'&&saveADField(a,'doc',editAD.v)} style={{...fI,fontSize:9}}/>:<span onClick={()=>dIAD(i,'doc',adVal(a,'doc'))} style={{cursor:"pointer",color:"#7b8294"}}>{adVal(a,'doc')||'\u2014'}</span>}</td>
<td style={S.td}>{eIAD(i,'obs')?<input autoFocus value={editAD.v} onChange={e=>setEditAD(p=>({...p,v:e.target.value}))} onBlur={()=>saveADField(a,'obs',editAD.v)} onKeyDown={e=>e.key==='Enter'&&saveADField(a,'obs',editAD.v)} style={{...fI,fontSize:9}}/>:<span onClick={()=>dIAD(i,'obs',adVal(a,'obs'))} style={{cursor:"pointer",color:"#7b8294"}}>{adVal(a,'obs')||'\u2014'}</span>}</td>
<td style={S.td}><span onClick={()=>delAD(a)} style={{cursor:"pointer",color:"#f87171",fontSize:11}}>{"\u2715"}</span></td>
</tr>);})}</tbody></table>}
{sc.ad.length>0&&<div style={{display:"flex",gap:16,fontSize:10,padding:"4px 0"}}>
<span style={{color:"#7b8294"}}>Adic. aprobados: <strong style={{color:"#4ade80"}}>{fm(sc.ad.filter(a=>(adVal(a,'tipo')==='Adicional')&&(adVal(a,'estado')==='Aprobado')).reduce((s,a)=>s+(adVal(a,'monto')||0),0))}</strong></span>
<span style={{color:"#7b8294"}}>Ded. aprobados: <strong style={{color:"#f87171"}}>{fm(sc.ad.filter(a=>(adVal(a,'tipo')==='Deductivo')&&(adVal(a,'estado')==='Aprobado')).reduce((s,a)=>s+(adVal(a,'monto')||0),0))}</strong></span>
</div>}
{!sc.ad.length&&!showAddAD&&<p style={{fontSize:10,color:"#4a5060",textAlign:"center",padding:6}}>Sin adicionales ni deductivos</p>}
</div>
{/* Documentos del proyecto */}
<div style={{borderTop:"1px solid #1e2030",marginTop:10,paddingTop:10}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
<span style={{fontSize:11,fontWeight:700,color:"#e8eaf0"}}>Documentos</span>
<div style={{display:"flex",gap:6}}>
<span onClick={()=>setQuickUpload({proyecto:sc.c,categoria:'Contratos'})} style={{padding:"3px 8px",background:"#7c3aed20",color:"#c4b5fd",border:"1px solid #7c3aed40",borderRadius:4,fontSize:9,cursor:"pointer",fontWeight:600}}>+ Documento</span>
<span onClick={()=>{setArchivoProyecto(sc.c);sv('ar');}} style={{padding:"3px 8px",background:"#1e2030",color:"#7b8294",border:"none",borderRadius:4,fontSize:9,cursor:"pointer"}}>Ver todos</span>
</div></div>
{docLoading?<div style={{fontSize:10,color:"#6b7280",padding:6}}>Cargando...</div>:
<div style={{display:"flex",flexWrap:"wrap",gap:5}}>{CATS_S.map(cat=>{const cnt=docCounts[sc.c]?.[cat.id]||0;return(
<div key={cat.id} onClick={()=>cnt>0?(() => {setArchivoProyecto(sc.c);sv('ar');})():setQuickUpload({proyecto:sc.c,categoria:cat.id})} style={{padding:"3px 7px",borderRadius:4,fontSize:9,cursor:"pointer",background:cnt>0?"#0b3018":"#101118",border:"1px solid "+(cnt>0?"#1a3d26":"#1e2030"),color:cnt>0?"#4ade80":"#4a5060"}}>{cat.i} {cat.s}{cnt>0?` (${cnt})`:''}</div>);})}</div>}
</div>
</Sec>}
<Sec title={sc?"Otros Proyectos":"Todos los Proyectos"} extra={<span style={{fontSize:9,color:"#7b8294"}}>{ps.filter(c=>!sc||c.c!==sc.c).length}</span>}>
<table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}><thead><tr><th style={S.th}>Cód</th><th style={S.th}>Cli</th><th style={S.th}>Desc.</th><th style={tR}>Vigente</th><th style={{...S.th,width:100}}>Avance</th><th style={S.th}>E.Com</th></tr></thead>
<tbody>{ps.filter(c=>!sc||c.c!==sc.c).map(c=>(<tr key={c.c} style={{cursor:"pointer"}} onClick={()=>ss(c.c)}><td style={{...S.td,color:"#c4b5fd",fontWeight:600,fontSize:10}}>{c.c}</td><td style={{...S.td,color:"#e8eaf0",fontWeight:600}}>{c.cl}</td><td style={S.td}>{c.d}</td><td style={{...dR,color:"#e2e8f0",fontWeight:600}}>{fm(c.mv)}</td><td style={S.td}><OB f={c.pF} c={c.pCo}/></td><td style={S.td}><B s={c.eC}/></td></tr>))}</tbody></table>
</Sec></div>);};

const Cxp=()=>{const estV=c=>{const s=cxpVal(c,'s');return s==='Pendiente'&&c.fv&&c.fv<T?'Vencido':s;};
const dEstVis=c=>{const hasMrd=(Number(cxpVal(c,'mrd'))||c.mrd)>0;if(!hasMrd)return'';const d=cxpVal(c,'dEst');const fvrd=cxpVal(c,'fvrd');return d==='Pendiente'&&fvrd&&fvrd<T?'Vencido':d;};
const provsU=[...new Set(cx.map(c=>c.pv))].filter(Boolean).sort();
const proysUP=[...new Set(cx.map(c=>c.pr))].filter(Boolean).sort();
const hasFiltP=cxpFilt.est||cxpFilt.proy||cxpFilt.pv;
const cxF=cx.filter(c=>{if(cxpFilt.est){const eN=estV(c);const eD=dEstVis(c);if(eN!==cxpFilt.est&&eD!==cxpFilt.est)return false;}if(cxpFilt.proy&&c.pr!==cxpFilt.proy)return false;if(cxpFilt.pv&&c.pv!==cxpFilt.pv)return false;return true;});
const srcP=hasFiltP?cxF:cx;
const compBg={RxH:'#7c3aed20',Boleta:'#22c55e20',Factura:'#3b82f620'};const compC={RxH:'#c4b5fd',Boleta:'#4ade80',Factura:'#60a5fa'};
const delCxP=async(c)=>{if(!window.confirm(`¿Eliminar pago de ${c.pv||'?'} — ${c.d||''} (${fm(c.b)})?`))return;try{if(!isDriveReady(ei)){requestDriveAccess(ei,async()=>{try{await deleteSheetRow('CxP',c.ri,ei);if(data.onRefresh)data.onRefresh();}catch(e){alert('Error: '+e.message);}});return;}await deleteSheetRow('CxP',c.ri,ei);if(data.onRefresh)data.onRefresh();}catch(e){alert('Error al eliminar: '+e.message);}};
// ── Agrupación de pagos recurrentes ──
const cxpGrps=(()=>{const m={};cxF.forEach(c=>{const mt=(c.d||'').match(/\((\d+)\/(\d+)\)\s*$/);if(!mt)return;const base=(c.d||'').replace(/\s*\(\d+\/\d+\)\s*$/,'').trim();const key=(c.pv||'')+'||'+base;if(!m[key])m[key]={pv:c.pv,desc:base,items:[],comp:c.comp,cc:c.cc,pr:c.pr,totalCuotas:parseInt(mt[2])};m[key].items.push({...c,cuota:parseInt(mt[1])});});return Object.entries(m).filter(([,g])=>g.items.length>1).map(([k,g])=>{g.items.sort((a,b)=>a.cuota-b.cuota);const pg=g.items.filter(c=>estV(c)==='Pagado').length;return{key:k,...g,pagados:pg};});})();
const bulkGrp=async(items,field,value)=>{const col=CXP_COL[field];if(col<0)return;items.forEach(c=>{setCxpEdits(prev=>({...prev,[c.ri+'_'+field]:value}));});const run=async()=>{for(const c of items){try{await updateCxPCell(c.ri,col,value||'',ei);}catch{}}if(data.onRefresh)data.onRefresh();};try{if(!isDriveReady(ei)){requestDriveAccess(ei,run);return;}await run();}catch{}};
return(<div>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:2}}>
<div style={{fontSize:16,fontWeight:800,color:"#fff"}}>CxP {"\u2014"} {eo.i} {eo.n}</div>
<button onClick={()=>{if(showCxPForm){setShowCxPForm(false);setCxpErr(null);}else{setCxpFm(emptyCxPForm);setShowCxPForm(true);setCxpErr(null);}}} style={{padding:"6px 14px",background:showCxPForm?"#1e2030":"#7c3aed",color:"#fff",border:"none",borderRadius:6,fontSize:11,fontWeight:600,cursor:"pointer"}}>
{showCxPForm?"\u2715 Cerrar":"+ Añadir Pago"}
</button></div>
<p style={{fontSize:11,color:"#7b8294",margin:"2px 0 14px"}}>{hasFiltP?cxF.length+" de "+cx.length+" registros (filtrado)":cx.length+" registros"} · click en celda para editar</p>
<Sec title="Resumen CxP">
<div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:8}}>
{[["Pagado",fm(srcP.filter(c=>estV(c)==="Pagado").reduce((s,c)=>s+c.n,0)),"#4ade80","#22c55e"],["Pendiente",fm(srcP.filter(c=>estV(c)==="Pendiente").reduce((s,c)=>s+c.n,0)),"#fbbf24","#f59e0b"],["Vencido",fm(srcP.filter(c=>estV(c)==="Vencido").reduce((s,c)=>s+c.n,0)),"#f87171","#ef4444"],["Programado",fm(srcP.filter(c=>estV(c)==="Programado").reduce((s,c)=>s+c.n,0)),"#60a5fa","#3b82f6"],["Total",fm(srcP.reduce((s,c)=>s+c.n,0)),"#c4b5fd","#7c3aed"]].map(([l,vl,c,a],i)=>(<div key={i} style={S.kc(a)}><div style={{fontSize:9.5,fontWeight:600,color:"#7b8294",marginBottom:3}}>{l}</div><div style={{fontSize:16,fontWeight:800,color:c}}>{vl}</div></div>))}
</div>
</Sec>

{showCxPForm&&<div style={{background:"#101118",border:"1px solid #7c3aed40",borderRadius:7,padding:16,marginBottom:14}}>
<div style={{fontSize:13,fontWeight:700,color:"#e8eaf0",marginBottom:12}}>Nuevo Pago</div>
{/* Fila 1: Proveedor info */}
<div style={{display:"grid",gridTemplateColumns:"140px 1fr 1fr 1fr",gap:10,marginBottom:10}}>
<div><div style={fL}>Doc. (RUC/DNI)</div><input value={cxpFm.documento} onChange={e=>ucf("documento",e.target.value)} placeholder="20XXXXXXXXX" style={fI}/></div>
<div><div style={fL}>Proveedor *</div><input value={cxpFm.proveedor} onChange={e=>ucf("proveedor",e.target.value)} placeholder="Nombre proveedor" style={fI}/></div>
<div><div style={fL}>Contacto</div><input value={cxpFm.contacto} onChange={e=>ucf("contacto",e.target.value)} placeholder="Email / teléfono" style={fI}/></div>
<div><div style={fL}>Centro Costo</div><select value={cxpFm.centroCosto} onChange={e=>ucf("centroCosto",e.target.value)} style={fI}><option value="">Seleccionar...</option>{CENTROS_COSTO.map(c=><option key={c} value={c}>{c}</option>)}</select></div>
</div>
{/* Fila 2: Descripción + Proyecto */}
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
<div><div style={fL}>Descripción</div><input value={cxpFm.descripcion} onChange={e=>ucf("descripcion",e.target.value)} placeholder="Concepto del pago" style={fI}/></div>
<div><div style={fL}>Proyecto (opcional)</div><select value={cxpFm.proyecto} onChange={e=>ucf("proyecto",e.target.value)} style={fI}><option value="">Sin proyecto</option>{pr.map(p=><option key={p.c} value={p.c}>{p.c} — {p.cl}</option>)}</select></div>
</div>
{/* Fila 3: Comprobante + Montos */}
<div style={{display:"grid",gridTemplateColumns:"120px 120px 1fr auto 120px",gap:10,marginBottom:10,alignItems:"end"}}>
<div><div style={fL}>Comprobante</div><select value={cxpFm.comprobante} onChange={e=>{ucf("comprobante",e.target.value);if(e.target.value==='Boleta'){ucf("afecto","No");ucf("conIgv",false);}if(e.target.value==='RxH')ucf("conIgv",false);}} style={fI}>{COMP_TIPOS.map(t=><option key={t} value={t}>{t}</option>)}</select></div>
<div><div style={fL}>Código</div><input value={cxpFm.codigo} onChange={e=>ucf("codigo",e.target.value)} placeholder="E001-XX" style={fI}/></div>
<div><div style={fL}>Monto Base (S/) *</div><input type="number" step="0.01" value={cxpFm.bruto} onChange={e=>ucf("bruto",e.target.value)} placeholder="0.00" style={fI}/></div>
{cxpFm.comprobante==='Factura'&&<label style={{display:"flex",alignItems:"center",gap:5,cursor:"pointer",padding:"7px 0"}}><input type="checkbox" checked={cxpFm.conIgv} onChange={e=>ucf("conIgv",e.target.checked)}/><span style={{fontSize:10,color:"#93bbfd",fontWeight:600}}>con IGV 18%</span></label>}
<div><div style={fL}>Afecto Ret/Det</div><select value={cxpFm.afecto} onChange={e=>ucf("afecto",e.target.value)} style={fI} disabled={cxpFm.comprobante==='Boleta'}><option value="No">No</option><option value="Si">Sí</option></select></div>
</div>
{(cxpFm.afecto==='Si'||cxpFm.afecto==='Sí')&&cxpFm.comprobante==='Factura'&&<div style={{display:"grid",gridTemplateColumns:"100px 1fr",gap:10,marginBottom:10}}>
<div><div style={fL}>% Detracción</div><select value={cxpFm.pctDet} onChange={e=>ucf("pctDet",e.target.value)} style={fI}>{DET_PCTS.map(p=><option key={p} value={p}>{p}%</option>)}</select></div>
<div></div>
</div>}
{/* Fila 4: Fechas */}
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 120px",gap:10,marginBottom:10}}>
<div><div style={fL}>Fecha Emisión</div><input type="date" value={cxpFm.fechaEmision} onChange={e=>ucf("fechaEmision",e.target.value)} onFocus={e=>{try{e.target.showPicker()}catch{}}} style={fI}/></div>
<div><div style={fL}>Fecha Vencimiento</div><input type="date" value={cxpFm.fechaVenc} onChange={e=>ucf("fechaVenc",e.target.value)} onFocus={e=>{try{e.target.showPicker()}catch{}}} style={fI}/></div>
<div><div style={fL}>Tipo</div><select value={cxpFm.tipo} onChange={e=>ucf("tipo",e.target.value)} style={fI}><option value="unico">Pago único</option><option value="recurrente">Recurrente</option></select></div>
<div><div style={fL}>Fuente Pago</div><select value={cxpFm.fuente} onChange={e=>ucf("fuente",e.target.value)} style={{...fI,color:cxpFm.fuente==='BN'?'#f87171':'#4ade80',fontWeight:600}}><option value="" style={{color:"#4ade80"}}>Cta. Libre</option><option value="BN" style={{color:"#f87171"}}>Detracciones BN</option></select></div>
</div>
{/* Recurrente options */}
{cxpFm.tipo==='recurrente'&&<div style={{display:"grid",gridTemplateColumns:"1fr 80px 1fr 1fr",gap:10,marginBottom:10}}>
<div><div style={fL}>Frecuencia</div><select value={cxpFm.frecuencia} onChange={e=>ucf("frecuencia",e.target.value)} style={fI}><option value="mensual">Mensual</option><option value="quincenal">Quincenal</option><option value="semanal">Semanal</option></select></div>
<div><div style={fL}>Cuotas</div><input type="number" min="1" value={cxpFm.cuotas} onChange={e=>ucf("cuotas",e.target.value)} style={fI}/></div>
<div></div><div></div>
</div>}
{/* Preview cálculos */}
{cxpBase>0&&<div style={{fontSize:10,color:"#7b8294",marginBottom:8,padding:"8px 10px",background:"#0d0e16",borderRadius:4,display:"flex",gap:16,flexWrap:"wrap"}}>
{cxpFm.conIgv&&cxpFm.comprobante==='Factura'&&<span>Base: <strong style={{color:"#7b8294"}}>{fm(cxpBase)}</strong></span>}
<span>Bruto{cxpFm.conIgv?' (con IGV)':''}: <strong style={{color:"#93bbfd"}}>{fm(cxpBruto)}</strong></span>
{cxpRetDet>0&&<span>{cxpFm.comprobante==='RxH'?'Retención 8%':'Detracción '+cxpFm.pctDet+'%'}: <strong style={{color:"#f87171"}}>{fm(cxpRetDet)}</strong></span>}
<span>Neto: <strong style={{color:"#4ade80"}}>{fm(cxpNeto)}</strong></span>
{cxpFm.tipo==='recurrente'&&Number(cxpFm.cuotas)>1&&<span>| <strong style={{color:"#c4b5fd"}}>{cxpFm.cuotas} cuotas</strong> ({cxpFm.frecuencia})</span>}
</div>}
{cxpErr&&<div style={{color:"#fca5a5",fontSize:11,marginBottom:4}}>{cxpErr}</div>}
<div style={{display:"flex",justifyContent:"flex-end",gap:8}}>
<button onClick={()=>{setCxpFm(emptyCxPForm);setShowCxPForm(false);}} style={{padding:"7px 16px",background:"#1e2030",color:"#9ca3af",border:"none",borderRadius:5,fontSize:11,cursor:"pointer"}}>Cancelar</button>
<button onClick={handleSaveCxP} disabled={savingCxP} style={{padding:"7px 20px",background:"#7c3aed",color:"#fff",border:"none",borderRadius:5,fontSize:11,fontWeight:600,cursor:savingCxP?"wait":"pointer",opacity:savingCxP?0.6:1}}>{savingCxP?"Guardando...":"Guardar"}</button>
</div>
</div>}

<Sec title="Detalle CxP" extra={<span style={{fontSize:9,color:"#7b8294"}}>{cxF.length} de {cx.length}</span>}>
<div style={{padding:"8px 0 8px",display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginBottom:8}}>
<div style={{display:"flex",gap:4}}>
{[["","Todos","#9ca3af","#1e2030"],["Pagado","Pagado","#4ade80","#0b3018"],["Pendiente","Pend.","#fbbf24","#2d2208"],["Vencido","Venc.","#f87171","#2d0808"],["Programado","Prog.","#60a5fa","#0e1828"],["Anulado","Anul.","#9ca3af","#1a1a1a"]].map(([fv,l,c,bg])=>(<span key={fv} onClick={()=>setCxpFilt(f=>({...f,est:f.est===fv?'':fv}))} style={{padding:"3px 8px",borderRadius:10,fontSize:9,fontWeight:600,cursor:"pointer",background:cxpFilt.est===fv?bg:"transparent",color:cxpFilt.est===fv?c:"#4a5060",border:"1px solid "+(cxpFilt.est===fv?c+"40":"#1e2030")}}>{l}</span>))}
</div>
<select value={cxpFilt.pv} onChange={e=>setCxpFilt(f=>({...f,pv:e.target.value}))} style={{background:"#101118",border:"1px solid #1e2030",borderRadius:5,color:"#c0c8d8",fontSize:9.5,padding:"3px 6px",cursor:"pointer"}}>
<option value="">Proveedor</option>{provsU.map(p=><option key={p} value={p}>{p}</option>)}
</select>
<select value={cxpFilt.proy} onChange={e=>setCxpFilt(f=>({...f,proy:e.target.value}))} style={{background:"#101118",border:"1px solid #1e2030",borderRadius:5,color:"#c0c8d8",fontSize:9.5,padding:"3px 6px",cursor:"pointer"}}>
<option value="">Proyecto</option>{proysUP.map(p=><option key={p} value={p}>{p}</option>)}
</select>
{hasFiltP&&<span onClick={()=>setCxpFilt({est:'',proy:'',pv:''})} style={{fontSize:9,color:"#f87171",cursor:"pointer"}}>Limpiar</span>}
</div>
<table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}><thead><tr><th style={S.th}>Tipo</th><th style={S.th}>Proveedor</th><th style={S.th}>Desc.</th><th style={S.th}>C.Costo</th><th style={tR}>Bruto</th><th style={tR}>Ret/Det</th><th style={tR}>Neto</th><th style={S.th}>Venc.</th><th style={S.th}>F.Real</th><th style={{...S.th,textAlign:"center"}}>Días</th><th style={{...S.th,textAlign:"center"}}>Est.</th><th style={S.th}>F.Prog.R/D</th><th style={S.th}>F.Real.R/D</th><th style={{...S.th,textAlign:"center"}}>Días</th><th style={{...S.th,textAlign:"center"}}>Est.R/D</th><th style={S.th}>Proy</th><th style={{...S.th,textAlign:"center"}} title="Fuente de Pago: CL=Cuenta Libre, BN=Detracciones BN, Lib=Retención desde Cta.Libre">Fuente</th><th style={{...S.th,width:40}}></th></tr></thead>
<tbody>{cxF.map((c,i)=>{const pSt=estV(c);const compV=cxpVal(c,'comp')||c.comp;const hasMrd=(Number(cxpVal(c,'mrd'))||c.mrd)>0;const dEstV=cxpVal(c,'dEst');const fvrdV=cxpVal(c,'fvrd');const vcD=hasMrd&&dEstV==='Pendiente'&&fvrdV&&fvrdV<T;const dEstShow=hasMrd?(vcD?'Vencido':dEstV):'';return(<tr key={i}>
{/* Tipo — select */}
<td style={{...S.td,cursor:"pointer"}} onClick={()=>!eIP(i,'comp')&&dIP(i,'comp',compV)}>{eIP(i,'comp')?<select autoFocus value={editCxP.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>{saveCxPField(c,'comp',e.target.value);}} onBlur={()=>setEditCxP(null)} style={{...fI,fontSize:9,padding:"3px 4px"}}>{COMP_TIPOS.map(t=><option key={t} value={t}>{t}</option>)}</select>:<span style={{padding:"2px 6px",borderRadius:4,fontSize:9,fontWeight:600,background:compBg[compV]||"#1e2030",color:compC[compV]||"#9ca3af"}}>{compV||"\u2014"}</span>}</td>
{/* Proveedor — text */}
<td style={{...S.td,color:"#e2e8f0",fontWeight:500,cursor:"pointer"}} onClick={()=>!eIP(i,'pv')&&dIP(i,'pv',cxpVal(c,'pv'))}>{eIP(i,'pv')?<input autoFocus value={editCxP.v} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if(editCxP.v!==c.pv)saveCxPField(c,'pv',editCxP.v);else setEditCxP(null);}} style={{...fI,fontSize:10,minWidth:100}}/>:cxpVal(c,'pv')}</td>
{/* Desc — text */}
<td style={{...S.td,cursor:"pointer"}} onClick={()=>!eIP(i,'d')&&dIP(i,'d',cxpVal(c,'d'))}>{eIP(i,'d')?<input autoFocus value={editCxP.v} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if(editCxP.v!==c.d)saveCxPField(c,'d',editCxP.v);else setEditCxP(null);}} style={{...fI,fontSize:10,minWidth:120}}/>:cxpVal(c,'d')}</td>
{/* C.Costo — select */}
<td style={{...S.td,fontSize:10,cursor:"pointer"}} onClick={()=>!eIP(i,'cc')&&dIP(i,'cc',cxpVal(c,'cc'))}>{eIP(i,'cc')?<select autoFocus value={editCxP.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>{saveCxPField(c,'cc',e.target.value);}} onBlur={()=>setEditCxP(null)} style={{...fI,fontSize:9,padding:"3px 4px"}}><option value="">—</option>{CENTROS_COSTO.map(cc=><option key={cc} value={cc}>{cc}</option>)}</select>:cxpVal(c,'cc')}</td>
{/* Bruto — number */}
<td style={{...dR,color:"#93bbfd",cursor:"pointer"}} onClick={()=>!eIP(i,'b')&&dIP(i,'b',String(c.b||0))}>{eIP(i,'b')?<input type="number" step="0.01" autoFocus value={editCxP.v} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{const nv=Number(editCxP.v)||0;if(nv!==c.b)saveCxPField(c,'b',nv);else setEditCxP(null);}} style={{...fI,fontSize:10,width:80,textAlign:"right"}}/>:fm(Number(cxpVal(c,'b'))||c.b)}</td>
{/* Ret/Det — number */}
<td style={{...dR,color:c.mrd>0?"#f87171":"#4a5060",cursor:"pointer"}} onClick={()=>!eIP(i,'mrd')&&dIP(i,'mrd',String(c.mrd||0))}>{eIP(i,'mrd')?<input type="number" step="0.01" autoFocus value={editCxP.v} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{const nv=Number(editCxP.v)||0;if(nv!==c.mrd)saveCxPField(c,'mrd',nv);else setEditCxP(null);}} style={{...fI,fontSize:10,width:70,textAlign:"right"}}/>:(Number(cxpVal(c,'mrd'))||c.mrd)>0?fm(Number(cxpVal(c,'mrd'))||c.mrd):"\u2014"}</td>
{/* Neto — number */}
<td style={{...dR,color:"#4ade80",fontWeight:600,cursor:"pointer"}} onClick={()=>!eIP(i,'n')&&dIP(i,'n',String(c.n||0))}>{eIP(i,'n')?<input type="number" step="0.01" autoFocus value={editCxP.v} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{const nv=Number(editCxP.v)||0;if(nv!==c.n)saveCxPField(c,'n',nv);else setEditCxP(null);}} style={{...fI,fontSize:10,width:80,textAlign:"right"}}/>:fm(Number(cxpVal(c,'n'))||c.n)}</td>
{/* Venc — date */}
<td style={{...S.td,color:pSt==="Vencido"?"#f87171":"#93bbfd",cursor:"pointer"}} onClick={()=>!eIP(i,'fv')&&dIP(i,'fv',cxpVal(c,'fv'))}>{eIP(i,'fv')?<input type="date" autoFocus value={editCxP.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if((editCxP.v||'')!==(c.fv||''))saveCxPField(c,'fv',editCxP.v);else setEditCxP(null);}} style={{...fI,fontSize:10,width:120}}/>:fd(cxpVal(c,'fv'))}</td>
{/* F.Real — date (fecha real pago neto) */}
<td style={{...S.td,cursor:"pointer"}} onClick={()=>!eIP(i,'frp')&&dIP(i,'frp',cxpVal(c,'frp'))}>{eIP(i,'frp')?<input type="date" autoFocus value={editCxP.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if((editCxP.v||'')!==(c.frp||''))saveCxPField(c,'frp',editCxP.v);else setEditCxP(null);}} style={{...fI,fontSize:10,width:120}}/>:fd(cxpVal(c,'frp'))}</td>
{/* Días neto — calculated from fv */}
{(()=>{const fvV=cxpVal(c,'fv');const dias=fvV?dd(fvV,T):null;const vc=pSt==="Vencido";return <td style={{...S.td,textAlign:"center",fontSize:10,color:pSt==="Pagado"?"#4ade80":vc?"#f87171":dias!==null&&Math.abs(dias)<=7?"#fbbf24":"#4a5060"}}>{pSt==="Pagado"?"\u2713":vc&&dias!==null?"+"+dias:dias!==null?Math.abs(dias)+"d":"\u2014"}</td>;})()}
{/* Est — select */}
<td style={{...S.td,textAlign:"center",cursor:"pointer"}} onClick={()=>!eIP(i,'s')&&dIP(i,'s',cxpVal(c,'s')||'Pendiente')}>{eIP(i,'s')?<select autoFocus value={editCxP.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>saveCxPField(c,'s',e.target.value)} onBlur={()=>setEditCxP(null)} style={{...fI,fontSize:10,color:sC[editCxP.v]||"#9ca3af",background:sB[editCxP.v]||"#101118",fontWeight:600,textAlign:"center",cursor:"pointer"}}>{["Programado","Pendiente","Pagado","Anulado"].map(e=><option key={e} value={e} style={{background:"#101118",color:sC[e]}}>{e}</option>)}</select>:<B s={pSt}/>}</td>
{/* F.Prog.R/D — date */}
<td style={{...S.td,cursor:hasMrd?"pointer":"default",opacity:hasMrd?1:0.3}} onClick={()=>hasMrd&&!eIP(i,'fvrd')&&dIP(i,'fvrd',cxpVal(c,'fvrd'))}>{hasMrd&&eIP(i,'fvrd')?<input type="date" autoFocus value={editCxP.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if((editCxP.v||'')!==(c.fvrd||''))saveCxPField(c,'fvrd',editCxP.v);else setEditCxP(null);}} style={{...fI,fontSize:10,width:120}}/>:hasMrd?fd(cxpVal(c,'fvrd')):<span style={{color:"#4a5060"}}>{"\u2014"}</span>}</td>
{/* F.Real.R/D — date */}
<td style={{...S.td,cursor:hasMrd?"pointer":"default",opacity:hasMrd?1:0.3}} onClick={()=>hasMrd&&!eIP(i,'frrd')&&dIP(i,'frrd',cxpVal(c,'frrd'))}>{hasMrd&&eIP(i,'frrd')?<input type="date" autoFocus value={editCxP.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if((editCxP.v||'')!==(c.frrd||''))saveCxPField(c,'frrd',editCxP.v);else setEditCxP(null);}} style={{...fI,fontSize:10,width:120}}/>:hasMrd?fd(cxpVal(c,'frrd')):<span style={{color:"#4a5060"}}>{"\u2014"}</span>}</td>
{/* Días R/D — calculated from fvrd */}
{(()=>{if(!hasMrd)return<td style={{...S.td,textAlign:"center",color:"#4a5060",opacity:0.3}}>{"\u2014"}</td>;const dias=fvrdV?dd(fvrdV,T):null;return<td style={{...S.td,textAlign:"center",fontSize:10,color:dEstShow==="Pagado"?"#4ade80":vcD?"#f87171":dias!==null&&Math.abs(dias)<=7?"#fbbf24":"#4a5060"}}>{dEstShow==="Pagado"?"\u2713":vcD&&dias!==null?"+"+dias:dias!==null?Math.abs(dias)+"d":"\u2014"}</td>;})()}
{/* Est.R/D — select */}
<td style={{...S.td,textAlign:"center",cursor:hasMrd?"pointer":"default",opacity:hasMrd?1:0.3}} onClick={()=>hasMrd&&!eIP(i,'dEst')&&dIP(i,'dEst',dEstV||'Programado')}>{hasMrd&&eIP(i,'dEst')?<select autoFocus value={editCxP.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>saveCxPField(c,'dEst',e.target.value)} onBlur={()=>setEditCxP(null)} style={{...fI,fontSize:10,color:sC[editCxP.v]||"#9ca3af",background:sB[editCxP.v]||"#101118",fontWeight:600,textAlign:"center",cursor:"pointer"}}>{["Programado","Pendiente","Pagado","Anulado"].map(e=><option key={e} value={e} style={{background:"#101118",color:sC[e]}}>{e}</option>)}</select>:hasMrd?<B s={dEstShow}/>:<span style={{color:"#4a5060"}}>{"\u2014"}</span>}</td>
{/* Proy — select */}
<td style={{...S.td,color:cxpVal(c,'pr')?"#c4b5fd":"#4a5060",fontSize:10,cursor:"pointer"}} onClick={()=>!eIP(i,'pr')&&dIP(i,'pr',cxpVal(c,'pr'))}>{eIP(i,'pr')?<select autoFocus value={editCxP.v} onChange={e=>{saveCxPField(c,'pr',e.target.value);}} onBlur={()=>setEditCxP(null)} style={{...fI,fontSize:9,padding:"3px 4px"}}><option value="">—</option>{pr.map(p=><option key={p.c} value={p.c}>{p.c}</option>)}</select>:cxpVal(c,'pr')||"\u2014"}</td>
{/* Fuente Pago — inline select */}
<td style={{...S.td,textAlign:"center",cursor:"pointer"}} title="Fuente: de dónde sale el dinero para este pago" onClick={()=>!eIP(i,'fuente')&&dIP(i,'fuente',cxpVal(c,'fuente')||'')}>{eIP(i,'fuente')?<select autoFocus value={editCxP.v} onChange={e=>saveCxPField(c,'fuente',e.target.value)} onBlur={()=>setEditCxP(null)} style={{...fI,fontSize:8,padding:"2px 3px",color:editCxP.v==='BN'?'#f87171':'#4ade80',fontWeight:600}}><option value="">Cta. Libre</option><option value="BN">Detracc. BN</option><option value="Libre">Ret. desde CL</option></select>:<span style={{fontSize:8,fontWeight:700,color:(cxpVal(c,'fuente')||'')==='BN'?'#f87171':(cxpVal(c,'fuente')||'')==='Libre'?'#fb923c':'#4a5060'}}>{(cxpVal(c,'fuente')||'')==='BN'?'BN':(cxpVal(c,'fuente')||'')==='Libre'?'Lib':'CL'}</span>}</td>
{/* Adjuntar + Eliminar */}
<td style={{...S.td,textAlign:"center",padding:"4px"}}><span onClick={()=>setQuickUpload({proyecto:c.pr||null,categoria:'Comprobantes_Pago'})} style={{cursor:"pointer",fontSize:12,color:"#6b7280",opacity:0.7,marginRight:4}} title="Adjuntar">{"\u2197"}</span><span onClick={()=>delCxP(c)} style={{cursor:"pointer",fontSize:12,color:"#6b7280",opacity:0.5}} title="Eliminar">{"\u2715"}</span></td>
</tr>);})}</tbody></table>
</Sec>

{cxpGrps.length>0&&<Sec title="Pagos Recurrentes" extra={<span style={{fontSize:9,color:"#7b8294"}}>{cxpGrps.length} grupos</span>}>
<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))",gap:10,padding:"10px 0"}}>
{cxpGrps.map(g=>{const pend=g.items.filter(c=>estV(c)!=='Pagado'&&estV(c)!=='Anulado');const pct=g.totalCuotas>0?g.pagados/g.totalCuotas:0;const totalN=g.items.reduce((s,c)=>s+(Number(cxpVal(c,'n'))||c.n),0);return(<div key={g.key} onClick={()=>setSelGrp(g.key)} style={{background:"#101118",border:"1px solid "+(selGrp===g.key?"#7c3aed":"#1e2030"),borderRadius:7,padding:"10px 12px",cursor:"pointer"}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
<div style={{flex:1}}>
<div style={{fontSize:11,fontWeight:700,color:"#e2e8f0",marginBottom:2}}>{g.pv}</div>
<div style={{fontSize:9,color:"#7b8294"}}>{g.desc}</div>
</div>
<div style={{textAlign:"right",marginLeft:10}}>
<div style={{fontSize:13,fontWeight:800,color:"#c4b5fd"}}>{fm(totalN)}</div>
<div style={{fontSize:9,color:"#7b8294"}}>{fm(g.items[0]?.b||0)} c/u</div>
</div>
</div>
<div style={{display:"flex",alignItems:"center",gap:8,marginTop:6}}>
<div style={{flex:1,height:5,background:"#1e2030",borderRadius:3,overflow:"hidden"}}><div style={{height:"100%",width:pct*100+"%",background:"#22c55e",borderRadius:3}}/></div>
<span style={{fontSize:9,color:"#7b8294",whiteSpace:"nowrap"}}>{g.pagados}/{g.totalCuotas}</span>
{pend.length>0&&<span style={{fontSize:8,padding:"1px 5px",background:"#2d2208",color:"#fbbf24",borderRadius:8}}>{pend.length} pend.</span>}
</div>
</div>);})}
</div>
</Sec>}

{/* ── Panel detalle grupo recurrente ── */}
{(()=>{const gd=selGrp?cxpGrps.find(g=>g.key===selGrp):null;if(!gd)return null;
const pend=gd.items.filter(c=>estV(c)!=='Pagado'&&estV(c)!=='Anulado');
const totalB=gd.items.reduce((s,c)=>s+(Number(cxpVal(c,'b'))||c.b),0);const totalN=gd.items.reduce((s,c)=>s+(Number(cxpVal(c,'n'))||c.n),0);
const pct=gd.totalCuotas>0?gd.pagados/gd.totalCuotas:0;
return(<div style={{position:"fixed",top:0,left:0,right:0,bottom:0,background:"rgba(0,0,0,.6)",zIndex:200,display:"flex",justifyContent:"center",alignItems:"center"}} onClick={e=>{if(e.target===e.currentTarget)setSelGrp(null);}}>
<div style={{background:"#0d0e16",border:"1px solid #1e2030",borderRadius:10,width:"90%",maxWidth:800,maxHeight:"85vh",overflow:"auto",boxShadow:"0 8px 32px rgba(0,0,0,.5)"}}>
{/* Header */}
<div style={{padding:"16px 20px",borderBottom:"1px solid #1e2030",display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
<div>
<div style={{fontSize:15,fontWeight:800,color:"#fff",marginBottom:3}}>{gd.pv}</div>
<div style={{fontSize:11,color:"#7b8294"}}>{gd.desc}</div>
<div style={{display:"flex",gap:12,marginTop:8,fontSize:10}}>
<span style={{color:"#7b8294"}}>Tipo: <strong style={{color:compC[gd.comp]||"#9ca3af"}}>{gd.comp}</strong></span>
{gd.cc&&<span style={{color:"#7b8294"}}>C.Costo: <strong style={{color:"#e2e8f0"}}>{gd.cc}</strong></span>}
{gd.pr&&<span style={{color:"#7b8294"}}>Proy: <strong style={{color:"#c4b5fd"}}>{gd.pr}</strong></span>}
</div>
</div>
<span onClick={()=>setSelGrp(null)} style={{cursor:"pointer",fontSize:18,color:"#6b7280",padding:"0 4px"}}>{"\u2715"}</span>
</div>
{/* KPIs */}
<div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,padding:"12px 20px"}}>
<div style={S.kc("#22c55e")}><div style={{fontSize:9,fontWeight:600,color:"#7b8294",marginBottom:2}}>Pagados</div><div style={{fontSize:16,fontWeight:800,color:"#4ade80"}}>{gd.pagados}/{gd.totalCuotas}</div></div>
<div style={S.kc("#3b82f6")}><div style={{fontSize:9,fontWeight:600,color:"#7b8294",marginBottom:2}}>Total Bruto</div><div style={{fontSize:16,fontWeight:800,color:"#60a5fa"}}>{fm(totalB)}</div></div>
<div style={S.kc("#7c3aed")}><div style={{fontSize:9,fontWeight:600,color:"#7b8294",marginBottom:2}}>Total Neto</div><div style={{fontSize:16,fontWeight:800,color:"#c4b5fd"}}>{fm(totalN)}</div></div>
<div style={S.kc("#f59e0b")}><div style={{fontSize:9,fontWeight:600,color:"#7b8294",marginBottom:2}}>Pendientes</div><div style={{fontSize:16,fontWeight:800,color:"#fbbf24"}}>{pend.length}</div></div>
</div>
{/* Progress */}
<div style={{padding:"0 20px 12px",display:"flex",alignItems:"center",gap:10}}>
<div style={{flex:1,height:6,background:"#1e2030",borderRadius:3,overflow:"hidden"}}><div style={{height:"100%",width:pct*100+"%",background:"#22c55e",borderRadius:3,transition:"width .3s"}}/></div>
<span style={{fontSize:10,fontWeight:600,color:"#4ade80"}}>{(pct*100).toFixed(0)}%</span>
</div>
{/* Bulk actions */}
{pend.length>0&&<div style={{padding:"0 20px 12px",display:"flex",gap:8,alignItems:"center"}}>
<span style={{fontSize:10,color:"#7b8294",fontWeight:600}}>Acción masiva ({pend.length}):</span>
<button onClick={()=>bulkGrp(pend,'s','Pagado')} style={{padding:"5px 14px",background:"#0b3018",color:"#4ade80",border:"1px solid #4ade8040",borderRadius:5,fontSize:10,fontWeight:600,cursor:"pointer"}}>Marcar Pagado</button>
<button onClick={()=>bulkGrp(pend,'s','Pendiente')} style={{padding:"5px 14px",background:"#2d2208",color:"#fbbf24",border:"1px solid #fbbf2440",borderRadius:5,fontSize:10,fontWeight:600,cursor:"pointer"}}>Pendiente</button>
<button onClick={()=>bulkGrp(pend,'s','Anulado')} style={{padding:"5px 14px",background:"#1a1a1a",color:"#9ca3af",border:"1px solid #9ca3af40",borderRadius:5,fontSize:10,fontWeight:600,cursor:"pointer"}}>Anular</button>
</div>}
{/* Tabla detalle cuotas */}
<div style={{padding:"0 20px 16px"}}>
<table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}>
<thead><tr><th style={S.th}>#</th><th style={S.th}>Descripción</th><th style={tR}>Bruto</th><th style={tR}>Neto</th><th style={S.th}>F.Venc.</th><th style={S.th}>F.Real Pago</th><th style={{...S.th,textAlign:"center"}}>Estado</th><th style={S.th}>Proy</th><th style={{...S.th,width:28}}></th></tr></thead>
<tbody>{gd.items.map(c=>{const st=estV(c);const gk='g'+c.ri;return(<tr key={c.ri} style={{background:st==='Pagado'?'#0b301808':'transparent'}}>
<td style={{...S.td,color:"#7b8294",fontSize:10}}>({c.cuota}/{gd.totalCuotas})</td>
<td style={{...S.td,cursor:"pointer"}} onClick={()=>!eIP(gk,'d')&&dIP(gk,'d',cxpVal(c,'d'))}>{eIP(gk,'d')?<input autoFocus value={editCxP.v} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if(editCxP.v!==c.d)saveCxPField(c,'d',editCxP.v);else setEditCxP(null);}} style={{...fI,fontSize:11}}/>:cxpVal(c,'d')}</td>
<td style={{...dR,color:"#93bbfd",cursor:"pointer"}} onClick={()=>!eIP(gk,'b')&&dIP(gk,'b',String(c.b||0))}>{eIP(gk,'b')?<input type="number" step="0.01" autoFocus value={editCxP.v} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{const nv=Number(editCxP.v)||0;if(nv!==c.b)saveCxPField(c,'b',nv);else setEditCxP(null);}} style={{...fI,fontSize:11,width:90,textAlign:"right"}}/>:fm(Number(cxpVal(c,'b'))||c.b)}</td>
<td style={{...dR,color:"#4ade80",fontWeight:600,cursor:"pointer"}} onClick={()=>!eIP(gk,'n')&&dIP(gk,'n',String(c.n||0))}>{eIP(gk,'n')?<input type="number" step="0.01" autoFocus value={editCxP.v} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{const nv=Number(editCxP.v)||0;if(nv!==c.n)saveCxPField(c,'n',nv);else setEditCxP(null);}} style={{...fI,fontSize:11,width:90,textAlign:"right"}}/>:fm(Number(cxpVal(c,'n'))||c.n)}</td>
<td style={{...S.td,color:st==='Vencido'?"#f87171":"#93bbfd",cursor:"pointer"}} onClick={()=>!eIP(gk,'fv')&&dIP(gk,'fv',cxpVal(c,'fv'))}>{eIP(gk,'fv')?<input type="date" autoFocus value={editCxP.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if((editCxP.v||'')!==(c.fv||''))saveCxPField(c,'fv',editCxP.v);else setEditCxP(null);}} style={{...fI,fontSize:11,width:130}}/>:fd(cxpVal(c,'fv'))}</td>
<td style={{...S.td,cursor:"pointer"}} onClick={()=>!eIP(gk,'frp')&&dIP(gk,'frp',cxpVal(c,'frp'))}>{eIP(gk,'frp')?<input type="date" autoFocus value={editCxP.v} onFocus={e=>{try{e.target.showPicker()}catch{}}} onChange={e=>setEditCxP(prev=>({...prev,v:e.target.value}))} onBlur={()=>{if((editCxP.v||'')!==(c.frp||''))saveCxPField(c,'frp',editCxP.v);else setEditCxP(null);}} style={{...fI,fontSize:11,width:130}}/>:fd(cxpVal(c,'frp'))}</td>
<td style={{...S.td,textAlign:"center",cursor:"pointer"}} onClick={()=>!eIP(gk,'s')&&dIP(gk,'s',cxpVal(c,'s')||'Programado')}>{eIP(gk,'s')?<select autoFocus value={editCxP.v} onChange={e=>saveCxPField(c,'s',e.target.value)} onBlur={()=>setEditCxP(null)} style={{...fI,fontSize:11,color:sC[editCxP.v]||"#9ca3af",background:sB[editCxP.v]||"#101118",fontWeight:600,textAlign:"center",cursor:"pointer"}}>{["Programado","Pendiente","Pagado","Anulado"].map(e=><option key={e} value={e} style={{background:"#101118",color:sC[e]}}>{e}</option>)}</select>:<B s={st}/>}</td>
<td style={{...S.td,color:cxpVal(c,'pr')?"#c4b5fd":"#4a5060",fontSize:10,cursor:"pointer"}} onClick={()=>!eIP(gk,'pr')&&dIP(gk,'pr',cxpVal(c,'pr'))}>{eIP(gk,'pr')?<select autoFocus value={editCxP.v} onChange={e=>{saveCxPField(c,'pr',e.target.value);}} onBlur={()=>setEditCxP(null)} style={{...fI,fontSize:10}}><option value="">{"\u2014"}</option>{pr.map(p=><option key={p.c} value={p.c}>{p.c}</option>)}</select>:cxpVal(c,'pr')||"\u2014"}</td>
<td style={{...S.td,textAlign:"center",padding:4}}><span onClick={()=>delCxP(c)} style={{cursor:"pointer",fontSize:12,color:"#6b7280",opacity:0.5}} title="Eliminar">{"\u2715"}</span></td>
</tr>);})}</tbody>
<tfoot><tr><td style={{...S.td,fontWeight:700,color:"#7b8294"}} colSpan={2}>Totales</td><td style={{...dR,fontWeight:700,color:"#93bbfd"}}>{fm(totalB)}</td><td style={{...dR,fontWeight:700,color:"#4ade80"}}>{fm(totalN)}</td><td colSpan={5}></td></tr></tfoot>
</table>
</div>
</div>
</div>);})()}

</div>);};

const nv=[["da","Dashboard"],["cf","Flujo Caja"],["al","Alertas"],["ct","Proyectos"],["cc","CxC"],["cx","CxP"],["ar","Archivos"],["bk","Backups"],["tk","Tickets"]];
return(<div style={{display:"flex",width:"100%",height:"100%",overflow:"hidden",background:"#090a0f",fontFamily:"system-ui,sans-serif",color:"#c0c8d8",fontSize:13}}>
<div style={{width:170,background:"#0c0d13",borderRight:"1px solid #1e2030",display:"flex",flexDirection:"column",flexShrink:0,position:"relative",zIndex:10}}>
<div style={{padding:"13px 10px 8px"}}><div style={{fontSize:9,color:"#6b7280"}}>Control Financiero</div></div>
<div style={{position:"relative",margin:"0 7px 8px"}}><div onClick={()=>sd(!dp)} style={{display:"flex",alignItems:"center",gap:5,padding:"7px 8px",background:"#101118",border:"1px solid "+eo.c+"35",borderRadius:6,cursor:"pointer"}}><span style={{width:6,height:6,borderRadius:"50%",background:eo.c}}/><div style={{flex:1,fontSize:10,fontWeight:700,color:eo.cl}}>{eo.i} {eo.n}</div><span style={{color:"#6b7280",fontSize:7}}>{"\u25BC"}</span></div>
{dp&&<div style={{position:"absolute",top:"100%",left:0,right:0,marginTop:2,background:"#101118",border:"1px solid #1e2030",borderRadius:6,overflow:"hidden",zIndex:999}}>{emFilt.map(e=>(<div key={e.id} onClick={()=>{se(e.id);sd(false);ss(null);}} style={{display:"flex",alignItems:"center",gap:5,padding:"7px 8px",cursor:"pointer",background:ei===e.id?e.c+"14":"transparent",borderBottom:"1px solid #151620"}}><span style={{width:6,height:6,borderRadius:"50%",background:e.c}}/><span style={{fontSize:10,fontWeight:ei===e.id?700:400,color:ei===e.id?e.cl:"#9ca3af"}}>{e.i} {e.n}</span></div>))}</div>}</div>
<nav style={{flex:1}}>{nv.map(([id,l])=>(<div key={id} onClick={()=>sv(id)} style={{padding:"7px 10px",fontSize:11,fontWeight:v===id?600:400,color:v===id?"#fff":"#6b7280",background:v===id?"#14151e":"transparent",borderLeft:v===id?"2px solid "+eo.c:"2px solid transparent",cursor:"pointer"}}>{l}{id==="al"&&hA>0&&<span style={{marginLeft:5,background:"#7f1d1d",color:"#fca5a5",fontSize:9,padding:"1px 4px",borderRadius:6}}>{hA}</span>}{id==="cf"&&<span style={{marginLeft:5,fontSize:9,color:concSt==="ok"?"#4ade80":concSt==="minor"?"#fbbf24":concSt==="bad"?"#f87171":"#6b7280"}}>{"\u25CF"}</span>}</div>))}</nav>
<div style={{padding:"8px",borderTop:"1px solid #1e2030",display:"flex",flexDirection:"column",gap:6}}><div onClick={()=>{if(data.onOpenTicket)data.onOpenTicket();}} style={{padding:"10px 0",background:"linear-gradient(135deg,#1a1028,#1e1235)",border:"1px solid #7c3aed40",borderRadius:7,color:"#e2e4e9",fontSize:11,cursor:"pointer",fontWeight:700,textAlign:"center",transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="linear-gradient(135deg,#251540,#2d1a4a)";e.currentTarget.style.borderColor="#7c3aed";}} onMouseLeave={e=>{e.currentTarget.style.background="linear-gradient(135deg,#1a1028,#1e1235)";e.currentTarget.style.borderColor="#7c3aed40";}} title="Reportar ticket (Ctrl+Shift+B)">{"\u2691"} Reportar Ticket</div><div onClick={()=>{if(data.onToggleChat)data.onToggleChat();}} style={{padding:"10px 0",background:"linear-gradient(135deg,#0f1a2e,#121d35)",border:"1px solid #3b82f640",borderRadius:7,color:"#e2e4e9",fontSize:11,cursor:"pointer",fontWeight:700,textAlign:"center",transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="linear-gradient(135deg,#152540,#1a2d4a)";e.currentTarget.style.borderColor="#3b82f6";}} onMouseLeave={e=>{e.currentTarget.style.background="linear-gradient(135deg,#0f1a2e,#121d35)";e.currentTarget.style.borderColor="#3b82f640";}} title="Asistente IA">{"\u2B21"} Chat IA</div></div>
<div style={{padding:"7px 10px",borderTop:"1px solid #1e2030",fontSize:9,color:data.isDemo?"#f59e0b":"#4ade80"}}>{"\u25CF"} {data.isDemo?"Datos Demo":"Google Sheets"}</div>
</div>
<main style={{flex:1,padding:"14px 18px",overflow:"auto",minHeight:0}} onClick={()=>dp&&sd(false)}>
{v==="da"&&Da()}{v==="al"&&Al()}{v==="cf"&&CF()}{v==="cc"&&Cxc()}{v==="ct"&&Ct()}{v==="cx"&&Cxp()}{v==="ar"&&<Archivos empresaId={ei} empresaNombre={eo.n} proyectos={pr} defaultProyecto={archivoProyecto}/>}{v==="bk"&&<Backups empresaId={ei} onRefresh={data.onRefresh}/>}{v==="tk"&&<TicketsView empresaId={ei} onRefresh={data.onRefresh}/>}
</main>
{quickUpload&&<QuickUpload empresaId={ei} empresaNombre={eo.n} proyecto={quickUpload.proyecto} proyectos={pr} categoria={quickUpload.categoria} onClose={()=>setQuickUpload(null)} onUploaded={()=>{if(quickUpload.proyecto&&sel===quickUpload.proyecto){setDocLoading(true);listProjectFiles(eo.n,sel,ei).then(files=>{const counts={};for(const[cat,arr]of Object.entries(files))counts[cat]=arr.length;setDocCounts(prev=>({...prev,[sel]:counts}));}).catch(()=>{}).finally(()=>setDocLoading(false));}}}/>}
</div>);
}
