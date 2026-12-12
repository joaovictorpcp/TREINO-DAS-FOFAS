import assert from 'node:assert/strict';
import handler from '../api/exercise-library.js';
import {validCrossfitId,validMediaUrl,suggestedQuery,demoList} from '../src/services/crossfitCatalog.js';
let tests=0;function pass(name){tests++;console.log('PASS '+name)}
assert.equal(suggestedQuery('Agachamento taça'),'goblet squat');assert.equal(suggestedQuery('Supino reto halter'),'dumbbell bench press');pass('Portuguese search suggestions');
assert.notEqual(suggestedQuery('Supino reto barra'),suggestedQuery('Supino reto halter'));assert.equal(demoList([{exercises:[{name:'Elevação pélvica'},{name:'Elevacao pelvica'},{name:'Elevação pélvica unilateral'}]}]).length,2);pass('variants remain distinct');
assert.equal(validCrossfitId('../x'),false);assert.equal(validMediaUrl('https://evil.invalid/exercises/push-up/clip.mp4','push-up'),null);assert.equal(validMediaUrl('https://crossfitos.com/exercises/push-up/clip.mp4?k=fixture','push-up'),'https://crossfitos.com/exercises/push-up/clip.mp4?k=fixture');pass('media allowlist');
process.env.VITE_SUPABASE_URL='https://jv-test.supabase.co';process.env.VITE_SUPABASE_ANON_KEY='fixture-public-key';delete process.env.CROSSFITOS_API_KEY;
const t='22222222-2222-4222-8222-222222222222',a='11111111-1111-4111-8111-111111111111';let role='professor',linked=true,mode='ok',providerCalls=0,identityOk=true;
const token='Bearer '+('x'.repeat(40));const origin='https://crossfitos.com/api/v1/exercises';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
globalThis.fetch=async(input,options)=>{
 const u=new URL(input);assert.equal(options.redirect,'error');
 if(u.hostname==='jv-test.supabase.co'){
  assert.equal(options.headers.Authorization,token);
  if(u.pathname==='/auth/v1/user')return identityOk?json({id:role==='professor'?t:a}):json({},401);
  if(u.pathname==='/rest/v1/profiles')return json([{role}]);
  if(u.pathname==='/rest/v1/jv_exercise_demos')return json(linked?[{crossfit_id:'goblet-squat'}]:[]);
  throw Error('unexpected database route');
 }
 assert.equal(u.hostname,'crossfitos.com');assert.equal(options.headers.Authorization,'Bearer test-private-key');providerCalls++;
 assert.equal(u.searchParams.has('coachId'),false);assert.equal(u.searchParams.has('exerciseKey'),false);
 if(mode==='quota')return json({},429);
 if(u.pathname==='/api/v1/exercises')return json({data:[{id:'goblet-squat',name:'Goblet Squat',thumbnail:{url:'secret-unneeded'},extra:'not returned'},{id:'../bad',name:'Bad'}]});
 const id=u.pathname.split('/').at(-1);return json({data:{id,name:'Goblet Squat',clip:{url:mode==='badmedia'?'https://evil.invalid/x.mp4':'https://crossfitos.com/exercises/'+id+'/clip.mp4?k=signed-fixture'},frames:[],media_expires_at:new Date(Date.now()+(mode==='expired'?-1000:86400000)).toISOString(),attribution:{html:'<script>bad</script>'}}});
};
async function req(body,auth=token,method='POST'){
 let result={headers:{}};const res={setHeader(k,v){result.headers[k]=v},status(s){result.status=s;return this},json(x){result.body=x;return result}};await handler({method,headers:auth?{authorization:auth}:{},body},res);assert.equal(result.headers['Cache-Control'],'private, no-store');return result;
}
assert.equal((await req({action:'search',query:'squat'},null)).status,401);assert.equal((await req({},null,'GET')).status,405);pass('anonymous denied and methods limited');
assert.equal((await req({action:'status'})).body.configured,false);assert.equal((await req({action:'search',query:'squat'})).status,503);assert.equal(providerCalls,0);pass('no key graceful fallback');
process.env.CROSSFITOS_API_KEY='test-private-key';
identityOk=false;assert.equal((await req({action:'search',query:'squat'})).status,401);identityOk=true;pass('invalid session rejected');
let r=await req({action:'search',query:'squat'});assert.equal(r.status,200);assert.deepEqual(r.body.items,[{id:'goblet-squat',name:'Goblet Squat'}]);assert.equal(providerCalls,1);assert.equal(JSON.stringify(r.body).includes('test-private-key'),false);pass('search sanitization and secret isolation');
r=await req({action:'search',query:'squat'});assert.equal(providerCalls,1);pass('search cache');
assert.equal((await req({action:'preview',id:'../bad'})).status,400);pass('malicious id denied');
r=await req({action:'preview',id:'goblet-squat'});assert.equal(r.status,200);assert.equal(r.body.clip.includes('signed-fixture'),true);assert.equal(JSON.stringify(r.body).includes('<script>'),false);pass('valid signed media and text attribution');
role='aluno';assert.equal((await req({action:'search',query:'squat'})).status,403);assert.equal((await req({action:'preview',id:'goblet-squat'})).status,403);pass('student cannot search or preview arbitrary IDs');
r=await req({action:'linked',coachId:t,exerciseKey:'agachamento taca'});assert.equal(r.status,200);assert.equal(r.body.id,'goblet-squat');linked=false;assert.equal((await req({action:'linked',coachId:t,exerciseKey:'agachamento taca'})).status,404);pass('linked read requires RLS even on cache hit');
role='professor';mode='badmedia';assert.equal((await req({action:'preview',id:'bad-media'})).status,502);mode='expired';assert.equal((await req({action:'preview',id:'expired-media'})).status,502);pass('untrusted and expired media rejected');
mode='quota';assert.equal((await req({action:'search',query:'deadlift'})).status,429);pass('provider quota handled');
console.log('CrossFitOS integration: '+tests+' checks passed (provider and auth mocked).');
