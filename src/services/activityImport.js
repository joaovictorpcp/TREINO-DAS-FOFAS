// Local-only activity summary import. No GPS tracks or original files are persisted.
const numeric=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const nonnegative=v=>v!==null&&Number.isFinite(v)&&v>=0?v:null;
const positive=v=>v!==null&&Number.isFinite(v)&&v>0?v:null;
const child=(el,name)=>Array.from(el?.children||[]).find(x=>x.localName===name);
const nodes=(el,name)=>Array.from(el?.getElementsByTagName('*')||[]).filter(x=>x.localName===name);
const value=(el,name)=>numeric(child(el,name)?.textContent);
const deep=(el,name)=>numeric(nodes(el,name)[0]?.textContent);
const sportName=s=>({running:'running',biking:'cycling',cycling:'cycling',swimming:'swimming',swim:'swimming',run:'running',bike:'cycling'}[String(s||'').toLowerCase()]||null);
const sumComplete=values=>values.length&&values.every(v=>v!==null)?values.reduce((s,v)=>s+v,0):null;
const weighted=(rows,field)=>{if(!rows.length||rows.some(r=>r[field]===null||!positive(r.seconds)))return null;return rows.reduce((s,r)=>s+r[field]*r.seconds,0)/rows.reduce((s,r)=>s+r.seconds,0);};
function xmlDoc(text){
 if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('XML com declarações externas não é aceito.');
 const doc=new DOMParser().parseFromString(text,'application/xml');
 if(doc.getElementsByTagName('parsererror').length)throw Error('XML inválido.');
 return doc;
}
function iso(v){const d=new Date(v);return v&&Number.isFinite(d.getTime())?d.toISOString():null;}
export function parseTcx(text){
 const doc=xmlDoc(text),activities=nodes(doc,'Activity');
 if(activities.length!==1)throw Error('Use um TCX com uma única atividade.');
 const a=activities[0],laps=nodes(a,'Lap');
 if(!laps.length)throw Error('TCX sem voltas de atividade.');
 const rows=laps.map(l=>({seconds:positive(value(l,'TotalTimeSeconds')),meters:nonnegative(value(l,'DistanceMeters')),hr:positive(value(child(l,'AverageHeartRateBpm'),'Value')),power:nonnegative(deep(child(l,'Extensions'),'AvgWatts')),cadence:nonnegative(value(l,'Cadence'))}));
 return {format:'TCX',sport:sportName(a.getAttribute('Sport')),start:iso(child(a,'Id')?.textContent||laps[0].getAttribute('StartTime')),seconds:sumComplete(rows.map(r=>r.seconds)),meters:sumComplete(rows.map(r=>r.meters)),hr:weighted(rows,'hr'),power:weighted(rows,'power'),cadence:weighted(rows,'cadence'),np:null,ascent:null,timeKind:'timer',warnings:['Valores de voltas completos; NP não é calculada a partir de médias.']};
}
const rad=x=>x*Math.PI/180;
function hav(a,b){const h=Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lon-a.lon)/2)**2;return 6371000*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));}
export function parseGpx(text){
 const doc=xmlDoc(text),tracks=nodes(doc,'trk');
 if(tracks.length!==1)throw Error('Use um GPX com uma única trilha de atividade, não uma rota.');
 const segs=nodes(tracks[0],'trkseg');let meters=0,points=0,first=null,last=null;
 for(const seg of segs){let prev=null;for(const p of nodes(seg,'trkpt')){
  const lat=numeric(p.getAttribute('lat')),lon=numeric(p.getAttribute('lon'));
  if(lat===null||lon===null||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Coordenadas GPX inválidas.');
  const t=iso(child(p,'time')?.textContent);if(t){if(!first||t<first)first=t;if(!last||t>last)last=t;}
  const pt={lat,lon};if(prev)meters+=hav(prev,pt);prev=pt;points++;
 }}
 if(points<2)throw Error('GPX sem pontos suficientes.');
 return {format:'GPX',sport:sportName(child(tracks[0],'type')?.textContent),start:first,seconds:first&&last&&last>first?(Date.parse(last)-Date.parse(first))/1000:null,meters,hr:null,power:null,cadence:null,np:null,ascent:null,timeKind:'elapsed',warnings:['Distância estimada pelas coordenadas; duração é tempo decorrido, inclui pausas. Confirme manualmente o tempo de treino. FC, potência e elevação não são estimadas.']};
}
export function fitCrc(bytes,end=bytes.length){
 let crc=0;for(let i=0;i<end;i++){crc^=bytes[i];for(let j=0;j<8;j++)crc=(crc&1)?(crc>>>1)^0xa001:crc>>>1;}return crc&0xffff;
}
// Restricted FIT summary reader: standard session fields, no proprietary/developer metrics.
export function parseFit(buffer){
 const bytes=new Uint8Array(buffer),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(bytes.length<14)throw Error('FIT incompleto.');
 const header=bytes[0];if(![12,14].includes(header)||String.fromCharCode(...bytes.slice(8,12))!=='.FIT')throw Error('Cabeçalho FIT não suportado.');
 const end=header+v.getUint32(4,true);if(end+2!==bytes.length)throw Error('FIT concatenado, incompleto ou com tamanho inválido.');
 if(header===14&&v.getUint16(12,true)!==0&&fitCrc(bytes,12)!==v.getUint16(12,true))throw Error('CRC do cabeçalho FIT inválido.');
 if(fitCrc(bytes,end)!==v.getUint16(end,true))throw Error('CRC do arquivo FIT inválido.');
 let p=header;const defs=new Map(),sessions=[];let timestamp=null;
 const take=n=>{if(p+n>end)throw Error('Mensagem FIT truncada.');const start=p;p+=n;return start;};
 const u8=()=>bytes[take(1)];
 const decode=(f,off,little)=>{const kind=f.type&31;
 if(f.size===1&&[0,2,10,13].includes(kind)){const n=bytes[off];return n===(kind===10?0:255)?null:n;}
 if(f.size===2&&[4,11].includes(kind)){const n=v.getUint16(off,little);return n===(kind===11?0:65535)?null:n;}
 if(f.size===4&&[6,12].includes(kind)){const n=v.getUint32(off,little);return n===(kind===12?0:4294967295)?null:n;}
 return null;};
 while(p<end){
  const h=u8(),compressed=!!(h&128),local=compressed?(h>>5)&3:h&15;
  if(!compressed&&(h&64)){
   u8();const arch=u8();if(arch!==0&&arch!==1)throw Error('Arquitetura FIT inválida.');
   const little=arch===0,global=v.getUint16(take(2),little),count=u8(),fields=[];
   for(let i=0;i<count;i++)fields.push({id:u8(),size:u8(),type:u8()});
   const dev=[];if(h&32){const n=u8();for(let i=0;i<n;i++){u8();dev.push(u8());u8();}}
   defs.set(local,{little,global,fields,dev});continue;
  }
  const d=defs.get(local);if(!d)throw Error('Definição FIT ausente.');
  const vals={};
  if(compressed){
   if(timestamp===null)throw Error('FIT sem referência de timestamp.');
   const offset=h&31,prev=timestamp%32;timestamp=timestamp-prev+offset+(offset<prev?32:0);
   if(d.fields.some(f=>f.id===253))throw Error('Variante de timestamp comprimido FIT não suportada. Exporte TCX.');
  }
  for(const f of d.fields){const off=take(f.size);if(d.global===18||f.id===253)vals[f.id]=decode(f,off,d.little);}
  for(const size of d.dev)take(size);
  if(vals[253]!=null)timestamp=vals[253];
  if(d.global===18)sessions.push(vals);
 }
 if(sessions.length!==1)throw Error('FIT sem sessão única compatível. Atividades multiesportivas devem ser separadas.');
 const s=sessions[0],get=(n,scale=1)=>s[n]==null?null:s[n]/scale;
 return {format:'FIT',sport:({1:'running',2:'cycling',5:'swimming'})[s[5]]||null,start:s[2]!=null?new Date(Date.UTC(1989,11,31)+s[2]*1000).toISOString():null,seconds:positive(get(8,1000)),meters:nonnegative(get(9,100)),hr:positive(get(16)),power:nonnegative(get(20)),cadence:nonnegative(get(18)),np:positive(get(34)),ascent:nonnegative(get(22)),timeKind:'timer',warnings:['Leitura limitada aos resumos FIT padrão; campos proprietários, séries temporais e múltiplas sessões não são importados.']};
}
export async function parseActivityFile(file){
 if(!file||file.size>25*1024*1024||file.size<1)throw Error('Selecione um arquivo de até 25 MB.');
 const ext=file.name.split('.').pop().toLowerCase();
 if(ext==='fit')return parseFit(await file.arrayBuffer());
 if(ext==='tcx')return parseTcx(await file.text());
 if(ext==='gpx')return parseGpx(await file.text());
 throw Error('Formato inválido. Use FIT, TCX ou GPX.');
}
export function activityFields(summary,sport){
 if(summary.sport&&summary.sport!==sport)throw Error('A modalidade do arquivo não corresponde ao treino.');
 return {duration:summary.timeKind==='timer'&&positive(summary.seconds)?Math.max(1,Math.round(summary.seconds/60)):null,distance:positive(summary.meters)?Number((sport==='swimming'?summary.meters:summary.meters/1000).toFixed(sport==='swimming'?0:3)):null,hr:positive(summary.hr)?Math.round(summary.hr):null,power:sport==='cycling'&&summary.power!==null?Math.round(summary.power):null,np:sport==='cycling'&&positive(summary.np)?Math.round(summary.np):null,ascent:summary.ascent!==null?Math.round(summary.ascent):null};
}
