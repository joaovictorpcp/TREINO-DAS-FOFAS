import React from 'react';
import {Activity,Trash2} from 'lucide-react';
import {cardioTypes,cardioFields,cardioPlanFields,cardioActualFields,cardioValid,cardioSummary} from '../services/mixedWorkout';
import ExerciseDemo from './ExerciseDemo';
import './MixedCardioEditor.css';

export function MixedCardioFields({exercise,onChange,actual=false,disabled=false}){
 return <div className="jv-mixed-fields">{cardioFields(exercise,actual).map(([key,label])=><label key={key}>{label}<input className="input" type="text" inputMode={key==='targetRpe'?'text':'decimal'} value={exercise[key]??''} placeholder="—" onChange={e=>onChange(key,e.target.value)} disabled={disabled}/></label>)}</div>;
}
export default function MixedCardioEditor({exercise,onChange,onRemove,actual=false,coachId}){
 return <div className="jv-mixed-card">
  <div className="jv-mixed-head"><strong><Activity size={17}/> Aeróbico</strong><ExerciseDemo name={exercise.name} coachId={coachId}/>{onRemove&&<button type="button" className="btn" title="Remover aeróbico" aria-label="Remover aeróbico" onClick={onRemove}><Trash2 size={16}/></button>}</div>
  {!actual?<><label>Modalidade<select className="input" value={exercise.cardioType} onChange={e=>{const type=e.target.value;onChange('cardioType',type);onChange('name',cardioTypes[type]);for(const k of [...cardioPlanFields.slice(2,5),...cardioActualFields])onChange(k,'');}}>{Object.entries(cardioTypes).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  <label>Nome<input className="input" value={exercise.name} onChange={e=>onChange('name',e.target.value)}/></label></>:<p>Prescrito: {cardioSummary(exercise)}</p>}
  <MixedCardioFields exercise={exercise} actual={actual} onChange={onChange}/>
  {!cardioValid(exercise,actual)&&<small>Informe duração ou distância e confira os valores.</small>}
 </div>;
}
