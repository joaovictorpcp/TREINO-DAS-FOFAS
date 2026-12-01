// Local suggestions only. Never ship an external AI secret in a VITE_* variable.
export const classifyExercise=async exerciseName=>{
 const name=typeof exerciseName==='string'?exerciseName.trim():'';
 if(name.length<3)return null;
 const key=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const rules=[[/supino/,'Chest'],[/agachamento|leg press|cadeira extensora|panturrilha/,'Legs'],[/remada|puxada/,'Back'],[/rosca|triceps/,'Arms'],[/elevacao lateral|desenvolvimento/,'Shoulders'],[/prancha|abdominal/,'Core']];
 const match=rules.find(([pattern])=>pattern.test(key));
 return match?{name,normalizedName:name,muscleGroup:match[1],category:'Strength',movementPattern:'',equipment:'',isCompound:undefined,riskFactor:'Não avaliado',source:'local-rule'}:null;
};
