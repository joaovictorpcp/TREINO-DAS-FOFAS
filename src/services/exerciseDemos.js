// Exact normalized name matching: no guessing or conflating exercise variants.
export function exerciseDemoKey(name){const k=String(name??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');return k.length<=180?k:'';}
export const validVideoId = id => typeof id==='string' && /^[A-Za-z0-9_-]{11}$/.test(id);
export function youtubeId(value){
 const text=String(value??'').trim();if(validVideoId(text))return text;
 try{
  const u=new URL(text);if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const host=u.hostname.toLowerCase();let id=null;
  if(host==='youtu.be')id=u.pathname.match(/^\/([A-Za-z0-9_-]{11})\/?$/)?.[1];
  else if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(host)){
   if(u.pathname==='/watch'&&host!=='www.youtube-nocookie.com')id=u.searchParams.get('v');
   else id=u.pathname.match(/^\/(?:shorts|embed)\/([A-Za-z0-9_-]{11})\/?$/)?.[1];
  }
  return validVideoId(id)?id:null;
 }catch{return null;}
}
export const embedUrl=id=>validVideoId(id)?'https://www.youtube-nocookie.com/embed/'+id+'?playsinline=1&rel=0':null;
export const watchUrl=id=>validVideoId(id)?'https://www.youtube.com/watch?v='+id:null;
