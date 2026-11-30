// JV Performance: measured session load. Never convert these units to TSS.
export const MODALITIES = {
  all: 'Todas', weightlifting: 'Musculação', running: 'Corrida',
  cycling: 'Ciclismo', swimming: 'Natação'
};
export const completed = w => ['completed','done','finished'].includes(String(w.status || '').toLowerCase()) || w.isCompleted === true;
const num = v => v == null || String(v).trim() === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null);
export const modality = w => w.activity_type || 'weightlifting';
const dateKey = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
export const workoutDay = w => {
  if (typeof w.date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(w.date)) return null;
  const key = w.date.slice(0,10);
  const d = new Date(key+'T12:00:00');
  return Number.isFinite(d.getTime()) && dateKey(d) === key ? key : null;
};
export function sessionLoad(w) {
  if (!completed(w)) return null;
  const duration = num(w.duration_minutes), rpe = num(w.session_rpe);
  return duration !== null && duration > 0 && rpe !== null && rpe >= 0 && rpe <= 10
    ? duration * rpe : null;
}
export function analyzeSessions(workouts, studentId, filter='all', today=new Date()) {
  const end = dateKey(today);
  const sessions = (Array.isArray(workouts) ? workouts : []).filter(w =>
    studentId && (w.studentId ?? w.student_id) === studentId &&
    (filter === 'all' || modality(w) === filter) && workoutDay(w) && workoutDay(w) <= end && completed(w));
  const first = sessions.map(workoutDay).sort()[0];
  const daily = new Map();
  for (const w of sessions) {
    const day = workoutDay(w), value = sessionLoad(w);
    const entry = daily.get(day) || { load:0, measured:0, missing:0 };
    if (value === null) entry.missing++; else {entry.load+=value;entry.measured++;}
    daily.set(day,entry);
  }
  const timeline = [];
  let acute=0,chronic=0;
  if (first) {
    // Use only the most recent 10 years; zero initialization is explicit, not a fitness measurement.
    const start = new Date(first+'T12:00:00');
    const cap = new Date(today);cap.setFullYear(cap.getFullYear()-10);cap.setHours(12,0,0,0);
    const d = new Date(Math.max(start.getTime(),cap.getTime()));
    const a = 1-Math.exp(-1/7), c = 1-Math.exp(-1/42);
    for (; dateKey(d)<=end; d.setDate(d.getDate()+1)) {
      const day = dateKey(d), entry=daily.get(day) || {load:0,measured:0,missing:0};
      acute += a*(entry.load-acute); chronic += c*(entry.load-chronic);
      timeline.push({date:day,load:entry.load,acute,chronic,balance:chronic-acute,missing:entry.missing});
    }
  }
  const start7 = new Date(today);start7.setDate(start7.getDate()-6);
  const start28 = new Date(today);start28.setDate(start28.getDate()-27);
  const cutoff7 = dateKey(start7),cutoff28=dateKey(start28);
  const recent = sessions.filter(w=>workoutDay(w)>=cutoff7);
  const last28 = sessions.filter(w=>workoutDay(w)>=cutoff28);
  const totals = Object.keys(MODALITIES).filter(k=>k!=='all').map(key=>{
    const rows=recent.filter(w=>modality(w)===key);
    let minutes=0,distance=0,load=0,measured=0,distanceCount=0;
    for(const w of rows){
      const t=num(w.duration_minutes),d=num(w.distance_km),l=sessionLoad(w);
      if(t!==null&&t>0) minutes+=t;
      // Existing app stores swimming distances in metres despite the legacy column name.
      if(key!=='weightlifting'&&d!==null&&d>0){distance+=d;distanceCount++;}
      if(l!==null){load+=l;measured++;}
    }
    return {key,label:MODALITIES[key],count:rows.length,minutes,distance,distanceCount,load,measured};
  });
  const known = last28.filter(w=>sessionLoad(w)!==null).length;
  return {sessions,timeline,totals,known,total:last28.length,
    last7:recent.reduce((a,w)=>a+(sessionLoad(w)??0),0),
    known7:recent.filter(w=>sessionLoad(w)!==null).length,total7:recent.length,
    latest:timeline.at(-1) || null};
}
