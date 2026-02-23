import { useState, useMemo } from "react";
import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, BarChart, ReferenceLine } from "recharts";
import Conciliacion from "./Conciliacion";

const fm=n=>n==null?"\u2014":(n<0?"-S/":"S/")+Math.abs(n).toLocaleString("es-PE",{minimumFractionDigits:0});
const fd=d=>{if(!d)return"\u2014";const s=d.split("-");return s.length>=3?s[2]+"/"+s[1]:d;};
const MESES=["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];

const getWeekKey=d=>{const dt=new Date(d);const y=dt.getFullYear();const jan1=new Date(y,0,1);const days=Math.floor((dt-jan1)/864e5);const w=Math.ceil((days+jan1.getDay()+1)/7);return y+"-W"+String(w).padStart(2,"0");};
const bucketKey=(d,g)=>{if(!d)return null;if(g==="diario")return d;if(g==="semanal")return getWeekKey(d);return d.slice(0,7);};
const bucketLabel=(k,g)=>{if(!k)return"";if(g==="diario"){const p=k.split("-");return p[2]+"/"+p[1];}if(g==="semanal"){const w=k.split("-W")[1];return"S"+w;}const[y,m]=k.split("-");return MESES[parseInt(m)-1]+" "+y.slice(2);};

const CTip=({active,payload,label})=>{if(!active||!payload?.length)return null;return(<div style={{background:"#101118",border:"1px solid #1e2030",borderRadius:6,padding:"8px 12px",fontSize:10,boxShadow:"0 4px 12px rgba(0,0,0,.5)",maxWidth:280}}>{label&&<div style={{color:"#e8eaf0",fontWeight:600,marginBottom:4}}>{label}</div>}{payload.filter(p=>p.value!==0).map((p,i)=>(<div key={i} style={{color:p.color||p.fill||"#9ca3af",marginBottom:2}}>{p.name}: <strong>{fm(p.value)}</strong></div>))}</div>);};

const CC_PAL=["#4ade80","#60a5fa","#fbbf24","#f87171","#c084fc","#fb923c","#22d3ee","#a3e635"];

const Sec=({title,children,defaultOpen=true,extra})=>{const[open,setOpen]=useState(defaultOpen);return(<div style={{background:"#101118",border:"1px solid #1e2030",borderRadius:7,marginBottom:10,overflow:"hidden"}}><div onClick={()=>setOpen(!open)} style={{padding:"8px 12px",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"space-between",borderBottom:open?"1px solid #1e2030":"none",background:"#0d0e16"}}><span style={{fontSize:11,fontWeight:700,color:"#e8eaf0"}}>{title}</span><div style={{display:"flex",alignItems:"center",gap:8}}>{extra}<span style={{fontSize:9,color:"#6b7280",transform:open?"rotate(0)":"rotate(-90deg)",transition:"transform .2s",display:"inline-block"}}>{"\u25BC"}</span></div></div>{open&&<div style={{padding:12,overflowX:"auto"}}>{children}</div>}</div>);};

export default function FlujoCaja({data,empresaId,flujoMode="libre",bancosData,onSaveBanco}){
const ei=empresaId;
const[gran,setGran]=useState("mensual");
const[anio,setAnio]=useState(()=>new Date().getFullYear());
const[mesIni,setMesIni]=useState(1);
const[mesFin,setMesFin]=useState(()=>new Date().getMonth()+1);
const[chartMode,setChartMode]=useState("periodo");
const[ccMode,setCcMode]=useState("resumen");
const[filtTipo,setFiltTipo]=useState("");
const[filtRP,setFiltRP]=useState("");
const isDet=flujoMode==="detracciones";

const PR=data.proyectos||[];
const PG=data.cobros||[];
const CP=data.pagos||[];

// Map proyecto → tipo servicio (used as CC for CxC)
const proyMap=useMemo(()=>{const m={};PR.forEach(r=>{if(r[1]===ei)m[r[0]]={cl:r[2],ts:r[10]||""};});return m;},[PR,ei]);

// Unified items: branched by flujoMode, considers fuente pago (r[19])
const items=useMemo(()=>{
const out=[];
const mrdCalc=r=>{const af=r[15];const isAf=af==="Si"||af==="Sí";return r[11]||(isAf&&r[4]>0&&r[5]>0&&r[4]>r[5]?Math.round((r[4]-r[5])*100)/100:0);};
if(isDet){
// CxC detracciones (ingresos BN)
PG.filter(r=>r[0]===ei&&r[5]>0).forEach(r=>{
const est=r[12]||(r[5]>0?"Programado":"");if(!est||est==="Anulado")return;
const real=est==="Pagado";const fecha=real?r[11]:r[10];if(!fecha)return;
const pry=proyMap[r[2]]||{};
out.push({dir:"in",real,fecha,monto:r[5],concepto:r[2]?r[2]+" \u2014 "+r[3]:r[3],cc:pry.ts||"Sin asignar",pr:r[2]||"",estado:est,tipo:"Det."});
});
// CxP retenciones from BN (fuente != "Libre")
CP.filter(r=>r[0]===ei&&(r[19]||'')!=="Libre").forEach(r=>{
const mrd=mrdCalc(r);if(!mrd||mrd<=0)return;
const est=r[14]||(mrd>0?"Programado":"");if(!est||est==="Anulado")return;
const real=est==="Pagado";const fecha=real?r[18]:r[17];if(!fecha)return;
out.push({dir:"out",real,fecha,monto:mrd,concepto:r[1]?r[1]+" \u2014 "+(r[2]||"").slice(0,50):r[2]||"",cc:r[3]||"Sin asignar",pr:r[9]||"",estado:est,tipo:"Ret."});
});
// CxP neto from BN (fuente = "BN" — tributos)
CP.filter(r=>r[0]===ei&&r[19]==="BN"&&r[7]!=="Anulado").forEach(r=>{
const real=r[7]==="Pagado";const fecha=real?r[16]:r[6];if(!fecha)return;
out.push({dir:"out",real,fecha,monto:r[5]||0,concepto:r[1]?r[1]+" \u2014 "+(r[2]||"").slice(0,50):r[2]||"",cc:r[3]||"Sin asignar",pr:r[9]||"",estado:r[7],tipo:"Tributo"});
});
}else{
// CxC neto (ingresos Cuenta Libre)
PG.filter(r=>r[0]===ei&&r[9]!=="Anulado").forEach(r=>{
const real=r[9]==="Pagado";const fecha=real?r[8]:r[7];if(!fecha)return;
const pry=proyMap[r[2]]||{};
out.push({dir:"in",real,fecha,monto:r[6]||0,concepto:r[2]?r[2]+" \u2014 "+r[3]:r[3],cc:pry.ts||"Sin asignar",pr:r[2]||"",estado:r[9],tipo:"CxC"});
});
// CxP neto from Cuenta Libre (fuente != "BN")
CP.filter(r=>r[0]===ei&&r[7]!=="Anulado"&&(r[19]||'')!=="BN").forEach(r=>{
const real=r[7]==="Pagado";const fecha=real?r[16]:r[6];if(!fecha)return;
out.push({dir:"out",real,fecha,monto:r[5]||0,concepto:r[1]?r[1]+" \u2014 "+(r[2]||"").slice(0,50):r[2]||"",cc:r[3]||"Sin asignar",pr:r[9]||"",estado:r[7],tipo:"CxP"});
});
// CxP retenciones from Cuenta Libre (fuente = "Libre")
CP.filter(r=>r[0]===ei&&r[19]==="Libre").forEach(r=>{
const mrd=mrdCalc(r);if(!mrd||mrd<=0)return;
const est=r[14]||(mrd>0?"Programado":"");if(!est||est==="Anulado")return;
const real=est==="Pagado";const fecha=real?r[18]:r[17];if(!fecha)return;
out.push({dir:"out",real,fecha,monto:mrd,concepto:r[1]?r[1]+" (Ret.) \u2014 "+(r[2]||"").slice(0,50):r[2]||"",cc:r[3]||"Sin asignar",pr:r[9]||"",estado:est,tipo:"Ret.CL"});
});
}return out;
},[PG,CP,ei,proyMap,isDet]);

const years=useMemo(()=>{const s=new Set(items.map(i=>+i.fecha?.slice(0,4)).filter(Boolean));s.add(new Date().getFullYear());return[...s].sort();},[items]);

const todayLabel=useMemo(()=>{const d=new Date();const ts=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");return bucketLabel(bucketKey(ts,gran),gran);},[gran]);

const rangoMin=useMemo(()=>`${anio}-${String(mesIni).padStart(2,"0")}-01`,[anio,mesIni]);
const rangoMax=useMemo(()=>{const ld=new Date(anio,mesFin,0).getDate();return`${anio}-${String(mesFin).padStart(2,"0")}-${String(ld).padStart(2,"0")}`;},[anio,mesFin]);
const filtered=useMemo(()=>items.filter(it=>it.fecha>=rangoMin&&it.fecha<=rangoMax),[items,rangoMin,rangoMax]);

// Chart data with both modes
const chartData=useMemo(()=>{
const m={};
filtered.forEach(it=>{
const k=bucketKey(it.fecha,gran);
if(!k)return;
if(!m[k])m[k]={key:k,label:bucketLabel(k,gran),inReal:0,inProy:0,outReal:0,outProy:0};
const b=m[k];
if(it.dir==="in"){if(it.real)b.inReal+=it.monto;else b.inProy+=it.monto;}
else{if(it.real)b.outReal+=it.monto;else b.outProy+=it.monto;}
});
// Fill empty buckets so chart shows full selected range
{const end=new Date(anio,mesFin-1,new Date(anio,mesFin,0).getDate());
const ymd=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const empty=k=>({key:k,label:bucketLabel(k,gran),inReal:0,inProy:0,outReal:0,outProy:0});
if(gran==="mensual"){const cur=new Date(anio,mesIni-1,1);while(cur<=end){const k=cur.getFullYear()+"-"+String(cur.getMonth()+1).padStart(2,"0");if(!m[k])m[k]=empty(k);cur.setMonth(cur.getMonth()+1);}}
else if(gran==="semanal"){const cur=new Date(anio,mesIni-1,1);while(cur<=end){const k=getWeekKey(ymd(cur));if(!m[k])m[k]=empty(k);cur.setDate(cur.getDate()+7);}}
else{const cur=new Date(anio,mesIni-1,1);while(cur<=end&&Object.keys(m).length<120){const k=ymd(cur);if(!m[k])m[k]=empty(k);cur.setDate(cur.getDate()+1);}}}
const arr=Object.values(m).sort((a,b)=>a.key.localeCompare(b.key));
let saldoR=0,saldoT=0;
arr.forEach(b=>{
b.outRealNeg=-b.outReal;b.outProyNeg=-b.outProy;
b.flujoNeto=Math.round(b.inReal-b.outReal);
b.flujoNetoTotal=Math.round((b.inReal+b.inProy)-(b.outReal+b.outProy));
saldoR+=b.inReal-b.outReal;
saldoT+=(b.inReal+b.inProy)-(b.outReal+b.outProy);
b.saldoReal=Math.round(saldoR);
b.saldoTotal=Math.round(saldoT);
});
return arr;
},[filtered,gran,anio,mesIni,mesFin]);

const kpi=useMemo(()=>{
const inR=filtered.filter(i=>i.dir==="in"&&i.real).reduce((s,i)=>s+i.monto,0);
const outR=filtered.filter(i=>i.dir==="out"&&i.real).reduce((s,i)=>s+i.monto,0);
const inP=filtered.filter(i=>i.dir==="in"&&!i.real).reduce((s,i)=>s+i.monto,0);
const outP=filtered.filter(i=>i.dir==="out"&&!i.real).reduce((s,i)=>s+i.monto,0);
return{inR,outR,neto:inR-outR,saldoProy:(inR+inP)-(outR+outP),inP,outP};
},[filtered]);

// Unified breakdown by centro de costo (includes tipo servicio)
const bCC=useMemo(()=>{
const m={};
filtered.forEach(it=>{const k=it.cc||"Sin asignar";if(!m[k])m[k]={cc:k,ing:0,egr:0};if(it.dir==="in")m[k].ing+=it.monto;else m[k].egr+=it.monto;});
const grp=cc=>{const u=cc.toUpperCase();return u.startsWith("CD")?1:u.startsWith("CI")?2:0;};
return Object.values(m).sort((a,b)=>{const d=grp(a.cc)-grp(b.cc);return d!==0?d:(b.ing+b.egr)-(a.ing+a.egr);}).slice(0,15);
},[filtered]);

// CC time-series data for "Por Período" mode
const ccTimeData=useMemo(()=>{
const topCC=bCC.slice(0,6).map(c=>c.cc);
const m={};
filtered.forEach(it=>{
const cc=it.cc||"Sin asignar";if(!topCC.includes(cc))return;
const k=bucketKey(it.fecha,gran);if(!k)return;
if(!m[k])m[k]={key:k,label:bucketLabel(k,gran)};
if(it.dir==="in")m[k]["i_"+cc]=(m[k]["i_"+cc]||0)+it.monto;
else m[k]["e_"+cc]=(m[k]["e_"+cc]||0)-it.monto;
});
return{series:topCC,data:Object.values(m).sort((a,b)=>a.key.localeCompare(b.key))};
},[filtered,gran,bCC]);

const tableData=useMemo(()=>{
let d=filtered.slice().sort((a,b)=>b.fecha.localeCompare(a.fecha));
if(filtTipo)d=d.filter(i=>i.dir===filtTipo);
if(filtRP)d=d.filter(i=>filtRP==="real"?i.real:!i.real);
return d.slice(0,200);
},[filtered,filtTipo,filtRP]);

const S={th:{padding:"6px 8px",textAlign:"left",fontSize:10,fontWeight:600,color:"#7b8294",borderBottom:"1px solid #1e2030",position:"sticky",top:0,background:"#0c0d13"},td:{padding:"5px 8px",fontSize:10,color:"#c9cdd4",borderBottom:"1px solid #1e203066"}};
const card={background:"#101118",border:"1px solid #1e2030",borderRadius:7,padding:12};
const selSt={background:"#101118",border:"1px solid #1e2030",borderRadius:6,color:"#c9cdd4",fontSize:10,padding:"5px 10px"};
const pill=(active)=>({padding:"5px 14px",fontSize:10,fontWeight:active?700:400,color:active?"#fff":"#7b8294",background:active?"#7c3aed":"transparent",border:"1px solid "+(active?"#7c3aed":"#1e2030"),borderRadius:20,cursor:"pointer"});
const tabBtn=(active)=>({padding:"4px 12px",fontSize:9,fontWeight:active?700:400,color:active?"#e8eaf0":"#7b8294",borderBottom:active?"2px solid #7c3aed":"2px solid transparent",cursor:"pointer",background:"transparent"});
const yFmt=v=>{const a=Math.abs(v);const s=v<0?"-":"";return a>=1e6?s+(a/1e6).toFixed(1)+"M":a>=1e3?s+(a/1e3).toFixed(0)+"k":v;};

return(<div>
{/* Controls */}
<div style={{display:"flex",alignItems:"center",gap:10,marginBottom:14,flexWrap:"wrap"}}>
<span style={{padding:"4px 10px",fontSize:9,fontWeight:700,borderRadius:12,background:isDet?"#7c3aed22":"#22c55e22",color:isDet?"#c4b5fd":"#4ade80",border:"1px solid "+(isDet?"#7c3aed44":"#22c55e33")}}>{isDet?"Detracciones":"Cuenta Libre"}</span>
<div style={{display:"flex",gap:4}}>
{[["diario","Diario"],["semanal","Semanal"],["mensual","Mensual"]].map(([k,l])=>(<div key={k} onClick={()=>setGran(k)} style={pill(gran===k)}>{l}</div>))}
</div>
<select value={anio} onChange={e=>setAnio(Number(e.target.value))} style={selSt}>{years.map(y=><option key={y} value={y}>{y}</option>)}</select>
<select value={mesIni} onChange={e=>{const v=Number(e.target.value);setMesIni(v);if(v>mesFin)setMesFin(v);}} style={selSt}>{MESES.map((m,i)=><option key={i} value={i+1}>{m}</option>)}</select>
<span style={{color:"#7b8294",fontSize:10}}>a</span>
<select value={mesFin} onChange={e=>{const v=Number(e.target.value);setMesFin(v);if(v<mesIni)setMesIni(v);}} style={selSt}>{MESES.map((m,i)=><option key={i} value={i+1}>{m}</option>)}</select>
<div style={{marginLeft:"auto",display:"flex",gap:12}}>
{[[isDet?"Det. Proy.":"Ing. Proy.",kpi.inP,"#4ade8088"],[isDet?"Ret. Proy.":"Egr. Proy.",kpi.outP,"#f8717188"]].map(([l,v,c])=>(<div key={l} style={{fontSize:9,color:"#7b8294"}}>{l}: <span style={{color:c,fontWeight:600}}>{fm(Math.round(v))}</span></div>))}
<div style={{fontSize:9,color:"#7b8294"}}>Mov: <span style={{color:"#c9cdd4",fontWeight:600}}>{filtered.length}</span></div>
</div>
</div>

<Sec title="KPIs">
<div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10}}>
{[
[isDet?"Det. Cobradas":"Ingresos Reales","#4ade80","#0b3018",kpi.inR],
[isDet?"Ret. Pagadas":"Egresos Reales","#f87171","#2d0808",kpi.outR],
[isDet?"Flujo Neto Det.":"Flujo Neto",(kpi.neto>=0)?"#4ade80":"#f87171",(kpi.neto>=0)?"#0b3018":"#2d0808",kpi.neto],
[isDet?"Saldo Proy. Det.":"Saldo Proyectado","#c4b5fd","#1e1828",kpi.saldoProy],
].map(([label,color,bg,val])=>(<div key={label} style={{...card,background:bg,borderColor:color+"33"}}>
<div style={{fontSize:9,color:"#7b8294",marginBottom:4}}>{label}</div>
<div style={{fontSize:18,fontWeight:800,color}}>{fm(Math.round(val))}</div>
</div>))}
</div>
</Sec>

{chartData.length>0&&<Sec title={"Flujo "+(isDet?"Det. ":"Cta. Libre ")+(gran==="diario"?"Diario":gran==="semanal"?"Semanal":"Mensual")}>
<div style={{display:"flex",alignItems:"center",marginBottom:10}}>
<div style={{display:"flex",gap:0,marginLeft:16,borderBottom:"1px solid #1e2030"}}>
<span onClick={()=>setChartMode("periodo")} style={tabBtn(chartMode==="periodo")}>{"Por Período"}</span>
<span onClick={()=>setChartMode("acumulado")} style={tabBtn(chartMode==="acumulado")}>Acumulado</span>
</div>
<span style={{fontSize:9,fontWeight:400,color:"#7b8294",marginLeft:"auto"}}>Real + Proyectado</span>
</div>

{chartMode==="periodo"?(<>
<ResponsiveContainer width="100%" height={260}>
<BarChart data={chartData} barGap={1} barCategoryGap="20%">
<CartesianGrid strokeDasharray="3 3" stroke="#1e2030"/>
<XAxis dataKey="label" tick={{fill:"#7b8294",fontSize:9}} axisLine={{stroke:"#1e2030"}} tickLine={false}/>
<YAxis tick={{fill:"#7b8294",fontSize:9}} axisLine={false} tickLine={false} tickFormatter={yFmt}/>
<Tooltip content={<CTip/>}/>
<ReferenceLine x={todayLabel} stroke="#ef4444" strokeWidth={2} strokeDasharray="4 2" label={{value:"Hoy",fill:"#ef4444",fontSize:9,position:"top"}}/>
<Bar dataKey="inReal" name={isDet?"Det. Cobrada":"Ingreso Real"} fill="#4ade80" radius={[3,3,0,0]} barSize={gran==="diario"?6:16}/>
<Bar dataKey="inProy" name={isDet?"Det. Proy.":"Ingreso Proy."} fill="#4ade8044" radius={[3,3,0,0]} barSize={gran==="diario"?6:16}/>
<Bar dataKey="outRealNeg" name={isDet?"Ret. Pagada":"Egreso Real"} fill="#f87171" radius={[0,0,3,3]} barSize={gran==="diario"?6:16}/>
<Bar dataKey="outProyNeg" name={isDet?"Ret. Proy.":"Egreso Proy."} fill="#f8717144" radius={[0,0,3,3]} barSize={gran==="diario"?6:16}/>
</BarChart>
</ResponsiveContainer>
<div style={{display:"flex",gap:14,justifyContent:"center",marginTop:6,flexWrap:"wrap"}}>
{[[isDet?"Det. Cobrada":"Ingreso Real","#4ade80"],[isDet?"Det. Proy.":"Ingreso Proy.","#4ade8066"],[isDet?"Ret. Pagada":"Egreso Real","#f87171"],[isDet?"Ret. Proy.":"Egreso Proy.","#f8717166"]].map(([l,c])=>(<div key={l} style={{display:"flex",alignItems:"center",gap:4,fontSize:9}}><span style={{width:10,height:10,borderRadius:2,background:c,display:"inline-block"}}/><span style={{color:"#7b8294"}}>{l}</span></div>))}
<div style={{display:"flex",alignItems:"center",gap:4,fontSize:9}}><span style={{width:10,height:0,borderTop:"2px dashed #ef4444",display:"inline-block"}}/><span style={{color:"#7b8294"}}>Hoy</span></div>
</div>
</>):(<>
<ResponsiveContainer width="100%" height={260}>
<ComposedChart data={chartData} barGap={1} barCategoryGap="20%">
<CartesianGrid strokeDasharray="3 3" stroke="#1e2030"/>
<XAxis dataKey="label" tick={{fill:"#7b8294",fontSize:9}} axisLine={{stroke:"#1e2030"}} tickLine={false}/>
<YAxis yAxisId="left" tick={{fill:"#7b8294",fontSize:9}} axisLine={false} tickLine={false} tickFormatter={yFmt}/>
<YAxis yAxisId="right" orientation="right" tick={{fill:"#c4b5fd",fontSize:9}} axisLine={false} tickLine={false} tickFormatter={yFmt}/>
<Tooltip content={<CTip/>}/>
<ReferenceLine x={todayLabel} stroke="#ef4444" strokeWidth={2} strokeDasharray="4 2" yAxisId="left" label={{value:"Hoy",fill:"#ef4444",fontSize:9,position:"top"}}/>
<Bar yAxisId="left" dataKey="inReal" name={isDet?"Det. Cobrada":"Ingreso Real"} fill="#4ade80" radius={[3,3,0,0]} barSize={gran==="diario"?6:14}/>
<Bar yAxisId="left" dataKey="inProy" name={isDet?"Det. Proy.":"Ingreso Proy."} fill="#4ade8044" radius={[3,3,0,0]} barSize={gran==="diario"?6:14}/>
<Bar yAxisId="left" dataKey="outRealNeg" name={isDet?"Ret. Pagada":"Egreso Real"} fill="#f87171" radius={[0,0,3,3]} barSize={gran==="diario"?6:14}/>
<Bar yAxisId="left" dataKey="outProyNeg" name={isDet?"Ret. Proy.":"Egreso Proy."} fill="#f8717144" radius={[0,0,3,3]} barSize={gran==="diario"?6:14}/>
<Line yAxisId="right" type="monotone" dataKey="saldoReal" name="Saldo Real" stroke="#4ade80" strokeWidth={2} dot={false}/>
<Line yAxisId="right" type="monotone" dataKey="saldoTotal" name="Saldo Proy." stroke="#c4b5fd" strokeWidth={2} dot={false} strokeDasharray="6 3"/>
</ComposedChart>
</ResponsiveContainer>
<div style={{display:"flex",gap:14,justifyContent:"center",marginTop:6,flexWrap:"wrap"}}>
{[[isDet?"Det. Cobrada":"Ingreso Real","#4ade80"],[isDet?"Det. Proy.":"Ingreso Proy.","#4ade8066"],[isDet?"Ret. Pagada":"Egreso Real","#f87171"],[isDet?"Ret. Proy.":"Egreso Proy.","#f8717166"],["Saldo Real","#4ade80"],["Saldo Proy.","#c4b5fd"]].map(([l,c])=>(<div key={l} style={{display:"flex",alignItems:"center",gap:4,fontSize:9}}><span style={{width:10,height:10,borderRadius:l.includes("Saldo")?10:2,background:c,display:"inline-block",border:l==="Saldo Proy."?"1px dashed #c4b5fd":"none"}}/><span style={{color:"#7b8294"}}>{l}</span></div>))}
<div style={{display:"flex",alignItems:"center",gap:4,fontSize:9}}><span style={{width:10,height:0,borderTop:"2px dashed #ef4444",display:"inline-block"}}/><span style={{color:"#7b8294"}}>Hoy</span></div>
</div>
</>)}
</Sec>}

{bCC.length>0&&<Sec title="Centro de Costo / Tipo Servicio">
<div style={{display:"flex",alignItems:"center",marginBottom:8}}>
<div style={{display:"flex",gap:0,marginLeft:16,borderBottom:"1px solid #1e2030"}}>
<span onClick={()=>setCcMode("resumen")} style={tabBtn(ccMode==="resumen")}>Resumen</span>
<span onClick={()=>setCcMode("periodo")} style={tabBtn(ccMode==="periodo")}>{"Por Período"}</span>
</div>
</div>
{ccMode==="resumen"?(<>
<ResponsiveContainer width="100%" height={Math.max(160,bCC.length*26)}>
<BarChart data={bCC} layout="vertical" barSize={8} barGap={2}>
<CartesianGrid strokeDasharray="3 3" stroke="#1e2030" horizontal={false}/>
<XAxis type="number" tick={{fill:"#7b8294",fontSize:8}} axisLine={{stroke:"#1e2030"}} tickLine={false} tickFormatter={v=>v>=1e3?(v/1e3).toFixed(0)+"k":v}/>
<YAxis type="category" dataKey="cc" width={140} tick={{fill:"#c9cdd4",fontSize:8}} axisLine={false} tickLine={false}/>
<Tooltip content={<CTip/>}/>
<Bar dataKey="ing" name="Ingresos" fill="#4ade80" radius={[0,3,3,0]}/>
<Bar dataKey="egr" name="Egresos" fill="#f87171" radius={[0,3,3,0]}/>
</BarChart>
</ResponsiveContainer>
<div style={{display:"flex",gap:14,justifyContent:"center",marginTop:6}}>
{[["Ingresos","#4ade80"],["Egresos","#f87171"]].map(([l,c])=>(<div key={l} style={{display:"flex",alignItems:"center",gap:4,fontSize:9}}><span style={{width:10,height:10,borderRadius:2,background:c,display:"inline-block"}}/><span style={{color:"#7b8294"}}>{l}</span></div>))}
</div>
</>):(<>
<ResponsiveContainer width="100%" height={280}>
<BarChart data={ccTimeData.data} barGap={1} barCategoryGap="15%">
<CartesianGrid strokeDasharray="3 3" stroke="#1e2030"/>
<XAxis dataKey="label" tick={{fill:"#7b8294",fontSize:9}} axisLine={{stroke:"#1e2030"}} tickLine={false}/>
<YAxis tick={{fill:"#7b8294",fontSize:9}} axisLine={false} tickLine={false} tickFormatter={yFmt}/>
<Tooltip content={<CTip/>}/>
<ReferenceLine x={todayLabel} stroke="#ef4444" strokeWidth={2} strokeDasharray="4 2" label={{value:"Hoy",fill:"#ef4444",fontSize:9,position:"top"}}/>
{ccTimeData.series.map((cc,i)=><Bar key={"i"+i} dataKey={"i_"+cc} name={cc+" (In)"} stackId="ing" fill={CC_PAL[i%CC_PAL.length]} radius={[2,2,0,0]}/>)}
{ccTimeData.series.map((cc,i)=><Bar key={"e"+i} dataKey={"e_"+cc} name={cc+" (Eg)"} stackId="egr" fill={CC_PAL[i%CC_PAL.length]} fillOpacity={0.45} radius={[0,0,2,2]}/>)}
</BarChart>
</ResponsiveContainer>
<div style={{display:"flex",gap:10,justifyContent:"center",marginTop:6,flexWrap:"wrap"}}>
{ccTimeData.series.map((cc,i)=>(<div key={cc} style={{display:"flex",alignItems:"center",gap:4,fontSize:8}}>
<span style={{width:10,height:10,borderRadius:2,background:CC_PAL[i%CC_PAL.length],display:"inline-block"}}/>
<span style={{color:"#7b8294"}}>{cc}</span>
</div>))}
<div style={{fontSize:8,color:"#4a4f5c",marginLeft:8}}>{"Sólido = Ingreso | Opaco = Egreso"}</div>
</div>
</>)}
</Sec>}

<Sec title="Detalle de Movimientos" extra={<span style={{fontSize:9,color:"#7b8294"}}>{tableData.length} reg.</span>}>
<div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
<div style={{marginLeft:"auto",display:"flex",gap:6}}>
{[["","Todos"],["in",isDet?"Detracciones":"Ingresos"],["out",isDet?"Retenciones":"Egresos"]].map(([k,l])=>(<span key={k} onClick={()=>setFiltTipo(k)} style={{padding:"3px 10px",fontSize:9,borderRadius:10,cursor:"pointer",fontWeight:filtTipo===k?600:400,color:filtTipo===k?"#fff":"#7b8294",background:filtTipo===k?(k==="in"?"#0b3018":k==="out"?"#2d0808":"#7c3aed33"):"transparent",border:"1px solid "+(filtTipo===k?"transparent":"#1e2030")}}>{l}</span>))}
<span style={{color:"#1e2030"}}>|</span>
{[["","Todo"],["real","Real"],["proy","Proyectado"]].map(([k,l])=>(<span key={k} onClick={()=>setFiltRP(k)} style={{padding:"3px 10px",fontSize:9,borderRadius:10,cursor:"pointer",fontWeight:filtRP===k?600:400,color:filtRP===k?"#fff":"#7b8294",background:filtRP===k?"#7c3aed33":"transparent",border:"1px solid "+(filtRP===k?"transparent":"#1e2030")}}>{l}</span>))}
</div>
</div>
<div style={{maxHeight:360,overflow:"auto"}}>
<table style={{width:"100%",borderCollapse:"collapse"}}>
<thead><tr>
<th style={S.th}>Fecha</th><th style={S.th}>Tipo</th><th style={S.th}>R/P</th><th style={S.th}>Concepto</th><th style={S.th}>C.Costo</th><th style={S.th}>Proyecto</th><th style={{...S.th,textAlign:"right"}}>Monto</th><th style={S.th}>Estado</th>
</tr></thead>
<tbody>{tableData.map((it,i)=>(<tr key={i}>
<td style={S.td}>{fd(it.fecha)}</td>
<td style={S.td}><span style={{padding:"2px 7px",borderRadius:10,fontSize:9,fontWeight:600,background:it.dir==="in"?"#0b3018":"#2d0808",color:it.dir==="in"?"#4ade80":"#f87171"}}>{it.dir==="in"?(isDet?"Detracción":"Ingreso"):(isDet?"Retención":"Egreso")}</span></td>
<td style={S.td}><span style={{padding:"2px 7px",borderRadius:10,fontSize:9,fontWeight:600,background:it.real?"#1e1828":"#1e203066",color:it.real?"#c4b5fd":"#7b8294"}}>{it.real?"Real":"Proy."}</span></td>
<td style={{...S.td,maxWidth:200,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.concepto}</td>
<td style={{...S.td,fontSize:9}}>{it.cc||"\u2014"}</td>
<td style={{...S.td,fontSize:9,color:"#c4b5fd"}}>{it.pr||"\u2014"}</td>
<td style={{...S.td,textAlign:"right",fontWeight:600,color:it.dir==="in"?"#4ade80":"#f87171"}}>{fm(it.monto)}</td>
<td style={S.td}><span style={{padding:"2px 7px",borderRadius:10,fontSize:9,fontWeight:600,background:({Pagado:"#0b3018",Pendiente:"#2d2208",Programado:"#0e1828",Vencido:"#2d0808"})[it.estado]||"#1e2030",color:({Pagado:"#4ade80",Pendiente:"#fbbf24",Programado:"#60a5fa",Vencido:"#f87171"})[it.estado]||"#9ca3af"}}>{it.estado}</span></td>
</tr>))}</tbody>
</table>
{tableData.length===0&&<div style={{textAlign:"center",padding:30,color:"#7b8294",fontSize:11}}>{"No hay movimientos en este período"}</div>}
</div>
</Sec>

{/* Conciliación Bancaria */}
<Conciliacion cobros={PG} pagos={CP} empresaId={ei} bancosData={bancosData} onSaveBanco={onSaveBanco}/>
</div>);
}
