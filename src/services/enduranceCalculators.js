// Calculations are reference tools, not diagnostic or exercise clearance.
const positive=v=>v!==''&&v!=null&&Number.isFinite(Number(v))&&Number(v)>0;
export function parsePace(value){
 const m=String(value??'').trim().match(/^(\d{1,3}):([0-5]\d)$/);
 if(!m)return null;const s=Number(m[1])*60+Number(m[2]);return s>0?s:null;
}
export function formatPace(seconds){
 if(!positive(seconds))return '—';const s=Math.round(Number(seconds));
 return s>0?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):'—';
}
export const paceToSpeed=pace=>{const s=parsePace(pace);return s===null?null:3600/s;};
export const speedToPace=speed=>positive(speed)?formatPace(3600/Number(speed)):'—';
export const timeForDistance=(pace,km)=>{const s=parsePace(pace);return s!==null&&positive(km)?s*Number(km):null;};
export function hrrBands(rest,max){
 if(!positive(rest)||!positive(max)||!Number.isInteger(Number(rest))||!Number.isInteger(Number(max))||Number(rest)<20||Number(max)>250||Number(max)<=Number(rest))return [];
 const r=Number(rest),m=Number(max);
 // ACSM relative intensity classification via HR reserve, not lactate zones.
 const edges=[0,.20,.40,.60,.90,1];
 const names=['Muito leve','Leve','Moderada','Vigorosa','Próxima da máxima'];
 return names.map((label,i)=>({label,low:Math.ceil(r+(m-r)*edges[i]),high:i===4?m:Math.ceil(r+(m-r)*edges[i+1])-1,percent:i===4?'90–100%':Math.round(edges[i]*100)+'–<'+Math.round(edges[i+1]*100)+'%'})).filter(b=>b.low<=b.high);
}
export function cssFromTests(t400,t200){
 const a=parsePace(t400),b=parsePace(t200);
 if(a===null||b===null||a<=b||a>=3*b)return null;
 // Two-distance critical swimming speed; result in seconds/100 m.
 return (a-b)/2;
}
export function cyclingPowerBands(ftp){
 if(!positive(ftp)||Number(ftp)>2000)return [];
 const f=Number(ftp);
 const cuts=[0,.55,.75,.90,1.05,1.20,1.50];
 const names=['Recuperação ativa','Endurance','Tempo','Limiar','VO₂máx','Capacidade anaeróbica'];
 // Coggan zones, integer watts with non-overlapping boundaries.
 return names.map((label,i)=>({label,low:i===0?0:Math.floor(f*cuts[i])+1,high:i===0?Math.ceil(f*cuts[i+1])-1:Math.floor(f*cuts[i+1])})).map((b,i)=>i===1?{...b,low:Math.ceil(f*.55)}:b).filter(b=>b.low<=b.high);
}

export function ageAt(birth,now=new Date()){
 const s=String(birth??'').slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
 const [y,m,d]=s.split('-').map(Number),date=new Date(y,m-1,d,12);
 if(date.getFullYear()!==y||date.getMonth()!==m-1||date.getDate()!==d)return null;
 const age=now.getFullYear()-y-((now.getMonth()+1<m||(now.getMonth()+1===m&&now.getDate()<d))?1:0);
 return age>=0&&age<=120?age:null;
}
export function latestWeight(metrics,now=new Date()){
 const today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
 return (Array.isArray(metrics)?metrics:[]).filter(m=>positive(m.weight)&&Number(m.weight)<=500&&typeof m.date==='string'&&/^\d{4}-\d{2}-\d{2}/.test(m.date)&&m.date.slice(0,10)<=today).sort((a,b)=>b.date.localeCompare(a.date))[0]||null;
}
// Published medians, TrainerRoad filtered athlete sample (June 2026); not population norms.
export const ftpReference=[{age:'18–29',min:18,max:29,male:3.4,female:2.9},{age:'30–39',min:30,max:39,male:3.2,female:2.8},{age:'40–49',min:40,max:49,male:3.1,female:2.7},{age:'50–59',min:50,max:59,male:2.9,female:2.5},{age:'60+',min:60,max:120,male:2.6,female:2.3}];
export const relativePower=(watts,kg)=>positive(watts)&&positive(kg)&&Number(kg)<=500?Number(watts)/Number(kg):null;
export function compareFtp(ftp,kg,age,sex){
 const ratio=relativePower(ftp,kg);
 const row=Number.isInteger(age)?ftpReference.find(r=>age>=r.min&&age<=r.max):null;
 const median=row&&['male','female'].includes(sex)?row[sex]:null;
 return {ratio,row,median,delta:ratio!==null&&median!==null?ratio-median:null};
}
export function powerStress(minutes,np,ftp){
 if(!positive(minutes)||!positive(np)||!positive(ftp))return null;
 const intensity=Number(np)/Number(ftp);
 return {intensity,tss:Number(minutes)/60*intensity**2*100};
}
export function banisterTrimp(minutes,avg,rest,max,sex){
 if(![minutes,avg,rest,max].every(positive)||Number(max)<=Number(rest)||Number(avg)<Number(rest)||Number(avg)>Number(max)||!['male','female'].includes(sex))return null;
 const h=(Number(avg)-Number(rest))/(Number(max)-Number(rest));
 const [a,b]=sex==='male'?[.64,1.92]:[.86,1.67];
 return Number(minutes)*h*a*Math.exp(b*h);
}
