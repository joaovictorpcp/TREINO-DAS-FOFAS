import {supabase} from './supabase.js';
export async function libraryRequest(body,signal){
 const {data}=await supabase.auth.getSession();const token=data?.session?.access_token;if(!token)throw Error('Entre novamente na sua conta.');
 const res=await fetch('/api/exercise-library',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),signal});
 const json=await res.json().catch(()=>({error:'Biblioteca 3D indisponível.'}));
 if(!res.ok)throw Error(json.error||'Biblioteca 3D indisponível.');
 return json;
}
