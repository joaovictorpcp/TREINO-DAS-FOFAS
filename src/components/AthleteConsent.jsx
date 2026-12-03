import React,{useEffect,useState} from 'react';
import {supabase} from '../services/supabase';
export default function AthleteConsent({athleteId}){
 const [coaches,setCoaches]=useState([]),[grants,setGrants]=useState([]),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{let live=true;setReady(false);(async()=>{try{
 const [w,g]=await Promise.all([supabase.from('workouts').select('user_id').eq('student_id',athleteId).neq('user_id',athleteId).limit(1000),supabase.from('jv_athlete_access').select('coach_id').eq('athlete_id',athleteId)]);
 if(w.error||g.error)throw Error('Consulta indisponível');
 if(live){const ids=[...new Set((w.data||[]).map(x=>x.user_id).filter(Boolean))];setCoaches(ids);setGrants((g.data||[]).map(x=>x.coach_id));setReady(true);}
 }catch{if(live)setMessage('Não foi possível consultar autorizações.');}})();return()=>{live=false;};},[athleteId]);
 async function change(coach,allow){if(busy)return;
 if(allow&&!window.confirm('Autorizar este treinador a consultar seu perfil esportivo, avaliações e registros de recuperação? Você pode revogar depois.'))return;
 setBusy(true);setMessage('');try{
 const result=allow?await supabase.from('jv_athlete_access').insert({athlete_id:athleteId,coach_id:coach}).select('coach_id').single():await supabase.from('jv_athlete_access').delete().eq('athlete_id',athleteId).eq('coach_id',coach).select('coach_id').single();
 if(result.error||!result.data)throw Error('Não confirmado');
 setGrants(old=>allow?[...old,coach]:old.filter(x=>x!==coach));setMessage(allow?'Consulta autorizada.':'Acesso revogado para novas consultas.');
 }catch{setMessage('Não foi possível confirmar a alteração.');}finally{setBusy(false);}}
 const ids=[...new Set([...coaches,...grants])];
 return <section className="glass-panel jv-profile-section"><h2>Compartilhamento com treinador</h2><p>Opcional. O treinador só pode consultar estes dados com sua autorização. Revogar não apaga informações já consultadas.</p>
 {ready?(ids.length?ids.map((id,i)=><div key={id} className="jv-profile-history"><strong>{ids.length===1?'Treinador dos seus treinos':'Treinador '+(i+1)} · {grants.includes(id)?'Autorizado':'Não autorizado'}</strong><button type="button" className="btn" disabled={busy} onClick={()=>change(id,!grants.includes(id))}>{grants.includes(id)?'Revogar acesso':'Autorizar consulta'}</button></div>):<small>Nenhum treinador com treino atribuído a você.</small>):<small>Autorizações indisponíveis ou carregando.</small>}{message&&<p role="status">{message}</p>}</section>;
}
