import React from 'react';
import {Plus,Trash2,ArrowUp,ArrowDown} from 'lucide-react';
import {compileBlocks,newStep,stepLabel,intensityNames,fromIntensityTarget} from '../services/structuredWorkout';
const fmt=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
const duration=s=>Math.floor(s/60)+' min '+String(s%60).padStart(2,'0')+' s';
const fieldStyle={display:'grid',gap:4,fontSize:'.8rem'};
const gridStyle={display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,125px),1fr))',gap:8};
export function StructuredPreview({blocks,sport}){
 if(!Array.isArray(blocks)||!blocks.length)return null;
 const c=compileBlocks(blocks,sport);
 if(!c)return <small>Etapas incompletas ou incompatíveis.</small>;
 return <div style={{display:'grid',gap:7}}>
 <div style={{display:'flex',gap:2,height:30,alignItems:'end'}} aria-hidden="true">{c.steps.map((s,i)=><div key={i} style={{flex:1,height:s.intensity==='active'?'100%':['warmup','cooldown'].includes(s.intensity)?'55%':'30%',background:s.intensity==='active'?'var(--accent-primary,#d4ff00)':'#737980',borderRadius:2}}/>)}</div>
 <small>Sequência de etapas (largura ilustrativa) · {c.steps.length} etapas · {c.hasTime?duration(c.seconds):''}{c.mixed?' + ':''}{c.hasDistance?fmt(c.meters)+' m':''}{c.mixed?' · parcelas conhecidas, não totais completos':''}</small>
 {blocks.map((b,i)=><div key={i} style={{borderLeft:'2px solid var(--border-subtle)',paddingLeft:10,display:'grid',gap:4}}><strong style={{fontSize:'.85rem'}}>{b.repeat>1?b.repeat+' × bloco':'Bloco '+(i+1)}</strong>{b.steps.map((s,j)=><small key={j}>{s.name||intensityNames[s.intensity]} · {s.kind==='time'?duration(Number(s.value)):fmt(s.value)+' m'} · {stepLabel(s)}</small>)}{b.omitLastRecovery&&b.steps.length===2&&<small>Sem recuperação após a última repetição.</small>}</div>)}
 {c.deviceLimited&&<small>Alvos PSE/CSS ficam na orientação escrita; no FIT, essas etapas saem com alvo livre.</small>}
 </div>;
}
export default function StructuredWorkoutEditor({blocks=[],sport,onChange,intensityTarget,title='Construir etapas do treino',disabled=false}){
 const list=Array.isArray(blocks)?blocks:[];
 const update=(i,patch)=>onChange(list.map((b,j)=>i===j?{...b,...patch}:b));
 const updateStep=(i,j,patch)=>update(i,{steps:list[i].steps.map((s,k)=>k===j?{...s,...patch}:s)});
 const move=(i,by)=>{const next=[...list];[next[i],next[i+by]]=[next[i+by],next[i]];onChange(next);};
 const add=repeat=>onChange([...list,{id:crypto.randomUUID(),repeat:repeat?4:1,steps:repeat?[newStep('active',sport==='running'||sport==='swimming'?'distance':'time',sport==='running'?400:sport==='swimming'?100:180),newStep('recovery','time',120)]:[newStep()],scalable:false,omitLastRecovery:false}]);
 const options=[['open','Livre'],['rpe','PSE (0–10)'],...(sport==='swimming'?[['swimPace','Pace (min/100 m)']]:[['hr','FC (bpm)'],['speed','Velocidade (km/h)']]),...(sport==='running'?[['pace','Pace (min/km)']]:sport==='cycling'?[['power','Potência (W)']]:[])];
 const ref=fromIntensityTarget(intensityTarget,sport);
 return <details className="glass-panel" style={{padding:12,margin:'12px 0'}}><summary style={{cursor:'pointer',fontWeight:600}}>{title} · {list.length} blocos</summary><fieldset disabled={disabled} style={{border:0,padding:0,margin:'10px 0 0',minWidth:0,display:'grid',gap:10}}>
 <small>Opcional. As etapas substituem a medida total quando todas usam tempo ou distância. Treinos mistos exigem estimativa de pelo menos um volume total. Os textos livres permanecem como orientações.</small>
 {list.map((b,i)=><div key={b.id||i} style={{border:'1px solid var(--border-subtle)',borderRadius:8,padding:10,display:'grid',gap:8}}>
 <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap'}}><strong>Bloco {i+1}</strong><div style={{display:'flex',gap:4}}><button type="button" className="btn" disabled={i===0} aria-label="Mover acima" onClick={()=>move(i,-1)}><ArrowUp size={14}/></button><button type="button" className="btn" disabled={i===list.length-1} aria-label="Mover abaixo" onClick={()=>move(i,1)}><ArrowDown size={14}/></button><button type="button" className="btn" aria-label="Excluir bloco" onClick={()=>onChange(list.filter((_,j)=>i!==j))}><Trash2 size={14}/></button></div></div>
 <label style={fieldStyle}>Repetições<input className="input" type="number" min="1" max="25" step="1" value={b.repeat} onChange={e=>update(i,{repeat:e.target.value,scalable:false})}/></label>
 {b.steps.map((s,j)=><div key={j} style={{display:'grid',gap:7,borderTop:'1px solid var(--border-subtle)',paddingTop:8}}>
 <div style={gridStyle}><label style={fieldStyle}>Tipo<select className="input" value={s.intensity} onChange={e=>updateStep(i,j,{intensity:e.target.value,name:intensityNames[e.target.value]})}>{Object.entries(intensityNames).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label style={fieldStyle}>Medida<select className="input" value={s.kind} onChange={e=>updateStep(i,j,{kind:e.target.value,value:''})}><option value="time">Tempo (s)</option><option value="distance">Distância (m)</option></select></label>
 <label style={fieldStyle}>{s.kind==='time'?'Segundos':'Metros'}<input className="input" type="number" min="1" step="1" value={s.value} onChange={e=>updateStep(i,j,{value:e.target.value})}/></label>
 <label style={fieldStyle}>Alvo<select className="input" value={s.target} onChange={e=>updateStep(i,j,{target:e.target.value,low:'',high:''})}>{options.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 {s.target!=='open'&&['low','high'].map(k=><label key={k} style={fieldStyle}>{k==='low'?'Limite inferior':'Limite superior'}<input className="input" value={s[k]} placeholder={['pace','swimPace'].includes(s.target)?'6:00':'valor'} onChange={e=>updateStep(i,j,{[k]:e.target.value})}/></label>)}</div>
 {ref&&s.intensity==='active'&&<button type="button" className="btn" onClick={()=>updateStep(i,j,ref)}>Usar faixa da prescrição individual</button>}</div>)}
 {b.steps.length===1&&<button type="button" className="btn" onClick={()=>update(i,{steps:[...b.steps,newStep('recovery','time',120)],scalable:false})}>Adicionar recuperação ao bloco</button>}
 {b.steps.length===2&&<><button type="button" className="btn" onClick={()=>update(i,{steps:[b.steps[0]],omitLastRecovery:false})}>Remover segunda etapa</button>{b.steps[1].intensity==='recovery'&&<label><input type="checkbox" checked={!!b.omitLastRecovery} onChange={e=>update(i,{omitLastRecovery:e.target.checked})}/> Omitir última recuperação</label>}</>}
 {b.steps.length===1&&Number(b.repeat)===1&&b.steps[0].intensity==='active'&&<label><input type="checkbox" checked={!!b.scalable} onChange={e=>update(i,{scalable:e.target.checked})}/> Permitir ajuste automático do volume deste bloco contínuo</label>}
 </div>)}
 <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="btn" type="button" disabled={list.length>=50} onClick={()=>add(false)}><Plus size={15}/> Etapa</button><button className="btn" type="button" disabled={list.length>=50} onClick={()=>add(true)}><Plus size={15}/> Bloco repetido</button></div>
 <StructuredPreview blocks={list} sport={sport}/>
 <small>Limite de 50 etapas expandidas. Repetições, recuperações e alvos não aumentam automaticamente. Apenas blocos contínuos marcados podem variar se a sessão for toda por tempo ou toda por distância.</small>
 </fieldset></details>;
}
