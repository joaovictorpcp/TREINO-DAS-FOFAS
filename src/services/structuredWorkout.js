import {parsePace,formatPace} from './enduranceCalculators.js';
const num=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const positive=v=>num(v)>0?num(v):null;
export const intensityNames={warmup:'Aquecimento',active:'Estímulo',recovery:'Recuperação',rest:'Descanso',cooldown:'Desaquecimento'};
export const newStep=(intensity='active',kind='time',value=300)=>({name:intensityNames[intensity],intensity,kind,value,target:'open',low:'',high:''});
export function stepTarget(s,sport){
 if(s.target==='open')return {target:'open',low:'',high:''};
 const pace=['pace','swimPace'].includes(s.target);
 if(pace){
  if((s.target==='pace'&&sport!=='running')||(s.target==='swimPace'&&sport!=='swimming'))return null;
  const a=parsePace(String(s.low).replace(/[.,]/,':')),b=parsePace(String(s.high).replace(/[.,]/,':'));
  if(a===null||b===null||a>b||a<20||b>1800)return null;
  if(s.target==='swimPace')return {target:'open',low:'',high:''};
  const low=3600/b,high=3600/a;
  return high<=90?{target:'speed',low,high}:null;
 }
 const limits={hr:250,power:2500,speed:90,rpe:10},a=num(s.low),b=num(s.high);
 if(!Object.hasOwn(limits,s.target)||a===null||b===null||a>b||a<(s.target==='rpe'?0:1)||b>limits[s.target])return null;
 if(s.target==='power'&&sport!=='cycling'||sport==='swimming'&&['hr','speed'].includes(s.target))return null;
 return s.target==='rpe'?{target:'open',low:'',high:''}:{target:s.target,low:a,high:b};
}
export function stepLabel(s){
 if(!s||s.target==='open')return 'Livre';
 const units={hr:'bpm',power:'W',speed:'km/h',pace:'min/km',swimPace:'min/100 m',rpe:'PSE'};
 return String(s.low)+'–'+String(s.high)+' '+(units[s.target]||'');
}
export function compileBlocks(blocks,sport){
 if(!['running','cycling','swimming'].includes(sport)||!Array.isArray(blocks)||!blocks.length||blocks.length>50)return null;
 const steps=[];let seconds=0,meters=0,hasTime=false,hasDistance=false;
 for(const b of blocks){
  const repeat=num(b.repeat);
  if(!Number.isInteger(repeat)||repeat<1||repeat>25||!Array.isArray(b.steps)||!b.steps.length||b.steps.length>2)return null;
  for(let r=0;r<repeat;r++)for(const [i,s] of b.steps.entries()){
   if(!s||!Object.hasOwn(intensityNames,s.intensity)||!['time','distance'].includes(s.kind))return null;
   if(b.omitLastRecovery&&b.steps.length===2&&i===1&&r===repeat-1&&s.intensity==='recovery')continue;
   const v=positive(s.value),target=stepTarget(s,sport);
   if(v===null||!Number.isInteger(v)||v>(s.kind==='time'?86400:1000000)||!target)return null;
   if(s.kind==='time'){seconds+=v;hasTime=true;}else{meters+=v;hasDistance=true;}
   steps.push({name:String(s.name||intensityNames[s.intensity]).slice(0,80),kind:s.kind,value:v,intensity:s.intensity,...target,displayTarget:stepLabel(s)});
   if(steps.length>50)return null;
  }
 }
 return {steps,seconds,meters,hasTime,hasDistance,mixed:hasTime&&hasDistance,deviceLimited:blocks.some(b=>b.steps.some(s=>['rpe','swimPace'].includes(s.target)))};
}
export const effectiveBlocks=(w,o={})=>o.blocks!==undefined?o.blocks:(w.blocks||[]);
export function resolveVolume(w,o,sport){
 const blocks=effectiveBlocks(w,o),duration=o.duration!==undefined&&o.duration!==''?o.duration:w.duration??w.duration_minutes,distance=o.distance!==undefined&&o.distance!==''?o.distance:w.distance??w.distance_km;
 if(!blocks?.length)return {valid:true,structured:false,duration,distance,blocks:[]};
 const c=compileBlocks(blocks,sport);if(!c)return {valid:false,structured:true,blocks,error:'Confira etapas, repetições, alvos e limite de 50 etapas expandidas.'};
 const d=positive(duration),km=positive(distance),factor=sport==='swimming'?1:1000;
 // Mixed units have only known minimums; missing totals are not invented.
 const exactTime=c.hasTime&&!c.hasDistance?Math.round(c.seconds/60*1000)/1000:null;
 const exactDistance=c.hasDistance&&!c.hasTime?c.meters/factor:null;
 if(exactTime===null&&d!==null&&d+1e-6<c.seconds/60||exactDistance===null&&km!==null&&km*factor+1e-6<c.meters)return {...c,valid:false,structured:true,blocks,error:'A estimativa total não pode ser menor que as parcelas conhecidas.'};
 const out={...c,structured:true,blocks,duration:exactTime??d,distance:exactDistance??km};
 return {...out,valid:out.duration!==null||out.distance!==null,error:'Informe uma estimativa de volume total para o treino misto.'};
}
export function scaleBlocks(blocks,sport,factor){
 const c=compileBlocks(blocks,sport);
 if(!c||c.mixed||!Number.isFinite(factor)||factor<=0)return null;
 const scalable=blocks.filter(b=>b.scalable&&Number(b.repeat)===1&&b.steps.length===1&&b.steps[0].intensity==='active');
 if(!scalable.length)return null;
 const total=c.hasTime?c.seconds:c.meters,adjustable=scalable.reduce((s,b)=>s+Number(b.steps[0].value),0),fixed=total-adjustable;
 const ratio=(total*factor-fixed)/adjustable;
 if(ratio<=0)return null;
 const next=blocks.map(b=>scalable.includes(b)?{...b,steps:b.steps.map(s=>({...s,value:Math.max(1,Math.round(Number(s.value)*ratio))}))}:b);
 return compileBlocks(next,sport)?next:null;
}
export function fromIntensityTarget(t,sport){
 if(!t||t.sport!==sport)return null;
 if(t.kind==='pace'||t.kind==='swimPace')return {target:t.kind,low:formatPace(t.low),high:formatPace(t.high)};
 if(['hr','power'].includes(t.kind))return {target:t.kind,low:t.low,high:t.high};
 return null;
}
export function blockText(blocks,sport){
 const c=compileBlocks(blocks,sport);if(!c)return '';
 return blocks.map(b=>(Number(b.repeat)>1?b.repeat+' × (':'')+b.steps.map(s=>s.name+' '+(s.kind==='time'?Number(s.value)/60+' min':s.value+' m')+' · '+stepLabel(s)).join(' + ')+(Number(b.repeat)>1?')':'')+(b.omitLastRecovery&&b.steps.length===2?' · sem recuperação final':'')).join('\n');
}
