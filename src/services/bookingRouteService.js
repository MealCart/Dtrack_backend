const {find,scope,array,httpError}=require('./databaseBookingService');
const {dateOnly,clock,summarize}=require('./jobRouteSummaryService');
const normalizeStatus=v=>({in_progress:'in_transit',canceled:'cancelled'})[String(v||'pending').toLowerCase()]||String(v||'pending').toLowerCase();
async function bookingRoute(req,db,now=new Date()) {
 const type=req.query.type||'delivery';
 if(!['delivery','collection'].includes(type))throw httpError(400,'Invalid booking type');
 const booking=await find(req,req.params.doNumber,type,db);
 const selectedId=`STP-${type==='collection'?'C':'J'}${booking.id}`;
 let routes;
 try { routes=(await db.query(`SELECT p.*,d.name AS driver_name,d.status AS driver_status,
 e.started_at,e.ended_at,e.eta_updated_at,e.driver_id AS execution_driver_id
 FROM route_plans p LEFT JOIN drivers d ON d.public_id=p.driver_id
 LEFT JOIN mealcart_route_execution e ON e.plan_id=p.public_id AND e.plan_created_at=p.created_at::timestamptz
 WHERE p.plan_date=$1 AND LOWER(p.status)='planned'
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(p.stop_arrivals,'[]'::jsonb)) s WHERE s->>'stopId'=$2)
 ORDER BY p.created_at DESC LIMIT 2`,[dateOnly(booking.scheduled_date),selectedId])).rows; }
 catch(e){if(['42P01','42703'].includes(e.code))throw httpError(503,'Route details are unavailable. Check the shared route database.');throw e;}
 if(!routes.length)throw httpError(404,'This booking is not assigned to a saved route');
 if(routes.length>1)throw httpError(409,'Multiple routes contain this booking. Refresh or ask the office to check the assignment.');
 const route=routes[0],arrivals=array(route.stop_arrivals).sort((a,b)=>a.seq-b.seq),details=new Map();
 for(const source of ['delivery','collection']) {
  const prefix=source==='delivery'?'STP-J':'STP-C',ids=arrivals.filter(s=>String(s.stopId).startsWith(prefix)).map(s=>Number(s.stopId.slice(prefix.length))).filter(id=>Number.isSafeInteger(id)&&id>0&&id<=2147483647);
  if(!ids.length)continue;
  const args=[ids,dateOnly(route.plan_date)],where=scope(req,args);
  const rows=(await db.query(`SELECT * FROM ${source==='delivery'?'jobs':'collections'} WHERE id=ANY($1::int[]) AND scheduled_date=$2${where}`,args)).rows;
  for(const row of rows)details.set(prefix+row.id,{row,type:source});
 }
 const stops=arrivals.map(stop=>{
  if(stop.stopId==='__DEPOT__')return {seq:stop.seq,selected:false,depot:true,customerName:'Return to depot',status:normalizeStatus(stop.status),plannedEta:clock(stop.arrivalSecondsFromMidnight)};
  const detail=details.get(stop.stopId);
  if(!detail)return {seq:stop.seq,selected:false,restricted:true,customerName:'Other route stop'};
  const {row,type:source}=detail,summary=summarize(row,{...route,route_id:route.public_id,stop},now);
  return {seq:stop.seq,selected:stop.stopId===selectedId,type:source,reference:row.do_number,
   customerName:row.recipient_name||row.customer_name||'',address:row.delivery_address||row.collection_address||'',postcode:row.postcode||'',city:row.city||'',state:row.state||'',
   status:summary.status,plannedEta:summary.planned_eta,liveEta:summary.live_eta,notes:row.special_instructions||'',boxes:row.boxes||0};
 });
 return {routeId:route.public_id,date:dateOnly(route.plan_date),driver:route.driver_name||route.driver_id||null,
 distanceMeters:route.distance_meters,durationSeconds:route.duration_seconds,startedAt:route.started_at||null,endedAt:route.ended_at||null,
 selectedReference:booking.do_number,selectedType:type,stops};
}
module.exports={bookingRoute};
