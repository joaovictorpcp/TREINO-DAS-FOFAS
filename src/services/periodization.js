import {completed,workoutDay,MODALITIES} from './trainingLoad.js';
import {getEndurancePrescription,getStoredPrescription} from './endurancePrescription.js';
const sport=w=>w.activity_type||'weightlifting';
export const dayKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
export const shiftDay=(key,days)=>{const d=new Date(key+'T12:00:00');d.setDate(d.getDate()+days);return dayKey(d);};
export function monday(key){const d=new Date(key+'T12:00:00');return shiftDay(key,-((d.getDay()+6)%7));}
export const programKey=w=>w.meta?.programId?'id:'+w.meta.programId:w.meta?.mesocycle?'legacy:'+w.meta.mesocycle+':'+(w.meta.programName||''):'unassigned';
export function listPrograms(rows){
 const m=new Map();
 for(const w of rows){const k=programKey(w),d=workoutDay(w);if(!d)continue;
 const p=m.get(k)||{id:k,name:w.meta?.programName||(k==='unassigned'?'Sessões avulsas':'Mesociclo '+w.meta?.mesocycle),start:d,end:d,count:0,objective:w.meta?.objective||'',phase:w.meta?.phase||'',targetDate:w.meta?.targetDate||null};
 p.start=d<p.start?d:p.start;p.end=d>p.end?d:p.end;p.count++;m.set(k,p);}
 return [...m.values()].sort((a,b)=>b.start.localeCompare(a.start));
}
const positive=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>0?Number(v):null;
export function volumeFor(w,actual=false){
 const type=sport(w),unit=type==='running'?'km':type==='cycling'?'min':type==='swimming'?'m':'sessões';
 if(actual&&!completed(w))return {value:null,unit};
 if(type==='weightlifting')return {value:actual?1:(w.status==='planned'||getStoredPrescription(w)||(!Object.hasOwn(w,'prescription_snapshot')&&(w.meta?.programId||w.meta?.mesocycle))?1:null),unit};
 const p=getEndurancePrescription(w);
 const raw=actual?(type==='cycling'?w.duration_minutes:w.distance_km):(type==='cycling'?p?.duration:p?.distance);
 return {value:positive(raw),unit};
}
export function summarizeWeek(rows,start){
 const end=shiftDay(start,6),sessions=rows.filter(w=>{const d=workoutDay(w);return d&&d>=start&&d<=end;});
 const totals=Object.keys(MODALITIES).filter(k=>k!=='all').map(type=>{
 const r=sessions.filter(w=>sport(w)===type),done=r.filter(completed);
 const planned=r.map(w=>volumeFor(w)).filter(x=>x.value!==null),actual=done.map(w=>volumeFor(w,true)).filter(x=>x.value!==null);
 return {type,label:MODALITIES[type],unit:volumeFor({activity_type:type}).unit,planned:planned.length?planned.reduce((s,x)=>s+x.value,0):null,actual:actual.length?actual.reduce((s,x)=>s+x.value,0):null,plannedCount:planned.length,actualCount:actual.length,count:r.length,done:done.length};
 });
 return {start,end,sessions,totals,done:sessions.filter(completed).length};
}
export function programWeeks(rows){
 const dates=rows.map(workoutDay).filter(Boolean).sort();if(!dates.length)return [];
 const start=monday(dates[0]),end=monday(dates.at(-1));const out=[];
 for(let d=start;d<=end&&out.length<260;d=shiftDay(d,7))out.push(summarizeWeek(rows,d));
 return out;
}
// Illustrative previously discussed half-marathon model, never written automatically.
const runKm=[14,17.5,19,16.5,21,23.5,25.5,21,27,29,30.5,32,33,20,28.1];
const longKm=[5,7.5,8.5,7,9.5,10.5,11.5,9,12.5,13.5,14.5,15.5,17,10,21.1];
const bikeMin=[90,105,115,85,115,130,130,95,130,130,120,115,95,75,20];
const quality=['Leve','Leve','4 × 20 s controlados','Leve / descarga','Fartlek 5 × 1 min','4 × 2 min','5 × 3 min','Avaliação submáxima','3 × 800 m','5 × 400 m','2 × 2 km','3 × 1,5 km','4 km no ritmo-alvo','2 × 5 min ritmo-alvo','3 × 1 min ritmo-alvo'];
export function halfMarathonTemplate(){
 const rows=[];
 const add=(i,day,type,name,distance,duration,notes,phase)=>{const date=shiftDay('2026-11-30',i*7+day);rows.push({id:'demo-'+i+'-'+day+'-'+rows.length,date,status:'planned',activity_type:type,category:name,distance_km:distance,duration_minutes:duration,meta:{programId:'demo-half',programName:'Meia Maratona de Teresina · modelo',week:i+1,phase,targetDate:'2027-03-13',objective:'21,1 km · preparação ilustrativa',prescription:{distance,duration,distanceUnit:type==='swimming'?'m':'km',mainSet:notes}}});};
 for(let i=0;i<15;i++){
 const phase=i===14?'Prova':i===13?'Taper':[3,7].includes(i)?'Descarga':i<4?'Base':i<8?'Construção':'Específico';
 if(i===14){add(i,0,'running','Rodagem leve',3,null,'Leve, se recuperado.',phase);add(i,2,'running','Ativação',2,null,quality[i],phase);add(i,4,'running','Soltura opcional',2,null,'Reduzir ou retirar se necessário.',phase);add(i,5,'running','Meia maratona',21.1,null,'Meta a revisar conforme evolução e condições.',phase);add(i,1,'cycling','Bike leve',null,20,'PSE 2–3.',phase);continue;}
 const remain=runKm[i]-longKm[i],brick=Math.round(remain*.25*2)/2,wed=Math.round(remain*.4*2)/2,fri=remain-brick-wed;
 add(i,0,'running','Longo',longKm[i],null,'Esforço conversacional; esteira se adequado.',phase);
 add(i,0,'weightlifting','Força A',null,null,'Carga e RIR conforme fase e tolerância.',phase);
 add(i,1,'cycling','Bike aeróbica',null,Math.round(bikeMin[i]*.36),'PSE 2–3; rolo ou MTB.',phase);
 add(i,2,'running','Sessão de qualidade',wed,null,quality[i]+'; inclui aquecimento e desaquecimento.',phase);
 add(i,2,'weightlifting','Força B',null,null,'Ênfase posterior e unilateral; ajustar à recuperação.',phase);
 add(i,3,'cycling','Bike aeróbica',null,Math.round(bikeMin[i]*.29),'PSE 2–3.',phase);
 add(i,4,'running','Rodagem leve',fri,null,'Ritmo conversacional.',phase);
 add(i,4,'swimming','Natação técnica',null,30,'Técnica leve; distância a definir.',phase);
 add(i,5,'cycling','Transição · bike',null,bikeMin[i]-Math.round(bikeMin[i]*.36)-Math.round(bikeMin[i]*.29),'PSE 2–3; seguida de corrida.',phase);
 add(i,5,'running','Transição · corrida',brick,null,'Leve, ao ar livre se tolerado.',phase);
 }
 return rows;
}
