const sports = ['running','cycling','swimming'];
export const isPlannedEndurance = w => !!w && sports.includes(w.activity_type) && String(w.status||'').toLowerCase()==='planned';
const present = v => v != null && String(v).trim()!=='';
// Production snapshots are maintained by the database, never inferred from completed results.
export function getStoredPrescription(w){
 if(!w)return null;
 if(Object.hasOwn(w,'prescription_snapshot'))return w.prescription_snapshot&&typeof w.prescription_snapshot==='object'&&!Array.isArray(w.prescription_snapshot)?w.prescription_snapshot:null;
 return w.meta?.prescription||null; // legacy preview and demo rows before migration
}
export function getEndurancePrescription(w) {
  if (!w || !sports.includes(w.activity_type)) return null;
  const stored=getStoredPrescription(w);
  if(stored)return stored;
  // Old planned rows use the main fields for the prescription. Completed rows cannot be reconstructed safely.
  if (!isPlannedEndurance(w)) return null;
  return {duration:w.duration_minutes??null,distance:w.distance_km??null,
    distanceUnit:w.activity_type==='swimming'?'m':'km',effort:w.session_rpe??null,
    drills:w.drills_description||'',mainSet:w.main_set_description||w.description||'',
    subtitle:w.meta?.subtitle||'',pace:w.average_pace||'',heartRate:w.average_heart_rate||null,
    legacy:true};
}
export function derivePace(duration,distance,sport) {
  const t=Number(duration),d=Number(distance);
  if (!present(duration)||!present(distance)||!Number.isFinite(t)||!Number.isFinite(d)||t<=0||d<=0||!['running','swimming'].includes(sport))return '';
  const seconds=Math.round(t*60/(sport==='swimming'?d/100:d));
  return seconds>0?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'';
}
