import React,{useMemo,useState} from 'react';
import {ResponsiveContainer,ComposedChart,Line,Bar,XAxis,YAxis,CartesianGrid,Tooltip,Legend} from 'recharts';
import {analyzeSessions,MODALITIES,workoutDay} from '../services/trainingLoad';
import {powerStress} from '../services/enduranceCalculators';
const fmt = n => n==null?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
export default function TrainingLoadPanel({workouts,studentId}) {
  const [sport,setSport]=useState('all');
  const [period,setPeriod]=useState(28);
  const data=useMemo(()=>analyzeSessions(workouts,studentId,sport),[workouts,studentId,sport]);
  const bikePower = useMemo(()=>{
    const cutoff=new Date();cutoff.setDate(cutoff.getDate()-6);
    const key=cutoff.getFullYear()+'-'+String(cutoff.getMonth()+1).padStart(2,'0')+'-'+String(cutoff.getDate()).padStart(2,'0');
    const rows=data.sessions.filter(w=>w.activity_type==='cycling'&&workoutDay(w)>=key);
    const known=rows.map(w=>({w,result:powerStress(w.duration_minutes,w.meta?.powerMetrics?.np,w.meta?.powerMetrics?.ftp)})).filter(x=>x.result);
    return {total:rows.length,known:known.length,tss:known.reduce((sum,x)=>sum+x.result.tss,0)};
  },[data]);
  const hasData=data.known>0;
  const current=data.latest;
  const metrics=[['Carga 7 dias',data.known7?fmt(data.last7):'—','UA registradas'],
    ['Média aguda (7d)',hasData?fmt(current?.acute):'—','UA/dia'],
    ['Média crônica (42d)',hasData?fmt(current?.chronic):'—','UA/dia'],
    ['Balanço C − A',hasData?fmt(current?.balance):'—','UA/dia']];
  return <section className="glass-panel" style={{padding:'clamp(12px,3vw,24px)',display:'grid',gap:18,minWidth:0}}>
    <div><span style={{fontSize:'.72rem',color:'var(--accent-primary)',fontWeight:700}}>JV / MONITORAMENTO</span>
      <h2 style={{fontSize:'1.4rem',marginTop:5}}>Carga interna por modalidade</h2>
      <p style={{color:'var(--text-secondary)',fontSize:'.86rem'}}>Session-RPE = minutos realizados × PSE da sessão. Unidades arbitrárias (UA), não TSS.</p>
    </div>
    <div style={{display:'flex',flexWrap:'wrap',gap:8}} aria-label="Filtrar modalidade">
      {Object.entries(MODALITIES).map(([key,label])=><button key={key} type="button" className={'btn '+(sport===key?'btn-primary':'')} aria-pressed={sport===key} onClick={()=>setSport(key)} style={sport===key?{}:{color:'var(--text-primary)',background:'var(--bg-input)'}}>{label}</button>)}
    </div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(135px,1fr))',gap:10}}>
      {metrics.map(([label,value,unit])=><div key={label} style={{padding:14,border:'1px solid var(--border-subtle)',borderRadius:12,background:'var(--bg-primary)',display:'grid',gap:6}}>
        <small style={{color:'var(--text-secondary)'}}>{label}</small><strong style={{fontSize:'1.7rem',fontVariantNumeric:'tabular-nums'}}>{value}</strong><small style={{color:'var(--text-muted)'}}>{unit}</small>
      </div>)}
    </div>
    <div style={{color:'var(--text-secondary)',fontSize:'.85rem',lineHeight:1.6}}>
      Cobertura dos últimos 28 dias: <strong>{data.known}/{data.total}</strong> sessões concluídas com duração e PSE válidas.
      {data.known<data.total && ' Sessões sem ambos os campos não entram no cálculo; as médias podem subestimar a carga.'}
      {!data.total && ' Nenhuma sessão concluída neste intervalo.'}
      {' '}O histórico começa em zero; registros antigos podem conter valores pré-preenchidos. As médias são indicadores de carga, não medidas diretas de aptidão, fadiga ou risco de lesão.
    </div>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}>
      <strong>Evolução da carga registrada</strong>
      <select className="input" style={{width:'auto'}} value={period} onChange={e=>setPeriod(Number(e.target.value))} aria-label="Período do gráfico"><option value={28}>28 dias</option><option value={90}>90 dias</option><option value={365}>1 ano</option></select>
    </div>
    {hasData?<div style={{height:300,minWidth:0}}><ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data.timeline.slice(-period)}><CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3"/><XAxis dataKey="date" tickFormatter={v=>v.slice(5).split('-').reverse().join('/')} tick={{fontSize:11,fill:'var(--text-secondary)'}}/><YAxis tick={{fontSize:11,fill:'var(--text-secondary)'}}/><Tooltip formatter={(v,n)=>[fmt(v),n]} contentStyle={{background:'var(--bg-secondary)',border:'1px solid var(--border-subtle)',color:'var(--text-primary)'}}/><Legend/>
      <Bar dataKey="load" name="Carga diária" fill="#64686e" radius={[3,3,0,0]}/><Line dataKey="acute" name="Média 7d" stroke="#fbbf24" dot={false}/><Line dataKey="chronic" name="Média 42d" stroke="#d4ff00" dot={false}/>
      </ComposedChart></ResponsiveContainer></div>:<p style={{color:'var(--text-secondary)'}}>Sem dados suficientes nos últimos 28 dias para exibir as tendências atuais.</p>}
    <strong>Últimos 7 dias · sessões concluídas</strong>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:10}}>
      {data.totals.filter(x=>sport==='all'||x.key===sport).map(x=><div key={x.key} style={{padding:12,border:'1px solid var(--border-subtle)',borderRadius:12,display:'grid',gap:5}}>
        <strong>{x.label}</strong><small>{x.count} sessões · {fmt(x.minutes)} min registrados</small>
        {x.key!=='weightlifting'&&<small>{x.distanceCount?fmt(x.distance)+' '+(x.key==='swimming'?'m':'km'):'Distância não registrada'}</small>}
        <small>{x.measured?fmt(x.load)+' UA':'Carga não registrada'} · {x.measured}/{x.count} sessões</small>
      </div>)}
    </div>
    {(sport==='all'||sport==='cycling')&&<div style={{padding:14,border:'1px solid var(--border-subtle)',borderRadius:12,display:'grid',gap:6}}>
      <strong>Ciclismo · TSS de potência (7 dias)</strong><strong style={{fontSize:'1.5rem'}}>{bikePower.known?fmt(bikePower.tss):'—'}</strong>
      <small>{bikePower.known}/{bikePower.total} sessões com NP e FTP registrados. Total parcial quando faltam dados. Não somar com Session-RPE.</small>
    </div>}
    <small style={{color:'var(--text-muted)',lineHeight:1.6}}>Método: Foster et al. (2001), Haddad et al. (2017). Médias exponenciais de 7/42 dias são uma escolha de monitoramento da JV, sem limiares clínicos. <a href="https://pubmed.ncbi.nlm.nih.gov/11708692/" target="_blank" rel="noreferrer">Referência original</a> · <a href="https://pubmed.ncbi.nlm.nih.gov/29163016/" target="_blank" rel="noreferrer">Revisão</a>.</small>
  </section>;
}
