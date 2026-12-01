import React,{useMemo,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {useStudent} from '../context/StudentContext';
import {useWorkout} from '../context/WorkoutContext';
import {dayKey,shiftDay} from '../services/periodization';
import {reportRange,buildReport} from '../services/athleteReports';
import {reportNumber,reportDate,overviewRows,modalityRows,strengthRows,bodyRows,reportCaveats,downloadAthleteReport} from '../services/reportPdf';
import {BarChart,Bar,XAxis,YAxis,Tooltip,ResponsiveContainer,CartesianGrid} from 'recharts';
import {Download,FileText} from 'lucide-react';
import './AthleteProfilePage.css';
import './PeriodizationPage.css';
function Table({headers,rows}){return <div className="jv-period-scroll"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>;}
function ReportView({athleteId,athlete,workouts,coach,loading,error}){
 const today=dayKey(new Date());
 const [start,setStart]=useState(()=>shiftDay(today,-29)),[end,setEnd]=useState(today),[notes,setNotes]=useState('');
 const [sections,setSections]=useState({modalities:true,strength:true,body:false,notes:false});
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const range=useMemo(()=>reportRange(start,end,today),[start,end,today]);
 const data=useMemo(()=>buildReport(workouts,athleteId,athlete?.profile_data?.metrics,range,today),[workouts,athleteId,athlete,range,today]);
 const name=athlete?.name||athlete?.full_name||'Atleta';
 const preset=kind=>{if(kind==='month'){setStart(today.slice(0,7)+'-01');setEnd(today);}else if(kind==='previous'){const last=shiftDay(today.slice(0,7)+'-01',-1);setStart(last.slice(0,7)+'-01');setEnd(last);}else{setStart(shiftDay(today,-29));setEnd(today);}};
 async function save(){if(!data||busy||loading||error)return;setBusy(true);setMessage('');try{await downloadAthleteReport({report:data,name,notes,sections:{...sections,notes:coach&&sections.notes}});setMessage('PDF gerado neste dispositivo. Compartilhe somente com o atleta correspondente.');}catch{setMessage('Não foi possível gerar o PDF. Tente novamente.');}finally{setBusy(false);}}
 return <div className="page-container jv-profile jv-period">
 <header className="jv-period-head"><div><small className="jv-profile-kicker">JV PERFORMANCE / RELATÓRIOS</small><h1>Relatório individual</h1><p>{name} · acompanhamento por período</p></div><button type="button" className="btn btn-primary" disabled={!data||busy||loading||!!error} onClick={save}><Download size={17}/>{busy?'Gerando PDF...':'Exportar PDF'}</button></header>
 <section className="glass-panel jv-profile-section"><h2><FileText size={18}/> Período</h2><div className="jv-profile-choices">{[['last30','Últimos 30 dias'],['month','Mês atual'],['previous','Mês anterior']].map(([k,l])=><button type="button" className="btn" key={k} onClick={()=>preset(k)}>{l}</button>)}</div>
 <div className="jv-profile-grid"><label>Início<input type="date" className="input" max={today} value={start} onChange={e=>setStart(e.target.value)}/></label><label>Fim<input type="date" className="input" min={start} max={today} value={end} onChange={e=>setEnd(e.target.value)}/></label></div>
 {!range?<p>Escolha um intervalo válido de até 366 dias, sem datas futuras.</p>:<p>Comparação automática com {reportDate(range.previousStart)} a {reportDate(range.previousEnd)} · {range.days} dias em cada período.</p>}
 <div className="jv-profile-choices">{[['modalities','Modalidades'],['strength','Força'],['body','Composição corporal'],...(coach?[['notes','Observações do treinador']]:[])].map(([k,l])=><label key={k} style={{display:'flex',alignItems:'center',gap:7}}><input type="checkbox" checked={sections[k]} onChange={e=>setSections(o=>({...o,[k]:e.target.checked}))}/>{l}</label>)}</div>
 <small>Composição corporal é opcional e começa desmarcada. O PDF não é salvo no banco nem enviado automaticamente a terceiros.</small></section>
 {loading?<p>Carregando registros...</p>:error?<p role="alert">Não foi possível atualizar os registros. Recarregue antes de exportar.</p>:data&&<>
 <section className="glass-panel jv-profile-section"><h2>Resumo comparativo</h2><div className="jv-profile-grid">{[['Sessões',data.current.done],['Dias de treino',data.current.days],['Adesão identificável',data.current.adherence===null?'—':reportNumber(data.current.adherence)+'%'],['Carga registrada',data.current.load===null?'—':reportNumber(data.current.load)+' UA']].map(([l,v])=><div key={l} style={{padding:12,border:'1px solid var(--border-subtle)',borderRadius:9,display:'grid',gap:5}}><small>{l}</small><strong style={{fontSize:'1.25rem'}}>{v}</strong></div>)}</div>
 <Table headers={['Indicador','Atual','Anterior','Variação']} rows={overviewRows(data)}/><small>{reportCaveats(data)[0]}</small><small>{reportCaveats(data)[1]}</small></section>
 <section className="glass-panel jv-profile-section"><h2>Carga por bloco de 7 dias</h2><div style={{height:220,minWidth:0}}><ResponsiveContainer width="100%" height="100%"><BarChart data={data.weekly}><CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3"/><XAxis dataKey="date" tickFormatter={v=>reportDate(v).slice(0,5)} tick={{fontSize:11,fill:'var(--text-secondary)'}}/><YAxis tick={{fontSize:11,fill:'var(--text-secondary)'}}/><Tooltip labelFormatter={reportDate} contentStyle={{background:'var(--bg-secondary)',border:'1px solid var(--border-subtle)'}}/><Bar dataKey="load" name="Session-RPE (UA)" fill="#a3bc00" radius={[3,3,0,0]}/></BarChart></ResponsiveContainer></div><small>Último bloco pode ser parcial. Gráfico da tela; o PDF utiliza tabelas.</small></section>
 {sections.modalities&&<section className="glass-panel jv-profile-section"><h2>Modalidades</h2><Table headers={['Modalidade','Sessões','Previsto','Realizado','Duração','Carga']} rows={modalityRows(data)}/>{data.current.modes.filter(m=>m.count||m.scheduled).map(m=><small key={m.key}>{m.label}: metas {m.plannedCount}/{m.scheduled}; duração {m.minutesCount}/{m.count}; volume realizado {m.actualCount}/{m.count}; carga {m.loadCount}/{m.count}.</small>)}<small>TSS bike: {reportNumber(data.current.modes.find(m=>m.key==='cycling').tss)} · {data.current.modes.find(m=>m.key==='cycling').tssCount}/{data.current.modes.find(m=>m.key==='cycling').count} sessões com dados de potência suficientes. Não somar a Session-RPE.</small></section>}
 {sections.strength&&<section className="glass-panel jv-profile-section"><h2>Força · maiores cargas registradas</h2>{data.strength.length?<Table headers={['Exercício','Atual','Anterior','Diferença']} rows={strengthRows(data)}/>:<p>Sem cargas registradas neste intervalo.</p>}<small>{reportCaveats(data)[3]}</small></section>}
 {sections.body&&<section className="glass-panel jv-profile-section"><h2>Composição corporal</h2><Table headers={['Indicador','Atual','Data','Anterior','Data anterior','Diferença']} rows={bodyRows(data)}/><small>{reportCaveats(data)[4]}</small></section>}
 {coach&&sections.notes&&<section className="glass-panel jv-profile-section"><h2>Observações do treinador</h2><textarea className="input" rows={5} maxLength={2000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Síntese do acompanhamento e prioridades do próximo período."/><small>Texto incluído somente no PDF gerado. Não é armazenado no banco.</small></section>}
 <section className="glass-panel jv-profile-section"><h2>Interpretação e cobertura</h2>{reportCaveats(data).slice(2).map(t=><small key={t}>{t}</small>)}</section></>}
 {message&&<p role="status" className="jv-profile-info">{message}</p>}</div>;
}
export default function ReportsPage(){
 const {session,role}=useAuth(),{students,selectedStudentId}=useStudent(),{workouts,loading,error}=useWorkout();
 const coach=role==='professor',id=coach?selectedStudentId:session?.user?.id;
 const athlete=students.find(s=>s.id===id);
 if(!id||!session?.user?.id)return <div className="page-container">Selecione um atleta.</div>;
 return <ReportView key={session.user.id+':'+id} athleteId={id} athlete={athlete} workouts={workouts} coach={coach} loading={loading} error={error}/>;
}
