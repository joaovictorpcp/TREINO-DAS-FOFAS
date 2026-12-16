import {cardioActualFields} from './mixedWorkout.js';
// Device-local drafts. No tokens, credentials, raw activity files or GPS tracks.
export const draftKeyFor=(userId,workoutId)=>userId&&workoutId?'jv:workout-draft:v2:'+userId+':'+workoutId:null;
export const ownedPlanned=(w,userId)=>!!w&&!!userId&&(w.studentId??w.student_id)===userId&&w.status==='planned';
// Completed strength sessions can be corrected without falling back to the old form.
// Keep correction drafts separate from pending submissions of planned sessions.
export const ownedEditableDraft=(w,userId)=>ownedPlanned(w,userId)||!!w&&!!userId&&(w.studentId??w.student_id)===userId&&w.status==='completed'&&(w.activity_type||'weightlifting')==='weightlifting';
export const executionDraftKey=(userId,w)=>ownedEditableDraft(w,userId)?draftKeyFor(userId,w.id)+(w.status==='completed'?':correction':''):null;
const has=v=>v!=null&&String(v).trim()!=='';
const cardioFields=['distance','avgHr','avgWatts','avgPace','elevation','normalizedPower','sessionFtp'];
export function readDraft(storage,key){
 if(!key)return null;
 const raw=storage.getItem(key);if(raw===null)return null;
 const draft=JSON.parse(raw);
 if(!draft||typeof draft!=='object'||Array.isArray(draft))throw Error('Rascunho inválido');
 return draft;
}
export function writeDraft(storage,key,draft){
 if(!key)throw Error('Rascunho sem identificação');
 const entry={...draft,savedAt:new Date().toISOString(),schema:3};
 storage.setItem(key,JSON.stringify(entry));return entry;
}
export const prescriptionRevisionOf=w=>w?.prescription_snapshot?.capturedAt||w?.meta?.prescriptionRevision||'';
export function matchesRevision(draft,w){
 return (draft.prescriptionRevision||'')===prescriptionRevisionOf(w)&&(!draft.activityType||draft.activityType===(w.activity_type||'weightlifting'));
}
export function draftHasChanges(d,w){
 if(!d)return false;
 if(d.pendingSync||!matchesRevision(d,w))return true;
 if((w.activity_type||'weightlifting')!=='weightlifting')return ['durationMinutes','sessionRpe','observations',...cardioFields].some(k=>has(d[k]))||!!d.activityImport;
 if(String(d.observations??'')!==String(w.observations??'')||String(d.durationMinutes??'')!==String(w.duration_minutes??'')||String(d.sessionRpe??'')!==String(w.session_rpe??''))return true;
 return Object.keys(d.confirmed||{}).length>0||Array.isArray(d.exercises)&&d.exercises.some((e,i)=>['sets','reps','load','rpe','rir',...cardioActualFields].some(k=>String(e[k]??'')!==String(w.exercises?.[i]?.[k]??'')));
}
export function isSamePending(row,operationId,userId){
 return !!row&&!!operationId&&(row.studentId??row.student_id)===userId&&row.status==='completed'&&row.meta?.completionOperation===operationId;
}
