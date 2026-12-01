const {renderPod}=require('./podLayout');
const { createHmac } = require('crypto');
const { array, httpError } = require('./databaseBookingService');
function mediaUrl(value) {
 const source=typeof value==='string'?value:value?.url||value?.photo_url||value?.file_url||value?.uri;
 if(!source)return null;
 const base=process.env.DRIVER_MEDIA_BASE_URL||'https://mealcart-router-backend.onrender.com';
 let url,allowed;try{url=new URL(source,base);allowed=new Set([new URL(base).origin,...(process.env.POD_MEDIA_ORIGINS||'').split(',').filter(Boolean).map(v=>new URL(v.trim()).origin)]);}catch{throw httpError(422,'Completion media has an invalid URL');}
 if(url.protocol!=='https:'||url.username||url.password||!allowed.has(url.origin)||/(^|\.)detrack\.com$/i.test(url.hostname))throw httpError(422,'Completion media has an unapproved URL');
 return url.href;
}
async function fetchMedia(value) {
 let url=mediaUrl(value);if(!url)return null;
 const parsed=new URL(url),headers={};
 const driverOrigin=new URL(process.env.DRIVER_MEDIA_BASE_URL||'https://mealcart-router-backend.onrender.com').origin;
 const proof=/^\/api\/(?:driver-mobile\/)?proof-files\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i.exec(parsed.pathname);
 if(parsed.origin===driverOrigin&&proof){
  const secret=process.env.POD_MEDIA_SECRET||'';
  if(secret.length<32)throw httpError(503,'Set the same POD_MEDIA_SECRET (at least 32 characters) on the customer portal and driver backends.');
  const expires=String(Math.floor(Date.now()/1000)+90),id=proof[1];
  headers['x-mealcart-pod-signature']=createHmac('sha256',secret).update(`mealcart-pod-v1\n${id}\n${expires}`).digest('hex');
  url=`${driverOrigin}/api/internal/pod-media/${id}?expires=${expires}`;
 }
 let response;try{response=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});}catch{throw httpError(502,'Driver completion media could not be downloaded. Please retry later.');}
 if(!response.ok){
  await response.body?.cancel();
  if([401,403,503].includes(response.status))throw httpError(502,'Driver media authorization failed. Check POD_MEDIA_SECRET matches on both backends and deploy the updated driver backend.');
  if(response.status===404)throw httpError(502,'A saved driver photo or signature is unavailable. Check the driver backend deployment and persistent proof disk.');
  throw httpError(502,'Driver completion media could not be downloaded');
 }
 const max=15*1024*1024;if(Number(response.headers.get('content-length'))>max){await response.body?.cancel();throw httpError(422,'Completion media exceeds size limit');}
 const chunks=[];let length=0;for await(const chunk of response.body){length+=chunk.length;if(length>max){await response.body?.cancel().catch(()=>{});throw httpError(422,'Completion media exceeds size limit');}chunks.push(Buffer.from(chunk));}
 return Buffer.concat(chunks);
}
function metadata(value){if(typeof value==='string'){try{value=JSON.parse(value);}catch{return {};}}return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}
async function completionRecord(row,type,db){
 if(!['completed','delivered'].includes(String(row.status).toLowerCase()))throw httpError(409,'POD is available only after delivery completion or collection completion');
 const collection=type==='collection',table=collection?'mealcart_collection_completions':'mealcart_delivery_completions',column=collection?'collection_id':'job_id';
 let receipt;
 try{receipt=(await db.query(`SELECT c.*,d.name AS driver_name,(SELECT s->>'offlineRecordedAt' FROM jsonb_array_elements(COALESCE(p.stop_arrivals,'[]'::jsonb)) s WHERE (s->>'seq')::int=c.stop_seq LIMIT 1) AS driver_recorded_at FROM ${table} c LEFT JOIN drivers d ON d.public_id=c.driver_id LEFT JOIN route_plans p ON p.public_id=c.plan_id AND p.created_at::timestamptz=c.plan_created_at WHERE c.${column}=$1 AND c.do_number=$2 ORDER BY c.completed_at DESC LIMIT 1`,[row.id,row.do_number])).rows[0];}
 catch(error){if(error.code!=='42P01')throw error;throw httpError(503,'Driver completion tables are unavailable. Check both backends use the same database and run the completion migrations.');}
 return {...row,pod_type:type,completion_metadata:metadata(receipt?.proof_metadata),completion_photos:receipt?array(receipt.photos):array(row.completion_photos),completion_signature_url:receipt?.signature_url||row.completion_signature_url,completion_driver_id:receipt?.driver_id||row.completion_driver_id,completion_driver_name:receipt?.driver_name||row.completion_driver_name,completion_recorded_at:receipt?.completed_at||row.completion_recorded_at,completion_performed_at:receipt?.driver_recorded_at||receipt?.completed_at||row.completion_recorded_at,completion_receipt_id:receipt?.id,completion_route_id:receipt?.plan_id,completion_stop_seq:receipt?.stop_seq};
}
async function generate(job) {
 if(!['completed','delivered'].includes(String(job.status).toLowerCase()))throw httpError(409,'POD is available only after delivery completion or collection completion');
 const proof=metadata(job.completion_metadata),items=array(job.completion_photos).map((value,index)=>({value,kind:'photo',index}));
 if(proof.temperaturePhotoUrl)items.push({value:proof.temperaturePhotoUrl,kind:'temperature',index:0});
 if(job.completion_signature_url)items.push({value:job.completion_signature_url,kind:'signature',index:0});
 const media=[];
 for(const item of items){const bytes=await fetchMedia(item.value);if(!bytes)throw httpError(422,'Stored completion evidence is missing a media URL');media.push({...item,bytes});}
 return renderPod({...job,completion_metadata:proof},media);
}
module.exports={generate,completionRecord,mediaUrl,fetchMedia};
