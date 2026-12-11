import source from './readers/nghi-son-history-api.mjs';
import {readAdapter} from './read-adapter.mjs';
import {ApiError,ok} from './shared.mjs';

// Preserve the source's role scope: only ADMIN and MANAGER see organization history.
// OWNER is deliberately not widened during a storage migration.
export async function journal(db,a,req){
 const p=new URL(req.url).searchParams,range=p.get('range')||'today',type=p.get('type')||'all';
 const limit=Number(p.get('limit')||200),offset=Number(p.get('offset')||0);
 if(!Number.isInteger(limit)||limit<1||limit>200||!Number.isSafeInteger(offset)||offset<0)throw new ApiError('Phân trang không hợp lệ.');
 if(!['all','today','week','month','shift'].includes(range)||!['all','operation','trip','fuel','issue','repair','shift'].includes(type))throw new ApiError('Bộ lọc không hợp lệ.');
 const broad=['ADMIN','MANAGER'].includes(a.role_code);
 const d=new Date(Date.now()+7*3600000);d.setUTCHours(0,0,0,0);
 if(range==='month')d.setUTCDate(1);if(range==='week')d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 let start=range==='all'?null:new Date(d.getTime()-7*3600000).toISOString();
 if(range==='shift'){
  const candidates=[];
  for(const [table,person,status] of [['operation_sessions','operator_profile_id','OPEN'],['transport_trips','driver_profile_id','IN_PROGRESS']]){
   const row=await db.prepare(`SELECT started_at FROM ${table} WHERE organization_id=? AND status=?${broad?'':` AND ${person}=?`} ORDER BY julianday(started_at) DESC LIMIT 1`).bind(a.organization_id,status,...(broad?[]:[a.profile_id])).first();
   if(row?.started_at)candidates.push(row.started_at);
  }
  if(candidates.length)start=new Date(Math.min(...candidates.map(Date.parse))).toISOString();
 }
 const definitions=[
  ['trip','transport_trips','driver_profile_id','started_at',"COALESCE(started_at,trip_date)",null],
  ['fuel','fuel_logs','operator_profile_id','fueled_at','fueled_at',null],
  ['issue','maintenance_logs','reported_by','reported_at','reported_at','INCIDENT'],
  ['repair','maintenance_logs','reported_by','reported_at','reported_at','REPAIR'],
  ['shift','operation_sessions','operator_profile_id','started_at','started_at',null]
 ];
 const parts=[],args=[];
 for(const [kind,table,person,date,time,maintenance] of definitions){
  if(type!=='all'&&type!==kind&&!(type==='operation'&&['fuel','issue','repair'].includes(kind)))continue;
  const where=['organization_id=?'];args.push(a.organization_id);
  if(!broad){where.push(`${person}=?`);args.push(a.profile_id);}
  if(start){where.push(`julianday(${date})>=julianday(?)`);args.push(start);}
  if(maintenance){where.push('maintenance_type=?');args.push(maintenance);}
  parts.push(`SELECT id,'${kind}' AS kind,${time} AS time,${kind==='fuel'?'CAST(quantity_liters AS REAL)':'0'} AS liters FROM ${table} WHERE ${where.join(' AND ')}`);
 }
 const union=parts.join(' UNION ALL ');
 // One batch gives totals and page a consistent read transaction.
 const [totals,page]=await db.batch([
  db.prepare(`SELECT COUNT(*) AS total,SUM(kind='trip') AS trips,SUM(liters) AS liters,SUM(kind IN ('fuel','issue','repair')) AS operations FROM (${union})`).bind(...args),
  db.prepare(`SELECT * FROM (${union}) ORDER BY julianday(time) DESC,kind,id LIMIT ? OFFSET ?`).bind(...args,limit,offset)
 ]);
 const ids=new Map();for(const row of page.results){if(!ids.has(row.kind))ids.set(row.kind,[]);ids.get(row.kind).push(row.id);}
 const read=readAdapter(db);
 const selected=async(path,init)=>{
  const [table,query='']=path.split('?'),q=new URLSearchParams(query);
  // Only restrict the source's event lists; auth, active-work lookup and joins stay intact.
  if(q.get('limit')==='200'){
   const kind=table==='maintenance_logs'?(q.get('maintenance_type')==='eq.REPAIR'?'repair':'issue'):definitions.find(x=>x[1]===table)?.[0];
   if(kind){const list=ids.get(kind)||[],rows=[];for(let i=0;i<list.length;i+=50){q.set('id',`in.(${list.slice(i,i+50).join(',')})`);rows.push(...await read(`${table}?${q}`,init));}return rows;}
  }
  return read(path,init);
 };
 const response=await source(selected)(req);if(!response.ok)return response;
 const body=await response.json(),data=body.data,t=totals.results[0];
 const order=new Map(page.results.map((r,i)=>[`${r.kind}:${r.id}`,i]));
 data.events.sort((x,y)=>order.get(`${x.type}:${x.id}`)-order.get(`${y.type}:${y.id}`));
 data.stats={tripCount:t.trips||0,fuelLiters:Number((t.liters||0).toFixed(2)),operationalEventCount:t.operations||0,eventCount:t.operations||0};
 data.pagination={offset,limit,total:t.total,hasMore:offset+page.results.length<t.total,nextOffset:offset+page.results.length<t.total?offset+page.results.length:null};
 return ok(data);
}
