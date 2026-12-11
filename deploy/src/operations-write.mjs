import {uid,now,one,stmt,insert,ok,reject,role,number,gps,receipt,required} from './shared.mjs';
import {prepareMedia} from './media.mjs';
const writers=['DRIVER','OPERATOR','ADMIN','OWNER','MANAGER'];
export async function operationsWrite(env,a,action,b){
 const db=env.DB;role(a,writers);const rec=await receipt(db,a,action,b);if(rec.existing)return ok(rec.existing);
 const location=gps(b);
 const shift=await one(db,"SELECT * FROM operation_sessions WHERE organization_id=? AND operator_profile_id=? AND status='OPEN'",a.organization_id,a.profile_id);
 const trip=await one(db,"SELECT * FROM transport_trips WHERE organization_id=? AND driver_profile_id=? AND status='IN_PROGRESS'",a.organization_id,a.profile_id);
 if(action==='trip/pause'||action==='trip/resume'){
  role(a,['DRIVER','ADMIN','OWNER']);if(!trip)reject('Không có chuyến đang chạy.','NO_ACTIVE_TRIP',409);const event=action==='trip/pause'?'PAUSE':'RESUME',result={TRIP_ID:trip.id,STATUS:event};
  try{await db.batch([insert(db,'trip_events',{id:uid(),organization_id:a.organization_id,trip_id:trip.id,profile_id:a.profile_id,event_type:event,event_at:now(),latitude:location.lat==null?null:String(location.lat),longitude:location.lng==null?null:String(location.lng),note:b.note||null,client_transaction_id:rec.cid+'-'+event}),rec.statement(result)]);}catch{const old=await rec.read();if(old)return ok(old);reject('Giao dịch bị xung đột.','CONFLICT',409);}return ok(result);
 }
 const requested=String(b.machineId||b.vehicleId||shift?.asset_id||trip?.vehicle_id||'');
 const asset=await one(db,"SELECT * FROM assets WHERE (id=? OR code=?) AND organization_id=? AND status='ACTIVE'",requested,requested,a.organization_id);if(!asset)reject('Không tìm thấy xe/máy hoạt động.','NOT_FOUND',404);
 if(b.driveAttachments?.length)reject('Ảnh Drive cần xác minh từ dịch vụ upload trước khi ghi.','DRIVE_NOT_READY',503);
 const id=uid(),sqls=[];let images=[],type,result;
 if(action==='fuel'){
  const quantity=number(b.quantity,'Số lít',{min:Number.MIN_VALUE}),meter=number(b.hourMeter??b.odometer,'Chỉ số',{min:Number.MIN_VALUE});
  if(!b.imageReceipt)reject('Cần ít nhất một ảnh thực tế.','PHOTO_REQUIRED');
  if(b.extraImages&&!Array.isArray(b.extraImages))reject('Danh sách ảnh không hợp lệ.');images=[{label:'actual',value:b.imageReceipt},...(b.extraImages||[]).map((value,i)=>({label:'attachment-'+i,value}))];type='fuel_log';
  sqls.push(insert(db,'fuel_logs',{id,organization_id:a.organization_id,asset_id:asset.id,operation_session_id:shift?.asset_id===asset.id?shift.id:null,operator_profile_id:a.profile_id,fueled_at:now(),quantity_liters:String(quantity),meter_value:String(meter),note:b.note||null,created_by:a.profile_id,client_transaction_id:rec.cid,latitude:location.lat,longitude:location.lng,gps_status:location.lat!=null&&location.lng!=null?'OK':'MISSING'}));
  sqls.push(stmt(db,'UPDATE assets SET current_meter=?,updated_at=? WHERE id=? AND organization_id=? AND (current_meter IS NULL OR CAST(current_meter AS REAL)<=?)',String(meter),now(),asset.id,a.organization_id,meter));
  result={FUEL_ID:id,gpsStatus:location.lat!=null&&location.lng!=null?'OK':'MISSING',photoCount:images.length,warning:Number(asset.current_meter||0)>meter?'Chỉ số nhỏ hơn chỉ số gần nhất; vui lòng kiểm tra lại.':null};
 }else{
  const grease=action==='grease';if(!grease&&action!=='issue')reject('Nghiệp vụ không hợp lệ.');
  if(!grease){if(!Array.isArray(b.images)||!b.images.length)reject('Cần ít nhất một ảnh thực tế.','PHOTO_REQUIRED');required(b.issueType,'Loại sự cố');images=b.images.map((value,i)=>({label:i?'attachment-'+i:'actual',value}));}else if(b.image)images=[{label:'grease',value:b.image}];
  const metadata=grease?{quantity:b.quantity??null,grease_type:b.type||null,reason:b.reason||null,hour_meter:b.hourMeter??null}:{issue_type:b.issueType,trip_id:trip?.vehicle_id===asset.id?trip.id:null,shift_id:shift?.asset_id===asset.id?shift.id:null,latitude:location.lat,longitude:location.lng,gps_status:location.lat!=null&&location.lng!=null?'OK':'MISSING',description_optional:true};
  if(grease&&b.quantity!=null)number(b.quantity,'Số lượng',{min:Number.MIN_VALUE});
  sqls.push(insert(db,'maintenance_logs',{id,organization_id:a.organization_id,asset_id:asset.id,reported_by:a.profile_id,maintenance_type:grease?'GREASING':'INCIDENT',description:grease?`Bơm mỡ - ${b.type||''} - ${b.reason||''}`:String(b.description||b.issueType).trim(),severity:grease?null:(b.severity||'LOW'),status:grease?'COMPLETED':'REPORTED',metadata:JSON.stringify(metadata),note:b.note||null,client_transaction_id:rec.cid}));type='maintenance_log';result={ISSUE_ID:id,gpsStatus:metadata.gps_status,photoCount:images.length};
 }
 const media=await prepareMedia(env,a,type,id,images);
 try{await db.batch([...sqls,...media.statements,rec.statement(result)]);return ok(result);}catch(e){await media.cleanup();const old=await rec.read();if(old)return ok(old);reject('Giao dịch không được lưu do xung đột.','CONFLICT',409);}
}
