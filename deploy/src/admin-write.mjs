import bcrypt from 'bcryptjs';
import {uid,now,one,stmt,insert,ok,reject,role,admins,managers,required,number,phone,password} from './shared.mjs';
const roleCodes=['ADMIN','MANAGER','DRIVER','OPERATOR','VIEWER','USER'];
export async function adminWrite(db,a,slug,action,b){
 const account=slug==='nghi-son-account-api',users=['nghi-son-users-api','nghi-son-admin-api'].includes(slug);
 if(account&&action==='change-password'){
  const next=password(b.newPassword);if(!await bcrypt.compare(String(b.oldPassword||''),a.password_hash))reject('Mật khẩu cũ không đúng.','INVALID_PASSWORD');
  const hash=await bcrypt.hash(next,10);
  // Revocation and hash replacement commit together. The next request must log in.
  await db.batch([stmt(db,'UPDATE app_accounts SET password_hash=?,updated_at=? WHERE id=? AND organization_id=?',hash,now(),a.id,a.organization_id),stmt(db,'DELETE FROM app_sessions WHERE account_id=?',a.id)]);return ok(true);
 }
 if(users&&action.startsWith('user/')){
  role(a,admins);
  if(action==='user/create'){
   const p=phone(b.phone),fullName=required(b.fullName,'Họ tên',200),pin=password(b.password||b.pin),r=String(b.roleCode||'USER').toUpperCase();
   if(!roleCodes.includes(r))reject('Vai trò không hợp lệ.');
   if(await one(db,'SELECT id FROM app_accounts WHERE phone=?',p))reject('Số điện thoại đã tồn tại.','DUPLICATE',409);
   const profileId=uid(),hash=await bcrypt.hash(pin,10);
   try{await db.batch([insert(db,'profiles',{id:profileId,full_name:fullName,phone:p,email:b.email||null,job_title:b.jobTitle||null,is_active:1}),insert(db,'organization_memberships',{id:uid(),organization_id:a.organization_id,profile_id:profileId,role_code:r,is_active:1}),insert(db,'app_accounts',{id:uid(),organization_id:a.organization_id,profile_id:profileId,phone:p,password_hash:hash,role_code:r,is_active:1})]);}catch{reject('Tài khoản trùng hoặc dữ liệu không hợp lệ.','CONFLICT',409);}
   return ok({id:profileId,fullName,phone:p,roleCode:r});
  }
  const pid=required(b.profileId,'Người dùng',80),target=await one(db,'SELECT * FROM app_accounts WHERE profile_id=? AND organization_id=?',pid,a.organization_id);
  if(!target)reject('Không tìm thấy tài khoản.','NOT_FOUND',404);
  if(target.role_code==='OWNER'&&a.role_code!=='OWNER')reject('Chỉ chủ sở hữu được sửa tài khoản này.','FORBIDDEN',403);
  if(action==='user/toggle'){
   if(typeof b.isActive!=='boolean')reject('Trạng thái không hợp lệ.');if(pid===a.profile_id&&!b.isActive)reject('Không thể tự khóa tài khoản đang đăng nhập.');
   if(target.role_code==='OWNER'&&!b.isActive)reject('Không khóa chủ sở hữu qua chức năng này.');
   const value=Number(b.isActive),sqls=[stmt(db,'UPDATE profiles SET is_active=? WHERE id=? AND EXISTS(SELECT 1 FROM organization_memberships m WHERE m.profile_id=profiles.id AND m.organization_id=?)',value,pid,a.organization_id),stmt(db,'UPDATE organization_memberships SET is_active=? WHERE profile_id=? AND organization_id=?',value,pid,a.organization_id),stmt(db,'UPDATE app_accounts SET is_active=?,updated_at=? WHERE id=?',value,now(),target.id)];
   if(!b.isActive)sqls.push(stmt(db,'DELETE FROM app_sessions WHERE account_id=?',target.id));await db.batch(sqls);return ok(true);
  }
  if(action==='user/reset-password'){
   const hash=await bcrypt.hash(password(b.newPassword),10);await db.batch([stmt(db,'UPDATE app_accounts SET password_hash=?,updated_at=? WHERE id=? AND organization_id=?',hash,now(),target.id,a.organization_id),stmt(db,'DELETE FROM app_sessions WHERE account_id=?',target.id)]);return ok(true);
  }
  if(action==='user/update-role'){
   const r=String(b.roleCode||'').toUpperCase();if(!roleCodes.includes(r))reject('Vai trò không hợp lệ.');if(target.role_code==='OWNER'||pid===a.profile_id)reject('Không thay đổi vai trò chủ sở hữu hoặc chính mình qua chức năng này.');
   await db.batch([stmt(db,'UPDATE organization_memberships SET role_code=? WHERE profile_id=? AND organization_id=?',r,pid,a.organization_id),stmt(db,'UPDATE app_accounts SET role_code=?,updated_at=? WHERE id=?',r,now(),target.id),stmt(db,'DELETE FROM app_sessions WHERE account_id=?',target.id)]);return ok(true);
  }
 }
 if(slug==='nghi-son-admin-api'){
  role(a,admins);
  if(action==='vehicle/add'){
   const plate=required(b.plateNumber,'Biển số',40).toUpperCase().replace(/\s+/g,''),type=String(b.assetType||'TRUCK').toUpperCase();if(!['TRUCK','CAR','MACHINE','EQUIPMENT','OTHER'].includes(type))reject('Loại phương tiện không hợp lệ.');
   const code='XE-'+plate.replace(/[^A-Z0-9]/g,'');if(code==='XE-')reject('Biển số không hợp lệ.');
   const current=number(b.currentMeter,'Chỉ số',{nullable:true}),asset={id:uid(),organization_id:a.organization_id,asset_type:type,code,name:b.name||`Xe ${plate}`,plate_number:plate,brand:b.brand||null,model:b.model||null,current_meter:current==null?null:String(current),meter_unit:['MACHINE','EQUIPMENT'].includes(type)?'HOUR':'KM',status:'ACTIVE'};
   try{await insert(db,'assets',asset).run();}catch{reject('Biển số hoặc mã xe đã tồn tại.','DUPLICATE',409);}return ok(asset);
  }
  if(action==='route/add'){
   const distance=number(b.distanceKm,'Khoảng cách',{nullable:true}),r={id:uid(),organization_id:a.organization_id,code:'TUYEN-'+uid().slice(0,8).toUpperCase(),name:required(b.name,'Tên tuyến'),origin:required(b.origin,'Điểm đi'),destination:required(b.destination,'Điểm đến'),distance_km:distance==null?null:String(distance),default_cargo_type:b.defaultCargoType||null,is_active:1};await insert(db,'routes',r).run();return ok(r);
  }
  if(action==='work-type/add'){
   const sort=number(b.sortOrder??0,'Thứ tự');if(!Number.isInteger(sort))reject('Thứ tự phải là số nguyên.');const r={id:uid(),organization_id:a.organization_id,code:'CV-'+uid().slice(0,8).toUpperCase(),name:required(b.name,'Loại công việc'),description:b.description||null,sort_order:sort,is_active:1};await insert(db,'work_types',r).run();return ok(r);
  }
  if(action==='trip/create'){
   const vehicle=await one(db,"SELECT * FROM assets WHERE id=? AND organization_id=? AND status='ACTIVE' AND asset_type IN ('TRUCK','CAR')",String(b.vehicleId||''),a.organization_id);if(!vehicle)reject('Không tìm thấy xe hợp lệ.','NOT_FOUND',404);
   if(b.driverProfileId&&!await one(db,"SELECT id FROM app_accounts WHERE profile_id=? AND organization_id=? AND is_active=1 AND role_code IN ('DRIVER','ADMIN','OWNER')",String(b.driverProfileId),a.organization_id))reject('Tài xế không hợp lệ.');
   let route=null;if(b.routeId){route=await one(db,'SELECT * FROM routes WHERE id=? AND organization_id=? AND is_active=1',String(b.routeId),a.organization_id);if(!route)reject('Tuyến không hợp lệ.');}
   const date=b.tripDate||new Date(Date.now()+7*3600000).toISOString().slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date)))reject('Ngày không hợp lệ.');
   const quantity=number(b.quantity,'Khối lượng',{nullable:true}),distance=number(b.distanceKm??route?.distance_km,'Khoảng cách',{nullable:true});
   const r={id:uid(),organization_id:a.organization_id,vehicle_id:vehicle.id,driver_profile_id:b.driverProfileId||null,route_id:route?.id||null,trip_date:date,origin:route?.origin||b.origin||null,destination:route?.destination||b.destination||null,cargo_type:b.cargoType||route?.default_cargo_type||null,quantity:quantity==null?null:String(quantity),quantity_unit:b.quantityUnit||null,distance_km:distance==null?null:String(distance),status:'PLANNED',note:b.note||null,created_by:a.profile_id,client_transaction_id:b.clientTransactionId||null};
   try{await insert(db,'transport_trips',r).run();}catch{reject('Giao dịch bị trùng hoặc xung đột.','CONFLICT',409);}return ok(r);
  }
 }
 if((slug==='nghi-son-maintenance-api'&&['update-status','repair/create'].includes(action))||(slug==='nghi-son-api'&&action==='issue/update')){
  role(a,managers);
  if(action==='repair/create'){
   const asset=await one(db,"SELECT id FROM assets WHERE id=? AND organization_id=? AND status='ACTIVE'",String(b.assetId||''),a.organization_id);if(!asset)reject('Không tìm thấy xe/máy.','NOT_FOUND',404);
   if(b.issueId&&!await one(db,"SELECT id FROM maintenance_logs WHERE id=? AND organization_id=? AND asset_id=? AND maintenance_type='INCIDENT'",String(b.issueId),a.organization_id,asset.id))reject('Sự cố không hợp lệ.');
   const amount=number(b.actualAmount,'Chi phí',{nullable:true}),id=uid();await insert(db,'maintenance_logs',{id,organization_id:a.organization_id,asset_id:asset.id,reported_by:a.profile_id,maintenance_type:'REPAIR',description:required(b.description,'Nội dung sửa chữa'),status:'REPORTED',vendor:b.vendor||null,actual_amount:amount==null?null:String(amount),note:b.note||null,metadata:JSON.stringify({issue_id:b.issueId||null})}).run();return ok({id,status:'REPORTED',statusLabel:'Tạo mới'});
  }
  const id=required(b.id||b.issueId,'Bản ghi',80),status=String(b.status||'');if(!['REPORTED','COMPLETED','CANCELLED'].includes(status))reject('Trạng thái không hợp lệ.');if(status==='CANCELLED')required(b.note,'Lý do hủy');
  const r=await stmt(db,"UPDATE maintenance_logs SET status=?,completed_at=?,approver_profile_id=?,approved_at=?,note=COALESCE(?,note),updated_at=? WHERE id=? AND organization_id=? AND maintenance_type IN ('INCIDENT','REPAIR') RETURNING id",status,status==='COMPLETED'?now():null,a.profile_id,now(),b.note||null,now(),id,a.organization_id).all();if(!r.results.length)reject('Không tìm thấy bản ghi.','NOT_FOUND',404);return ok(action==='issue/update'?true:{id,status,statusLabel:{REPORTED:'Tạo mới',COMPLETED:'Hoàn thành',CANCELLED:'Đã hủy'}[status]});
 }
 return null;
}
