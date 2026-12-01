import {parsePace,formatPace} from './enduranceCalculators.js';
import {assess} from './sportAssessments.js';
import {completed,workoutDay,modality} from './trainingLoad.js';
import {dayKey,shiftDay} from './periodization.js';
const num=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const within=(v,min,max)=>{const n=num(v);return n!==null&&n>=min&&n<=max?n:null;};
export const methods={
 running:[['hrr','Reserva cardíaca (% FCres)'],['threshold','Velocidade relativa ao limiar (%)']],
 cycling:[['ftp','Potência relativa ao FTP (%)'],['hrr','Reserva cardíaca (% FCres)']],
 swimming:[['css','Velocidade relativa ao CSS (%)']],
 weightlifting:[['strength','Carga relativa à 1RM estimada (%)']]
};
export const limits={ftp:[1,150],hrr:[1,100],threshold:[30,120],css:[30,120],strength:[1,100]};
export const defaultPercent={ftp:[56,75],hrr:[40,59],threshold:[80,90],css:[85,95],strength:[60,75]};
export function targetFor({sport,method,reference,rest,low,high,source='manual',date='',exercise=''}){
 if(!methods[sport]?.some(m=>m[0]===method))return null;
 const [min,max]=limits[method],a=within(low,min,max),b=within(high,min,max);
 if(a===null||b===null||a>b)return null;
 let x,y,unit,kind,ref;
 if(method==='hrr'){
  const r=within(rest,20,249),m=within(reference,40,250);
  if(r===null||m===null||r>=m)return null;
  x=Math.ceil(r+(m-r)*a/100);y=Math.floor(r+(m-r)*b/100);unit='bpm';kind='hr';ref=m;
 }else if(method==='ftp'||method==='strength'){
  ref=within(reference,method==='ftp'?1:.1,method==='ftp'?2000:1000);if(ref===null)return null;
  x=method==='ftp'?Math.ceil(ref*a/100):Math.round(ref*a)/100;y=method==='ftp'?Math.floor(ref*b/100):Math.round(ref*b)/100;
  kind=method==='ftp'?'power':'load';unit=method==='ftp'?'W':'kg';
 }else{
  ref=parsePace(String(reference).replace(/[.,]/,':'));if(ref===null||ref<20||ref>1800)return null;
  x=ref/(b/100);y=ref/(a/100);kind=method==='css'?'swimPace':'pace';unit=kind==='pace'?'min/km':'min/100 m';
 }
 if(x<=0||x>y||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return {kind,method,low:x,high:y,unit,percentLow:a,percentHigh:b,reference:ref,...(method==='hrr'?{rest:Number(rest)}:{}),source,date,exercise,version:1,sport};
}
export function targetLabel(t){
 if(!t||!Number.isFinite(t.low)||!Number.isFinite(t.high)||t.low>t.high)return '';
 return (t.kind==='pace'||t.kind==='swimPace'?formatPace(t.low)+'–'+formatPace(t.high):Number(t.low.toFixed(2))+'–'+Number(t.high.toFixed(2)))+' '+t.unit;
}
export function referencesFor(profile,assessments,sport,method,exercise=''){
 const p=profile||{},out=[];
 const add=(reference,date,source,label,rest)=>{if(reference!==''&&reference!=null)out.push({reference:String(reference),date:date||'',source,label,rest:rest??''});};
 if(method==='hrr')add(sport==='running'?p.runHrMax:p.bikeHrMax,p.assessmentDate,'profile','Perfil fisiológico · FC máxima',p.restingHr);
 if(method==='ftp')add(p.bikeFtp,p.assessmentDate,'profile','Perfil fisiológico · FTP');
 if(method==='threshold')add(p.runThresholdPace,p.assessmentDate,'profile','Perfil fisiológico · pace de limiar');
 if(method==='css')add(p.swimCss,p.assessmentDate,'profile','Perfil fisiológico · CSS');
 const rows=(Array.isArray(assessments)?assessments:[]).slice().sort((a,b)=>String(b.day).localeCompare(String(a.day)));
 for(const row of rows){
  const t=row.test_type,raw=row.inputs||{},v=assess(t,raw);if(!v)continue;
  if(method==='ftp'&&['ftp','ftp20'].includes(t))add(v.value,row.day,t,'Avaliação · '+(t==='ftp20'?'FTP estimado (20 min)':'FTP registrado'));
  if(method==='threshold'&&t==='runThreshold')add(formatPace(v.value),row.day,t,'Avaliação · limiar registrado');
  if(method==='css'&&t==='css')add(formatPace(v.value),row.day,t,'Avaliação · CSS');
  if(method==='strength'&&t==='strength'&&exercise.trim()&&String(raw.exercise||'').trim().toLocaleLowerCase('pt-BR')===exercise.trim().toLocaleLowerCase('pt-BR'))add(v.value,row.day,t,'Avaliação · 1RM estimada');
 }
 return out.slice(0,20);
}
export function recentVolume(workouts,id,sport,today=dayKey(new Date())){
 const rows=(workouts||[]).filter(w=>id&&(w.studentId??w.student_id)===id&&completed(w)&&modality(w)===sport&&workoutDay(w)&&workoutDay(w)<=today&&workoutDay(w)>=shiftDay(today,-27));
 const key=sport==='cycling'?'duration_minutes':'distance_km';
 const values=sport==='weightlifting'?rows.map(()=>1):rows.map(w=>num(w[key])).filter(x=>x!==null&&x>0);
 return {sessions:rows.length,known:values.length,total:values.length?values.reduce((s,v)=>s+v,0):null,weeklyMean:values.length?values.reduce((s,v)=>s+v,0)/4:null,unit:sport==='cycling'?'min':sport==='swimming'?'m':sport==='weightlifting'?'sessões':'km'};
}
