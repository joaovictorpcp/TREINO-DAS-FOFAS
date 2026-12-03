import React,{useEffect,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {useStudent} from '../context/StudentContext';
import {supabase} from '../services/supabase';
import {TESTS,assess,showAssessment,comparable} from '../services/sportAssessments';
import {ClipboardList,Footprints,Bike,Waves,Dumbbell} from 'lucide-react';
import './AthleteProfilePage.css';
const enabled=import.meta.env.VITE_ATHLETE_PROFILE_ENABLED!=='false';
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const sports=[['running','Corrida',Footprints],['cycling','Ciclismo',Bike],['swimming','Natação',Waves],['weightlifting','Força',Dumbbell]];
const dateFmt=d=>String(d).split('-').reverse().join('/');
function AssessmentForm({athleteId,ownId}){
 const [sport,setSport]=useState('running'),[type,setType]=useState('cooper'),[raw,setRaw]=useState({}),[date,setDate]=useState(today),[protocol,setProtocol]=useState(''),[rows,setRows]=useState([]),[message,setMessage]=useState(''),[saving,setSaving]=useState(false),[ready,setReady]=useState(!enabled);
 const test=TESTS[type],result=assess(type,raw);
 const own=athleteId===ownId,canWrite=!enabled||own&&ready;
 useEffect(()=>{
  let live=true;if(!enabled)return;
  (async()=>{try{
   if(!own){const grant=await supabase.from('jv_athlete_access').select('athlete_id').eq('athlete_id',athleteId).eq('coach_id',ownId).maybeSingle();if(grant.error||!grant.data)throw Error('Sem autorização');}
   const response=await supabase.from('jv_sport_assessments').select('id,day,test_type,inputs,protocol').eq('athlete_id',athleteId).order('day',{ascending:false}).limit(200);
   if(response.error)throw response.error;
   if(live){setRows((response.data||[]).map(r=>({id:r.id,date:r.day,type:r.test_type,raw:r.inputs,protocol:r.protocol,result:assess(r.test_type,r.inputs)})).filter(r=>r.result));setReady(true);}
  }catch{if(live)setMessage('Histórico indisponível ou sem autorização. Confira as políticas de acesso.');}})();
  return()=>{live=false;};
 },[athleteId,ownId,own]);
 function choose(t){setType(t);setRaw({});setMessage('');}
 async function save(e){e.preventDefault();if(!canWrite||!result||!date||date>today()||!protocol.trim()||saving)return;
 const row={id:crypto.randomUUID(),date,type,raw:{...raw},protocol:protocol.trim(),result};
 setSaving(true);try{
 if(enabled){const {error}=await supabase.from('jv_sport_assessments').insert({id:row.id,athlete_id:athleteId,day:date,test_type:type,inputs:row.raw,protocol:row.protocol});if(error)throw error;}
 setRows(old=>[row,...old]);setMessage(enabled?'Avaliação registrada.':'Avaliação fictícia adicionada à sessão de demonstração.');setRaw({});
 }catch{setMessage('Não foi possível registrar a avaliação.');}finally{setSaving(false);}
 }
 async function remove(id){if(!canWrite||saving)return;if(enabled&&!window.confirm('Excluir esta avaliação?'))return;setSaving(true);try{if(enabled){const {data,error}=await supabase.from('jv_sport_assessments').delete().eq('id',id).eq('athlete_id',athleteId).select('id');if(error||!data?.length)throw Error('Exclusão não confirmada');}setRows(old=>old.filter(r=>r.id!==id));}catch{setMessage('Não foi possível excluir.');}finally{setSaving(false);}}
 const history=rows.filter(r=>TESTS[r.type].sport===sport).sort((a,b)=>b.date.localeCompare(a.date));
 return <>
 <nav className="jv-profile-choices" aria-label="Modalidade">{sports.map(([k,label,Icon])=><button type="button" className="btn" key={k} aria-pressed={sport===k} onClick={()=>{setSport(k);choose(Object.keys(TESTS).find(t=>TESTS[t].sport===k));}}><Icon size={16}/>{label}</button>)}</nav>
 {canWrite&&<form className="glass-panel jv-profile-section" onSubmit={save}>
 <h2><ClipboardList size={18}/> Nova avaliação</h2><label>Protocolo de avaliação<select className="input" value={type} onChange={e=>choose(e.target.value)}>{Object.entries(TESTS).filter(([,t])=>t.sport===sport).map(([k,t])=><option value={k} key={k}>{t.label}</option>)}</select></label>
 <p>{test.note} Utilize resultados já obtidos com orientação adequada; não realize esforços máximos só para preencher o sistema.</p>
 <div className="jv-profile-grid"><label>Data<input className="input" type="date" value={date} max={today()} onChange={e=>setDate(e.target.value)}/></label>{test.fields.map(([k,label,t])=><label key={k}>{label}<input className="input" type={t} step={t==='number'?'any':undefined} value={raw[k]??''} onChange={e=>setRaw(o=>({...o,[k]:e.target.value}))}/></label>)}</div>
 <label>Condições / protocolo (para comparar)<input className="input" value={protocol} maxLength={160} onChange={e=>setProtocol(e.target.value)} placeholder="Ex.: pista 400 m, mesmo protocolo"/></label>
 <div style={{borderTop:'1px solid var(--border-subtle)',paddingTop:12}}><small>{test.metric}</small><div style={{fontSize:'1.5rem',fontWeight:700}}>{result?showAssessment(type,result.value):'—'} <small>{test.unit.startsWith('s/')?'min:'+test.unit.replace('s/','s/'):test.unit}</small></div>{result?.extra!=null&&<p>{typeof result.extra==='number'?result.extra.toFixed(2)+' W/kg':result.extra}</p>}</div>
 <button className="btn btn-primary" disabled={!result||!protocol.trim()||!date||date>today()||saving}>{saving?'Salvando...':enabled?'Registrar avaliação':'Adicionar avaliação fictícia'}</button></form>}
 <section className="glass-panel jv-profile-section"><h2>Histórico da modalidade</h2>
 {!history.length?<p>Nenhum resultado registrado nesta modalidade.</p>:history.map((r,i)=>{const prev=history.slice(i+1).find(p=>p.date<r.date&&comparable(r,p));const diff=prev?r.result.value-prev.result.value:null;return <article className="jv-profile-history" key={r.id}><div style={{display:'flex',justifyContent:'space-between',gap:8}}><strong>{TESTS[r.type].label} · {dateFmt(r.date)}</strong>{canWrite&&<button type="button" className="btn" disabled={saving} onClick={()=>remove(r.id)}>Excluir</button>}</div><strong>{showAssessment(r.type,r.result.value)} {TESTS[r.type].unit.startsWith('s/')?'':r.result.unit}</strong><span>{r.protocol}{r.result.extra!=null?' · '+(typeof r.result.extra==='number'?r.result.extra.toFixed(2)+' W/kg':r.result.extra):''}</span>{diff!==null&&<small>Variação vs. {dateFmt(prev.date)}: {diff>0?'+':''}{diff.toFixed(2)} {r.result.unit}. Compare condições equivalentes.</small>}</article>})}
 </section>{message&&<p role="status" className="jv-profile-info">{message}</p>}
 </>;
}
export default function SportAssessmentsPage(){
 const {session,role}=useAuth(),{selectedStudentId}=useStudent();
 const [self,setSelf]=useState(false);const ownId=session?.user?.id,athleteId=role==='professor'&&!self?selectedStudentId:ownId;
 return <div className="page-container jv-profile"><header><small className="jv-profile-kicker">JV PERFORMANCE / AVALIAÇÕES</small><h1>Avaliações esportivas</h1><p>{enabled?'Resultados e histórico por modalidade':'Demonstração: use dados fictícios. Os registros ficam apenas nesta tela e são descartados ao sair.'}</p></header>{role==='professor'&&<button type="button" className="btn" onClick={()=>setSelf(v=>!v)}>{self?'Ver aluno selecionado':'Minhas avaliações'}</button>}{athleteId?<AssessmentForm key={athleteId+':'+ownId} athleteId={athleteId} ownId={ownId}/>:<p>Selecione um atleta.</p>}</div>;
}
