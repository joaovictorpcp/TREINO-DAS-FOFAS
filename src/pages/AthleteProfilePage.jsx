import React,{useEffect,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {useStudent} from '../context/StudentContext';
import {supabase} from '../services/supabase';
import {Activity,Heart,CalendarDays,ShieldCheck} from 'lucide-react';
import {athleteName as displayAthleteName,ownsAthlete,toggleChoice} from '../services/athleteIdentity';
import AthleteConsent from '../components/AthleteConsent';
import './AthleteProfilePage.css';

const ENABLED=import.meta.env.VITE_ATHLETE_PROFILE_ENABLED!=='false';
const dayKey=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const blankProfile=()=>({objective:'',experience:'',sports:[],days:[],eventDate:'',runHrMax:'',bikeHrMax:'',restingHr:'',runThresholdHr:'',bikeThresholdHr:'',runThresholdPace:'',bikeFtp:'',swimCss:'',assessmentDate:''});
const blankDaily=()=>({sleep_hours:'',fatigue:'',discomfort:'',resting_hr:''});
const sports=['Musculação','Corrida','Ciclismo','Natação'];
const days=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const range=(v,min,max,integer=false)=>v===''||v==null||(Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max&&(!integer||Number.isInteger(Number(v))));
const nullable=v=>v===''||v==null?null:Number(v);
const paceValid=v=>!v||/^([0-9]{1,2}):[0-5][0-9]$/.test(v)&&Number(v.split(':')[0])*60+Number(v.split(':')[1])>0;
function Field({label,value,onChange,type='text',min,max,step,placeholder,disabled}){return <label>{label}<input className="input" type={type} value={value??''} min={min} max={max} step={step} placeholder={placeholder} onChange={e=>onChange(e.target.value)} disabled={disabled}/></label>;}
function AthleteProfileForm({athleteId,ownId,athleteName}){
 const own=ownsAthlete(athleteId,ownId);
 const minDay=()=>{const d=new Date();d.setDate(d.getDate()-29);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
 const [profile,setProfile]=useState(blankProfile);
 const [daily,setDaily]=useState(blankDaily);
 const [history,setHistory]=useState([]);
 const [date,setDate]=useState(dayKey);
 const [access,setAccess]=useState(false);
 const [loading,setLoading]=useState(ENABLED);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState('');
 const [tab,setTab]=useState('profile');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
   let active=true;
   setProfile(blankProfile());setDaily(blankDaily());setHistory([]);setAccess(false);setMessage('');setDate(dayKey());
   if(!ENABLED||!athleteId){setLoading(false);return;}
   setLoading(true);
   (async()=>{
     try{
       if(!own){
         const grant=await supabase.from('jv_athlete_access').select('athlete_id').eq('athlete_id',athleteId).eq('coach_id',ownId).maybeSingle();
         if(grant.error)throw grant.error;
         if(!grant.data)throw new Error('Sem autorização específica para consultar este atleta.');
       }
       const [p,h]=await Promise.all([
         supabase.from('jv_athlete_profile').select('training_profile').eq('athlete_id',athleteId).maybeSingle(),
         supabase.from('jv_recovery_daily').select('day,sleep_hours,fatigue,discomfort,resting_hr').eq('athlete_id',athleteId).gte('day',minDay()).lte('day',dayKey()).order('day',{ascending:false}).limit(30)
       ]);
       if(p.error||h.error)throw p.error||h.error;
       if(active){const input=p.data?.training_profile||{};const cleaned=Object.fromEntries(Object.entries(blankProfile()).map(([k,v])=>[k,Array.isArray(v)?(Array.isArray(input[k])?input[k].filter(x=>typeof x==='string'):[]):(['string','number'].includes(typeof input[k])?String(input[k]):v)]));setProfile(cleaned);setHistory(h.data||[]);setAccess(true);}
     }catch{if(active)setMessage('Perfil indisponível ou sem autorização. Verifique a configuração e as permissões.');}
     finally{if(active)setLoading(false);}
   })();
   return()=>{active=false;};
 },[athleteId,ownId,own,retry]);
 useEffect(()=>{const row=history.find(x=>x.day===date);setDaily(row?Object.fromEntries(Object.keys(blankDaily()).map(k=>[k,row[k]??''])):blankDaily());},[date,history]);
 const editable=!ENABLED||own&&access&&!loading;
 const set=(k,v)=>setProfile(p=>({...p,[k]:v}));
 const toggle=(k,v)=>setProfile(p=>({...p,[k]:toggleChoice(p[k],v)}));
 const field=(k,label,props={})=><Field key={k} label={label} value={profile[k]} onChange={v=>set(k,v)} disabled={!editable||saving} {...props}/>;
 const dailyField=(k,label,props={})=><Field key={k} label={label} value={daily[k]} onChange={v=>setDaily(d=>({...d,[k]:v}))} disabled={!editable||saving} {...props}/>;
 const profileValid=range(profile.restingHr,20,250,true)&&['runHrMax','bikeHrMax','runThresholdHr','bikeThresholdHr'].every(k=>range(profile[k],40,250,true))&&range(profile.bikeFtp,1,2000)&&paceValid(profile.runThresholdPace)&&paceValid(profile.swimCss)&&(!profile.assessmentDate||profile.assessmentDate<=dayKey())&&(!profile.runHrMax||!profile.runThresholdHr||Number(profile.runThresholdHr)<Number(profile.runHrMax))&&(!profile.bikeHrMax||!profile.bikeThresholdHr||Number(profile.bikeThresholdHr)<Number(profile.bikeHrMax))&&(!profile.restingHr||['runHrMax','bikeHrMax'].every(k=>!profile[k]||Number(profile[k])>Number(profile.restingHr)));
 const dailyValid=date>=minDay()&&date<=dayKey()&&!!date&&range(daily.sleep_hours,0,24)&&range(daily.fatigue,0,10,true)&&range(daily.discomfort,0,10,true)&&range(daily.resting_hr,20,250,true)&&Object.values(daily).some(v=>v!==''&&v!=null);
 async function saveProfile(e){e.preventDefault();if(!editable||saving||!profileValid)return;if(!ENABLED){setMessage('Demonstração: formulário validado, nenhum dado gravado.');return;}setSaving(true);setMessage('');try{const {data,error}=await supabase.from('jv_athlete_profile').upsert({athlete_id:athleteId,training_profile:profile,updated_at:new Date().toISOString()},{onConflict:'athlete_id'}).select('athlete_id').single();if(error||data?.athlete_id!==athleteId)throw error||Error('Gravação não confirmada');setMessage('Perfil salvo.');}catch{setMessage('Não foi possível salvar o perfil.');}finally{setSaving(false);}}
 async function saveDaily(e){e.preventDefault();if(!editable||saving||!dailyValid)return;if(!ENABLED){const row={day:date,...Object.fromEntries(Object.entries(daily).map(([k,v])=>[k,nullable(v)]))};setHistory(prev=>[row,...prev.filter(x=>x.day!==date)].sort((a,b)=>b.day.localeCompare(a.day)).slice(0,30));setMessage('Check-in de demonstração registrado nesta tela. Descartado ao sair.');return;}setSaving(true);setMessage('');try{const row={athlete_id:athleteId,day:date,...Object.fromEntries(Object.entries(daily).map(([k,v])=>[k,nullable(v)])),updated_at:new Date().toISOString()};const {data,error}=await supabase.from('jv_recovery_daily').upsert(row,{onConflict:'athlete_id,day'}).select('athlete_id,day').single();if(error||data?.athlete_id!==athleteId||data?.day!==date)throw error||Error('Gravação não confirmada');setHistory(prev=>[row,...prev.filter(x=>x.day!==date)].sort((a,b)=>b.day.localeCompare(a.day)).slice(0,30));setMessage('Check-in salvo.');}catch{setMessage('Não foi possível salvar o check-in.');}finally{setSaving(false);}}
 if(!athleteId)return <div className="page-container">Selecione um atleta.</div>;
 return <div className="page-container jv-profile">
 <header><small className="jv-profile-kicker">JV PERFORMANCE / PERFIL ESPORTIVO</small><h1>Perfil e recuperação</h1><p>{ENABLED?(athleteName||'Atleta'):'Ambiente de demonstração · use somente dados fictícios'}</p></header>
 <div className="jv-profile-info"><ShieldCheck size={20}/><span>{ENABLED?'Dados opcionais. O atleta pode registrar seus dados; a consulta do treinador exige autorização específica. Não substitui avaliação profissional.':'Prévia sem armazenamento permanente: nenhum dado é enviado ao servidor. O histórico fictício dura apenas enquanto esta tela estiver aberta. A ativação depende de banco isolado e validação de permissões.'}</span></div>
 {ENABLED&&access&&!loading&&<small>{own?'Você está editando seus próprios dados.':'Consulta autorizada · somente leitura.'}</small>}
 <nav className="jv-profile-tabs" aria-label="Seções"><button className="btn" aria-pressed={tab==='profile'} onClick={()=>{setTab('profile');setMessage('');}}><Activity size={18}/> Perfil esportivo</button><button className="btn" aria-pressed={tab==='recovery'} onClick={()=>{setTab('recovery');setMessage('');}}><Heart size={18}/> Recuperação</button></nav>
 {loading?<p>Carregando perfil...</p>:ENABLED&&!access?<div role="alert"><p>Perfil não disponível. {message}</p><button type="button" className="btn" onClick={()=>setRetry(v=>v+1)}>Tentar carregar novamente</button></div>:tab==='profile'?<form onSubmit={saveProfile} className="jv-profile-stack">
 <section className="glass-panel jv-profile-section"><h2>Objetivo e rotina</h2><div className="jv-profile-grid">
 <label>Objetivo principal<select className="input" disabled={!editable||saving} value={profile.objective} onChange={e=>set('objective',e.target.value)}><option value="">Não informado</option>{['Saúde e condicionamento','Hipertrofia','Força','Emagrecimento','Corrida / prova','Triathlon','Outro'].map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Experiência<select className="input" value={profile.experience} disabled={!editable||saving} onChange={e=>set('experience',e.target.value)}><option value="">Não informado</option>{['Iniciante','Intermediário','Avançado','Retorno ao treino'].map(v=><option key={v}>{v}</option>)}</select></label>
 {field('eventDate','Data da prova (opcional)',{type:'date'})}</div>
 <label>Modalidades</label><div className="jv-profile-choices">{sports.map(v=><button key={v} type="button" className="btn" aria-pressed={profile.sports.includes(v)} disabled={!editable||saving} onClick={()=>toggle('sports',v)}>{profile.sports.includes(v)?'✓ ':''}{v}</button>)}</div>
 <label>Dias disponíveis</label><div className="jv-profile-choices">{days.map(v=><button key={v} type="button" className="btn" aria-pressed={profile.days.includes(v)} disabled={!editable||saving} onClick={()=>toggle('days',v)}>{profile.days.includes(v)?'✓ ':''}{v}</button>)}</div></section>
 <details className="glass-panel jv-profile-section"><summary>Parâmetros fisiológicos e testes (opcional)</summary><p>Preencha apenas valores conhecidos ou medidos. Não estimamos limiares automaticamente nem prescrevemos zonas sem parâmetros suficientes.</p><div className="jv-profile-grid">
 {field('restingHr','FC repouso (bpm)',{type:'number',min:20,max:250})}
 {field('runHrMax','FC máx. corrida (bpm)',{type:'number',min:40,max:250})}
 {field('bikeHrMax','FC máx. bike (bpm)',{type:'number',min:40,max:250})}
 {field('runThresholdHr','FC limiar corrida (bpm)',{type:'number',min:40,max:250})}
 {field('bikeThresholdHr','FC limiar bike (bpm)',{type:'number',min:40,max:250})}
 {field('runThresholdPace','Pace de limiar (min/km)',{placeholder:'6:00'})}
 {field('bikeFtp','FTP bike (W)',{type:'number',min:1,max:2000,step:'any'})}
 {field('swimCss','CSS natação (min/100 m)',{placeholder:'2:00'})}
 {field('assessmentDate','Data da última avaliação',{type:'date'})}</div></details>
 {editable&&<button className="btn btn-primary" disabled={saving||!profileValid}>{saving?'Salvando...':ENABLED?'Salvar perfil':'Testar validação'}</button>}{!profileValid&&<p>Confira os valores e a coerência das frequências cardíacas.</p>}</form>:<form className="jv-profile-stack" onSubmit={saveDaily}>
 <section className="glass-panel jv-profile-section"><h2>Check-in rápido</h2><p>Registre somente o que souber. Todos os campos são opcionais; não é necessário preencher em cada exercício.</p>
 <Field label="Data (últimos 30 dias)" type="date" min={minDay()} max={dayKey()} value={date} onChange={setDate} disabled={saving}/>
 <div className="jv-profile-grid">{dailyField('sleep_hours','Sono (horas)',{type:'number',min:0,max:24,step:0.5})}{dailyField('fatigue','Fadiga (0–10)',{type:'number',min:0,max:10})}{dailyField('discomfort','Desconforto / dor (0–10)',{type:'number',min:0,max:10})}{dailyField('resting_hr','FC repouso (bpm)',{type:'number',min:20,max:250})}</div>
 <small>0 = sem fadiga ou dor; 10 = intensidade máxima percebida. Dor nova ou crescente, edema, falseio ou sintomas importantes requerem avaliação; o registro não determina liberação para treinar.</small>
 {editable&&<button className="btn btn-primary" disabled={saving||!dailyValid}>{saving?'Salvando...':ENABLED?'Salvar check-in':'Registrar demonstração'}</button>}</section>
 <section className="glass-panel jv-profile-section"><h2><CalendarDays size={18}/> Registros recentes</h2>{history.length?history.map(r=><div className="jv-profile-history" key={r.day}><strong>{r.day.split('-').reverse().join('/')}</strong><span>Sono {r.sleep_hours??'—'} h · Fadiga {r.fatigue??'—'} · Dor {r.discomfort??'—'} · FC {r.resting_hr??'—'}</span></div>):<p>Nenhum registro salvo.</p>}</section></form>}
 {ENABLED&&own&&access&&athleteName!=='Meu perfil'&&<AthleteConsent athleteId={athleteId}/>}
 {message&&<p role="status" className="jv-profile-info">{message}</p>}
 </div>;
}

export default function AthleteProfilePage(){const {session,role}=useAuth(),{students,selectedStudentId}=useStudent();const [self,setSelf]=useState(false);const ownId=session?.user?.id,athleteId=role==='professor'&&!self?selectedStudentId:ownId;if(!ownId)return null;return <>{role==='professor'&&<div className="page-container" style={{paddingBottom:0}}><button className="btn" type="button" onClick={()=>setSelf(v=>!v)}>{self?'Ver aluno selecionado':'Meu perfil esportivo'}</button></div>}{athleteId?<AthleteProfileForm key={ownId+':'+athleteId} athleteId={athleteId} ownId={ownId} athleteName={role==='professor'&&athleteId===ownId?'Meu perfil':displayAthleteName(students.find(s=>s.id===athleteId),'Meu perfil esportivo')}/>:<div className="page-container">Selecione um atleta.</div>}</>;}
