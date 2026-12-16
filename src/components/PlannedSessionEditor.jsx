import {isCardio,cardioValid} from '../services/mixedWorkout';
import {MixedCardioFields} from './MixedCardioEditor';
import React,{useState,useRef} from 'react';
import {getEndurancePrescription} from '../services/endurancePrescription';
import {workoutDay} from '../services/trainingLoad';
import StructuredWorkoutEditor from './StructuredWorkoutEditor';
import {resolveVolume} from '../services/structuredWorkout';
const optional=(v,min,max,integer=false)=>v===''||Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max&&(!integer||Number.isInteger(Number(v)));
const num=v=>v===''?null:Number(v);
export default function PlannedSessionEditor({workout,onSave}){
 const strength=(workout.activity_type||'weightlifting')==='weightlifting';
 const initial=getEndurancePrescription(workout)||workout.meta?.prescription||{};
 const [blocks,setBlocks]=useState(initial.blocks||[]);
 const [date,setDate]=useState(workoutDay(workout)||'');
 const [duration,setDuration]=useState(String(initial.duration??''));
 const [distance,setDistance]=useState(String(initial.distance??''));
 const [effort,setEffort]=useState(String(initial.effort??''));
 const [notes,setNotes]=useState(initial.mainSet||workout.main_set_description||'');
 const [phase,setPhase]=useState(workout.meta?.phase||'');
 const [exercises,setExercises]=useState(()=> (workout.exercises||[]).map(e=>({...e})));
 const [saving,setSaving]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false);
 const resolved=resolveVolume({blocks,duration,distance},{},workout.activity_type);
 const valid=date&&(!strength?resolved.valid&&(Number(resolved.duration)>0||Number(resolved.distance)>0)&&optional(String(resolved.duration??''),1,1440)&&optional(String(resolved.distance??''),.01,100000)&&optional(effort,0,10):exercises.every(e=>isCardio(e)?cardioValid(e):optional(String(e.sets??''),1,100,true)&&optional(String(e.load??''),0,1000)));
 async function submit(e){e.preventDefault();if(!valid||lock.current)return;
 if(!window.confirm('Salvar este ajuste no calendário do atleta? O banco pode ser compartilhado com a versão ativa.'))return;
 lock.current=true;setSaving(true);setMessage('');
 try{
 const p={...initial,mainSet:notes,...(!strength?{duration:num(String(resolved.duration??'')),distance:num(String(resolved.distance??'')),effort:num(effort),distanceUnit:workout.activity_type==='swimming'?'m':'km',blocks,structuredVersion:blocks.length?1:null}:{})};
 const patch={date:date===workoutDay(workout)?workout.date:new Date(date+'T12:00:00').toISOString(),main_set_description:notes,meta:{...(workout.meta||{}),phase,scheduledDay:new Date(date+'T12:00:00').getDay(),prescription:p,prescriptionRevision:new Date().toISOString()}};
 if(strength)patch.exercises=exercises;else Object.assign(patch,{duration_minutes:p.duration==null?null:Math.round(p.duration),distance_km:p.distance,session_rpe:num(effort)});
 const r=await onSave(workout,patch);setMessage(r.ok?'Ajuste salvo.':r.message||'Não foi possível salvar.');
 }catch{setMessage('Não foi possível salvar.');}finally{lock.current=false;setSaving(false);}
 }
 const field=(label,value,set,type='text',step)=><label>{label}<input className="input" type={type} step={step} value={value} onChange={e=>set(e.target.value)} disabled={saving}/></label>;
 return <details style={{borderTop:'1px solid var(--border-subtle)',paddingTop:10}}>
 <summary style={{cursor:'pointer',fontWeight:600}}>Ajustar sessão planejada</summary>
 <form onSubmit={submit} style={{display:'grid',gap:10,marginTop:12}}>
 <p>Altera somente esta sessão, não finaliza o treino. Confira a data e a recuperação do atleta. Se o aluno já iniciou um rascunho, combine a alteração com ele.</p>
 <div className="jv-profile-grid">{field('Data',date,setDate,'date')}{field('Fase',phase,setPhase)}{!strength&&<>{field('Duração (min)',duration,setDuration,'number','1')}{field(workout.activity_type==='swimming'?'Distância (m)':'Distância (km)',distance,setDistance,'number','any')}{field('PSE alvo',effort,setEffort,'number','0.5')}</>}</div>
 {strength&&exercises.map((ex,i)=><div key={ex.id??i} style={{display:'grid',gap:6}}><strong>{ex.name}</strong>{isCardio(ex)?<MixedCardioFields exercise={ex} disabled={saving} onChange={(k,value)=>setExercises(old=>old.map((x,j)=>i===j?{...x,[k]:value}:x))}/>:<div className="jv-profile-grid">{['sets','reps','load','targetRpe'].map(k=><label key={k}>{{sets:'Séries',reps:'Repetições',load:'Carga (kg)',targetRpe:'PSE alvo'}[k]}<input className="input" value={ex[k]??''} disabled={saving} onChange={e=>setExercises(old=>old.map((x,j)=>i===j?{...x,[k]:e.target.value}:x))}/></label>)}</div>}</div>)}
 {!strength&&<><StructuredWorkoutEditor blocks={blocks} sport={workout.activity_type} intensityTarget={initial.intensityTarget} onChange={setBlocks} disabled={saving}/>{blocks.length>0&&<small>{resolved.valid?'Volume utilizado: '+(resolved.duration??'—')+' min · '+(resolved.distance??'—')+' '+(workout.activity_type==='swimming'?'m':'km'):resolved.error}</small>}</>}
 <label>Orientações<textarea className="input" rows={3} value={notes} onChange={e=>setNotes(e.target.value)} disabled={saving}/></label>
 <button className="btn btn-primary" disabled={!valid||saving}>{saving?'Salvando...':'Salvar ajuste'}</button>{message&&<p role="status">{message}</p>}
 </form></details>;
}
