import React,{useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {useStudent} from '../context/StudentContext';
import {Footprints,HeartPulse,Bike,Waves} from 'lucide-react';
import {runningConversion,decimal,normalizeSex,formatPace,hrrBands,cyclingPowerBands,cssFromTests,ageAt,latestWeight,ftpReference,compareFtp,powerStress,banisterTrimp} from '../services/enduranceCalculators';
import './AthleteProfilePage.css';

const fmt=(n,d=1)=>n==null?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:d});
const elapsed=n=>n==null?'—':Math.floor(Math.round(n)/3600)+'h '+String(Math.floor(Math.round(n)%3600/60)).padStart(2,'0')+'min '+String(Math.round(n)%60).padStart(2,'0')+'s';
function Field({label,value,onChange,type='text',placeholder}){return <label>{label}<input className="input" type="text" inputMode={type==='number'?'decimal':undefined} value={value??''} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></label>;}
function Output({label,value}){return <div style={{background:'var(--bg-primary)',border:'1px solid var(--border-subtle)',borderRadius:10,padding:12,display:'grid',gap:5}}><small>{label}</small><strong style={{fontSize:'1.1rem',fontVariantNumeric:'tabular-nums'}}>{value}</strong></div>;}
function Bands({rows,unit}){return rows.length?<div style={{display:'grid',gap:7}}>{rows.map((r,i)=><div key={r.label} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,borderBottom:'1px solid var(--border-subtle)',padding:'8px 0'}}><span><small style={{color:'var(--accent-primary)'}}>0{i+1}</small> · {r.label}{r.percent&&<small> ({r.percent})</small>}</span><strong>{r.low}–{r.high} {unit}</strong></div>)}</div>:<p>Informe parâmetros válidos para calcular.</p>;}
function CalculatorForm({athlete}){
 const [pace,setPace]=useState(''),[speed,setSpeed]=useState(''),[km,setKm]=useState('21.0975'),[time,setTime]=useState('');
 const [runInput,setRunInput]=useState('pace');
 const [section,setSection]=useState('running');
 const result=runningConversion({mode:runInput,pace,speed,distance:km,time});
 const calculatedSpeed=result.speed,calculatedPace=result.pace,runTime=result.seconds;
 const [sport,setSport]=useState('running'),[rest,setRest]=useState(''),[runMax,setRunMax]=useState(''),[bikeMax,setBikeMax]=useState('');
 const [ftp,setFtp]=useState(''),[t400,setT400]=useState(''),[t200,setT200]=useState('');

 const age=ageAt(athlete?.birthDate||athlete?.birth_date);
 const [sexOverride,setSexOverride]=useState('');
 const sex=sexOverride||normalizeSex(athlete?.gender);
 const metric=latestWeight(athlete?.profile_data?.metrics??athlete?.metrics);
 const [weightInput,setWeightInput]=useState('');
 const kg=weightInput!==''?weightInput:metric?.weight??'';
 const comparison=compareFtp(ftp,kg,age,sex);
 const [np,setNp]=useState(''),[bikeMinutes,setBikeMinutes]=useState(''),[hrMinutes,setHrMinutes]=useState(''),[avgHr,setAvgHr]=useState('');
 const [stressFtp,setStressFtp]=useState(''),[trimpRest,setTrimpRest]=useState(''),[trimpMax,setTrimpMax]=useState('');
 const stress=powerStress(bikeMinutes,np,stressFtp||ftp),trimp=banisterTrimp(hrMinutes,avgHr,trimpRest||rest,trimpMax||(sport==='running'?runMax:bikeMax),sex);
 const css=cssFromTests(t400,t200);
 const max=sport==='running'?runMax:bikeMax;
 return <div className="page-container jv-profile jv-calculator">
 <header><small className="jv-profile-kicker">JV PERFORMANCE / FERRAMENTAS</small><h1>Calculadoras esportivas</h1><p>Conversões e referências individuais. Os resultados não são salvos e não alteram a prescrição.</p></header>
 <nav className="jv-calculator-tabs" aria-label="Tipos de calculadora">{[['running','Corrida',Footprints],['cycling','Potência',Bike],['hr','FC',HeartPulse],['swimming','Natação',Waves],['load','Carga',Bike]].map(([id,label,Icon])=><button key={id} type="button" className="btn" aria-pressed={section===id} onClick={()=>setSection(id)}><Icon size={16} aria-hidden="true"/>{label}</button>)}</nav>
 <small>Troque de ferramenta sem perder os valores digitados nesta tela.</small>
 <section hidden={section!=='running'} className="glass-panel jv-profile-section">
 <h2><Footprints size={19}/> Corrida e esteira</h2>
 <div className="jv-profile-choices"><button type="button" className="btn" aria-pressed={runInput==='pace'} onClick={()=>setRunInput('pace')}>Tenho o pace</button><button type="button" className="btn" aria-pressed={runInput==='speed'} onClick={()=>setRunInput('speed')}>Tenho a velocidade</button><button type="button" className="btn" aria-pressed={runInput==='time'} onClick={()=>setRunInput('time')}>Tenho o tempo e distância</button></div>
 <div className="jv-profile-grid">{runInput==='pace'?<Field label="Pace (min/km)" value={pace} onChange={setPace} placeholder="6:15"/>:runInput==='speed'?<Field label="Velocidade (km/h)" value={speed} onChange={setSpeed} placeholder="9,6"/>:<Field label="Tempo total (min:ss)" value={time} onChange={setTime} placeholder="30:00"/>}<Field label="Distância (km)" value={km} onChange={setKm} placeholder="5,5"/></div>
 <small>{runInput==='pace'?'Digite minutos e segundos: 6:15, 6,15 ou 6.15. Não é minuto decimal.':runInput==='speed'?'Digite a velocidade em km/h, com vírgula ou ponto.':'Digite o tempo total em minutos e segundos (ex.: 120:00 para 2 h).'}</small>
 <div className="jv-profile-choices">{[['5 km','5'],['10 km','10'],['Meia','21.0975'],['Maratona','42.195']].map(([label,v])=><button key={v} className="btn" type="button" aria-pressed={km===v} onClick={()=>setKm(v)}>{label}</button>)}</div>
 <div className="jv-profile-grid"><Output label="Velocidade" value={calculatedSpeed===null?'—':fmt(calculatedSpeed,2)+' km/h'}/><Output label="Pace" value={calculatedPace===null?'—':calculatedPace+' min/km'}/><Output label="Tempo teórico na distância" value={elapsed(runTime)}/></div>
 <small>Tempo teórico a ritmo constante, não previsão de desempenho. Não corrige inclinação, calor ou fadiga.</small></section>
 <section hidden={section!=='hr'} className="glass-panel jv-profile-section">
 <h2><HeartPulse size={19}/> Frequência cardíaca — reserva (Karvonen)</h2>
 <div className="jv-profile-choices">{[['running','Corrida'],['cycling','Ciclismo']].map(([v,label])=><button key={v} type="button" className="btn" aria-pressed={sport===v} onClick={()=>setSport(v)}>{label}</button>)}</div>
 <div className="jv-profile-grid"><Field label="FC de repouso (bpm)" value={rest} onChange={setRest} type="number"/><Field label="FC máxima medida nesta modalidade" value={max} onChange={sport==='running'?setRunMax:setBikeMax} type="number"/></div>
 <Bands rows={hrrBands(rest,max)} unit="bpm"/>
 <small>FC alvo = FC repouso + fração × (FC máxima − FC repouso). Classificação de intensidade relativa ACSM, não zonas de limiar ventilatório ou lactato. Não é necessário realizar teste máximo para usar o site. <a href="https://doi.org/10.1249/MSS.0000000000003795" target="_blank" rel="noreferrer">Referência ACSM/ESSA</a>.</small></section>
 <section hidden={section!=='cycling'} className="glass-panel jv-profile-section"><h2><Bike size={19}/> Ciclismo — potência</h2><Field label="FTP conhecido (watts)" value={ftp} onChange={setFtp} type="number"/><Bands rows={cyclingPowerBands(ftp)} unit="W"/>
 <div style={{borderTop:'1px solid var(--border-subtle)',paddingTop:14,display:'grid',gap:12}}>
 <h2>Potência relativa (W/kg)</h2>
 <p>{athlete?.name||'Atleta selecionado'} · {age===null?'Idade não cadastrada':age+' anos'} · {sex==='male'?'Masculino':sex==='female'?'Feminino':'Sexo não informado'}</p>
 <div className="jv-profile-grid"><Field label="Peso corporal (kg)" value={String(kg)} onChange={setWeightInput} type="number"/><Output label="FTP relativo" value={comparison.ratio===null?'—':fmt(comparison.ratio,2)+' W/kg'}/></div>
 <small>{weightInput!==''?'Peso informado manualmente para esta simulação.':metric?'Peso da última avaliação: '+metric.date.slice(0,10).split('-').reverse().join('/')+'.':'Sem avaliação de peso; informe manualmente.'} Idade e sexo vêm do cadastro. O cálculo é FTP ÷ peso, sem correção pela idade.</small>
 <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'.85rem',textAlign:'left'}}><thead><tr>{['Faixa etária','Homens (W/kg)','Mulheres (W/kg)'].map(x=><th key={x} style={{padding:8,borderBottom:'1px solid var(--border-subtle)'}}>{x}</th>)}</tr></thead><tbody>{ftpReference.map(row=><tr key={row.age} style={{background:comparison.row===row?'rgba(212,255,0,.09)':'transparent'}}>{[row.age,fmt(row.male),fmt(row.female)].map((v,i)=><td key={i} style={{padding:8,borderBottom:'1px solid var(--border-subtle)'}}>{v}</td>)}</tr>)}</tbody></table></div>
 {comparison.delta!==null?<p><strong>{Math.abs(comparison.delta)<.05?'Próximo da mediana':comparison.delta>0?'Acima da mediana':'Abaixo da mediana'}</strong> da amostra de {comparison.row.age} anos ({fmt(comparison.median)} W/kg). Diferença: {comparison.delta>0?'+':''}{fmt(comparison.delta,2)} W/kg. A potência relativa ajuda a interpretar esforços sustentados, principalmente subidas; técnica, terreno, equipamento e massa total também importam.</p>:<p>Informe FTP e peso e complete idade e sexo no cadastro para comparar com uma faixa disponível (18 anos ou mais).</p>}
 <small>Medianas da amostra filtrada de ciclistas TrainerRoad, conferidas em dezembro de 2026; não são normas clínicas, percentis individuais ou categorias oficiais de MTB. <a href="https://www.trainerroad.com/landing/watts-per-kilogram-calculator" target="_blank" rel="noreferrer">Fonte e metodologia</a>.</small>
 <details><summary>Potência relativa por zona</summary>{comparison.ratio!==null?<div style={{display:'grid',gap:6,marginTop:10}}>{cyclingPowerBands(ftp).map(z=><div key={z.label} style={{display:'flex',justifyContent:'space-between',gap:8}}><span>{z.label}</span><strong>{fmt(z.low/decimal(kg),2)}–{fmt(z.high/decimal(kg),2)} W/kg</strong></div>)}</div>:<p>Informe FTP e peso.</p>}</details>
 </div><small>Referência Coggan, níveis 1–6 até 150% FTP. A potência neuromuscular não é definida por um percentual fixo. Não estima FTP pela frequência cardíaca. <a href="https://www.trainingpeaks.com/blog/power-training-levels/" target="_blank" rel="noreferrer">Método de referência</a>.</small></section>
 <section hidden={section!=='load'} className="glass-panel jv-profile-section"><h2><Bike size={19}/> Carga externa — ciclismo</h2><div className="jv-profile-grid"><Field label="Duração da sessão (min)" type="number" value={bikeMinutes} onChange={setBikeMinutes}/><Field label="Potência normalizada (NP, W)" type="number" value={np} onChange={setNp}/><Field label="FTP da sessão (W)" type="number" value={stressFtp} onChange={setStressFtp} placeholder={ftp||'200'}/></div><div className="jv-profile-grid"><Output label="Fator de intensidade (IF)" value={stress?fmt(stress.intensity,2):'—'}/><Output label="TSS de potência" value={stress?fmt(stress.tss,1):'—'}/></div><small>Usa o FTP desta seção, ou o FTP informado acima se estiver em branco. NP deve vir do dispositivo ou arquivo de potência; potência média não substitui NP. TSS = horas × IF² × 100. <a href="https://help.trainingpeaks.com/hc/en-us/articles/204071944-Training-Stress-Scores-TSS-Explained" target="_blank" rel="noreferrer">Referência</a>.</small></section>
 <section hidden={section!=='load'} className="glass-panel jv-profile-section"><h2><HeartPulse size={19}/> Carga interna — TRIMP de Banister</h2><div className="jv-profile-grid"><Field label="Duração (min)" type="number" value={hrMinutes} onChange={setHrMinutes}/><Field label="FC média (bpm)" type="number" value={avgHr} onChange={setAvgHr}/><Field label="FC repouso (bpm)" type="number" value={trimpRest} onChange={setTrimpRest} placeholder={rest||'60'}/><Field label="FC máxima (bpm)" type="number" value={trimpMax} onChange={setTrimpMax} placeholder={max||'190'}/><label>Coeficiente do modelo<select className="input" value={sexOverride} onChange={e=>setSexOverride(e.target.value)}><option value="">Cadastro ({sex==='male'?'masculino':sex==='female'?'feminino':'não informado'})</option><option value="male">Masculino</option><option value="female">Feminino</option></select></label></div><Output label="TRIMP (UA)" value={trimp===null?'—':fmt(trimp,1)}/><small>Usa os parâmetros desta seção, ou os da modalidade acima se estiverem em branco, e coeficientes originais do modelo por sexo. Não calcula quando faltam parâmetros. É uma estimativa baseada na FC média, com limitações para intervalados, calor e deriva cardíaca. Não somar a TSS ou Session-RPE.</small></section>
 <section hidden={section!=='swimming'} className="glass-panel jv-profile-section"><h2><Waves size={19}/> Natação — CSS</h2><div className="jv-profile-grid"><Field label="Tempo dos 400 m (min:ss)" value={t400} onChange={setT400} placeholder="8:00"/><Field label="Tempo dos 200 m (min:ss)" value={t200} onChange={setT200} placeholder="3:45"/></div><Output label="CSS estimado (min/100 m)" value={css===null?'—':formatPace(css)}/><small>Estimativa por dois esforços comparáveis: CSS = 200 m ÷ (tempo 400 m − tempo 200 m). O pace por 100 m é metade da diferença em segundos. Use resultados de testes já realizados em condições comparáveis; não exige teste máximo para usar a plataforma.</small></section>
 </div>;
}

export default function CalculatorPage(){const {role,session}=useAuth(),{students,selectedStudentId}=useStudent();const athleteId=role==='aluno'?session?.user?.id:selectedStudentId;const athlete=(Array.isArray(students)?students:[]).find(s=>s?.id===athleteId);return <CalculatorForm key={(session?.user?.id||'')+':'+(athleteId||'manual')} athlete={athlete}/>;}
