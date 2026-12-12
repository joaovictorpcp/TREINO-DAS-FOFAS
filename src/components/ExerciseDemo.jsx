import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {PlayCircle,X,Save,ExternalLink,Search,Check,Box as Cube} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {supabase} from '../services/supabase';
import {exerciseDemoKey,youtubeId,embedUrl,watchUrl,validVideoId} from '../services/exerciseDemos';
import {validCrossfitId,validMediaUrl,suggestedQuery,crossfitPage} from '../services/crossfitCatalog';
import {libraryRequest} from '../services/exerciseLibraryClient';
import './ExerciseDemo.css';

const fields='video_id,crossfit_id,crossfit_name,muscles,instructions';
export default function ExerciseDemo({name,coachId,onSaved}){
 const {session,role}=useAuth();const uid=session?.user?.id;
 const owner=coachId||(role==='professor'?uid:null),key=exerciseDemoKey(name);
 const [open,setOpen]=useState(false);
 if(!key||!owner||!uid)return null;
 return <>
  <button type="button" className="jv-demo-trigger" title={'Ver execução: '+name} aria-label={'Ver execução: '+name} onClick={e=>{e.preventDefault();e.stopPropagation();setOpen(true);}}><PlayCircle size={19} aria-hidden="true"/></button>
  {open&&<DemoDialog key={uid+':'+owner+':'+key} name={String(name)} owner={owner} exerciseKey={key} editable={role==='professor'&&owner===uid} onSaved={onSaved} close={()=>setOpen(false)}/>}
 </>;
}

function Clip({media,onRetry}){
 const [failed,setFailed]=useState(false);
 const [frame,setFrame]=useState(0),[frameFailed,setFrameFailed]=useState(false);
 const clip=validMediaUrl(media?.clip,media?.id);
 const frames=(media?.frames||[]).map(x=>validMediaUrl(x,media?.id)).filter(Boolean);
 useEffect(()=>{setFailed(false);setFrameFailed(false);setFrame(0);},[media]);
 return <section className="jv-demo-clip">
  {clip&&!failed?<video src={clip} autoPlay muted loop playsInline controls preload="metadata" onError={()=>setFailed(true)} aria-label="Animação 3D do exercício"/>:frames.length&&!frameFailed?<><img src={frames[frame%frames.length]} alt={'Posição '+(frame+1)+' do exercício'} onError={()=>setFrameFailed(true)}/><div className="jv-demo-frame-controls"><button type="button" className="btn" onClick={()=>setFrame(i=>(i+frames.length-1)%frames.length)}>Anterior</button><span>{frame+1}/{frames.length}</span><button type="button" className="btn" onClick={()=>setFrame(i=>(i+1)%frames.length)}>Próxima</button></div></>:<p role="status">Não foi possível reproduzir a animação.</p>}
  {(failed||frameFailed)&&<button type="button" className="btn" onClick={onRetry}>Atualizar mídia</button>}
  <small className="jv-demo-credit"><a href={crossfitPage(media.id)} target="_blank" rel="noopener noreferrer">CrossFitOS</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a><br/>{media.credit}</small>
 </section>;
}

function DemoDialog({name,owner,exerciseKey,editable,close,onSaved}){
 const dialog=useRef(null),closeRef=useRef(null),alive=useRef(true);
 const [record,setRecord]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[saved,setSaved]=useState(''),[editing,setEditing]=useState(false),[saving,setSaving]=useState(false),[play,setPlay]=useState(false);
 const [url,setUrl]=useState(''),[muscles,setMuscles]=useState(''),[instructions,setInstructions]=useState('');
 const [source,setSource]=useState('crossfit'),[selected,setSelected]=useState(null),[query,setQuery]=useState(suggestedQuery(name)),[items,setItems]=useState([]),[searched,setSearched]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(null),[media,setMedia]=useState(null),[mediaError,setMediaError]=useState(''),[mediaBusy,setMediaBusy]=useState(false),[confirmed,setConfirmed]=useState(false);
 const searchAbort=useRef(null),mediaAbort=useRef(null);
 useEffect(()=>{
  const el=dialog.current,previous=document.activeElement,oldOverflow=document.body.style.overflow;
  alive.current=true;el.showModal();document.body.style.overflow='hidden';closeRef.current?.focus();
  return()=>{alive.current=false;searchAbort.current?.abort();mediaAbort.current?.abort();document.body.style.overflow=oldOverflow;if(el.open)el.close();if(previous?.isConnected)previous.focus({preventScroll:true});};
 },[]);
 const fill=row=>{setRecord(row||null);setUrl(watchUrl(row?.video_id)||'');setMuscles(row?.muscles||'');setInstructions(row?.instructions||'');setSource(row?.crossfit_id?'crossfit':row?.video_id?'youtube':'crossfit');setSelected(row?.crossfit_id?{id:row.crossfit_id,name:row.crossfit_name}:null);setConfirmed(Boolean(row?.crossfit_id));};
 useEffect(()=>{
  let active=true;const controller=new AbortController();
  (async()=>{try{
   const {data,error}=await supabase.from('jv_exercise_demos').select(fields).eq('coach_id',owner).eq('exercise_key',exerciseKey).abortSignal(controller.signal).maybeSingle();
   if(error)throw error;if(active){fill(data);setEditing(editable&&!data);}
  }catch{if(active)setError('Não foi possível consultar a demonstração. Feche e tente novamente.');}finally{if(active)setLoading(false);}})();
  if(editable)libraryRequest({action:'status'},controller.signal).then(v=>{if(active)setStatus(v.configured===true);}).catch(()=>{if(active)setStatus(null);});
  return()=>{active=false;controller.abort();};
 },[owner,exerciseKey,editable]);

 async function loadMedia(id,preview=false){
  if(!validCrossfitId(id))return;
  mediaAbort.current?.abort();const c=new AbortController();mediaAbort.current=c;
  setMedia(null);setMediaError('');setMediaBusy(true);
  try{const data=await libraryRequest(preview?{action:'preview',id}:{action:'linked',coachId:owner,exerciseKey},c.signal);if(!c.signal.aborted&&alive.current){if(data.id!==id)throw Error('Demonstração alterada. Feche e abra novamente.');setMedia(data);}}
  catch(e){if(!c.signal.aborted&&alive.current)setMediaError(e.message||'Animação indisponível.');}
  finally{if(!c.signal.aborted&&alive.current)setMediaBusy(false);}
 }
 async function search(){
  if(busy||query.trim().length<2)return;
  searchAbort.current?.abort();const c=new AbortController();searchAbort.current=c;
  setBusy(true);setError('');setItems([]);setSearched(false);
  try{const data=await libraryRequest({action:'search',query:suggestedQuery(query).trim()},c.signal);if(!c.signal.aborted&&alive.current){setItems((data.items||[]).filter(x=>validCrossfitId(x.id)&&typeof x.name==='string'));setSearched(true);setStatus(true);}}
  catch(e){if(!c.signal.aborted&&alive.current)setError(e.message||'Busca indisponível.');}
  finally{if(!c.signal.aborted&&alive.current)setBusy(false);}
 }
 function choose(item){setSelected(item);setConfirmed(false);setError('');loadMedia(item.id,true);}
 function switchSource(next){searchAbort.current?.abort();setBusy(false);mediaAbort.current?.abort();setSource(next);setError('');setMedia(null);setMediaBusy(false);setMediaError('');setPlay(false);}
 async function save(e){
  e.preventDefault();e.stopPropagation();if(!editable||saving||loading)return;
  const id=youtubeId(url);
  if((source==='youtube'||url.trim())&&!id){setError('Informe um link válido de vídeo do YouTube ou Shorts.');return;}
  if(source==='crossfit'&&(!validCrossfitId(selected?.id)||!confirmed)){setError('Selecione a animação e confirme a variação do exercício.');return;}
  setSaving(true);setError('');setSaved('');
  try{
   const row={coach_id:owner,exercise_key:exerciseKey,display_name:name.trim().slice(0,180),video_id:id||null,crossfit_id:source==='crossfit'?selected.id:null,crossfit_name:source==='crossfit'?selected.name.slice(0,180):null,muscles:muscles.trim(),instructions:instructions.trim(),updated_at:new Date().toISOString()};
   const {data,error}=await supabase.from('jv_exercise_demos').upsert(row,{onConflict:'coach_id,exercise_key'}).select(fields).single();
   if(error||!data||data.video_id!==row.video_id||data.crossfit_id!==row.crossfit_id)throw error||Error('Save not confirmed');
   if(alive.current){fill(data);setEditing(false);setPlay(false);setMedia(null);setMediaError('');setSaved('Demonstração salva para este exercício.');onSaved?.();}
  }catch{if(alive.current)setError('Não foi possível salvar. Confira a conexão e tente novamente.');}finally{if(alive.current)setSaving(false);}
 }
 const id=record?.video_id,video=embedUrl(id),cross=validCrossfitId(record?.crossfit_id);
 const reset=()=>{mediaAbort.current?.abort();fill(record);setEditing(false);setMedia(null);setMediaBusy(false);setError('');setMediaError('');};
 const youtubePlayer=()=> <><div className="jv-demo-player">{play?<iframe title={'Demonstração: '+name} src={video} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:<button type="button" className="jv-demo-play" onClick={()=>setPlay(true)}><PlayCircle size={42}/><strong>Carregar vídeo</strong><small>Reprodução pelo YouTube</small></button>}</div><a className="jv-demo-link" href={watchUrl(id)} target="_blank" rel="noopener noreferrer">Abrir no YouTube <ExternalLink size={14}/></a></>;
 return createPortal(<dialog ref={dialog} className="jv-demo-dialog" aria-label={'Execução de '+name} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{e.stopPropagation();if(e.target===dialog.current)close();}}>
  <div className="jv-demo-content" onClick={e=>e.stopPropagation()}>
   <header className="jv-demo-head"><div><small>DEMONSTRAÇÃO DO EXERCÍCIO</small><h2>{name}</h2></div><button type="button" ref={closeRef} className="jv-demo-trigger" aria-label="Fechar demonstração" onClick={close}><X size={22}/></button></header>
   {loading&&<p role="status">Carregando demonstração…</p>}
   {error&&<p role="alert" className="jv-demo-error">{error}</p>}
   {saved&&<p role="status">{saved}</p>}
   {!loading&&!editing&&record&&<>
    {cross&&<><div className="jv-demo-source-label"><Cube size={15}/> Animação 3D · {record.crossfit_name}</div>
     {mediaBusy?<p role="status">Carregando animação…</p>:media?<Clip media={media} onRetry={()=>loadMedia(record.crossfit_id)}/>:<button type="button" className="btn btn-primary" onClick={()=>{setPlay(false);loadMedia(record.crossfit_id);}}><PlayCircle size={19}/> {mediaError?'Tentar novamente':'Reproduzir animação 3D'}</button>}
     {mediaError&&<p role="status">{mediaError}</p>}
     {video&&<details><summary>Vídeo alternativo · YouTube</summary>{youtubePlayer()}</details>}
    </>}
    {!cross&&video&&youtubePlayer()}
    {record.muscles&&<section><h3>Músculos trabalhados</h3><p>{record.muscles}</p></section>}
    {record.instructions&&<section><h3>Como executar</h3><p>{record.instructions}</p></section>}
   </>}
   {!loading&&!editing&&!record&&!error&&<p>O treinador ainda não cadastrou uma demonstração para este exercício.</p>}
   {!loading&&editable&&!editing&&<button type="button" className="btn" onClick={()=>{setPlay(false);setMedia(null);setSaved('');setError('');setEditing(true);}}>{record?'Editar demonstração':'Cadastrar demonstração'}</button>}
   {!loading&&editable&&editing&&<form className="jv-demo-form" onSubmit={save}>
    <div className="jv-demo-tabs" role="group" aria-label="Fonte da demonstração"><button type="button" aria-pressed={source==='crossfit'} onClick={()=>switchSource('crossfit')} disabled={saving}><Cube size={16}/> Biblioteca 3D</button><button type="button" aria-pressed={source==='youtube'} onClick={()=>switchSource('youtube')} disabled={saving}><PlayCircle size={16}/> YouTube / Shorts</button></div>
    {source==='crossfit'&&<>
     {status===false&&<div className="jv-demo-notice">Biblioteca 3D aguardando ativação da chave. Você pode cadastrar o YouTube agora.</div>}
     <label>Buscar animação (português ou inglês)<div className="jv-demo-search"><input className="input" maxLength={100} value={query} disabled={busy||saving} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();search();}}} placeholder="Ex.: goblet squat"/><button type="button" className="btn" disabled={busy||saving||query.trim().length<2||status===false} onClick={search}><Search size={17}/>{busy?'Buscando…':'Buscar'}</button></div></label>
     {searched&&!items.length&&<p>Nenhum resultado. Tente outro nome em inglês ou utilize YouTube.</p>}
     {items.length>0&&<div className="jv-demo-results">{items.map(x=><button type="button" key={x.id} aria-pressed={selected?.id===x.id} disabled={saving} onClick={()=>choose(x)}><span>{x.name}</span>{selected?.id===x.id?<Check size={17}/>:<PlayCircle size={17}/>}</button>)}</div>}
     {selected&&<div className="jv-demo-selection"><strong>Selecionado: {selected.name}</strong>{mediaBusy?<p role="status">Carregando prévia…</p>:media?<Clip media={media} onRetry={()=>loadMedia(selected.id,true)}/>:<button type="button" className="btn" onClick={()=>loadMedia(selected.id,true)}>Conferir prévia 3D</button>}{mediaError&&<p role="status">{mediaError}</p>}<label className="jv-demo-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={saving}/> Conferi que é a mesma variação do exercício.</label></div>}
    </>}
    <label>{source==='crossfit'?'YouTube ou Shorts (alternativo, opcional)':'Link do YouTube ou Shorts'}<input className="input" type="text" inputMode="url" maxLength={500} value={url} disabled={saving} onChange={e=>setUrl(e.target.value)} placeholder="https://youtu.be/..." required={source==='youtube'}/></label>
    <label>Músculos trabalhados (opcional)<input className="input" maxLength={180} value={muscles} disabled={saving} onChange={e=>setMuscles(e.target.value)}/></label>
    <label>Orientações de execução (opcional)<textarea className="input" rows={3} maxLength={2000} value={instructions} disabled={saving} onChange={e=>setInstructions(e.target.value)}/></label>
    <small>Vínculo reutilizado nos treinos com o mesmo nome. Confirme a técnica e o equipamento antes de salvar.</small>
    <button className="btn btn-primary" type="submit" disabled={saving||busy||(source==='crossfit'&&(!selected||!confirmed))}><Save size={17}/> {saving?'Salvando…':'Salvar demonstração'}</button>
    <button className="btn" type="button" disabled={saving} onClick={reset}>Cancelar</button>
   </form>}
  </div>
 </dialog>,document.body);
}
