import {isCardio} from '../services/mixedWorkout';
import React,{useEffect,useState} from 'react';
import {supabase} from '../services/supabase';
import {useAuth} from '../context/AuthContext';
import {methods,limits,defaultPercent,targetFor,targetLabel,referencesFor,recentVolume} from '../services/prescriptionTargets';
import {resolveVolume} from '../services/structuredWorkout';
import {recoverySummary} from '../services/recoveryContext';
import {dayKey,shiftDay} from '../services/periodization';
const enabled=import.meta.env.VITE_ATHLETE_PROFILE_ENABLED!=='false';
export function usePrescriptionReferences(athleteId){
 const {session,role}=useAuth(),uid=session?.user?.id;
 const key=uid+':'+athleteId;
 const [state,setState]=useState({key:'',profile:null,rows:[],recovery:null,status:'manual'});
 useEffect(()=>{let live=true;
 if(!enabled||!athleteId||!uid||(!['professor','aluno'].includes(role))||(role==='aluno'&&athleteId!==uid)){setState({key,profile:null,rows:[],recovery:null,status:'manual'});return;}
 setState({key,profile:null,rows:[],recovery:null,status:'loading'});
 (async()=>{try{
 if(athleteId!==uid){const grant=await supabase.from('jv_athlete_access').select('athlete_id').eq('athlete_id',athleteId).eq('coach_id',uid).maybeSingle();
 if(grant.error||!grant.data)throw Error('Sem autorização');}
 const today=dayKey(new Date());
 const [p,a,h]=await Promise.all([supabase.from('jv_athlete_profile').select('training_profile').eq('athlete_id',athleteId).maybeSingle(),supabase.from('jv_sport_assessments').select('day,test_type,inputs').eq('athlete_id',athleteId).lte('day',today).order('day',{ascending:false}).limit(100),supabase.from('jv_recovery_daily').select('day,sleep_hours,fatigue,discomfort,resting_hr').eq('athlete_id',athleteId).gte('day',shiftDay(today,-6)).lte('day',today).order('day',{ascending:false}).limit(7)]);
 if(p.error||a.error||h.error)throw Error('Dados indisponíveis');
 if(live)setState({key,profile:p.data?.training_profile||null,rows:a.data||[],recovery:recoverySummary(h.data,today),status:'ready'});
 }catch{if(live)setState({key,profile:null,rows:[],recovery:null,status:'unavailable'});}})();
 return()=>{live=false;};
 },[key,athleteId,uid,role]);
 return state.key===key?state:{key,profile:null,rows:[],recovery:null,status:enabled?'loading':'manual'};
}
export default function PrescriptionAssistant({sport,workout,athleteId,workouts,refs,onApply,onLoad,onClear}){
 const [method,setMethod]=useState(methods[sport]?.[0]?.[0]||'');
 const [reference,setReference]=useState(''),[rest,setRest]=useState(''),[date,setDate]=useState(''),[source,setSource]=useState('manual');
 const [low,setLow]=useState(String(defaultPercent[method]?.[0]??'')),[high,setHigh]=useState(String(defaultPercent[method]?.[1]??''));
 const [exerciseId,setExerciseId]=useState('');
 const exercise=workout.exercises?.find(e=>!isCardio(e)&&e.id===exerciseId);
 const options=referencesFor(refs.profile,refs.rows,sport,method,exercise?.name||'');
 const target=targetFor({sport,method,reference,rest,low,high,source,date,exercise:exercise?.name||''});
 const history=recentVolume(workouts,athleteId,sport);
 const resolved=resolveVolume(workout,workout.weekOverrides?.[1]||{},sport);
 const base=sport==='weightlifting'?1:resolved.valid?(sport==='cycling'?resolved.duration:resolved.distance):null;
 const baseNum=Number(base);
 const selectMethod=m=>{setMethod(m);setLow(String(defaultPercent[m][0]));setHigh(String(defaultPercent[m][1]));setReference('');setRest('');setSource('manual');setDate('');};
 const editReference=v=>{setReference(v);setSource('manual');setDate('');};
 const label=method==='hrr'?'FC máxima da modalidade (bpm)':method==='ftp'?'FTP (W)':method==='strength'?'1RM estimada (kg)':method==='css'?'CSS (min:seg/100 m)':'Pace de limiar (min:seg/km)';
 if(!methods[sport])return null;
 return <details className="glass-panel" style={{padding:14,marginBottom:16}}>
 <summary style={{fontWeight:600,cursor:'pointer'}}>Auxílio à prescrição individualizada</summary>
 <div style={{display:'grid',gap:10,marginTop:12,fontSize:'.85rem'}}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(135px,1fr))',gap:8}}>
 <div><small>Últimos 28 dias · realizado</small><div><strong>{history.total===null?'—':history.total.toLocaleString('pt-BR',{maximumFractionDigits:1})+' '+history.unit}</strong></div><small>{history.known}/{history.sessions} sessões com volume</small></div>
 <div><small>Média por 7 dias (4 blocos)</small><div><strong>{history.weeklyMean===null?'—':history.weeklyMean.toLocaleString('pt-BR',{maximumFractionDigits:1})+' '+history.unit}</strong></div><small>Histórico parcial se faltam registros</small></div>
 <div><small>Volume base deste treino/semana</small><div><strong>{baseNum>0&&Number.isFinite(baseNum)?(baseNum*(workout.scheduledDays?.length||0)).toLocaleString('pt-BR',{maximumFractionDigits:1})+' '+history.unit:'—'}</strong></div><small>Não inclui outros treinos nem ajustes</small></div></div>
 <small>{refs.status==='ready'?'Referências autorizadas disponíveis. Selecione e revise a data.':refs.status==='loading'?'Consultando referências autorizadas...':refs.status==='unavailable'?'Referências indisponíveis ou sem autorização. Use valor conhecido manualmente.':'Modo manual: perfil fisiológico persistente ainda não ativado.'} Nenhum teste é obrigatório.</small>
 <label>Método<select className="input" value={method} onChange={e=>selectMethod(e.target.value)}>{methods[sport].map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
 {sport==='weightlifting'&&<label>Exercício<select className="input" value={exerciseId} onChange={e=>{setExerciseId(e.target.value);setReference('');setDate('');setSource('manual');}}><option value="">Selecione</option>{(workout.exercises||[]).filter(e=>!isCardio(e)&&e.name?.trim()).map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>}
 {options.length>0&&<label>Referência registrada<select className="input" value="" onChange={e=>{const o=options[Number(e.target.value)];if(e.target.value!==''&&o){setReference(o.reference);setRest(o.rest);setDate(o.date);setSource(o.source);}}}><option value="">Escolher avaliação / perfil</option>{options.map((o,i)=><option key={i} value={i}>{o.label} · {o.reference} · {o.date||'sem data'}</option>)}</select></label>}
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(125px,1fr))',gap:8}}>
 <label>{label}<input className="input" value={reference} onChange={e=>editReference(e.target.value)} placeholder={method==='css'?'2:00':method==='threshold'?'6:00':''}/></label>
 {method==='hrr'&&<label>FC repouso (bpm)<input className="input" type="number" value={rest} onChange={e=>{setRest(e.target.value);setSource('manual');setDate('');}}/></label>}
 <label>Data da referência<input className="input" type="date" max={new Date().toISOString().slice(0,10)} value={date} onChange={e=>{setDate(e.target.value);setSource('manual');}}/></label>
 {['low','high'].map(k=><label key={k}>{k==='low'?'Mínimo (%)':'Máximo (%)'}<input className="input" type="number" min={limits[method][0]} max={limits[method][1]} step="0.5" value={k==='low'?low:high} onChange={e=>(k==='low'?setLow:setHigh)(e.target.value)}/></label>)}
 </div>
 <div style={{background:'var(--bg-primary)',padding:12,borderRadius:8}}><small>Faixa calculada</small><div style={{fontSize:'1.15rem',fontWeight:650}}>{targetLabel(target)||'—'}</div><small>{method==='threshold'||method==='css'?'Percentual da velocidade, não do pace.':'Percentuais editáveis; não representam indicação clínica.'}</small></div>
 {sport==='weightlifting'?<><button className="btn btn-primary" type="button" disabled={!target||!exercise||!!date&&date>new Date().toISOString().slice(0,10)} onClick={()=>onLoad(exerciseId,target)}>Aplicar limite inferior à carga</button><small>Arredonde conforme anilhas disponíveis. A estimativa não determina esforço real, RIR ou técnica.</small></>:<><button className="btn btn-primary" type="button" disabled={!target||!!date&&date>new Date().toISOString().slice(0,10)} onClick={()=>onApply(target)}>Aplicar faixa à sessão base</button>{workout.intensityTarget&&<div><strong>Alvo aplicado: {targetLabel(workout.intensityTarget)}</strong> <button className="btn" type="button" onClick={onClear}>Remover</button></div>}</>}
 <small>Revise condição atual, protocolo, especificidade e recuperação. Os valores não são atualizados retroativamente nem enviados automaticamente ao atleta.</small></div>
 </details>;
}
