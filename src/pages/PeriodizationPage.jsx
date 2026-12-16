import {isCardio,cardioSummary} from '../services/mixedWorkout';
import React,{useMemo,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {useWorkout} from '../context/WorkoutContext';
import {useStudent} from '../context/StudentContext';
import {useAuth} from '../context/AuthContext';
import {CalendarDays,ChevronLeft,ChevronRight,Footprints,Bike,Waves,Dumbbell,Plus} from 'lucide-react';
import {ResponsiveContainer,BarChart,Bar,XAxis,YAxis,Tooltip,Legend,CartesianGrid} from 'recharts';
import {dayKey,shiftDay,monday,programKey,listPrograms,summarizeWeek,programWeeks,halfMarathonTemplate,volumeFor} from '../services/periodization';
import {workoutDay,completed,MODALITIES} from '../services/trainingLoad';
import {getEndurancePrescription,getStoredPrescription} from '../services/endurancePrescription';
import './AthleteProfilePage.css';
import './PeriodizationPage.css';
import PlannedSessionEditor from '../components/PlannedSessionEditor';
import WorkoutExport from '../components/WorkoutExport';
import {targetLabel} from '../services/prescriptionTargets';
import {StructuredPreview} from '../components/StructuredWorkoutEditor';
const icons={running:Footprints,cycling:Bike,swimming:Waves,weightlifting:Dumbbell};
const labels=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const fmt=n=>n===null||n===undefined?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
const dateFmt=d=>d?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'—';
const type=w=>w.activity_type||'weightlifting';
function Calendar({rows,demo,coach,navigate,coachId,onAdjust}){
 const programs=useMemo(()=>listPrograms(rows),[rows]);
 const [program,setProgram]=useState('all'),[sport,setSport]=useState('all');
 const [week,setWeek]=useState(()=>demo?'2026-11-30':monday(dayKey(new Date())));
 const [detail,setDetail]=useState(null),[chartSport,setChartSport]=useState('running');
 const filtered=useMemo(()=>rows.filter(w=>program==='all'||programKey(w)===program),[rows,program]);
 const visible=filtered.filter(w=>sport==='all'||type(w)===sport);
 const summary=summarizeWeek(visible,week);
 const weeks=useMemo(()=>programWeeks(filtered),[filtered]);
 const chart=weeks.map((w,i)=>{const t=w.totals.find(x=>x.type===chartSport);return {week:i+1,date:w.start,planned:t.planned,actual:t.actual};});
 const selected=programs.find(p=>p.id===program);
 function chooseProgram(key){setProgram(key);setDetail(null);const p=programs.find(p=>p.id===key);if(p)setWeek(monday(p.start));}
 function changeWeek(d){setWeek(shiftDay(week,d));setDetail(null);}
 const selectedWorkout=summary.sessions.find(w=>w.id===detail);
 const p=selectedWorkout?getEndurancePrescription(selectedWorkout)||getStoredPrescription(selectedWorkout):null;
 return <>
 <section className="glass-panel jv-profile-section">
 <div className="jv-period-toolbar"><label>Programa<select className="input" value={program} onChange={e=>chooseProgram(e.target.value)}><option value="all">Todos os programas</option>{programs.map(p=><option key={p.id} value={p.id}>{p.name} · {dateFmt(p.start)}</option>)}</select></label><label>Modalidade<select className="input" value={sport} onChange={e=>{setSport(e.target.value);setDetail(null);}}>{Object.entries(MODALITIES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
 {selected&&<p>{dateFmt(selected.start)} – {dateFmt(selected.end)} · {selected.count} sessões{selected.objective?' · '+selected.objective:''}{selected.targetDate?' · Prova: '+dateFmt(selected.targetDate):''}</p>}
 <div className="jv-period-week"><button className="btn" type="button" aria-label="Semana anterior" onClick={()=>changeWeek(-7)}><ChevronLeft size={20}/></button><div><strong>{dateFmt(week)} – {dateFmt(summary.end)}</strong><small>{summary.sessions.length} sessões · {summary.done} concluídas</small></div><button className="btn" type="button" aria-label="Próxima semana" onClick={()=>changeWeek(7)}><ChevronRight size={20}/></button></div>
 <button type="button" className="btn" onClick={()=>{setWeek(demo?'2026-11-30':monday(dayKey(new Date())));setDetail(null);}}>{demo?'Primeira semana':'Semana atual'}</button>
 <div className="jv-period-calendar">{labels.map((label,i)=>{const d=shiftDay(week,i);const list=summary.sessions.filter(w=>workoutDay(w)===d);return <article key={d} className="jv-period-day"><header><small>{label}</small><strong>{d.slice(8,10)}</strong></header>{list.length?list.map(w=>{const Icon=icons[type(w)]||CalendarDays;const v=volumeFor(w,completed(w));return <button type="button" className={'jv-period-session '+(detail===w.id?'selected':'')} key={w.id} onClick={()=>setDetail(w.id)}><Icon size={15}/><span><strong>{w.category||w.meta?.category||MODALITIES[type(w)]||'Treino'}</strong><small>{v.value===null?'':fmt(v.value)+' '+v.unit+' · '}{completed(w)?'Realizado':w.status==='planned'?'Planejado':w.status||'Sem status'}</small></span></button>}):<small>Sem sessão</small>}</article>})}</div>
 {selectedWorkout&&<div className="jv-period-detail"><strong>{selectedWorkout.category||'Sessão'} · {dateFmt(workoutDay(selectedWorkout))}</strong><p>{selectedWorkout.meta?.phase||''}{selectedWorkout.meta?.week?' · Microciclo '+selectedWorkout.meta.week:''}</p>{completed(selectedWorkout)&&!p&&<small>Prescrição histórica indisponível; somente execução registrada.</small>}{p?.scheduledDate&&<small>Prescrição preservada em banco · data prevista: {dateFmt(String(p.scheduledDate).slice(0,10))}</small>}{Array.isArray(p?.exercises)&&type(selectedWorkout)==='weightlifting'&&p.exercises.length>0&&<details><summary>Exercícios prescritos</summary>{p.exercises.filter(Boolean).map((ex,i)=><p key={i}>{ex.name||'Exercício'} · {isCardio(ex)?cardioSummary(ex):(ex.sets??'—')+' × '+(ex.reps??'—')}{ex.load!=null&&ex.load!==''?' · '+ex.load+' kg':''}</p>)}</details>}{p?.drills&&<p style={{whiteSpace:'pre-wrap'}}>{p.drills}</p>}{p?.mainSet&&<p style={{whiteSpace:'pre-wrap'}}>{p.mainSet}</p>}{p?.effort!=null&&<p>PSE alvo: {p.effort}</p>}{targetLabel(p?.intensityTarget)&&<p>Intensidade alvo: <strong>{targetLabel(p.intensityTarget)}</strong></p>}<StructuredPreview blocks={p?.blocks} sport={type(selectedWorkout)}/>{selectedWorkout.status==='planned'&&<WorkoutExport key={selectedWorkout.id+':'+(selectedWorkout.meta?.prescriptionRevision||'')} workout={selectedWorkout}/>} {!demo&&!coach&&<button type="button" className="btn btn-primary" onClick={()=>navigate('/edit/'+selectedWorkout.id)}>Abrir treino</button>}{!demo&&coach&&selectedWorkout.status==='planned'&&selectedWorkout.user_id===coachId&&<PlannedSessionEditor key={selectedWorkout.id+':'+(selectedWorkout.meta?.prescriptionRevision||'')} workout={selectedWorkout} onSave={onAdjust}/>} {!demo&&coach&&completed(selectedWorkout)&&<button type="button" className="btn" onClick={()=>navigate('/edit/'+selectedWorkout.id)}>Consultar registro</button>}</div>}
 </section>
 <section className="glass-panel jv-profile-section"><h2>Volume da semana</h2><div className="jv-period-scroll"><table><thead><tr><th>Modalidade</th><th>Planejado</th><th>Realizado</th><th>Sessões</th></tr></thead><tbody>{summary.totals.filter(t=>sport==='all'||t.type===sport).map(t=><tr key={t.type}><th>{t.label}</th><td>{fmt(t.planned)} {t.planned!==null?t.unit:''}<small>{t.plannedCount}/{t.count} com dado</small></td><td>{fmt(t.actual)} {t.actual!==null?t.unit:''}<small>{t.actualCount}/{t.done} concluídas com dado</small></td><td>{t.done}/{t.count}</td></tr>)}</tbody></table></div><small>Volumes parciais quando faltam dados. Sessões antigas concluídas sem prescrição armazenada não recebem metas inventadas. — = sem informação.</small></section>
 <section className="glass-panel jv-profile-section"><h2>Progressão do programa</h2><label>Volume por modalidade<select className="input" value={chartSport} onChange={e=>setChartSport(e.target.value)}>{Object.entries(MODALITIES).filter(([k])=>k!=='all').map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>{chart.length?<div style={{height:260,minWidth:0}}><ResponsiveContainer width="100%" height="100%"><BarChart data={chart}><CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)"/><XAxis dataKey="week" tick={{fill:'var(--text-secondary)',fontSize:11}}/><YAxis tick={{fill:'var(--text-secondary)',fontSize:11}}/><Tooltip labelFormatter={v=>'Semana '+v} contentStyle={{background:'var(--bg-secondary)',border:'1px solid var(--border-subtle)'}}/><Legend/><Bar dataKey="planned" name="Planejado" fill="#73777f"/><Bar dataKey="actual" name="Realizado" fill="#d4ff00"/></BarChart></ResponsiveContainer></div>:<p>Sem sessões no período.</p>}
 <div className="jv-period-scroll"><table><thead><tr><th>Semana</th><th>Fase registrada</th><th>Corrida (km)</th><th>Bike (min)</th><th>Natação (m)</th><th>Força (sessões)</th></tr></thead><tbody>{weeks.map((w,i)=><tr key={w.start}><td><button className="btn" type="button" onClick={()=>{setWeek(w.start);setDetail(null);}}>S{i+1} · {dateFmt(w.start).slice(0,5)}</button></td><td>{[...new Set(w.sessions.map(s=>s.meta?.phase).filter(Boolean))].join(' / ')||'—'}</td>{['running','cycling','swimming','weightlifting'].map(k=><td key={k}>{fmt(w.totals.find(t=>t.type===k).planned)} / {fmt(w.totals.find(t=>t.type===k).actual)}</td>)}</tr>)}</tbody></table></div><small>Planejado / realizado · semanas de calendário (segunda a domingo), não necessariamente os microciclos originais.</small></section>
 </>;
}
export default function PeriodizationPage(){
 const {workouts,loading,updatePlannedWorkout}=useWorkout(),{students,selectedStudentId}=useStudent(),{role,session}=useAuth(),navigate=useNavigate();
 const coach=role==='professor',athleteId=coach?selectedStudentId:session?.user?.id;
 const [demo,setDemo]=useState(false);
 const real=useMemo(()=>workouts.filter(w=>athleteId&&(w.studentId??w.student_id)===athleteId),[workouts,athleteId]);
 const template=useMemo(()=>halfMarathonTemplate(),[]);
 return <div className="page-container jv-profile jv-period"><header className="jv-period-head"><div><small className="jv-profile-kicker">JV PERFORMANCE / PERIODIZAÇÃO</small><h1>Central de planejamento</h1><p>{demo?'Modelo ilustrativo — meia maratona':students.find(s=>s.id===athleteId)?.name||'Atleta selecionado'}</p></div>{coach&&<button className="btn btn-primary" type="button" onClick={()=>navigate('/mesocycle-builder')}><Plus size={17}/> Criar programa</button>}</header>
 {coach&&<div className="jv-profile-choices"><button type="button" className="btn" aria-pressed={!demo} onClick={()=>setDemo(false)}>Calendário do atleta</button><button type="button" className="btn" aria-pressed={demo} onClick={()=>setDemo(true)}>Modelo meia maratona</button></div>}
 {demo&&<p className="jv-profile-info">Modelo de 15 semanas, 30/11/2026 a 13/03/2027. Somente leitura, sem envio ao banco. Volumes e intensidades devem ser ajustados conforme carga recente, sintomas e recuperação.</p>}
 {!athleteId&&!demo?<p>Selecione um atleta.</p>:loading&&!demo?<p>Carregando calendário...</p>:<Calendar key={(demo?'demo':athleteId)} rows={demo?template:real} demo={demo} coach={coach} navigate={navigate} coachId={session?.user?.id} onAdjust={updatePlannedWorkout}/>}
 </div>;
}
