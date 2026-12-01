import {jsPDF} from 'jspdf';
export const reportNumber=(n,d=1)=>n==null?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:d});
export const reportDate=d=>d?String(d).slice(0,10).split('-').reverse().join('/'):'—';
const textValue=(n,unit='')=>n==null?'—':reportNumber(n)+(unit?' '+unit:'');
const difference=(a,b,unit='')=>a==null||b==null?'—':(a-b>0?'+':'')+reportNumber(a-b)+(unit?' '+unit:'');
export const overviewRows=r=>[
 ['Sessões concluídas',r.current.done,r.previous.done,''],
 ['Dias de treino',r.current.days,r.previous.days,''],
 ['Duração registrada',r.current.minutes,r.previous.minutes,'min'],
 ['Session-RPE',r.current.load,r.previous.load,'UA'],
 ['Adesão identificável',r.current.adherence,r.previous.adherence,'%']
].map(([label,a,b,unit])=>[label,textValue(a,unit),textValue(b,unit),difference(a,b,unit==='%'?'p.p.':unit)]);
export const modalityRows=r=>r.current.modes.map(m=>[m.label,String(m.count),textValue(m.planned,m.unit),textValue(m.actual,m.unit),textValue(m.minutes,'min'),textValue(m.load,'UA')]);
export const strengthRows=r=>r.strength.map(s=>[s.name,textValue(s.weight,'kg'),textValue(s.previous,'kg'),difference(s.weight,s.previous,'kg')]);
export const bodyRows=r=>[['Peso',r.bodyMetrics.weight,'kg'],['Gordura corporal estimada',r.bodyMetrics.fat,'%']].map(([label,m,unit])=>[label,textValue(m.value,unit),reportDate(m.date),textValue(m.previous,unit),reportDate(m.previousDate),difference(m.value,m.previous,unit==='%'?'p.p.':unit)]);
export const reportCaveats=r=>[
 'Adesão: '+r.current.doneDue+'/'+r.current.due+' sessões previstas identificáveis concluídas; '+r.current.unknownCompleted+' concluídas sem vínculo de prescrição identificável. Sessões futuras e pendências de hoje não entram no denominador.',
 'Session-RPE: '+r.current.loadCount+'/'+r.current.done+' sessões com duração e PSE válidas (período anterior: '+r.previous.loadCount+'/'+r.previous.done+'). Registros legados podem conter estimativas. Totais incompletos não representam toda a carga.',
 'Volumes: metas ausentes não são reconstruídas a partir da execução. Distâncias de natação em metros. Carga em UA não equivale a TSS.',
 'Força: maior carga registrada por exercício em cada período, sem ajuste por repetições, amplitude ou técnica. Diferenças não representam necessariamente ganho de força.',
 'Composição corporal: último valor no intervalo versus último registro anterior, quando disponível. Não é diagnóstico.',
 'Avaliações fisiológicas e recuperação ainda não integradas: armazenamento depende de validação de permissões.'
];
export async function downloadAthleteReport({report,name,notes,sections}){
 const doc=new jsPDF({unit:'mm',format:'a4',compress:true}),W=210,L=16,R=194,body=178;
 const ink=[30,34,38],muted=[85,92,100],lime=[212,255,0];
 let logo=null;
 try{const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src='/logo-jv.png';});if(image.naturalWidth&&image.naturalHeight)logo=image;}catch{/* fallback wordmark */}
 let y=0;
 const txt=(s,x,yy,opts={})=>doc.text(String(s??''),x,yy,opts);
 function head(){
  doc.setFillColor(25,27,29);doc.rect(0,0,W,30,'F');doc.setFillColor(...lime);doc.rect(0,30,W,1.2,'F');
  if(logo){const h=20,w=Math.min(57,h*logo.naturalWidth/logo.naturalHeight),hh=w*logo.naturalHeight/logo.naturalWidth;try{doc.addImage(logo,'PNG',L,5+(20-hh)/2,w,hh);}catch{logo=null;}}
  if(!logo){doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(15);txt('JOÃO VICTOR',L,12);doc.setTextColor(...lime);doc.setFontSize(9);txt('PERSONAL TRAINER',L,18);}
  doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(11);txt('RELATÓRIO DE ACOMPANHAMENTO',R,12,{align:'right'});doc.setFont('helvetica','normal');doc.setFontSize(9);txt(reportDate(report.range.start)+' a '+reportDate(report.range.end),R,19,{align:'right'});
  y=40;
 }
 const ensure=h=>{if(y+h>277){doc.addPage();head();}};
 function paragraph(s,size=9,color=muted){doc.setFont('helvetica','normal');doc.setFontSize(size);doc.setTextColor(...color);const lines=doc.splitTextToSize(String(s||''),body);for(const line of lines){ensure(5);txt(line,L,y);y+=4.8;}y+=2;}
 function title(s){ensure(16);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(...ink);txt(s,L,y);y+=3;doc.setDrawColor(207,211,215);doc.line(L,y,R,y);y+=7;}
 function table(headers,rows,widths){
  const rowHeight=(row,head=false)=>{doc.setFont('helvetica',head?'bold':'normal');doc.setFontSize(head?8:9);return Math.max(8,...row.map((v,i)=>doc.splitTextToSize(String(v),widths[i]-4).length*4+4));};
  function draw(row,isHeader=false){const h=rowHeight(row,isHeader);doc.setFillColor(...(isHeader?[234,237,239]:[250,250,250]));doc.rect(L,y,body,h,'F');doc.setFont('helvetica',isHeader?'bold':'normal');doc.setFontSize(isHeader?8:9);doc.setTextColor(...ink);let x=L;row.forEach((v,i)=>{const lines=doc.splitTextToSize(String(v),widths[i]-4);doc.text(lines,x+2,y+4.5,{lineHeightFactor:1.2});x+=widths[i];});y+=h;doc.setDrawColor(225,228,230);doc.line(L,y,R,y);}
  ensure(rowHeight(headers,true)+10);draw(headers,true);
  for(const row of rows){const h=rowHeight(row);if(y+h>277){doc.addPage();head();draw(headers,true);}draw(row);}
  y+=7;
 }
 head();title('Atleta');paragraph(name||'Atleta',12,ink);paragraph('Comparação: '+reportDate(report.range.previousStart)+' a '+reportDate(report.range.previousEnd)+' ('+report.range.days+' dias em cada intervalo).');
 title('Resumo do período');table(['Indicador','Atual','Anterior','Variação'],overviewRows(report),[64,38,38,38]);
 if(sections.modalities){title('Volume por modalidade');table(['Modalidade','Sessões','Previsto','Realizado','Duração','Carga'],modalityRows(report),[36,18,31,31,30,32]);for(const m of report.current.modes.filter(m=>m.count||m.scheduled)){paragraph(m.label+': metas '+m.plannedCount+'/'+m.scheduled+'; duração '+m.minutesCount+'/'+m.count+'; volume realizado '+m.actualCount+'/'+m.count+'; carga '+m.loadCount+'/'+m.count+'.');}const bike=report.current.modes.find(m=>m.key==='cycling');paragraph('TSS de potência (bike): '+textValue(bike.tss)+' | '+bike.tssCount+'/'+bike.count+' sessões com NP e FTP válidos.');}
 if(sections.strength){title('Cargas registradas');if(report.strength.length)table(['Exercício','Atual','Anterior','Diferença'],strengthRows(report),[76,34,34,34]);else paragraph('Sem cargas positivas registradas neste intervalo.');}
 if(sections.body){title('Composição corporal');table(['Indicador','Atual','Data','Anterior','Data','Diferença'],bodyRows(report),[46,25,29,25,29,24]);}
 if(sections.notes&&notes.trim()){title('Observações do treinador');paragraph(notes.slice(0,2000),10,ink);}
 title('Como interpretar');for(const caveat of reportCaveats(report))paragraph(caveat,8.5);
 const count=doc.getNumberOfPages();for(let i=1;i<=count;i++){doc.setPage(i);doc.setFont('helvetica','normal');doc.setTextColor(...muted);doc.setFontSize(8);doc.setDrawColor(220,223,226);doc.line(L,284,R,284);txt('JV Performance • Uso individual e confidencial',L,289);txt(i+' / '+count,R,289,{align:'right'});}
 doc.save('JV-relatorio-'+report.range.start+'-'+report.range.end+'.pdf');
}
