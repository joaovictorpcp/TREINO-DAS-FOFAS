import {exerciseDemoKey} from './exerciseDemos.js';
export const validCrossfitId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,119}$/.test(id);
export const validMediaUrl=(value,id)=>{
 if(!validCrossfitId(id)||typeof value!=='string')return null;
 try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='crossfitos.com'&&!u.port&&!u.username&&!u.password&&u.pathname.startsWith('/exercises/'+id+'/')&&/\.(mp4|webp)$/.test(u.pathname)?u.href:null;}catch{return null;}
};
// Search suggestions, not automatic exercise associations. Coach confirms the exact variant.
const suggestions={
 'supino reto barra':'barbell bench press','supino reto com barra':'barbell bench press','supino reto halter':'dumbbell bench press','supino reto halteres':'dumbbell bench press','supino inclinado':'incline bench press','supino inclinado halter':'incline dumbbell press','agachamento taca':'goblet squat','agachamento livre':'barbell squat','agachamento':'squat','mesa flexora':'leg curl','cadeira flexora':'seated leg curl','extensora':'leg extension','extensora uni':'single leg extension','cadeira extensora':'leg extension','cadeira abdutora':'hip abduction','banco abdutor':'hip abduction','cadeira adutora':'hip adduction','elevacao pelvica':'hip thrust','elevacao pelvica com barra':'barbell hip thrust','panturrilha':'calf raise','leg press':'leg press','stiff':'romanian deadlift','levantamento terra':'deadlift','desenvolvimento maquina':'machine shoulder press','desenv. arnold':'arnold press','desenvolvimento arnold':'arnold press','triceps frances':'overhead triceps extension','triceps corda':'rope triceps pushdown','rosca direta':'biceps curl','rosca martelo':'hammer curl','crossover polia alta':'cable crossover','remada baixa':'seated cable row','puxada alta':'lat pulldown','elevacao lateral':'lateral raise','flexao de braco':'push up','prancha':'plank'
};
export function suggestedQuery(name){const k=exerciseDemoKey(name);return suggestions[k]||String(name??'').trim().slice(0,100);}
export const crossfitPage=id=>validCrossfitId(id)?'https://crossfitos.com/exercises/'+id:null;
export function demoList(rows){const m=new Map();for(const w of rows||[])for(const e of Array.isArray(w?.exercises)?w.exercises:[]){const key=exerciseDemoKey(e?.name);if(!key)continue;const x=m.get(key)||{key,name:String(e.name).trim(),count:0};x.count++;m.set(key,x);}return [...m.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'pt-BR'));}
