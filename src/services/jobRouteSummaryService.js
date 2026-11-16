// Only enrich rows already authorized by the calling booking-list/detail query.
const terminal=new Set(['completed','delivered','failed','cancelled','canceled','skipped']);
function normalizeStatus(value){const status=String(value||'pending').toLowerCase();return ({canceled:'cancelled',in_progress:'in_transit'})[status]||status;}
function dateOnly(value){if(value instanceof Date)return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`;return String(value||'').slice(0,10);}
function clock(seconds){if(seconds===null||seconds===undefined||seconds==='')return null;const n=Number(seconds);if(!Number.isFinite(n)||n<0)return null;const minutes=Math.round(n/60),days=Math.floor(minutes/1440),within=minutes%1440;return `${String(Math.floor(within/60)).padStart(2,'0')}:${String(within%60).padStart(2,'0')}${days?` (+${days}d)`:''}`;}
function localDate(now){return new Intl.DateTimeFormat('en-CA',{timeZone:process.env.DELIVERY_TIMEZONE||'Australia/Melbourne',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
function summarize(row,route,now){
 const base={...row,status:normalizeStatus(row.status),route_id:null,route_driver_id:null,route_driver_name:null,planned_eta:null,live_eta:null,live_eta_updated_at:null,route_info_available:true};
 if(!route)return base;
 const stop=typeof route.stop==='string'?JSON.parse(route.stop):route.stop||{};
 const age=now.getTime()-new Date(route.eta_updated_at).getTime();
 const started=route.started_at&&new Date(route.started_at).getTime()<=now.getTime();
 const active=started&&!route.ended_at&&route.execution_driver_id===route.driver_id&&String(route.driver_status).toLowerCase()==='active'&&dateOnly(row.scheduled_date)===localDate(now);
 const stopStatus=normalizeStatus(stop.status),sourceTerminal=terminal.has(base.status);
 const status=sourceTerminal?base.status:terminal.has(stopStatus)?stopStatus:active?'in_transit':base.status;
 const fresh=route.eta_updated_at&&Number.isFinite(age)&&age>=0&&age<=Math.max(Number(process.env.ETA_REFRESH_SECONDS)||300,300)*2000;
 return {...base,status,route_id:route.route_id,route_driver_id:route.driver_id,route_driver_name:route.driver_name||null,planned_eta:clock(stop.arrivalSecondsFromMidnight),
  live_eta:active&&!terminal.has(status)&&fresh?clock(stop.liveEtaSeconds):null,
  live_eta_updated_at:active&&!terminal.has(status)&&fresh&&clock(stop.liveEtaSeconds)!==null?new Date(route.eta_updated_at).toISOString():null};
}
async function enrichJobRoutes(rows,type,db,now=new Date()){
 if(!rows.length)return rows;
 if(!['delivery','collection'].includes(type))throw new Error('Invalid booking source');
 const requests=rows.map(row=>({source_id:row.id,plan_date:dateOnly(row.scheduled_date),stop_id:`STP-${type==='delivery'?'J':'C'}${row.id}`}));
 let routes;
 try{routes=(await db.query(`WITH requested AS (
   SELECT * FROM jsonb_to_recordset($1::jsonb) AS r(source_id integer,plan_date text,stop_id text)
  ) SELECT r.source_id,p.public_id AS route_id,p.driver_id,d.name AS driver_name,d.status AS driver_status,
    s.value AS stop,e.started_at,e.ended_at,e.eta_updated_at,e.driver_id AS execution_driver_id,
    COUNT(*) OVER(PARTITION BY r.source_id) AS route_matches
  FROM requested r JOIN route_plans p ON p.plan_date=r.plan_date::date AND LOWER(p.status)='planned'
  CROSS JOIN LATERAL jsonb_array_elements(COALESCE(p.stop_arrivals,'[]'::jsonb)) s(value)
  LEFT JOIN drivers d ON d.public_id=p.driver_id
  LEFT JOIN mealcart_route_execution e ON e.plan_id=p.public_id AND e.plan_created_at=p.created_at::timestamptz
  WHERE s.value->>'stopId'=r.stop_id`,[JSON.stringify(requests)])).rows;}
 catch(error){if(error.code!=='42P01')throw error;console.warn('Route summary tables are unavailable in the customer portal database.');return rows.map(row=>({...summarize(row,null,now),route_info_available:false}));}
 const byId=new Map(routes.filter(route=>Number(route.route_matches)===1).map(route=>[String(route.source_id),route]));
 return rows.map(row=>summarize(row,byId.get(String(row.id)),now));
}
module.exports={enrichJobRoutes,summarize,clock,dateOnly};
