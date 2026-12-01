import React,{useRef,useState} from 'react';
import {Upload,FileCheck} from 'lucide-react';
import {parseActivityFile,activityFields} from '../../services/activityImport';
const fmt=v=>v==null?'—':Number(v).toLocaleString('pt-BR',{maximumFractionDigits:2});
export default function ActivityImport({sport,workoutDate,onApply,disabled}){
 const [summary,setSummary]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[applied,setApplied]=useState(false);
 const sequence=useRef(0);
 async function choose(e){const file=e.target.files?.[0];e.target.value='';if(!file)return;const token=++sequence.current;setBusy(true);setError('');setSummary(null);setApplied(false);
 try{const s=await parseActivityFile(file);if(token!==sequence.current)return;activityFields(s,sport);setSummary(s);}catch(err){if(token===sequence.current)setError(err.message||'Não foi possível ler a atividade.');}finally{if(token===sequence.current)setBusy(false);}}
 const fields=summary?activityFields(summary,sport):null;
 const start=summary?.start?new Date(summary.start):null;
 const startDay=start?start.getFullYear()+'-'+String(start.getMonth()+1).padStart(2,'0')+'-'+String(start.getDate()).padStart(2,'0'):null;
 return <details className="glass-panel" style={{padding:14,margin:'12px 0'}}>
 <summary style={{cursor:'pointer',fontWeight:600}}>Importar atividade (opcional)</summary>
 <div style={{display:'grid',gap:10,marginTop:12}}>
 <p style={{fontSize:'.83rem',color:'var(--text-secondary)'}}>FIT, TCX ou GPX, até 25 MB. A leitura ocorre neste navegador; apenas os indicadores escolhidos entram no treino. O arquivo e as coordenadas não são enviados.</p>
 <label className="btn" style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer'}}><Upload size={17}/> Selecionar arquivo<input type="file" accept=".fit,.tcx,.gpx" onChange={choose} disabled={disabled||busy} style={{maxWidth:'100%',fontSize:'.8rem'}}/></label>
 {busy&&<p role="status">Lendo atividade...</p>}{error&&<p role="alert">{error}</p>}
 {summary&&fields&&<div style={{display:'grid',gap:9,borderTop:'1px solid var(--border-subtle)',paddingTop:12}}>
 <strong><FileCheck size={16}/> Resumo {summary.format}</strong>
 <small>{start?start.toLocaleString('pt-BR'):'Data não informada'} · {summary.sport||'Modalidade não identificada; confira o treino selecionado'}</small>
 {startDay&&startDay!==workoutDate&&<p style={{color:'var(--accent-warning,#fbbf24)'}}>A data do arquivo difere da sessão planejada. Confirme se este é o treino correto. A data do treino não será alterada.</p>}
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(120px,1fr))',gap:8}}>{[
 ['Duração de treino',fields.duration===null?'—':fields.duration+' min'],
 ['Tempo decorrido (GPX)',summary.timeKind==='elapsed'&&summary.seconds!==null?fmt(summary.seconds/60)+' min':'—'],
 ['Distância',fields.distance===null?'—':fmt(fields.distance)+(sport==='swimming'?' m':' km')],
 ['FC média',fields.hr===null?'—':fields.hr+' bpm'],
 ['Potência média',fields.power===null?'—':fields.power+' W'],
 ['NP',fields.np===null?'—':fields.np+' W'],
 ['Cadência informada',summary.cadence===null?'—':fmt(summary.cadence)],
 ['Elevação',fields.ascent===null?'—':fields.ascent+' m']
 ].map(([k,v])=><div key={k} style={{padding:9,background:'var(--bg-primary)',borderRadius:8}}><small>{k}</small><div><strong>{v}</strong></div></div>)}</div>
 {summary.warnings.map(w=><small key={w} style={{color:'var(--text-secondary)'}}>{w}</small>)}
 <small>Os campos disponíveis substituirão os valores equivalentes no formulário. Confira duração, modalidade, distância e PSE antes de finalizar. Sem gravação automática.</small>
 <button type="button" className="btn btn-primary" disabled={disabled||busy||applied||!Object.values(fields).some(v=>v!==null)} onClick={()=>{onApply(fields,summary);setApplied(true);}}>{applied?'Dados aplicados ao formulário':'Aplicar dados ao treino'}</button>
 <button type="button" className="btn" onClick={()=>{setSummary(null);setApplied(false);}}>Descartar prévia</button>
 </div>}
 </div></details>;
}
