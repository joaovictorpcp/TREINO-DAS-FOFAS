import {isCardio,cardioSummary} from './mixedWorkout.js';
import {getEndurancePrescription,getStoredPrescription} from './endurancePrescription.js';
import {fitCrc} from './activityImport.js';
import {targetLabel} from './prescriptionTargets.js';
import {compileBlocks,blockText} from './structuredWorkout.js';
const sports={running:1,cycling:2,swimming:5};
const labels={running:'Corrida',cycling:'Ciclismo',swimming:'Natação',weightlifting:'Musculação'};
const positive=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>0;
const nameOf=w=>String(w.category||w.meta?.category||labels[w.activity_type||'weightlifting']||'Treino');
export function workoutText(w){
 const type=w.activity_type||'weightlifting',p=getEndurancePrescription(w)||getStoredPrescription(w)||{};
 const lines=['JV Performance — '+nameOf(w),labels[type]||type,String(w.date||'').slice(0,10)];
 if(positive(p.duration))lines.push('Duração: '+p.duration+' min');
 if(positive(p.distance))lines.push('Distância: '+p.distance+' '+(p.distanceUnit|| (type==='swimming'?'m':'km')));
 if(p.effort!=null&&String(p.effort)!=='')lines.push('PSE alvo: '+p.effort);
 if(p.pace)lines.push('Pace: '+p.pace);
 if(p.heartRate)lines.push('FC alvo: '+p.heartRate+' bpm');
 if(targetLabel(p.intensityTarget))lines.push('Intensidade alvo: '+targetLabel(p.intensityTarget));
 if(p.subtitle)lines.push(p.subtitle);
 if(p.drills)lines.push('Aquecimento: '+p.drills);
 if(p.mainSet)lines.push('Parte principal: '+p.mainSet);
 if(p.blocks?.length)lines.push('Etapas estruturadas:\n'+(blockText(p.blocks,type)||'Etapas inválidas; consulte o treinador.'));
 if(type==='weightlifting')for(const ex of p.exercises||w.exercises||[])lines.push(isCardio(ex)?ex.name+' · '+cardioSummary(ex):[ex.block,ex.name,ex.sets&&ex.reps?ex.sets+' × '+ex.reps:'',ex.load?'Carga: '+ex.load+' kg':'',ex.rest?'Descanso: '+ex.rest:'',ex.targetRpe?'PSE alvo: '+ex.targetRpe:''].filter(Boolean).join(' · '));
 return lines.filter(Boolean).join('\n');
}
export function defaultSteps(w){
 const p=getEndurancePrescription(w)||{};
 if(p.blocks?.length)return compileBlocks(p.blocks,w.activity_type)?.steps||[];
 const t=p.intensityTarget;
 // An overall intensity is not a structured interval. Keep default open when a detailed main set exists.
 const candidate=t?.sport===w.activity_type&&w.activity_type!=='swimming'&&!String(p.mainSet||'').trim()?
 (t.kind==='pace'?{target:'speed',low:3600/t.high,high:3600/t.low}:['hr','power'].includes(t.kind)?{target:t.kind,low:t.low,high:t.high}:null):null;
 const base={name:nameOf(w),intensity:'active',target:'open',low:'',high:''};
 const step=positive(p.distance)?{...base,kind:'distance',value:Number(p.distance)*(w.activity_type==='swimming'?1:1000)}:positive(p.duration)?{...base,kind:'time',value:Number(p.duration)*60}:null;
 if(step)return [candidate&&validSteps([{...step,...candidate}],w.activity_type)?{...step,...candidate}:step];
 return [];
}
const enc=new TextEncoder();
function fixedString(s,n){const out=new Uint8Array(n);let at=0;for(const ch of String(s)){const b=enc.encode(ch);if(at+b.length>=n)break;out.set(b,at);at+=b.length;}return [...out];}
const le=(n,size)=>Array.from({length:size},(_,i)=>Math.floor(n/256**i)&255);
const intensity={active:0,rest:1,warmup:2,cooldown:3,recovery:4};
const targetType={speed:0,hr:1,open:2,power:4};
export function validSteps(steps,sport){
 return Array.isArray(steps)&&steps.length>=1&&steps.length<=50&&steps.every(s=>{
 if(!['time','distance'].includes(s.kind)||!positive(s.value)||Number(s.value)>(s.kind==='time'?86400:1000000)||!Object.hasOwn(intensity,s.intensity)||!Object.hasOwn(targetType,s.target))return false;
 if(s.target==='open')return true;
 if(sport==='swimming'&&s.target!=='open')return false;
 if(s.target==='power'&&sport!=='cycling')return false;
 const limit=s.target==='hr'?250:s.target==='power'?2500:90;
 return positive(s.low)&&positive(s.high)&&Number(s.low)<=Number(s.high)&&Number(s.high)<=limit;
 });
}
export function encodeFitWorkout(w,steps,now=new Date()){
 if(!sports[w.activity_type]||!validSteps(steps,w.activity_type))throw Error('Confira modalidade, etapas, duração e alvos.');
 const data=[];
 const def=(local,global,fields)=>data.push(64|local,0,0,...le(global,2),fields.length,...fields.flat());
 const msg=(local,values)=>data.push(local,...values.flat());
 // File ID: workout, development manufacturer, stable per-session serial and timestamp.
 const stamp=Math.max(1,Math.floor((now.getTime()-Date.UTC(1989,11,31))/1000));
 let serial=2166136261;for(const ch of String(w.id||nameOf(w)))serial=Math.imul(serial^ch.charCodeAt(0),16777619)>>>0;
 def(0,0,[[0,1,0],[1,2,132],[2,2,132],[3,4,140],[4,4,134]]);
 msg(0,[5,le(255,2),le(0,2),le(serial||1,4),le(stamp,4)]);
 def(1,26,[[4,1,0],[6,2,132],[8,48,7]]);
 msg(1,[sports[w.activity_type],le(steps.length,2),fixedString(nameOf(w),48)]);
 def(2,27,[[254,2,132],[0,32,7],[1,1,0],[2,4,134],[3,1,0],[4,4,134],[5,4,134],[6,4,134],[7,1,0]]);
 for(const [i,s] of steps.entries()){
  const convert=n=>s.target==='speed'?Math.round(Number(n)/3.6*1000):s.target==='hr'?Math.round(Number(n))+100:s.target==='power'?Math.round(Number(n))+1000:0;
  msg(2,[le(i,2),fixedString(s.name||'Etapa '+(i+1),32),s.kind==='time'?0:1,le(Math.round(Number(s.value)*(s.kind==='time'?1000:100)),4),targetType[s.target],le(0,4),le(convert(s.low),4),le(convert(s.high),4),intensity[s.intensity]]);
 }
 const result=new Uint8Array(14+data.length+2);result[0]=14;result[1]=0x10;const view=new DataView(result.buffer);view.setUint16(2,2100,true);view.setUint32(4,data.length,true);result.set([46,70,73,84],8);view.setUint16(12,fitCrc(result,12),true);result.set(data,14);view.setUint16(result.length-2,fitCrc(result,result.length-2),true);return result;
}
export const exportName=w=>'JV-'+nameOf(w).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9-]+/g,'-').slice(0,48);
