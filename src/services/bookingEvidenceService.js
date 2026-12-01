const {array,httpError}=require('./databaseBookingService');
const {completionRecord,fetchMedia}=require('./databasePodService');
const validTime=value=>value&&!Number.isNaN(new Date(value).getTime())?new Date(value).toISOString():null;
async function bookingEvidence(row,type,db,driver){
 const milestones=[];
 const add=(status,time,user,reason)=>{const at=validTime(time);if(at)milestones.push({status,pod_at:at,user_name:user||'',reason:reason||''});};
 add('Booking created',row.created_at);
 for(const scan of array(row.scans))add('Warehouse scan',scan.timestamp||scan.scanned_at,scan.staff||scan.scanned_by,scan.barcode);
 for(const scan of driver?.barcodes||[])if(scan.scanned)add('Driver parcel scan',scan.scannedAt,driver.driverName,scan.barcode);
 let proofMedia=[],proofError=null,completedAt=null,confirmedAt=null,proofDetails=null;
 if(['completed','delivered'].includes(String(row.status).toLowerCase())){
  try{
   const record=await completionRecord(row,type,db);
   proofMedia=array(record.completion_photos).map((_,index)=>({id:`${record.completion_receipt_id||row.id}:photo:${index}`,kind:'photo',index}));
   const details=record.completion_metadata||{};
   proofDetails={recipientName:details.recipientName,signatureRole:details.signatureRole,scanMode:details.scanMode,temperatureCelsius:details.temperatureCelsius,temperatureRequired:details.temperatureRequired};
   if(details.temperaturePhotoUrl)proofMedia.push({id:`${record.completion_receipt_id||row.id}:temperature`,kind:'temperature',index:0});
   if(record.completion_signature_url)proofMedia.push({id:`${record.completion_receipt_id||row.id}:signature`,kind:'signature',index:0});
   completedAt=validTime(record.completion_performed_at);confirmedAt=validTime(record.completion_recorded_at);
   add(type==='collection'?'Collection completed':'Delivery completed',completedAt,record.completion_driver_name||record.completion_driver_id);
   if(confirmedAt&&confirmedAt!==completedAt)add('Completion synced',confirmedAt);
  }catch(error){proofError=error.message;}
 }
 milestones.sort((a,b)=>Date.parse(b.pod_at)-Date.parse(a.pod_at));
 return {proofMedia,proofDetails,proofError,completedAt,confirmedAt,milestones};
}
async function evidenceImage(row,type,kind,index,db){
 if(!['photo','signature','temperature'].includes(kind)||!Number.isInteger(index)||index<0||index>9)throw httpError(400,'Invalid proof image');
 const record=await completionRecord(row,type,db);
 if(kind!=='photo'&&index!==0)throw httpError(400,'Invalid proof image');
 const value=kind==='temperature'?record.completion_metadata?.temperaturePhotoUrl:kind==='signature'?record.completion_signature_url:array(record.completion_photos)[index];
 if(!value)throw httpError(404,'Proof image not recorded');
 const bytes=await fetchMedia(value);
 const png=bytes?.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 const jpeg=bytes?.[0]===255&&bytes?.[1]===216&&bytes?.[2]===255;
 if(!png&&!jpeg)throw httpError(422,'Proof image must be PNG or JPEG');
 return {bytes,mime:png?'image/png':'image/jpeg'};
}
module.exports={bookingEvidence,evidenceImage};
