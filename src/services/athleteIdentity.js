export function athleteName(profile,fallback='Atleta'){
 for(const value of [profile?.name,profile?.full_name,profile?.profile_data?.name,profile?.profile_data?.full_name]){
  if(typeof value==='string'&&value.trim()&&!['null','undefined'].includes(value.trim().toLowerCase()))return value.trim();
 }
 return fallback;
}
export function selectedAthleteLabel(profiles,selectedId,ownId,loading=false){
 if(!selectedId)return 'Nenhum atleta selecionado';
 if(selectedId===ownId)return 'Meu planejamento pessoal';
 const athlete=(Array.isArray(profiles)?profiles:[]).find(p=>p?.id===selectedId);
 return athleteName(athlete,loading?'Carregando atleta…':'Atleta selecionado');
}
export function ownsAthlete(athleteId,ownId){return typeof ownId==='string'&&ownId.length>0&&athleteId===ownId;}
export function toggleChoice(values,choice){const list=Array.isArray(values)?values:[];return list.includes(choice)?list.filter(x=>x!==choice):[...list,choice];}
