// Server-only integration. No API key or student identifiers are sent to the browser/provider.
import {validCrossfitId,validMediaUrl,crossfitPage} from '../src/services/crossfitCatalog.js';
const upstream='https://crossfitos.com/api/v1/exercises';
const credits='Animação 3D: CrossFitOS, CC BY-SA 4.0. Anatomia: Z-Anatomy (CC BY-SA 4.0), baseada em BodyParts3D (CC BY 4.0); corpo: MakeHuman (CC0).';
const cache=new Map(),rate=new Map();
const bounded=(m,k,v,max)=>{if(m.size>=max&&!m.has(k))m.delete(m.keys().next().value);m.set(k,v);};
const call=(url,options={})=>fetch(url,{...options,signal:AbortSignal.timeout(8000),redirect:'error'});
const cleanName=v=>typeof v==='string'?v.trim().slice(0,180):'';
const listItem=x=>validCrossfitId(x?.id)&&cleanName(x?.name)?{id:x.id,name:cleanName(x.name)}:null;
const reply=(res,status,data)=>res.status(status).json(data);
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return reply(res,405,{error:'Método não permitido.'});}
 const auth=req.headers.authorization;
 if(typeof auth!=='string'||!/^Bearer [A-Za-z0-9_.-]{20,8192}$/.test(auth))return reply(res,401,{error:'Entre na sua conta.'});
 const body=req.body;if(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>1500)return reply(res,400,{error:'Consulta inválida.'});
 const {action,id,query,coachId,exerciseKey}=body;
 if(!['search','preview','linked','status'].includes(action))return reply(res,400,{error:'Consulta inválida.'});
 try{
  const sb=new URL(process.env.VITE_SUPABASE_URL||'');
  if(sb.protocol!=='https:'||!sb.hostname.endsWith('.supabase.co')||sb.username||sb.password||sb.port)return reply(res,503,{error:'Serviço indisponível.'});
  const headers={apikey:process.env.VITE_SUPABASE_ANON_KEY,Authorization:auth};
  const identity=await call(sb.origin+'/auth/v1/user',{headers});
  if(!identity.ok)return reply(res,401,{error:'Sessão inválida. Entre novamente.'});
  const user=await identity.json();if(!/^[0-9a-f-]{36}$/i.test(user?.id||''))return reply(res,401,{error:'Sessão inválida.'});
  const profile=await call(sb.origin+'/rest/v1/profiles?'+new URLSearchParams({select:'role',id:'eq.'+user.id}),{headers});
  const roles=profile.ok?await profile.json():[];const role=roles?.[0]?.role;
  if(!['professor','aluno'].includes(role))return reply(res,403,{error:'Acesso não autorizado.'});
  if(['search','preview','status'].includes(action)&&role!=='professor')return reply(res,403,{error:'Disponível apenas ao treinador.'});
  const now=Date.now(),bucket=rate.get(user.id);const n=bucket&&now-bucket.start<60000?bucket.n+1:1;
  bounded(rate,user.id,{start:n===1?now:bucket.start,n},500);
  if(n>20)return reply(res,429,{error:'Muitas consultas. Tente novamente em instantes.'});
  const key=process.env.CROSSFITOS_API_KEY?.trim();
  if(action==='status')return reply(res,200,{configured:Boolean(key)});
  if(!key)return reply(res,503,{error:'Biblioteca 3D aguardando ativação. Utilize YouTube ou Shorts.',code:'NOT_CONFIGURED'});
  let target,cacheKey,search=false;
  if(action==='search'){
   if(typeof query!=='string'||query.trim().length<2||query.length>100)return reply(res,400,{error:'Informe de 2 a 100 caracteres.'});
   const q=query.trim().toLowerCase();target=upstream+'?'+new URLSearchParams({q,limit:'20'});cacheKey='s:'+q;search=true;
  }else{
   let selected=id;
   if(action==='linked'){
    if(typeof coachId!=='string'||! /^[0-9a-f-]{36}$/i.test(coachId)||typeof exerciseKey!=='string'||exerciseKey.length<1||exerciseKey.length>180)return reply(res,400,{error:'Exercício inválido.'});
    // Query as the signed-in user. Existing row-level security enforces trainer/student relationship.
    const linked=await call(sb.origin+'/rest/v1/jv_exercise_demos?'+new URLSearchParams({select:'crossfit_id',coach_id:'eq.'+coachId,exercise_key:'eq.'+exerciseKey,limit:'1'}),{headers});
    const rows=linked.ok?await linked.json():[];selected=rows?.[0]?.crossfit_id;
    if(!validCrossfitId(selected))return reply(res,404,{error:'Demonstração não disponível.'});
   }
   if(!validCrossfitId(selected))return reply(res,400,{error:'Exercício inválido.'});
   target=upstream+'/'+selected;cacheKey='d:'+selected;
  }
  const hit=cache.get(cacheKey);if(hit&&hit.until>now)return reply(res,200,hit.data);
  const r=await call(target,{headers:{Authorization:'Bearer '+key,Accept:'application/json'}});
  if(!r.ok)return reply(res,r.status===429?429:r.status===404?404:503,{error:r.status===429?'Limite da biblioteca atingido. Tente novamente mais tarde.':r.status===404?'Exercício não encontrado.':'Biblioteca 3D indisponível. Utilize o vídeo alternativo.'});
  const payload=await r.json();let result,until=now+300000;
  if(search){if(!Array.isArray(payload.data))return reply(res,502,{error:'Resposta inesperada da biblioteca.'});result={items:payload.data.map(listItem).filter(Boolean).slice(0,20)};}
  else{
   const x=payload.data,base=listItem(x);if(!base||base.id!==cacheKey.slice(2))return reply(res,502,{error:'Resposta inesperada da biblioteca.'});
   const clip=validMediaUrl(x.clip?.url,base.id),frames=Array.isArray(x.frames)?x.frames.map(f=>validMediaUrl(f?.url,base.id)).filter(Boolean).slice(0,7):[];
   const expiry=Date.parse(x.media_expires_at);if(!Number.isFinite(expiry)||expiry<=now+1000||(!clip&&!frames.length))return reply(res,502,{error:'Mídia temporariamente indisponível.'});
   until=Math.min(expiry-1000,now+3600000);
   result={...base,clip,frames,expiresAt:x.media_expires_at,page:crossfitPage(base.id),credit:credits,license:'https://creativecommons.org/licenses/by-sa/4.0/'};
  }
  bounded(cache,cacheKey,{data:result,until},200);return reply(res,200,result);
 }catch{return reply(res,503,{error:'Biblioteca indisponível. Você pode usar YouTube ou Shorts.'});}
}
