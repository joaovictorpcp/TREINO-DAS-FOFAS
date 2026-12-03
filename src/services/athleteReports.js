import {completed,workoutDay,sessionLoad,modality,MODALITIES} from './trainingLoad.js';
import {getStoredPrescription} from './endurancePrescription.js';
import {powerStress} from './enduranceCalculators.js';
import {volumeFor,dayKey,shiftDay} from './periodization.js';
const num=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const pos=v=>{const n=num(v);return n!==null&&n>0?n:null;};
const sum=values=>{const a=values.filter(v=>v!==null);return a.length?a.reduce((s,v)=>s+v,0):null;};
const dated=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}/.test(d)?workoutDay({date:d}):null;
export function reportRange(start,end,today=dayKey(new Date())){
 if(!dated(start)||!dated(end)||start.length!==10||end.length!==10||start>end||end>today)return null;
 const days=Math.round((Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000)+1;
 if(days>366)return null;
 return {start,end,days,previousStart:shiftDay(start,-days),previousEnd:shiftDay(start,-1)};
}
function planned(w){return w.status==='planned'||Boolean(getStoredPrescription(w)||(!Object.hasOwn(w,'prescription_snapshot')&&w.meta?.programId));}
function summarize(rows,start,end,today){
 const all=rows.filter(w=>{const d=workoutDay(w);return d&&d>=start&&d<=end;});
 const done=all.filter(completed);
 // Only identifiable planned sessions; today's unfinished session is not overdue.
 const due=all.filter(w=>planned(w)&&(completed(w)||workoutDay(w)<today)&& (completed(w)||w.status==='planned'));
 const doneDue=due.filter(completed).length;
 const modes=Object.keys(MODALITIES).filter(k=>k!=='all').map(k=>{
 const a=all.filter(w=>modality(w)===k),b=a.filter(completed),l=b.map(sessionLoad),times=b.map(w=>pos(w.duration_minutes));
 const volumes=a.map(w=>volumeFor(w).value),actual=b.map(w=>volumeFor(w,true).value);
 const power=k==='cycling'?b.map(w=>powerStress(w.duration_minutes,w.meta?.powerMetrics?.np,w.meta?.powerMetrics?.ftp)?.tss??null):[];
 return {key:k,label:MODALITIES[k],count:b.length,minutes:sum(times),minutesCount:times.filter(v=>v!==null).length,load:sum(l),loadCount:l.filter(v=>v!==null).length,planned:sum(volumes),plannedCount:volumes.filter(v=>v!==null).length,scheduled:a.length,actual:sum(actual),actualCount:actual.filter(v=>v!==null).length,unit:volumeFor({activity_type:k}).unit,tss:sum(power),tssCount:power.filter(v=>v!==null).length};
 });
 return {start,end,done:done.length,days:new Set(done.map(workoutDay)).size,due:due.length,doneDue,adherence:due.length?100*doneDue/due.length:null,unknownCompleted:done.filter(w=>!planned(w)).length,minutes:sum(done.map(w=>pos(w.duration_minutes))),load:sum(done.map(sessionLoad)),loadCount:done.filter(w=>sessionLoad(w)!==null).length,modes,doneRows:done};
}
function strengthBest(rows){
 const map=new Map();
 for(const w of rows.filter(w=>modality(w)==='weightlifting'))for(const e of (Array.isArray(w.exercises)?w.exercises:[]).filter(Boolean)){
 const name=String(e.name||'').trim(),weight=pos(e.load);
 if(!name||weight===null)continue;const key=name.toLocaleLowerCase('pt-BR');
 if(!map.has(key)||weight>map.get(key).weight)map.set(key,{key,name,weight,date:workoutDay(w)});
 }
 return map;
}
export function buildReport(workouts,athleteId,metrics,range,today=dayKey(new Date())){
 if(!athleteId||!range)return null;
 const owned=(Array.isArray(workouts)?workouts:[]).filter(w=>(w.studentId??w.student_id)===athleteId&&workoutDay(w)&&workoutDay(w)<=today);
 const current=summarize(owned,range.start,range.end,today),previous=summarize(owned,range.previousStart,range.previousEnd,today);
 const before=strengthBest(previous.doneRows);
 const strength=[...strengthBest(current.doneRows).values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(x=>({...x,previous:before.get(x.key)?.weight??null}));
 // Body records supplied from this athlete's own profile, never cross-athlete merge.
 const body=(Array.isArray(metrics)?metrics:[]).filter(m=>m&&(!m.studentId||m.studentId===athleteId)&&dated(m.date)&&dated(m.date)<=range.end).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const measure=(key,validate)=>{
 const valid=body.filter(m=>validate(num(m[key]))),a=valid.filter(m=>dated(m.date)>=range.start),b=valid.filter(m=>dated(m.date)<range.start);
 const last=a.at(-1),prior=b.at(-1);return {value:last?num(last[key]):null,date:last?dated(last.date):null,previous:prior?num(prior[key]):null,previousDate:prior?dated(prior.date):null};
 };
 const bodyMetrics={weight:measure('weight',v=>v!==null&&v>0&&v<=500),fat:measure('bodyFat',v=>v!==null&&v>0&&v<100)};
 const weekly=[];for(let d=range.start;d<=range.end;d=shiftDay(d,7)){const end=shiftDay(d,6)>range.end?range.end:shiftDay(d,6);const p=summarize(owned,d,end,today);weekly.push({date:d,done:p.done,load:p.load});}
 return {range,current,previous,strength,bodyMetrics,weekly};
}
