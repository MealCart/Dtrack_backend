const {PDFDocument,rgb}=require('pdf-lib');
const fontkit=require('@pdf-lib/fontkit');
const fs=require('fs'),path=require('path');
const asset=name=>fs.readFileSync(path.join(__dirname,'../../assets',name));
const regularBytes=asset('fonts/DejaVuSans.ttf'),boldBytes=asset('fonts/DejaVuSans-Bold.ttf'),logoBytes=asset('mealcart-logo.png');
const WIDTH=595.28,HEIGHT=841.89,MARGIN=40,GAP=16,INNER=WIDTH-MARGIN*2,BOTTOM=780;
const hex=value=>rgb(parseInt(value.slice(0,2),16)/255,parseInt(value.slice(2,4),16)/255,parseInt(value.slice(4,6),16)/255);
const C={ink:hex('163343'),muted:hex('657985'),blue:hex('006C95'),teal:hex('168A9A'),line:hex('DDE6EA'),pale:hex('F4F8FA'),white:rgb(1,1,1),green:hex('207653'),greenBg:hex('E9F5EE'),amber:hex('855E1C'),amberBg:hex('FCF5E7')};
const zone='Australia/Melbourne';
function date(value,time=false){if(!value)return 'Not recorded';const parsed=new Date(value);if(Number.isNaN(parsed.getTime()))return String(value);return new Intl.DateTimeFormat('en-AU',{timeZone:zone,day:'numeric',month:'short',year:'numeric',...(time?{hour:'2-digit',minute:'2-digit',hour12:true}:{})}).format(parsed);}
function scheduled(value){if(!value)return 'Not recorded';const key=value instanceof Date?value.toISOString().slice(0,10):String(value).slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(key)?date(key+'T12:00:00+11:00'):String(value);}
/** Layout only: evidence is resolved and authorised by databasePodService before calling this. */
async function renderPod(job,media){
 const failure=job.failure_report===true,collection=job.pod_type==='collection',noun=collection?'collection':'delivery',proof=job.completion_metadata||{};
 const reportTitle=failure?`Failed ${noun} report`:`Proof of ${noun}`;
 const doc=await PDFDocument.create();doc.registerFontkit(fontkit);
 const regular=await doc.embedFont(regularBytes,{subset:true}),bold=await doc.embedFont(boldBytes,{subset:true}),logo=await doc.embedPng(logoBytes);
 const supported=new Set(regular.getCharacterSet());
 const clean=value=>Array.from(String(value??'Not recorded').normalize('NFC').replace(/[\r\t]/g,' ').replace(/[\u2010-\u2015]/g,'-')).map(ch=>ch==='\n'||supported.has(ch.codePointAt(0))?ch:'?').join('');
 function wrap(value,size,width,font=regular){
  const lines=[];for(const paragraph of clean(value).split('\n')){let line='';for(const original of paragraph.split(/\s+/).filter(Boolean)){let word=original;
   while(font.widthOfTextAtSize(word,size)>width){if(line){lines.push(line);line='';}let count=1;const chars=Array.from(word);while(count<chars.length&&font.widthOfTextAtSize(chars.slice(0,count+1).join(''),size)<=width)count++;lines.push(chars.slice(0,count).join(''));word=chars.slice(count).join('');}
   const next=line?line+' '+word:word;if(line&&font.widthOfTextAtSize(next,size)>width){lines.push(line);line=word;}else line=next;
  }if(line)lines.push(line);else if(!paragraph.trim())lines.push('');}return lines.length?lines:['Not recorded'];
 }
 let page,y;
 const text=(value,x,top,size=10,font=regular,color=C.ink)=>page.drawText(clean(value),{x,y:HEIGHT-top-size,size,font,color});
 const rect=(x,top,w,h,fill=C.white,border)=>page.drawRectangle({x,y:HEIGHT-top-h,width:w,height:h,color:fill,...(border?{borderColor:border,borderWidth:.65}:{})});
 const rule=(top,x=MARGIN,w=INNER,color=C.line)=>page.drawLine({start:{x,y:HEIGHT-top},end:{x:x+w,y:HEIGHT-top},thickness:.7,color});
 function right(value,x,top,size=9,font=regular,color=C.muted){const cleanValue=clean(value);text(cleanValue,x-font.widthOfTextAtSize(cleanValue,size),top,size,font,color);}
 function imageIn(image,x,top,w,h){const scale=Math.min(w/image.width,h/image.height),iw=image.width*scale,ih=image.height*scale;page.drawImage(image,{x:x+(w-iw)/2,y:HEIGHT-top-h+(h-ih)/2,width:iw,height:ih});}
 function header(title,first=false){
  page=doc.addPage([WIDTH,HEIGHT]);rect(0,0,WIDTH,5,C.blue);imageIn(logo,MARGIN,22,104,53);
  right('MEAL CART REFRIGERATED COURIERS PTY LTD',WIDTH-MARGIN,30,6.9,bold);
  right('mealcart.com.au',WIDTH-MARGIN,46,8.5,regular,C.blue);rule(91);
  text(title,MARGIN,109,first?25:21,bold);y=148;
 }
 const next=()=>{header(`${reportTitle} - continued`);for(const line of wrap(job.do_number||'Reference not recorded',9,INNER)) {text(line,MARGIN,y,9,regular,C.muted);y+=13;}y+=16;};
 const ensure=height=>{if(y+height>BOTTOM)next();};
 const linesFor=(value,size,width,font=regular,color=C.ink,after=5)=>wrap(value,size,width,font).map((value,i,rows)=>({value,size,font,color,height:size+4+(i===rows.length-1?after:0)}));
 const lineHeight=rows=>rows.reduce((n,row)=>n+row.height,0);
 function drawLines(rows,x,top){for(const row of rows){if(row.label)text(row.label,x,top+1,6.2,bold,C.muted);text(row.value,x+(row.valueOffset||0),top,row.size,row.font,row.color);top+=row.height;}}
 const cardWidth=(INNER-GAP)/2,cardText=cardWidth-30;
 function pairedCards(leftTitle,left,rightTitle,rightRows){
  let continued=false;
  while(left.length||rightRows.length){
   ensure(140);const cap=BOTTOM-y-44;
   const take=rows=>{let h=0,count=0;while(count<rows.length&&h+rows[count].height<=cap){h+=rows[count++].height;}return rows.splice(0,count);};
   const l=take(left),r=take(rightRows);const height=44+Math.max(lineHeight(l),lineHeight(r));
   for(const [x,title,rows] of [[MARGIN,leftTitle,l],[MARGIN+cardWidth+GAP,rightTitle,r]]){
    rect(x,y,cardWidth,height,C.white,C.line);text(title.toUpperCase()+(continued?' / CONTINUED':''),x+15,y+13,7,bold,C.blue);drawLines(rows,x+15,y+34);
   }
   y+=height+16;continued=true;if(left.length||rightRows.length)next();
  }
 }
 function section(title,value,warning=false){
  const lines=wrap(value,9,INNER-30);let continued=false;
  while(lines.length){ensure(Math.min(88,39+lines.length*13));const take=Math.max(1,Math.floor((BOTTOM-y-45)/13));const chunk=lines.splice(0,take);const h=39+chunk.length*13;
   rect(MARGIN,y,INNER,h,warning?C.amberBg:C.pale);text(title.toUpperCase()+(continued?' / CONTINUED':''),MARGIN+15,y+11,7,bold,warning?C.amber:C.blue);
   chunk.forEach((line,i)=>text(line,MARGIN+15,y+28+i*13,9));y+=h+16;continued=true;
  }
 }
 // Decode before drawing. A damaged evidence image must not yield a partial POD.
 const decoded=[];for(const item of media){let image;try{image=await doc.embedJpg(item.bytes);}catch{try{image=await doc.embedPng(item.bytes);}catch{const error=Error('Completion evidence must be JPEG or PNG');error.status=422;throw error;}}decoded.push({...item,image});}
 const sign=decoded.find(item=>item.kind==='signature'),temperature=decoded.find(item=>item.kind==='temperature'),photos=decoded.filter(item=>item.kind==='photo');
 const isCustomer=proof.signatureRole==='customer',signLabel=isCustomer?'Customer signature':'Driver signature (legacy record)';
 const temperatureValue=Number.isFinite(proof.temperatureCelsius)?`${proof.temperatureCelsius} °C`:'Not recorded';
 doc.setTitle(`Mealcart ${reportTitle} - ${job.do_number||'Not recorded'}`);doc.setAuthor('Mealcart');doc.setSubject(failure?`Recorded unsuccessful ${noun} attempt and driver reason`:`Recorded ${noun} details, handover and photographic evidence`);
 header(reportTitle,true);
 rect(WIDTH-MARGIN-112,112,112,26,failure?C.amberBg:C.greenBg);text(failure?'FAILED ATTEMPT':'COMPLETED',WIDTH-MARGIN-105,119,8,bold,failure?C.amber:C.green);
 text('JOB REFERENCE',MARGIN,y,7,bold,C.muted);y+=14;
 for(const line of wrap(job.do_number||'Not recorded',15,INNER,bold)){text(line,MARGIN,y,15,bold);y+=20;}y+=15;
 const completedAt=job.completion_performed_at||job.completion_recorded_at;
 const cells=[['SCHEDULED DATE',scheduled(job.scheduled_date)],[failure?'ATTEMPT RECORDED': 'COMPLETED AT',date(completedAt,true)],['SERVICE',collection?(job.collection_type||'Collection'):(job.delivery_type||'Delivery')]];
 const cellWidth=INNER/3;const cellLines=cells.map(([,value])=>wrap(value,9.3,cellWidth-24));const stripHeight=31+Math.max(...cellLines.map(lines=>lines.length))*13;
 ensure(stripHeight);rect(MARGIN,y,INNER,stripHeight,C.pale);
 cells.forEach(([label],i)=>{text(label,MARGIN+12+i*cellWidth,y+10,6.6,bold,C.muted);cellLines[i].forEach((value,n)=>text(value,MARGIN+12+i*cellWidth,y+24+n*13,9.3,bold));});y+=stripHeight+16;
 if(failure){section('Driver failure reason',job.failure_reason||'Not recorded',true);section('Report status',job.failure_receipt_found?'This report records an unsuccessful attempt. It is not proof of successful delivery or collection.':'No driver failure record was found for this historical booking. The reason, driver and attempt time were not recorded.',true);}
 const left=[...linesFor(job.recipient_name||job.customer_name||'Not recorded',12,cardText,bold,C.ink,7)];
 const company=job.recipient_company||job.customer_company;if(company)left.push(...linesFor(company,9,cardText,regular,C.muted,7));
 const address=[collection?job.collection_address:job.delivery_address,job.city,job.state,job.postcode,job.country].filter(Boolean).join(', ');
 left.push(...linesFor(address||'Address not recorded',9.3,cardText,regular,C.ink,9));
 if(job.recipient_phone||job.phone)left.push(...linesFor(`Phone: ${job.recipient_phone||job.phone}`,8.3,cardText,regular,C.muted,4));
 if(job.recipient_email)left.push(...linesFor(job.recipient_email,8.3,cardText,regular,C.muted,4));
 const rightRows=[];
 function detail(label,value){const lines=wrap(value,9.3,cardText-78);lines.forEach((line,index)=>rightRows.push({label:index===0?label.toUpperCase():undefined,value:line,valueOffset:78,size:9.3,font:regular,color:C.ink,height:index===lines.length-1?20:14}));}
 detail('Driver',job.completion_driver_name||'Not recorded');detail('Driver ID',job.completion_driver_id||'Not recorded');
 if(job.completion_route_id)detail('Route / stop',`${job.completion_route_id} / ${job.completion_stop_seq??'Not recorded'}`);
 if(job.boxes!=null)detail('Parcels / boxes',job.boxes);if(job.weight!=null)detail('Weight (kg)',job.weight);
 pairedCards(collection?(failure?'Collection address':'Collected from'):'Delivery to',left,'Shipment & route',rightRows);
 const location=proof.deliveryLocation;
 if(location){
  const coords=p=>p&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)?`${p.latitude.toFixed(6)}, ${p.longitude.toFixed(6)}`:'Not recorded';
  const rows=[location.status==='outside_radius'?'WARNING: COMPLETED OUTSIDE THE DELIVERY RADIUS':location.detail||'Delivery location could not be verified.',`Delivered latitude / longitude: ${coords(location.actual)}`,`Address latitude / longitude: ${coords(location.expected)}`,`Distance from address: ${location.distanceMetres===null?'Not verified':location.distanceMetres+' metres'} | Allowed radius: ${location.radiusMetres} metres`];
  if(location.actual){rows.push(`GPS accuracy: ${location.actual.accuracyMeters===null?'Unknown':location.actual.accuracyMeters+' metres'}`);rows.push(`GPS captured: ${date(location.actual.capturedAt,true)} (${zone})`);}
  if(location.warningAcknowledged)rows.push('The driver acknowledged the location warning and chose to complete.');
  section('Delivery location',rows.join('\n'),location.status!=='within_radius');
 }
 if(proof.deliveryNote)section('Driver delivery note',proof.deliveryNote);

 if(!failure){
 const handoverWidth=temperature||proof.temperatureRequired?INNER-178:INNER;
 const nameLines=isCustomer?wrap(proof.recipientName||'Name not recorded',10,handoverWidth-30,bold):[];
 const signatureHeight=132+Math.max(0,nameLines.length-1)*14;
 ensure(signatureHeight+16);
 rect(MARGIN,y,handoverWidth,signatureHeight,C.white,C.line);text(signLabel.toUpperCase(),MARGIN+15,y+12,7,bold,C.blue);
 if(nameLines.length)nameLines.forEach((line,i)=>text(line,MARGIN+15,y+29+i*14,10,bold));
 const signTop=y+35+nameLines.length*14;
 if(sign)imageIn(sign.image,MARGIN+15,signTop,handoverWidth-30,61);
 else text('No signature was recorded.',MARGIN+15,signTop+16,9,regular,C.muted);
 rule(y+signatureHeight-22,MARGIN+15,handoverWidth-30);text(isCustomer?'Customer name and signature recorded at handover':'Historical completion evidence',MARGIN+15,y+signatureHeight-16,6.6,regular,C.muted);
 if(temperature||proof.temperatureRequired){const x=MARGIN+handoverWidth+GAP,w=INNER-handoverWidth-GAP;
  rect(x,y,w,signatureHeight,C.pale,C.line);text('FOOD TEMPERATURE',x+14,y+13,7,bold,C.blue);text(temperatureValue,x+14,y+34,22,bold);
  const explanation=temperature?'Thermometer photo included on the evidence pages.':'No thermometer photo was recorded.';
  wrap(explanation,8,w-28).forEach((line,i)=>text(line,x+14,y+75+i*12,8,regular,C.muted));
 }
 y+=signatureHeight+16;
 if(!collection&&proof.scanMode){const bypass=proof.scanMode==='without_scanning',label=bypass?'Parcel verification: completed without parcel scanning.':'Parcel verification: saved shipping labels scanned.';const lines=wrap(label,8.1,INNER-24);const h=18+lines.length*12;ensure(h+12);rect(MARGIN,y,INNER,h,bypass?C.amberBg:C.pale);lines.forEach((line,i)=>text(line,MARGIN+12,y+9+i*12,8.1,regular,bypass?C.amber:C.muted));y+=h+12;}
 }
 if(job.contents)section('Shipment contents',job.contents);
 if(job.special_instructions)section(collection?'Collection instructions':'Delivery instructions',job.special_instructions);
 if(!failure&&!decoded.length)section('Historical record','No completion photos or signature were recorded.');
 const gallery=[...photos,...(temperature?[temperature]:[])];
 for(let offset=0;offset<gallery.length;offset+=4){
  header('Photographic evidence');
  const referenceLines=wrap(job.do_number||'Reference not recorded',10,INNER,bold);referenceLines.forEach(line=>{text(line,MARGIN,y,10,bold);y+=14;});
  const captions=wrap(`${photos.length} ${noun} photo${photos.length===1?'':'s'}${temperature?' | Temperature evidence included':''}. Images are shown without cropping.`,8.3,INNER);captions.forEach(line=>{text(line,MARGIN,y+6,8.3,regular,C.muted);y+=12;});y+=22;
  const batch=gallery.slice(offset,offset+4),columns=batch.length===1?1:2,w=columns===1?INNER:cardWidth;
  const maxHeight=BOTTOM-y;const h=batch.length===1?Math.min(500,maxHeight):batch.length===2?Math.min(415,maxHeight):Math.min(251,(maxHeight-GAP)/2);
  batch.forEach((item,i)=>{const x=MARGIN+(i%columns)*(w+GAP),top=y+Math.floor(i/columns)*(h+GAP);
   rect(x,top,w,h,C.white,C.line);rect(x+1,top+1,w-2,h-47,C.pale);imageIn(item.image,x+8,top+8,w-16,h-62);
   const caption=item.kind==='temperature'?`Food temperature | ${temperatureValue}`:`${collection?'Collection':'Delivery'} photo ${item.index+1} of ${photos.length}`;
   text(caption,x+12,top+h-34,8,bold,item.kind==='temperature'?C.blue:C.ink);text(item.kind==='temperature'?'Thermometer reading captured at handover':'Recorded completion photograph',x+12,top+h-19,6.8,regular,C.muted);
  });
 }
 const audit=[job.completion_receipt_id?`Receipt: ${job.completion_receipt_id}`:'',job.completion_recorded_at?`Server confirmed: ${date(job.completion_recorded_at,true)}`:''].filter(Boolean).join(' | ');
 const pages=doc.getPages();pages.forEach((p,index)=>{page=p;rule(789);text('MEALCART  /  '+(failure?'FAILED '+noun.toUpperCase()+' REPORT':'PROOF OF '+noun.toUpperCase()),MARGIN,799,6.8,bold,C.blue);text('All times: Australia/Melbourne',MARGIN,811,6.2,regular,C.muted);if(audit)text(audit,MARGIN,823,6.2,regular,C.muted);right(`${index+1} / ${pages.length}`,WIDTH-MARGIN,800,8,bold,C.muted);});
 return Buffer.from(await doc.save());
}
module.exports={renderPod};
