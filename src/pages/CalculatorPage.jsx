import React,{useState} from 'react';
import {Footprints,HeartPulse,Bike,Waves} from 'lucide-react';
import {paceToSpeed,speedToPace,timeForDistance,formatPace,hrrBands,cyclingPowerBands,cssFromTests} from '../services/enduranceCalculators';
import './AthleteProfilePage.css';

const fmt=(n,d=1)=>n==null?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:d});
const elapsed=n=>n==null?'—':Math.floor(Math.round(n)/3600)+'h '+String(Math.floor(Math.round(n)%3600/60)).padStart(2,'0')+'min '+String(Math.round(n)%60).padStart(2,'0')+'s';
function Field({label,value,onChange,type='text',placeholder,step='any'}){return <label>{label}<input className="input" type={type} step={step} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></label>;}
function Output({label,value}){return <div style={{background:'var(--bg-primary)',border:'1px solid var(--border-subtle)',borderRadius:10,padding:12,display:'grid',gap:5}}><small>{label}</small><strong style={{fontSize:'1.25rem',fontVariantNumeric:'tabular-nums'}}>{value}</strong></div>;}
function Bands({rows,unit}){return rows.length?<div style={{display:'grid',gap:7}}>{rows.map((r,i)=><div key={r.label} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,borderBottom:'1px solid var(--border-subtle)',padding:'8px 0'}}><span><small style={{color:'var(--accent-primary)'}}>0{i+1}</small> · {r.label}{r.percent&&<small> ({r.percent})</small>}</span><strong>{r.low}–{r.high} {unit}</strong></div>)}</div>:<p>Informe parâmetros válidos para calcular.</p>;}
export default function CalculatorPage(){
 const [pace,setPace]=useState(''),[speed,setSpeed]=useState(''),[km,setKm]=useState('21.0975');
 const [sport,setSport]=useState('running'),[rest,setRest]=useState(''),[runMax,setRunMax]=useState(''),[bikeMax,setBikeMax]=useState('');
 const [ftp,setFtp]=useState(''),[t400,setT400]=useState(''),[t200,setT200]=useState('');
 const css=cssFromTests(t400,t200);
 const max=sport==='running'?runMax:bikeMax;
 return <div className="page-container jv-profile">
 <header><small className="jv-profile-kicker">JV PERFORMANCE / FERRAMENTAS</small><h1>Calculadoras esportivas</h1><p>Conversões e referências individuais. Os resultados não são salvos e não alteram a prescrição.</p></header>
 <section className="glass-panel jv-profile-section">
 <h2><Footprints size={19}/> Corrida e esteira</h2>
 <div className="jv-profile-grid"><Field label="Pace (min/km)" value={pace} onChange={setPace} placeholder="6:15"/><Field label="Velocidade (km/h)" type="number" value={speed} onChange={setSpeed} placeholder="9.6"/><Field label="Distância (km)" type="number" value={km} onChange={setKm}/></div>
 <div className="jv-profile-choices">{[['5 km','5'],['10 km','10'],['Meia','21.0975'],['Maratona','42.195']].map(([label,v])=><button key={v} className="btn" type="button" aria-pressed={km===v} onClick={()=>setKm(v)}>{label}</button>)}</div>
 <div className="jv-profile-grid"><Output label="Velocidade pelo pace" value={paceToSpeed(pace)===null?'—':fmt(paceToSpeed(pace),2)+' km/h'}/><Output label="Pace pela velocidade" value={speedToPace(speed)}/><Output label="Tempo teórico na distância" value={elapsed(timeForDistance(pace,km))}/></div>
 <small>Tempo teórico a ritmo constante, não previsão de desempenho. Não corrige inclinação, calor ou fadiga.</small></section>
 <section className="glass-panel jv-profile-section">
 <h2><HeartPulse size={19}/> Frequência cardíaca — reserva (Karvonen)</h2>
 <div className="jv-profile-choices">{[['running','Corrida'],['cycling','Ciclismo']].map(([v,label])=><button key={v} type="button" className="btn" aria-pressed={sport===v} onClick={()=>setSport(v)}>{label}</button>)}</div>
 <div className="jv-profile-grid"><Field label="FC de repouso (bpm)" value={rest} onChange={setRest} type="number"/><Field label="FC máxima medida nesta modalidade" value={max} onChange={sport==='running'?setRunMax:setBikeMax} type="number"/></div>
 <Bands rows={hrrBands(rest,max)} unit="bpm"/>
 <small>FC alvo = FC repouso + fração × (FC máxima − FC repouso). Classificação de intensidade relativa ACSM, não zonas de limiar ventilatório ou lactato. Não é necessário realizar teste máximo para usar o site. <a href="https://doi.org/10.1249/MSS.0000000000003795" target="_blank" rel="noreferrer">Referência ACSM/ESSA</a>.</small></section>
 <section className="glass-panel jv-profile-section"><h2><Bike size={19}/> Ciclismo — potência</h2><Field label="FTP conhecido (watts)" value={ftp} onChange={setFtp} type="number"/><Bands rows={cyclingPowerBands(ftp)} unit="W"/><small>Referência Coggan, níveis 1–6 até 150% FTP. A potência neuromuscular não é definida por um percentual fixo. Não estima FTP pela frequência cardíaca. <a href="https://www.trainingpeaks.com/blog/power-training-levels/" target="_blank" rel="noreferrer">Método de referência</a>.</small></section>
 <section className="glass-panel jv-profile-section"><h2><Waves size={19}/> Natação — CSS</h2><div className="jv-profile-grid"><Field label="Tempo dos 400 m (min:ss)" value={t400} onChange={setT400} placeholder="8:00"/><Field label="Tempo dos 200 m (min:ss)" value={t200} onChange={setT200} placeholder="3:45"/></div><Output label="CSS estimado (min/100 m)" value={css===null?'—':formatPace(css)}/><small>Estimativa por dois esforços comparáveis: CSS = 200 m ÷ (tempo 400 m − tempo 200 m). O pace por 100 m é metade da diferença em segundos. Use resultados de testes já realizados em condições comparáveis; não exige teste máximo para usar a plataforma.</small></section>
 </div>;
}
