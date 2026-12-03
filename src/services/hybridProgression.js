import {getStoredPrescription} from './endurancePrescription.js';
import {resolveVolume} from './structuredWorkout.js';
import {completed,workoutDay,modality,sessionLoad} from './trainingLoad.js';
import {dayKey,shiftDay} from './periodization.js';
const n=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const positive=v=>n(v)>0?n(v):null;
const sum=a=>a.reduce((s,v)=>s+v,0);
export const units={running:'km',cycling:'min',swimming:'m',weightlifting:'sessões'};
function volume(w,sport){return sport==='weightlifting'?1:positive(sport==='cycling'?w.duration_minutes:w.distance_km);}
export function hybridHistory(workouts,id,sport,today=dayKey(new Date())){
 const start=shiftDay(today,-28),end=shiftDay(today,-1);
 const own=(workouts||[]).filter(w=>id&&(w.studentId??w.student_id)===id&&workoutDay(w)>=start&&workoutDay(w)<=end);
 const rows=own.filter(w=>modality(w)===sport),done=rows.filter(completed);
 const blocks=Array.from({length:4},(_,i)=>{
 const s=shiftDay(start,7*i),e=shiftDay(s,6),r=done.filter(w=>workoutDay(w)>=s&&workoutDay(w)<=e);
 const v=r.map(w=>volume(w,sport)).filter(x=>x!==null);
 return {start:s,end:e,sessions:r.length,known:v.length,volume:v.length?sum(v):null};
 });
 const valid=done.map(w=>volume(w,sport)).filter(x=>x!==null);
 const withLoad=done.filter(w=>sessionLoad(w)!==null);
 const due=rows.filter(w=>w.status==='planned'||(completed(w)&&(getStoredPrescription(w)||(!Object.hasOwn(w,'prescription_snapshot')&&w.meta?.programId))));
 const compared=done.filter(w=>{const a=n(w.session_rpe),b=n(getStoredPrescription(w)?.effort);return a!==null&&b!==null&&a>=0&&a<=10&&b>=0&&b<=10;});
 const above=compared.filter(w=>n(w.session_rpe)-n(getStoredPrescription(w)?.effort)>=2).length;
 const other=own.filter(w=>completed(w)&&modality(w)!==sport&&workoutDay(w)>=shiftDay(today,-7));
 const otherKnown=other.map(sessionLoad).filter(v=>v!==null);
 const bike=done.filter(w=>positive(w.meta?.powerMetrics?.np)&&positive(w.meta?.powerMetrics?.ftp));
 return {start,end,blocks,sessions:done.length,known:valid.length,loadKnown:withLoad.length,mean:valid.length?sum(valid)/4:null,due:due.length,adherence:due.length?due.filter(completed).length/due.length:null,compared:compared.length,above,otherSessions:other.length,otherLoad:otherKnown.length?sum(otherKnown):null,otherKnown:otherKnown.length,powerKnown:bike.length,unit:units[sport]};
}
export function baseVolume(program,sport,modalityOf){
 const rows=program.filter(w=>modalityOf(w)===sport&&!w.weekOverrides?.[1]?.skip);
 if(!rows.length)return null;
 let total=0;
 for(const w of rows){const o=w.weekOverrides?.[1]||{},days=w.scheduledDays?.length||0,resolved=resolveVolume(w,o,sport),v=sport==='weightlifting'?1:resolved.valid?positive(sport==='cycling'?resolved.duration:resolved.distance):null;if(!days||v===null)return null;total+=v*days;}
 return total;
}
// Heuristic workflow policy, not a validated physiological predictor or clearance.
export function hybridDecision(history,base,sport,review='unknown',maxGrowth=5){
 const reasons=[],cap=Math.min(5,Math.max(0,n(maxGrowth)??0));
 if(sport==='weightlifting')reasons.push('Força: evolução de carga depende da execução de cada exercício; sem aumento automático no modo híbrido.');
 if(history.sessions<4||history.blocks.some(b=>b.volume===null)||history.known<history.sessions*.8||history.loadKnown<history.sessions*.8)reasons.push('Histórico insuficiente: são necessários registros de volume nas quatro janelas e cobertura mínima de 80% de volume e PSE/duração.');
 if(base===null||!history.mean||base>history.mean)reasons.push('Volume base acima da média registrada ou comparação indisponível; revise a semana inicial.');
 const latest=history.blocks[3]?.volume,earlier=history.blocks.slice(0,3).map(b=>b.volume);
 if(latest!==null&&earlier.every(v=>v!==null)&&latest>sum(earlier)/3*1.15)reasons.push('A última janela já teve aumento de volume superior a 15% em relação às três anteriores; revisar contexto.');
 if(history.due>=3&&history.adherence<.8)reasons.push('Menos de 80% das sessões previstas identificáveis foram concluídas.');
 if(history.compared>=2&&history.above>=2&&history.above/history.compared>=.5)reasons.push('PSE registrada ficou pelo menos 2 pontos acima do alvo em parte relevante das sessões comparáveis.');
 if(review!=='favorable')reasons.push(review==='concern'?'Treinador sinalizou intercorrência; revisar ou reduzir manualmente.':'Recuperação e contexto multiesportivo ainda não revisados pelo treinador.');
 const growth=reasons.length?0:cap;
 return {growth,action:reasons.length?'Revisar / manter':'Progressão sugerida',reasons:reasons.length?reasons:['Volume base dentro da média registrada, cobertura suficiente e contexto revisado pelo treinador.'],maxBuildSteps:3};
}
