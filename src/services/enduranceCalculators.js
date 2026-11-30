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
