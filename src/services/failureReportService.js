const {httpError}=require('./databaseBookingService');
async function failureRecord(row,type,db){
 if(!['delivery','collection'].includes(type))throw httpError(400,'Report type must be delivery or collection');
 const status=String(row.status||'').toLowerCase();
 if(['completed','delivered','cancelled','canceled'].includes(status))throw httpError(409,'This booking is not currently failed');
 const source=type==='collection'?'collections':'jobs',stopId=`STP-${type==='collection'?'C':'J'}${row.id}`;
 let receipt;
 try{receipt=(await db.query(`SELECT f.*,d.name AS driver_name FROM mealcart_delivery_failures f
 LEFT JOIN drivers d ON d.public_id=f.driver_id
 WHERE f.job_id=$1 AND (f.do_number=$2 OR f.do_number IS NULL)
 AND COALESCE(f.source_kind,CASE WHEN f.stop_id LIKE 'STP-C%' THEN 'collections' ELSE 'jobs' END)=$3
 AND f.stop_id=$4 AND f.delivery_date=$5
 ORDER BY f.recorded_at DESC,f.id DESC LIMIT 1`,[row.id,row.do_number,source,stopId,row.scheduled_date])).rows[0];}
 catch(error){if(error.code==='42P01'||error.code==='42703')throw httpError(503,'Driver failure reports are unavailable. Check the existing driver workflow migrations and shared database configuration.');throw error;}
 // Collection failures can be recorded in the immutable receipt before a legacy source status updates.
 if(!receipt&&status!=='failed')throw httpError(409,'No failed attempt is recorded for this booking');
 return{...row,pod_type:type,failure_report:true,failure_receipt_found:!!receipt,failure_reason:receipt?.reason||null,
 completion_driver_id:receipt?.driver_id||null,completion_driver_name:receipt?.driver_name||null,
 completion_performed_at:receipt?.recorded_at||null,completion_recorded_at:receipt?.received_at||receipt?.created_at||null,
 completion_receipt_id:receipt?.id||null,completion_route_id:receipt?.plan_id||null,completion_stop_seq:receipt?.stop_seq??null,
 completion_metadata:{},completion_photos:[],completion_signature_url:null};
}
function publicReport(record){return{type:record.pod_type,reference:record.do_number,status:'failed',reason:record.failure_reason,
 recordedAt:record.completion_performed_at,receivedAt:record.completion_recorded_at,driverId:record.completion_driver_id,
 driverName:record.completion_driver_name,routeId:record.completion_route_id,stopSequence:record.completion_stop_seq,
 receiptId:record.completion_receipt_id,hasDriverRecord:record.failure_receipt_found,
 note:record.failure_receipt_found?'This records an unsuccessful attempt, not proof of successful delivery or collection.':'No driver failure record was found for this historical booking. The reason and attempt time were not recorded.'};}
async function generateFailureReport(record){return require('./podLayout').renderPod(record,[]);}
module.exports={failureRecord,publicReport,generateFailureReport};
