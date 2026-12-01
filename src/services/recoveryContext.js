// Descriptive recovery context only; no clinical readiness score.
const valid=(v,min,max)=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max;
export function recoverySummary(rows,today){
 const d=new Date(today+'T12:00:00Z');if(!Number.isFinite(d.getTime()))return null;
 d.setUTCDate(d.getUTCDate()-6);const start=d.toISOString().slice(0,10);
 const map=new Map();
 for(const row of Array.isArray(rows)?rows:[]){if(typeof row.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(row.day)&&row.day>=start&&row.day<=today)map.set(row.day,row);}
 const list=[...map.values()].sort((a,b)=>b.day.localeCompare(a.day));
 const summarize=(key,min,max)=>{const r=list.filter(x=>valid(x[key],min,max));return {count:r.length,mean:r.length?r.reduce((s,x)=>s+Number(x[key]),0)/r.length:null,latest:r.length?Number(r[0][key]):null,latestDate:r[0]?.day??null};};
 return {days:list.length,start,end:today,sleep:summarize('sleep_hours',0,24),fatigue:summarize('fatigue',0,10),discomfort:summarize('discomfort',0,10),resting:summarize('resting_hr',20,250)};
}
