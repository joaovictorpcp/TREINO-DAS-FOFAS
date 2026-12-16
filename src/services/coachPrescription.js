import {isCardio,cardioValid} from './mixedWorkout.js';
// Prescription editing never runs the athlete's completion path.
export const coachSaveStatus=(existing)=>existing?.status??'planned';
export const isCoachPrescription=(role,w)=>role==='professor'&&(!w||w.status==='planned');
export const preserveCoachStatus=(patch)=>{const {status,...rest}=patch;return rest;};
export function buildPrescriptionPatch(w,fields){
 const {date,category,activityType,exercises,observations,duration,effort,distance,mesocycle,week}=fields;
 const num=v=>String(v??'').trim()===''?null:Number(String(v).replace(',','.'));
 const strength=activityType==='weightlifting';
 const minutes=num(duration),rpe=num(effort),km=num(distance);
 if(!date||!Number.isFinite(Date.parse(date)))throw Error('Informe uma data válida.');
 if(minutes!==null&&(!Number.isInteger(minutes)||minutes<=0)||rpe!==null&&(!Number.isFinite(rpe)||rpe<0||rpe>10)||!strength&&km!==null&&(!Number.isFinite(km)||km<0))throw Error('Confira duração, distância e PSE alvo.');
 const validExercises=exercises.filter(e=>String(e?.name||'').trim());
 if(strength&&exercises.some(e=>isCardio(e)&&!cardioValid(e)))throw Error('Confira duração, distância e demais campos dos aeróbicos.');
 if(strength&&!validExercises.length)throw Error('Adicione pelo menos um exercício.');
 const meta={...(w?.meta||{}),mesocycle,week,prescriptionRevision:new Date().toISOString()};
 if(!strength){
  const p={...(w?.prescription_snapshot||{}),...(w?.meta?.prescription||{}),duration:minutes,distance:km,effort:rpe,distanceUnit:activityType==='swimming'?'m':'km'};
  // Identity and capture timestamps are database-managed.
  for(const key of ['capturedAt','source','scheduledDate','activityType','category','exercises'])delete p[key];
  meta.prescription=p;
 }else if(meta.prescription){meta.prescription={...meta.prescription,duration:minutes,effort:rpe};}
 return {date,category,observations,duration_minutes:minutes,session_rpe:rpe,...(!strength?{distance_km:km}:{}),meta,exercises:strength?validExercises:[]};
}
