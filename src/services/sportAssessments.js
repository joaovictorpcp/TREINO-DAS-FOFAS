import {parsePace,formatPace,cssFromTests,relativePower} from './enduranceCalculators.js';
const number=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const within=(v,min,max)=>{const n=number(v);return n!==null&&n>=min&&n<=max?n:null;};
export const TESTS={
 cooper:{sport:'running',label:'Cooper · 12 minutos',fields:[['meters','Distância em 12 min (m)','number']],unit:'ml/kg/min',metric:'VO₂máx estimado',note:'Estimativa de campo; não substitui ergoespirometria.'},
 vdot:{sport:'running',label:'VDOT · resultado de prova',fields:[['km','Distância (km)','number'],['time','Tempo total (min:ss)','text']],unit:'VDOT',metric:'Índice de desempenho',note:'Usar prova ou esforço competitivo comparável; não é VO₂máx medido.'},
 runThreshold:{sport:'running',label:'Limiar de corrida registrado',fields:[['pace','Pace (min:ss/km)','text']],unit:'s/km',metric:'Pace de limiar',lower:true,note:'Registrar valor obtido por protocolo identificado; não estima o limiar pela FC máxima.'},
 ftp:{sport:'cycling',label:'FTP registrado',fields:[['watts','FTP (W)','number'],['kg','Peso na avaliação (kg)','number']],unit:'W',metric:'FTP',note:'Registrar FTP já determinado. O W/kg utiliza o peso da data da avaliação.'},
 ftp20:{sport:'cycling',label:'FTP estimado · teste de 20 min',fields:[['watts','Potência média de 20 min (W)','number'],['kg','Peso na avaliação (kg)','number']],unit:'W',metric:'FTP estimado',note:'95% da potência média de 20 min é uma aproximação dependente do protocolo; não equivale sempre ao FTP real.'},
 power:{sport:'cycling',label:'Perfil de potência por duração',fields:[['seconds','Duração do esforço (s)','number'],['watts','Potência média máxima (W)','number'],['kg','Peso na avaliação (kg)','number']],unit:'W',metric:'Potência média',note:'Comparar apenas esforços de mesma duração e equipamento/protocolo comparáveis.'},
 css:{sport:'swimming',label:'CSS · 400/200 m',fields:[['t400','Tempo 400 m (min:ss)','text'],['t200','Tempo 200 m (min:ss)','text']],unit:'s/100 m',metric:'CSS estimado',lower:true,note:'Usar resultados comparáveis, na mesma piscina e estilo.'},
 swim:{sport:'swimming',label:'Ritmo de natação',fields:[['meters','Distância (m)','number'],['time','Tempo total (min:ss)','text']],unit:'s/100 m',metric:'Ritmo médio',lower:true,note:'Comparar mesma distância, piscina, estilo e protocolo.'},
 strength:{sport:'weightlifting',label:'1RM estimada · Epley',fields:[['exercise','Exercício','text'],['load','Carga (kg)','number'],['reps','Repetições (1–10)','number']],unit:'kg',metric:'1RM estimada',note:'Usar série de esforço elevado já registrada, técnica e amplitude comparáveis. Não exige testar 1RM máxima.'},
 symmetry:{sport:'weightlifting',label:'Assimetria bilateral',fields:[['exercise','Exercício ou teste','text'],['left','Resultado esquerdo','number'],['right','Resultado direito','number']],unit:'%',metric:'Diferença relativa',lower:true,note:'Mesma unidade e protocolo nos dois lados. Não é diagnóstico nem critério isolado de retorno esportivo.'}
};
export function assess(type,raw){
 const t=TESTS[type];if(!t)return null;
 const w=within(raw.watts,1,3000),kg=within(raw.kg,15,500),exercise=String(raw.exercise??'').trim().toLocaleLowerCase('pt-BR');
 let value=null,extra=null,key=type;
 switch(type){
 case 'cooper':{const m=within(raw.meters,600,5000);if(m!==null)value=(m-504.9)/44.73;break;}
 case 'vdot':{const d=within(raw.km,1.5,42.195),s=parsePace(raw.time);if(d!==null&&s!==null&&s>=180&&s<=21600){const min=s/60,v=d*1000/min;const cost=-4.6+.182258*v+.000104*v*v;const fraction=.8+.1894393*Math.exp(-.012778*min)+.2989558*Math.exp(-.1932605*min);const score=cost/fraction;if(score>0&&score<=100)value=score;key+=':'+d;}break;}
 case 'runThreshold':{const s=parsePace(raw.pace);if(s!==null&&s>=120&&s<=1200)value=s;break;}
 case 'ftp':case 'ftp20':if(w!==null&&kg!==null){value=type==='ftp20'?.95*w:w;extra=relativePower(value,kg);}break;
 case 'power':{const s=within(raw.seconds,1,21600);if(s!==null&&Number.isInteger(s)&&w!==null&&kg!==null){value=w;extra=relativePower(w,kg);key+=':'+s;}break;}
 case 'css':value=cssFromTests(raw.t400,raw.t200);break;
 case 'swim':{const d=within(raw.meters,25,20000),s=parsePace(raw.time);if(d!==null&&s!==null){value=100*s/d;key+=':'+d;}break;}
 case 'strength':{const load=within(raw.load,.1,1000),reps=within(raw.reps,1,10);if(exercise&&load!==null&&reps!==null&&Number.isInteger(reps)){value=reps===1?load:load*(1+reps/30);key+=':'+exercise;}break;}
 case 'symmetry':{const l=within(raw.left,0,100000),r=within(raw.right,0,100000);if(exercise&&l!==null&&r!==null&&Math.max(l,r)>0){value=100*Math.abs(l-r)/Math.max(l,r);key+=':'+exercise;extra=l===r?'Igual':l>r?'Esquerdo maior':'Direito maior';}break;}
 }
 if(value===null||!Number.isFinite(value)||value<0)return null;
 return {value,extra,key,unit:t.unit,metric:t.metric};
}
export function showAssessment(type,value){return TESTS[type]?.unit.startsWith('s/')?formatPace(value):Number(value).toLocaleString('pt-BR',{maximumFractionDigits:2});}
export function comparable(a,b){return a.type===b.type&&a.result.key===b.result.key&&a.protocol.trim().toLowerCase()===b.protocol.trim().toLowerCase()&&!!a.protocol.trim();}
