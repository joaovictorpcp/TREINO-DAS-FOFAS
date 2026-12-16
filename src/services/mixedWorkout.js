// Aerobic entries live alongside strength entries in the existing exercises JSON.
export const cardioTypes = {
 treadmill: 'Esteira · corrida', walk: 'Esteira · caminhada', run: 'Corrida ao ar livre',
 bike: 'Bicicleta', elliptical: 'Elíptico', rower: 'Remo ergométrico',
 stairs: 'Escada', other: 'Outro aeróbico'
};
export const isCardio = ex => ex?.kind === 'cardio';
export const cardioPlanFields = ['cardioMinutes','cardioDistance','cardioSpeed','cardioIncline','cardioLevel','targetRpe'];
export const cardioActualFields = ['actualMinutes','actualDistance','actualSpeed','actualIncline','actualLevel','actualRpe'];
export const createCardio = id => ({id,kind:'cardio',cardioType:'treadmill',name:cardioTypes.treadmill,block:'',sets:'',reps:'',rest:'',load:'',rpe:'',rir:'',targetRpe:'',cardioMinutes:'',cardioDistance:'',cardioSpeed:'',cardioIncline:'',cardioLevel:''});
export function cardioFields(ex, actual=false){
 const keys=actual?cardioActualFields:cardioPlanFields;
 const treadmill=['treadmill','walk'].includes(ex.cardioType);
 const speed=treadmill||['run','bike'].includes(ex.cardioType);
 const level=['bike','elliptical','rower','stairs','other'].includes(ex.cardioType);
 return [
  [keys[0],'Duração (min)'],[keys[1],'Distância (km)'],
  ...(speed?[[keys[2],'Velocidade (km/h)']]:[]),
  ...(treadmill?[[keys[3],'Inclinação (%)']]:[]),
  ...(level?[[keys[4],'Nível / resistência']]:[]),
  [keys[5],actual?'PSE (0–10)':'PSE alvo']
 ];
}
const has=v=>v!=null&&String(v).trim()!=='';
const num=v=>Number(String(v??'').replace(',','.'));
const within=(v,min,max)=>has(v)&&Number.isFinite(num(v))&&num(v)>=min&&num(v)<=max;
export function cardioValid(ex,actual=false){
 const [t,d,s,i,l,r]=actual?cardioActualFields:cardioPlanFields;
 const keys=new Set(cardioFields(ex,actual).map(([k])=>k));
 const optional=(k,min,max)=>!keys.has(k)||!has(ex[k])||within(ex[k],min,max);
 const target=String(ex[r]??'').trim().split(/\s*[-–]\s*/);
 const rpeOk=!has(ex[r])||(actual?within(ex[r],0,10):target.length<=2&&target.every(v=>within(v,0,10))&&(target.length===1||num(target[0])<=num(target[1])));
 return Object.hasOwn(cardioTypes,ex.cardioType)&&has(ex.name)&&(within(ex[t],0.1,1440)||within(ex[d],0.01,1000))&&
  optional(t,.1,1440)&&optional(d,.01,1000)&&optional(s,.1,100)&&optional(i,-10,40)&&optional(l,0,1000)&&rpeOk;
}
export function cardioSummary(ex,actual=false){
 const fields=actual?cardioActualFields:cardioPlanFields;
 const units=[' min',' km',' km/h','% incl.',' nível',''];
 const active=new Set(cardioFields(ex,actual).map(([k])=>k));
 return fields.map((k,i)=>active.has(k)&&has(ex[k])?(i===5?'PSE ':'')+String(ex[k])+units[i]:'').filter(Boolean).join(' · ')||'—';
}
export function resetCardioExecution(ex){
 if(!isCardio(ex))return ex;
 const copy={...ex}; for(const k of cardioActualFields)delete copy[k]; return copy;
}
export function insertCardioAfter(exercises, index, entry){
 // Insert after the entire current strength block, not inside a conjugated sequence.
 let pos=index+1;
 const parent=exercises[index];
 if(parent&&!isCardio(parent)){
  const letter=String(parent.block||'').match(/^[A-Za-z]+/)?.[0]?.toUpperCase();
  while(pos<exercises.length&&!isCardio(exercises[pos])&&(
   parent.supersetId&&exercises[pos].supersetId===parent.supersetId||
   letter&&String(exercises[pos].block||'').match(/^[A-Za-z]+/)?.[0]?.toUpperCase()===letter
  ))pos++;
 }
 return [...exercises.slice(0,pos),entry,...exercises.slice(pos)];
}
export function executionGroups(exercises){
 const groups=new Map();
 const mixed=exercises.some(isCardio);let segment=0;
 exercises.forEach((ex,index)=>{
  if(!has(ex.name))return;
  if(isCardio(ex)){const key='cardio:'+(ex.id??index);groups.set(key,{key,label:'Aeróbico · '+ex.name,items:[{ex,index}]});segment++;return;}
  const label=String(ex.block||'').trim().toUpperCase();
  const baseKey=label?'block:'+(label.match(/^[A-Z]+/)?.[0]||label):ex.supersetId?'superset:'+ex.supersetId:'exercise:'+index;
  const key=mixed&&segment?baseKey+':after-cardio:'+segment:baseKey;
  if(!groups.has(key))groups.set(key,{key,label:label?'Bloco '+(label.match(/^[A-Z]+/)?.[0]||label):'Exercício '+(index+1),items:[]});
  groups.get(key).items.push({ex,index});
 });
 return [...groups.values()];
}
