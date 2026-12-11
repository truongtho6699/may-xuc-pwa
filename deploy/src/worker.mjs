import bcrypt from 'bcryptjs';
import {readAdapter} from './read-adapter.mjs';
import main from './readers/nghi-son-api.mjs';
import account from './readers/nghi-son-account-api.mjs';
import users from './readers/nghi-son-users-api.mjs';
import admin from './readers/nghi-son-admin-api.mjs';
import history from './readers/nghi-son-history-api.mjs';
import maintenance from './readers/nghi-son-maintenance-api.mjs';
import roles from './readers/nghi-son-role-assets-api.mjs';
import {adminWrite} from './admin-write.mjs';
import {operationsWrite} from './operations-write.mjs';
import {prepareMedia,readMedia} from './media.mjs';
import {ApiError,gps} from './shared.mjs';
import sheets from './readers/nghi-son-sheet-sync.mjs';
import {summary} from './report.mjs';
import {journal} from './history.mjs';
const readers={
 'nghi-son-api':[main,['machines','vehicles','routes','work-types','current-shift','current-trip','issues','history','home','report/summary']],
 'nghi-son-account-api':[account,['account']],
 'nghi-son-users-api':[users,['users']],
 'nghi-son-admin-api':[admin,['dashboard','vehicles','routes','work-types','trips','report/summary']],
 'nghi-son-history-api':[history,['history','detail']],
 'nghi-son-maintenance-api':[maintenance,['list']],
 'nghi-son-role-assets-api':[roles,['role-assets','history']]
};
const uuid=()=>crypto.randomUUID();
export const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
const ok=data=>response({success:true,data});
const fail=(message,errorCode='BAD_REQUEST',status=400)=>response({success:false,message,errorCode},status);
const one=(db,sql,...args)=>db.prepare(sql).bind(...args).first();
async function authenticated(db,token){
 if(!token||token.length>256)return null;
 return one(db,`SELECT a.*,p.full_name FROM app_sessions s JOIN app_accounts a ON a.id=s.account_id JOIN profiles p ON p.id=a.profile_id JOIN organization_memberships m ON m.profile_id=a.profile_id AND m.organization_id=a.organization_id JOIN organizations o ON o.id=a.organization_id WHERE s.token_hash=? AND julianday(s.expires_at)>julianday('now') AND a.is_active=1 AND p.is_active=1 AND m.is_active=1 AND o.is_active=1`,await digest(token));
}
async function login(db,b,ip){
 const phone=String(b.phone||'').trim(),pin=String(b.password||'');
 if(!/^0\d{9}$/.test(phone)||pin.length<4||pin.length>30)return fail('Thông tin đăng nhập không hợp lệ.','INVALID_LOGIN',401);
 const now=Date.now(),keys=[await digest('phone:'+phone),await digest('ip:'+ip)];
 // Increment atomically before verification so concurrent failures cannot bypass the limit.
 const statements=keys.map(key=>db.prepare(`INSERT INTO login_attempts(key,window_start,attempts) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING attempts`).bind(key,now,now-900000,now-900000));
 const attempts=await db.batch(statements);
 if(attempts[0].results[0].attempts>10||attempts[1].results[0].attempts>200)return fail('Vui lòng thử lại sau 15 phút.','RATE_LIMITED',429);
 const a=await one(db,`SELECT a.*,p.full_name FROM app_accounts a JOIN profiles p ON p.id=a.profile_id JOIN organization_memberships m ON m.profile_id=a.profile_id AND m.organization_id=a.organization_id JOIN organizations o ON o.id=a.organization_id WHERE a.phone=? AND a.is_active=1 AND p.is_active=1 AND m.is_active=1 AND o.is_active=1`,phone);
 const dummy='$2b$10$8NG5keM9I17qpJmRG3Lg5e5xKOW4u19xh/IVZCo2lZmlPJn3KsiVe';
 const good=await bcrypt.compare(pin,a?.password_hash||dummy);
 if(!a||!good)return fail('Số điện thoại hoặc PIN không đúng.','INVALID_LOGIN',401);
 const token=uuid()+uuid().replaceAll('-','');
 await db.prepare('INSERT INTO app_sessions(id,account_id,token_hash,expires_at) VALUES(?,?,?,?)').bind(uuid(),a.id,await digest(token),new Date(now+30*86400000).toISOString()).run();
 return ok({token,user:{PROFILE_ID:a.profile_id,PHONE:a.phone,FULL_NAME:a.full_name,ROLE:a.role_code}});
}
async function operation(env,a,action,b){
 const db=env.DB;gps(b);
 const trip=action.startsWith('trip/'),start=action.endsWith('/start');
 if(!(trip?['DRIVER','ADMIN','OWNER']:['OPERATOR','ADMIN','OWNER']).includes(a.role_code))return fail('Bạn không có quyền thực hiện nghiệp vụ.','FORBIDDEN',403);
 const cid=String(b.clientTransactionId||'');if(!cid||cid.length>128)return fail('Thiếu mã giao dịch để chống ghi trùng.','CLIENT_ID_REQUIRED');
 if(b.driveAttachments?.length)return fail('Ảnh Drive chưa được xác minh.','DRIVE_NOT_READY',503);
 const clean={...b};delete clean.token;const hash=await digest(JSON.stringify(Object.fromEntries(Object.entries(clean).sort(([a],[b])=>a.localeCompare(b)))));
 const receipt=()=>one(db,'SELECT request_hash,response FROM request_receipts WHERE account_id=? AND action=? AND client_id=?',a.id,action,cid);
 const prior=await receipt();if(prior)return prior.request_hash===hash?ok({...JSON.parse(prior.response),DUPLICATE:true}):fail('Mã giao dịch đã dùng cho nội dung khác.','IDEMPOTENCY_CONFLICT',409);
 const table=trip?'transport_trips':'operation_sessions',person=trip?'driver_profile_id':'operator_profile_id',assetKey=trip?'vehicle_id':'asset_id',status=trip?'IN_PROGRESS':'OPEN';
 const active=await one(db,`SELECT * FROM ${table} WHERE organization_id=? AND ${person}=? AND status=?`,a.organization_id,a.profile_id,status);
 const now=new Date().toISOString();const sqls=[];let id,asset,extra={};
 const bind=(sql,...values)=>db.prepare(sql).bind(...values);
 const selectionId=trip?b.routeId:b.workTypeId;
 let selected=null;if(selectionId){selected=await one(db,`SELECT * FROM ${trip?'routes':'work_types'} WHERE id=? AND organization_id=? AND is_active=1`,String(selectionId),a.organization_id);if(!selected)return fail('Tuyến hoặc loại công việc không hợp lệ.','NOT_FOUND',404);}
 if(start){
  if(active)return fail('Bạn đang có công việc chưa hoàn thành.','ACTIVE_WORK',409);
  asset=await one(db,'SELECT * FROM assets WHERE (id=? OR code=?) AND organization_id=? AND status=\'ACTIVE\'',String(b.vehicleId||b.machineId||''),String(b.vehicleId||b.machineId||''),a.organization_id);
  if(!asset||!(trip?['TRUCK','CAR']:['MACHINE','EQUIPMENT']).includes(asset.asset_type))return fail('Không tìm thấy xe/máy hợp lệ.','NOT_FOUND',404);
  id=uuid();
  if(trip){sqls.push(bind(`INSERT INTO transport_trips(id,organization_id,site_id,vehicle_id,driver_profile_id,route_id,trip_date,started_at,origin,destination,cargo_type,distance_km,status,created_by,client_transaction_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,id,a.organization_id,asset.site_id,asset.id,a.profile_id,selected?.id||null,new Date(Date.now()+7*3600000).toISOString().slice(0,10),now,selected?.origin||null,selected?.destination||null,selected?.default_cargo_type||null,selected?.distance_km||null,status,a.profile_id,cid));}
  else {const meter=Number(b.startHourMeter);if(!Number.isFinite(meter)||meter<=0)return fail('Giờ máy đầu phải lớn hơn 0.','START_METER_REQUIRED');sqls.push(bind(`INSERT INTO operation_sessions(id,organization_id,site_id,asset_id,operator_profile_id,work_type_id,started_at,start_meter,start_latitude,start_longitude,status,created_by,client_transaction_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,id,a.organization_id,asset.site_id,asset.id,a.profile_id,selected?.id||null,now,String(meter),b.lat??null,b.lng??null,status,a.profile_id,cid));extra.START_HOUR_METER=meter;}
 }else{
  if(!active)return fail('Không có công việc đang hoạt động.','NO_ACTIVE_WORK',409);id=active.id;
  sqls.push(bind('INSERT INTO completion_claims(entity_id,action) VALUES(?,?)',id,action));
  asset=await one(db,'SELECT * FROM assets WHERE id=? AND organization_id=?',active[assetKey],a.organization_id);
  if(trip){if(b.odometerEnd!=null&&(!Number.isFinite(Number(b.odometerEnd))||Number(b.odometerEnd)<0))return fail('Chỉ số cuối không hợp lệ.');sqls.push(bind(`UPDATE transport_trips SET ended_at=?,status='COMPLETED',odometer_end=?,note=?,route_id=COALESCE(?,route_id),origin=COALESCE(?,origin),destination=COALESCE(?,destination),cargo_type=COALESCE(?,cargo_type),distance_km=COALESCE(?,distance_km),updated_at=? WHERE id=? AND organization_id=? AND driver_profile_id=? AND status='IN_PROGRESS' RETURNING id`,now,b.odometerEnd==null?null:String(b.odometerEnd),b.note||null,selected?.id||null,selected?.origin||null,selected?.destination||null,selected?.default_cargo_type||null,selected?.distance_km??null,now,id,a.organization_id,a.profile_id));}
  else {const meter=Number(b.endHourMeter);if(!Number.isFinite(meter)||meter<=0||meter<Number(active.start_meter))return fail('Giờ máy cuối không hợp lệ.','METER_ORDER_INVALID');sqls.push(bind(`UPDATE operation_sessions SET ended_at=?,status='COMPLETED',end_meter=?,working_hours=?,end_latitude=?,end_longitude=?,work_type_id=COALESCE(?,work_type_id),updated_at=? WHERE id=? AND organization_id=? AND operator_profile_id=? AND status='OPEN' RETURNING id`,now,String(meter),((Date.now()-Date.parse(active.started_at))/3600000).toFixed(2),b.lat??null,b.lng??null,selected?.id||null,now,id,a.organization_id,a.profile_id));sqls.push(bind('UPDATE assets SET current_meter=?,updated_at=? WHERE id=? AND organization_id=?',String(meter),now,asset.id,a.organization_id));extra={START_HOUR_METER:Number(active.start_meter),END_HOUR_METER:meter};}
 }
 if(trip)sqls.push(bind('INSERT INTO trip_events(id,organization_id,trip_id,profile_id,event_type,event_at,latitude,longitude,client_transaction_id) VALUES(?,?,?,?,?,?,?,?,?)',uuid(),a.organization_id,id,a.profile_id,start?'START':'COMPLETE',now,b.lat??null,b.lng??null,cid+(start?'-start':'-complete')));
 const current=trip?'current_trip_id':'current_shift_id',reference=trip?'current_route_id':'current_work_type_id';
 sqls.push(bind(`INSERT INTO operating_context(id,organization_id,profile_id,current_asset_id,${current},${reference},updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(organization_id,profile_id) DO UPDATE SET current_asset_id=excluded.current_asset_id,${current}=excluded.${current},${reference}=excluded.${reference},updated_at=excluded.updated_at`,uuid(),a.organization_id,a.profile_id,asset.id,start?id:null,start?(selected?.id||null):null,now));
 const result={...(trip?{TRIP_ID:id,VEHICLE_ID:asset.code,ROUTE_ID:selected?.id||active?.route_id||null}:{SHIFT_ID:id,MACHINE_ID:asset.code,WORK_TYPE_ID:selected?.id||active?.work_type_id||null}),STATUS:start?(trip?'IN_PROGRESS':'ACTIVE'):'COMPLETED',...extra};
 sqls.push(bind('INSERT INTO request_receipts(account_id,action,client_id,request_hash,response) VALUES(?,?,?,?,?)',a.id,action,cid,hash,JSON.stringify(result)));
 const photo=start?b.startImage:b.endImage;
 const media=await prepareMedia(env,a,trip?'transport_trip':'operation_session',id,photo?[{label:start?'start':'end',value:photo}]:[]);
 try{await db.batch([...sqls,...media.statements]);return ok(result);}catch(e){await media.cleanup();const raced=await receipt();if(raced&&raced.request_hash===hash)return ok({...JSON.parse(raced.response),DUPLICATE:true});return fail('Giao dịch xung đột; vui lòng tải lại.','CONFLICT',409);}
}
async function boundedBody(req){
 const max=18*1024*1024;if(Number(req.headers.get('Content-Length')||0)>max)throw new ApiError('Dữ liệu quá lớn.','TOO_LARGE',413);
 if(!req.body)return '';const reader=req.body.getReader(),chunks=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new ApiError('Dữ liệu quá lớn.','TOO_LARGE',413);}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return new TextDecoder().decode(bytes);
}
export default {async fetch(req,env){
 try{
  if(!['staging','production'].includes(env.ENVIRONMENT))return fail('Môi trường chưa được cấu hình.','ENV_NOT_READY',503);
  const u=new URL(req.url);if(u.hostname==='nhat-ky-may-nghi-son.pages.dev')return fail('Không được dùng bản thử nghiệm trên production.','PRODUCTION_BLOCKED',503);
  const origin=req.headers.get('Origin');if(origin&&origin!==u.origin)return fail('Nguồn yêu cầu không hợp lệ.','ORIGIN_DENIED',403);
  if(req.method==='OPTIONS')return new Response(null,{status:204});
  if(!['GET','POST'].includes(req.method))return fail('Phương thức không hợp lệ.','METHOD_NOT_ALLOWED',405);
  const text=req.method==='POST'?await boundedBody(req):'';
  let b={};try{b=text?JSON.parse(text):{};}catch{return fail('JSON không hợp lệ.');}if(!b||typeof b!=='object'||Array.isArray(b))return fail('Dữ liệu yêu cầu phải là đối tượng JSON.');
  const slug=u.pathname.split('/').pop(),action=u.searchParams.get('action')||b.action||'history',db=env.DB;
  if(slug==='nghi-son-sheet-sync'&&req.method==='GET'){
   const res=await sheets(readAdapter(db,{pageAll:true}))(req);const out=new Response(res.body,res);out.headers.delete('Access-Control-Allow-Origin');out.headers.set('Cache-Control','no-store');return out;
  }
  if(slug==='nghi-son-api'&&action==='login'&&req.method==='POST')return await login(db,b,req.headers.get('CF-Connecting-IP')||'local');
  const token=req.method==='GET'?u.searchParams.get('token'):b.token,a=await authenticated(db,token);
  if(!a)return fail('Phiên đăng nhập không hợp lệ.','UNAUTHORIZED',401);
  if(action==='report/summary'&&req.method==='GET'&&['nghi-son-api','nghi-son-admin-api'].includes(slug)){
   if(slug==='nghi-son-admin-api'&&!['ADMIN','OWNER'].includes(a.role_code))return fail('Không có quyền quản trị.','FORBIDDEN',403);
   return await summary(db,a,u.searchParams);
  }
  if(slug==='media'&&req.method==='GET')return await readMedia(env,a,u.searchParams.get('id'));
  if(slug==='nghi-son-history-api'&&action==='history'&&req.method==='GET')return await journal(db,a,req);
  if(action==='logout'&&req.method==='POST'){await db.prepare('DELETE FROM app_sessions WHERE token_hash=?').bind(await digest(token)).run();return ok(true);}
  if(slug==='nghi-son-account-api'&&action==='select-vehicle'&&req.method==='POST'){
   if(!['DRIVER','OPERATOR'].includes(a.role_code))return fail('Vai trò không được chọn xe.','FORBIDDEN',403);
   const asset=await one(db,'SELECT * FROM assets WHERE id=? AND organization_id=? AND status=\'ACTIVE\'',String(b.assetId||''),a.organization_id);
   if(!asset||!(a.role_code==='DRIVER'?['TRUCK']:['MACHINE','EQUIPMENT']).includes(asset.asset_type))return fail('Xe không phù hợp.','INVALID_ASSET',400);
   const active=await one(db,`SELECT id FROM ${a.role_code==='DRIVER'?'transport_trips':'operation_sessions'} WHERE organization_id=? AND ${a.role_code==='DRIVER'?'driver_profile_id':'operator_profile_id'}=? AND status=?`,a.organization_id,a.profile_id,a.role_code==='DRIVER'?'IN_PROGRESS':'OPEN');
   if(active)return fail('Hãy kết thúc công việc trước khi đổi xe.','ACTIVE_WORK',409);
   await db.prepare(`INSERT INTO operating_context(id,organization_id,profile_id,current_asset_id) VALUES(?,?,?,?) ON CONFLICT(organization_id,profile_id) DO UPDATE SET current_asset_id=excluded.current_asset_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`).bind(uuid(),a.organization_id,a.profile_id,asset.id).run();return ok(asset);
  }
  if(req.method==='POST'){
   if(['nghi-son-api','nghi-son-v1-api'].includes(slug)&&['trip/start','trip/complete','shift/start','shift/end'].includes(action))return await operation(env,a,action,b);
   if(['nghi-son-api','nghi-son-ops-api'].includes(slug)&&['fuel','issue','grease','trip/pause','trip/resume'].includes(action))return await operationsWrite(env,a,action,b);
   const written=await adminWrite(db,a,slug,action,b);if(written)return written;
  }
  const route=readers[slug];if(req.method==='GET'&&route&&route[1].includes(action)){
   const res=await route[0](readAdapter(db))(req);const out=new Response(res.body,res);out.headers.delete('Access-Control-Allow-Origin');out.headers.set('Cache-Control','no-store');return out;
  }
  return fail('Nghiệp vụ này chưa hoàn tất chuyển đổi; không ghi dữ liệu.','MIGRATION_NOT_READY',501);
 }catch(e){if(e instanceof ApiError)return fail(e.message,e.code,e.status);return fail('Không xử lý được yêu cầu.','SERVER_ERROR',500);}
}};
