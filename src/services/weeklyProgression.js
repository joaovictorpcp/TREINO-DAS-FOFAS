import {isCardio,cardioPlanFields} from './mixedWorkout.js';
import {effectiveBlocks,scaleBlocks,compileBlocks} from './structuredWorkout.js';
// Editable rule-based suggestions, not an adaptive or clinically validated prescription.
const numeric=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const round=(v,step)=>Math.max(step,Math.round(v/step)*step);
const valid=(v,lo,hi)=>numeric(v)!==null&&Number(v)>=lo&&Number(v)<=hi;
export function progressionOptions(input){
 const o={growth:Number(input.growth),deloadEvery:Number(input.deloadEvery),deload:Number(input.deload),taper:Number(input.taper),strengthGrowth:Number(input.strengthGrowth)};
 if(!valid(input.growth,0,15)||!valid(input.deloadEvery,0,8)||!Number.isInteger(o.deloadEvery)||o.deloadEvery===1||!valid(input.deload,10,60)||!valid(input.taper,0,60)||!valid(input.strengthGrowth,0,5))return null;
 return o;
}
export function generateProgression(workout,modality,weeks,input){
 const o=progressionOptions(input);
 if(!o||!Number.isInteger(weeks)||weeks<1||weeks>24)return null;
 const existing=workout.weekOverrides||{},result={...existing};
 const distance=numeric(workout.distance),duration=numeric(workout.duration);
 const sourceExercises=workout.exercises||[];
 let build=1,strengthBuild=1,buildSteps=0;
 for(let n=2;n<=weeks;n++){
  const prev=existing[n]||{},manual=prev.manualFields||Object.keys(prev).filter(k=>!['generated','manualFields'].includes(k)&&!prev.generated);
  const taper=o.taper>0&&n===weeks;
  const deload=!taper&&o.deloadEvery>=2&&n%o.deloadEvery===0;
  if(!deload&&!taper&&(input.maxBuildSteps==null||buildSteps<input.maxBuildSteps)){build*=1+o.growth/100;strengthBuild*=1+o.strengthGrowth/100;buildSteps++;}
  const factor=build*(taper?1-o.taper/100:deload?1-o.deload/100:1);
  const auto={generated:true,phase:taper?'Taper':deload?'Descarga':o.growth===0&&o.strengthGrowth===0?'Manutenção':'Progressão'};
  if(modality==='weightlifting'){
   auto.exerciseOverrides=Object.fromEntries(sourceExercises.map(ex=>{
    if(isCardio(ex))return [ex.id,{}];
    const sets=numeric(ex.sets),load=numeric(ex.load);
    const fields={};
    if(sets!==null&&Number.isInteger(sets)&&sets>0)fields.sets=String(Math.max(1,Math.round(sets*(taper?1-o.taper/100:deload?1-o.deload/100:1))));
    if(load!==null&&load>0)fields.load=String(Math.round(load*strengthBuild*100)/100);
    return [ex.id,fields];
   }));
  }else if(effectiveBlocks(workout).length){
   const blocks=effectiveBlocks(workout),scaled=factor===1?blocks:scaleBlocks(blocks,modality,factor);
   auto.blocks=scaled||blocks;
   if(!scaled&&factor!==1)auto.phase='Revisão manual';
   if(scaled&&factor!==1){const totals=compileBlocks(scaled,modality);if(totals.hasTime)auto.distance=null;else auto.duration=null;}
   if(numeric(workout.rpe)!==null)auto.rpe=String(workout.rpe);
  }else{
   // Keep target intensity stable. Only scale quantitative volume; never rewrite interval text.
   if(distance!==null&&distance>0)auto.distance=String(round(distance*factor,modality==='swimming'?25:.1).toFixed(modality==='swimming'?0:1));
   if(duration!==null&&duration>0)auto.duration=String(Math.round(round(duration*factor,1)));
   if(numeric(workout.rpe)!==null)auto.rpe=String(workout.rpe);
  }
  result[n]={...auto,...Object.fromEntries(manual.filter(k=>Object.hasOwn(prev,k)).map(k=>[k,prev[k]])),manualFields:manual};
 }
 return result;
}
export function exerciseForWeek(ex,override){
 const patch=override?.exerciseOverrides?.[ex.id]||{};
 return {...ex,...Object.fromEntries((isCardio(ex)?cardioPlanFields:['sets','reps','load','rest','targetRpe']).filter(k=>patch[k]!==undefined&&(isCardio(ex)||patch[k]!=='')).map(k=>[k,patch[k]]))};
}
