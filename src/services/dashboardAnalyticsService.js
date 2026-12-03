const {scope}=require('./databaseBookingService');
const {enrichJobRoutes,dateOnly}=require('./jobRouteSummaryService');
function dayKey(now){return new Intl.DateTimeFormat('en-CA',{timeZone:process.env.DELIVERY_TIMEZONE||'Australia/Melbourne',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
function empty(){return {total:0,boxes:0,delivery:0,collection:0,completed:0,failed:0,in_transit:0,pending:0,cancelled:0,skipped:0,other:0,finished:0,remaining:0,completionRate:0};}
function bucket(status){const s=String(status||'pending').toLowerCase();return ['completed','delivered'].includes(s)?'completed':['in_transit','in_progress','dispatched'].includes(s)?'in_transit':['pending','ready'].includes(s)?'pending':['cancelled','canceled'].includes(s)?'cancelled':['failed','skipped'].includes(s)?s:'other';}
function summarize(rows){const value=empty();for(const row of rows){value.total++;value.boxes+=Math.max(0,Number(row.boxes)||0);value[row.type]++;value[bucket(row.status)]++;}value.finished=value.completed+value.failed+value.skipped;value.remaining=value.total-value.finished-value.cancelled;value.completionRate=value.total?Math.round(100*value.completed/value.total):0;return value;}
function aggregate(rows,now=new Date()){
 const today=dayKey(now),start=new Date(today+'T00:00:00Z');start.setUTCDate(start.getUTCDate()-6);const first=start.toISOString().slice(0,10);
 const daily=Array.from({length:7},(_,i)=>{const date=new Date(start);date.setUTCDate(date.getUTCDate()+i);const key=date.toISOString().slice(0,10);return {date:key,...summarize(rows.filter(row=>dateOnly(row.scheduled_date)===key))};});
 return {today,timeZone:process.env.DELIVERY_TIMEZONE||'Australia/Melbourne',generatedAt:now.toISOString(),daily,
 periods:{today:summarize(rows.filter(row=>dateOnly(row.scheduled_date)===today)),week:summarize(rows.filter(row=>dateOnly(row.scheduled_date)>=first&&dateOnly(row.scheduled_date)<=today)),all:summarize(rows)},routeStatusAvailable:rows.every(row=>row.route_info_available!==false)};
}
async function dashboardAnalytics(req,db,now=new Date()){
 const args=[],where=scope(req,args),rows=[];
 for(const type of ['delivery','collection']){
  // Collection records do not store parcel quantities. Do not select a nonexistent
  // boxes column or invent a parcel quantity for those jobs.
  const quantity=type==='delivery'?'boxes':'0::integer AS boxes';
  const source=(await db.query(`SELECT id,status,scheduled_date,${quantity} FROM ${type==='delivery'?'jobs':'collections'} WHERE true${where}`,args)).rows;
  let enriched=source;
  if(source.length){
   // Optional route tables may be unavailable on an older database. PostgreSQL
   // leaves an explicit transaction aborted even if the helper catches 42P01.
   await db.query('SAVEPOINT dashboard_route_status');
   try {
    enriched=await enrichJobRoutes(source,type,db,now);
    await db.query('RELEASE SAVEPOINT dashboard_route_status');
   } catch(error) {
    await db.query('ROLLBACK TO SAVEPOINT dashboard_route_status');
    await db.query('RELEASE SAVEPOINT dashboard_route_status');
    if(!['42P01','42703','25P02'].includes(error.code))throw error;
    enriched=source.map(row=>({...row,route_info_available:false}));
   }
  }
  rows.push(...enriched.map(row=>({...row,type})));
 }
 return aggregate(rows,now);
}
module.exports={dashboardAnalytics,aggregate,bucket,summarize};
