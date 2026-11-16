const array=value=>{if(Array.isArray(value))return value;try{const parsed=JSON.parse(value||'[]');return Array.isArray(parsed)?parsed:[];}catch{return [];}};
const key=value=>String(value??'').trim().replace(/^#/,'');
async function driverParcelSummary(row,db){
 const labels=array(row.barcodes).map(String);
 const base={available:row.route_info_available!==false,assigned:!!row.route_id,driverName:row.route_driver_name||null,routeId:row.route_id||null,scannedCount:0,total:labels.length,barcodes:labels.map(barcode=>({barcode,scanned:false,scannedAt:null}))};
 if(!base.assigned||!base.available)return base;
 let events;
 try{events=(await db.query(`SELECT scan.barcode,scan.scanned_at
   FROM mealcart_parcel_scans scan
   JOIN route_plans p ON p.public_id=scan.plan_id AND p.created_at::timestamptz=scan.plan_created_at
   CROSS JOIN LATERAL jsonb_array_elements(COALESCE(p.stop_arrivals,'[]'::jsonb)) stop(value)
   WHERE p.public_id=$1 AND p.driver_id=$2 AND scan.driver_id=p.driver_id
    AND scan.job_id=$3 AND scan.do_number=$4
    AND stop.value->>'stopId'=$5 AND (stop.value->>'seq')::int=scan.stop_seq
   ORDER BY scan.scanned_at ASC`,[row.route_id,row.route_driver_id,row.id,row.do_number,`STP-J${row.id}`])).rows;}
 catch(error){if(error.code!=='42P01')throw error;return {...base,available:false};}
 const known=new Map();for(const event of events)if(!known.has(key(event.barcode)))known.set(key(event.barcode),event);
 const barcodes=labels.map(barcode=>{const event=known.get(key(barcode));return {barcode,scanned:!!event,scannedAt:event?.scanned_at||null};});
 return {...base,scannedCount:barcodes.filter(label=>label.scanned).length,barcodes};
}
module.exports={driverParcelSummary};
