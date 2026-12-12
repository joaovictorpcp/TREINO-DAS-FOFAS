import React,{useEffect,useMemo,useState} from 'react';
import {Search,BookOpen,CheckCircle2,RefreshCw} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {supabase} from '../services/supabase';
import {exerciseDemoKey} from '../services/exerciseDemos';
import {demoList} from '../services/crossfitCatalog';
import {libraryRequest} from '../services/exerciseLibraryClient';
import ExerciseDemo from '../components/ExerciseDemo';

export default function ExerciseLibraryPage(){
 const {session,role}=useAuth(),uid=session?.user?.id;
 const [rows,setRows]=useState([]),[demos,setDemos]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[status,setStatus]=useState(null),[query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[retry,setRetry]=useState(0),[limit,setLimit]=useState(30);
 useEffect(()=>{
  if(!uid||role!=='professor')return;
  const controller=new AbortController();let active=true;
  (async()=>{setLoading(true);setError('');try{
    const workouts=[];
    for(let offset=0;;offset+=200){
     const {data,error}=await supabase.from('workouts').select('exercises').eq('user_id',uid).order('id').range(offset,offset+199).abortSignal(controller.signal);
     if(error)throw error;workouts.push(...(data||[]));if(!active)return;if(!data||data.length<200)break;
     if(offset>=20000)throw Error('Limite de consulta atingido');
    }
    const catalog=[];
    for(let offset=0;;offset+=200){
     const {data,error}=await supabase.from('jv_exercise_demos').select('exercise_key,display_name,video_id,crossfit_id').eq('coach_id',uid).order('exercise_key').range(offset,offset+199).abortSignal(controller.signal);
     if(error)throw error;catalog.push(...(data||[]));if(!active)return;if(!data||data.length<200)break;
     if(offset>=20000)throw Error('Limite de consulta atingido');
    }
    if(active){setRows(demoList(workouts));setDemos(catalog);}
  }catch{if(active)setError('Não foi possível carregar a biblioteca. Tente novamente.');}finally{if(active)setLoading(false);}})();
  libraryRequest({action:'status'},controller.signal).then(v=>{if(active)setStatus(v.configured===true);}).catch(()=>{if(active)setStatus(null);});
  return()=>{active=false;controller.abort();};
 },[uid,role,retry]);
 const map=useMemo(()=>new Map(demos.map(x=>[x.exercise_key,x])),[demos]);
 const names=useMemo(()=>{const m=new Map(rows.map(r=>[r.key,r]));for(const d of demos)if(!m.has(d.exercise_key))m.set(d.exercise_key,{key:d.exercise_key,name:d.display_name,count:0});return [...m.values()];},[rows,demos]);
 const shown=names.filter(x=>(!query||x.key.includes(exerciseDemoKey(query)))&&(filter==='all'||(filter==='pending'?!map.has(x.key):filter==='3d'?Boolean(map.get(x.key)?.crossfit_id):Boolean(map.get(x.key)?.video_id&&!map.get(x.key)?.crossfit_id))));
 const linked=names.filter(x=>map.has(x.key)).length;
 if(role!=='professor')return <div className="page-container"><p>Acesso exclusivo do treinador.</p></div>;
 return <div className="page-container jv-library">
  <header><h1 className="page-title">Biblioteca de exercícios</h1><p>Vincule uma demonstração por nome, sem alterar os treinos já prescritos.</p></header>
  <div className="jv-library-stats"><div><small>Exercícios únicos</small><strong>{names.length}</strong></div><div><small>Com demonstração</small><strong>{linked}</strong></div><div><small>Pendentes</small><strong>{names.length-linked}</strong></div></div>
  <div className="jv-demo-notice">{status===true?'Biblioteca 3D configurada. Confira cada animação antes de vincular.':status===false?'Biblioteca 3D aguardando configuração. YouTube e Shorts continuam disponíveis.':'Status da biblioteca 3D não confirmado. YouTube e Shorts disponíveis.'}</div>
  <div className="jv-library-tools"><label><Search size={17}/><input className="input" aria-label="Buscar exercícios cadastrados" value={query} onChange={e=>{setQuery(e.target.value);setLimit(30);}} placeholder="Buscar exercício"/></label><select className="input" aria-label="Filtrar demonstrações" value={filter} onChange={e=>{setFilter(e.target.value);setLimit(30);}}><option value="all">Todos</option><option value="pending">Sem demonstração</option><option value="3d">Animação 3D</option><option value="youtube">YouTube</option></select></div>
  {error&&<p role="alert">{error} <button type="button" className="btn" onClick={()=>setRetry(v=>v+1)}><RefreshCw size={15}/> Tentar novamente</button></p>}
  {loading?<p role="status">Carregando exercícios…</p>:<section className="jv-library-list" aria-label="Exercícios cadastrados">
   {shown.slice(0,limit).map(x=>{const d=map.get(x.key);return <div key={x.key} className="jv-library-row"><div><strong>{x.name}</strong><small>{x.count} prescrições · {d?.crossfit_id?'3D':d?.video_id?'YouTube':'Sem demonstração'}</small></div>{d&&<CheckCircle2 size={16} color="var(--accent-primary)"/>}<ExerciseDemo name={x.name} coachId={uid} onSaved={()=>setRetry(v=>v+1)}/></div>;})}
   {!shown.length&&<p>Nenhum exercício encontrado.</p>}
   {shown.length>limit&&<button className="btn" type="button" onClick={()=>setLimit(v=>v+30)}>Mostrar mais ({shown.length-limit})</button>}
  </section>}
  <small><BookOpen size={15}/> Uma associação por nome normalizado. Variações diferentes precisam de conferência própria.</small>
 </div>;
}
