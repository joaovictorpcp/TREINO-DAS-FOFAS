import React,{useState} from 'react';
import {Download,Share2,Watch,Plus,Trash2} from 'lucide-react';
import {workoutText,defaultSteps,validSteps,encodeFitWorkout,exportName} from '../services/workoutExport';
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export default function WorkoutExport({workout}){
 const sport=workout.activity_type||'weightlifting',canFit=['running','cycling','swimming'].includes(sport);
 const [steps,setSteps]=useState(()=>defaultSteps(workout));
 const [message,setMessage]=useState('');
 const [expanded,setExpanded]=useState(false);
 const change=(i,k,v)=>setSteps(old=>old.map((s,j)=>i===j?{...s,[k]:v}:s));
 const share=async()=>{const text=workoutText(workout);try{if(navigator.share){await navigator.share({title:'JV Performance — treino',text});setMessage('Compartilhamento solicitado.');}else if(navigator.clipboard){await navigator.clipboard.writeText(text);setMessage('Prescrição copiada.');}else{download(exportName(workout)+'.txt',text,'text/plain;charset=utf-8');setMessage('Arquivo de texto gerado.');}}catch(e){if(e.name!=='AbortError')setMessage('Não foi possível compartilhar. Use a opção de baixar.');}};
 const fit=()=>{try{download(exportName(workout)+'.fit',encodeFitWorkout(workout,steps),'application/octet-stream');setMessage('Arquivo FIT gerado. Importe no dispositivo compatível; não foi sincronizado automaticamente.');}catch(e){setMessage(e.message);}};
 return <section className="glass-panel" style={{padding:12,display:'grid',gap:10,margin:'10px 0'}}>
 <div style={{display:'flex',alignItems:'center',gap:8}}><Watch size={18}/><strong>Levar treino ao dispositivo</strong></div>
 <div style={{display:'flex',flexWrap:'wrap',gap:8}}><button type="button" className="btn" onClick={share}><Share2 size={16}/> Compartilhar prescrição</button><button type="button" className="btn" onClick={()=>download(exportName(workout)+'.txt',workoutText(workout),'text/plain;charset=utf-8')}><Download size={16}/> Texto</button>{canFit&&<button type="button" className="btn btn-primary" disabled={!validSteps(steps,sport)} onClick={fit}><Download size={16}/> Baixar FIT</button>}</div>
 {canFit&&<><small>{workout.meta?.prescription?.blocks?.length?'As etapas foram carregadas da prescrição estruturada, incluindo repetições. PSE e pace de natação saem com alvo livre no FIT; consulte a orientação escrita.':'Sem etapas estruturadas, o FIT usa uma etapa de volume total. Texto livre não se transforma automaticamente em intervalos. Configure se necessário.'}</small><button type="button" className="btn" onClick={()=>setExpanded(x=>!x)}>{expanded?'Ocultar':'Configurar'} etapas do relógio ({steps.length})</button>
 {expanded&&<div style={{display:'grid',gap:10}}>{steps.map((s,i)=><div key={i} style={{display:'grid',gap:8,borderTop:'1px solid var(--border-subtle)',paddingTop:10}}>
 <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}><strong>Etapa {i+1}</strong><button type="button" className="btn" aria-label="Remover etapa" onClick={()=>setSteps(old=>old.filter((_,j)=>j!==i))}><Trash2 size={15}/></button></div>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,130px),1fr))',gap:8}}>
 <label>Nome<input className="input" value={s.name} onChange={e=>change(i,'name',e.target.value)}/></label>
 <label>Tipo<select className="input" value={s.intensity} onChange={e=>change(i,'intensity',e.target.value)}>{[['warmup','Aquecimento'],['active','Principal'],['rest','Descanso'],['recovery','Recuperação'],['cooldown','Desaquecimento']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label>Medida<select className="input" value={s.kind} onChange={e=>setSteps(old=>old.map((x,j)=>j===i?{...x,kind:e.target.value,value:''}:x))}><option value="time">Tempo (s)</option><option value="distance">Distância (m)</option></select></label>
 <label>{s.kind==='time'?'Segundos':'Metros'}<input className="input" type="number" min="1" value={s.value} onChange={e=>change(i,'value',e.target.value)}/></label>
 <label>Alvo<select className="input" value={s.target} onChange={e=>change(i,'target',e.target.value)}><option value="open">Livre</option>{sport!=='swimming'&&<><option value="speed">Velocidade (km/h)</option><option value="hr">FC (bpm)</option></>}{sport==='cycling'&&<option value="power">Potência (W)</option>}</select></label>
 {s.target!=='open'&&['low','high'].map(k=><label key={k}>{k==='low'?'Mínimo':'Máximo'}<input className="input" type="number" min="1" step="any" value={s[k]} onChange={e=>change(i,k,e.target.value)}/></label>)}
 </div></div>)}
 <div style={{display:'flex',flexWrap:'wrap',gap:8}}><button type="button" className="btn" disabled={steps.length>=50} onClick={()=>setSteps(old=>[...old,{name:'Etapa '+(old.length+1),kind:'time',value:300,intensity:'active',target:'open',low:'',high:''}])}><Plus size={16}/> Adicionar etapa</button><button type="button" className="btn" onClick={()=>setSteps(defaultSteps(workout))}>Restaurar padrão</button></div></div>}
 <small>Garmin compatível: transferir o FIT via USB para GARMIN/NewFiles, se o modelo aceitar. Apple Watch e sincronização direta por conta precisam de integração própria. A compatibilidade física ainda precisa ser testada.</small></>}
 {!canFit&&<small>Musculação: prescrição completa por texto. Exportação nativa de exercícios depende do modelo do relógio.</small>}{message&&<p role="status" style={{fontSize:'.83rem'}}>{message}</p>}
 </section>;
}
