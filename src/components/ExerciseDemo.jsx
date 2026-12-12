import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {PlayCircle,X,Save,ExternalLink} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {supabase} from '../services/supabase';
import {exerciseDemoKey,youtubeId,embedUrl,watchUrl,validVideoId} from '../services/exerciseDemos';
import './ExerciseDemo.css';

export default function ExerciseDemo({name,coachId}){
 const {session,role}=useAuth();const uid=session?.user?.id;
 const owner=coachId||(role==='professor'?uid:null),key=exerciseDemoKey(name);
 const [open,setOpen]=useState(false);
 if(!key||!owner||!uid)return null;
 return <>
  <button type="button" className="jv-demo-trigger" title={'Ver execução: '+name} aria-label={'Ver execução: '+name} onClick={e=>{e.preventDefault();e.stopPropagation();setOpen(true);}}><PlayCircle size={19} aria-hidden="true"/></button>
  {open&&<DemoDialog key={uid+':'+owner+':'+key} name={String(name)} owner={owner} exerciseKey={key} editable={role==='professor'&&owner===uid} close={()=>setOpen(false)}/>}
 </>;
}

function DemoDialog({name,owner,exerciseKey,editable,close}){
 const dialog=useRef(null),closeRef=useRef(null),alive=useRef(true);
 const [record,setRecord]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[saved,setSaved]=useState(''),[editing,setEditing]=useState(false),[saving,setSaving]=useState(false),[play,setPlay]=useState(false);
 const [url,setUrl]=useState(''),[muscles,setMuscles]=useState(''),[instructions,setInstructions]=useState('');
 useEffect(()=>{
  const el=dialog.current,previous=document.activeElement,oldOverflow=document.body.style.overflow;
  alive.current=true;el.showModal();document.body.style.overflow='hidden';closeRef.current?.focus();
  return()=>{alive.current=false;document.body.style.overflow=oldOverflow;if(el.open)el.close();if(previous?.isConnected)previous.focus({preventScroll:true});};
 },[]);
 const fill=row=>{setRecord(row||null);setUrl(watchUrl(row?.video_id)||'');setMuscles(row?.muscles||'');setInstructions(row?.instructions||'');};
 useEffect(()=>{
  let active=true;const controller=new AbortController();
  (async()=>{try{
   const {data,error}=await supabase.from('jv_exercise_demos').select('video_id,muscles,instructions').eq('coach_id',owner).eq('exercise_key',exerciseKey).abortSignal(controller.signal).maybeSingle();
   if(error)throw error;if(active){fill(data);setEditing(editable&&!data);}
  }catch{if(active)setError('Não foi possível consultar a demonstração. Feche e tente novamente.');}finally{if(active)setLoading(false);}})();
  return()=>{active=false;controller.abort();};
 },[owner,exerciseKey,editable]);
 async function save(e){
  e.preventDefault();e.stopPropagation();if(!editable||saving||loading)return;
  const id=youtubeId(url);if(!id){setError('Informe um link válido de vídeo do YouTube.');return;}
  setSaving(true);setError('');setSaved('');
  try{
   const row={coach_id:owner,exercise_key:exerciseKey,display_name:name.trim().slice(0,180),video_id:id,muscles:muscles.trim(),instructions:instructions.trim(),updated_at:new Date().toISOString()};
   const {data,error}=await supabase.from('jv_exercise_demos').upsert(row,{onConflict:'coach_id,exercise_key'}).select('video_id,muscles,instructions').single();
   if(error||data?.video_id!==id)throw error||Error('Save not confirmed');
   if(alive.current){fill(data);setEditing(false);setPlay(false);setSaved('Demonstração salva para este exercício.');}
  }catch{if(alive.current)setError('Não foi possível salvar. Confira a conexão e tente novamente.');}finally{if(alive.current)setSaving(false);}
 }
 const id=record?.video_id,video=embedUrl(id);
 return createPortal(<dialog ref={dialog} className="jv-demo-dialog" aria-label={'Execução de '+name} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{e.stopPropagation();if(e.target===dialog.current)close();}}>
  <div className="jv-demo-content" onClick={e=>e.stopPropagation()}>
   <header className="jv-demo-head"><div><small>DEMONSTRAÇÃO DO EXERCÍCIO</small><h2>{name}</h2></div><button type="button" ref={closeRef} className="jv-demo-trigger" aria-label="Fechar demonstração" onClick={close}><X size={22}/></button></header>
   {loading&&<p role="status">Carregando demonstração…</p>}
   {error&&<p role="alert" className="jv-demo-error">{error}</p>}
   {saved&&<p role="status">{saved}</p>}
   {!loading&&!editing&&video&&<>
    <div className="jv-demo-player">{play?<iframe title={'Demonstração: '+name} src={video} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:<button type="button" className="jv-demo-play" onClick={()=>setPlay(true)}><PlayCircle size={42}/><strong>Carregar vídeo</strong><small>Reprodução pelo YouTube</small></button>}</div>
    <a className="jv-demo-link" href={watchUrl(id)} target="_blank" rel="noopener noreferrer">Abrir no YouTube <ExternalLink size={14}/></a>
    {record.muscles&&<section><h3>Músculos trabalhados</h3><p>{record.muscles}</p></section>}
    {record.instructions&&<section><h3>Como executar</h3><p>{record.instructions}</p></section>}
   </>}
   {!loading&&!editing&&!video&&!error&&<p>O treinador ainda não cadastrou uma demonstração para este exercício.</p>}
   {!loading&&editable&&!editing&&<button type="button" className="btn" onClick={()=>{setPlay(false);setSaved('');setError('');setEditing(true);}}>{validVideoId(id)?'Editar demonstração':'Cadastrar demonstração'}</button>}
   {!loading&&editable&&editing&&<form className="jv-demo-form" onSubmit={save}>
    <p>O link será reutilizado nos treinos deste treinador com o mesmo nome de exercício. Confira se a execução corresponde à variação prescrita.</p>
    <label>Link do YouTube<input className="input" type="text" inputMode="url" maxLength={500} value={url} disabled={saving} onChange={e=>setUrl(e.target.value)} placeholder="https://youtu.be/..." required/></label>
    <label>Músculos trabalhados (opcional)<input className="input" maxLength={180} value={muscles} disabled={saving} onChange={e=>setMuscles(e.target.value)}/></label>
    <label>Orientações de execução (opcional)<textarea className="input" rows={4} maxLength={2000} value={instructions} disabled={saving} onChange={e=>setInstructions(e.target.value)}/></label>
    <button className="btn btn-primary" type="submit" disabled={saving}><Save size={17}/> {saving?'Salvando…':'Salvar demonstração'}</button>
    <button className="btn" type="button" disabled={saving} onClick={()=>{fill(record);setEditing(false);setError('');}}>Cancelar</button>
   </form>}
  </div>
 </dialog>,document.body);
}
