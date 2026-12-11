import {one,ok,reject} from './shared.mjs';
export async function summary(db,a,params){
 const localDay=new Date(Date.now()+7*3600000).toISOString().slice(0,10),from=params.get('from')||localDay,to=params.get('to')||from;
 for(const value of [from,to])if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)reject('Ngày báo cáo không hợp lệ.');if(from>to)reject('Ngày bắt đầu phải trước ngày kết thúc.');
 const own=['DRIVER','OPERATOR','USER','VIEWER'].includes(a.role_code),args=[a.organization_id,from,to,...(own?[a.profile_id]:[])];
 const trips=await one(db,`SELECT count(*) AS n,coalesce(sum(CASE WHEN status='COMPLETED' THEN 1 ELSE 0 END),0) AS completed FROM transport_trips WHERE organization_id=? AND trip_date>=? AND trip_date<=?${own?' AND driver_profile_id=?':''}`,...args);
 const begin=from+'T00:00:00+07:00',end=new Date(Date.parse(to+'T00:00:00+07:00')+86400000).toISOString();
 const vals=[a.organization_id,begin,end,...(own?[a.profile_id]:[])];
 const fuel=await one(db,`SELECT coalesce(sum(CAST(quantity_liters AS REAL)),0) AS liters,coalesce(sum(CAST(total_amount AS REAL)),0) AS amount FROM fuel_logs WHERE organization_id=? AND julianday(fueled_at)>=julianday(?) AND julianday(fueled_at)<julianday(?)${own?' AND operator_profile_id=?':''}`,...vals);
 const issues=await one(db,`SELECT count(*) AS n,coalesce(sum(CASE WHEN status NOT IN ('COMPLETED','CANCELLED','REJECTED') THEN 1 ELSE 0 END),0) AS open FROM maintenance_logs WHERE organization_id=? AND julianday(reported_at)>=julianday(?) AND julianday(reported_at)<julianday(?) AND maintenance_type='INCIDENT'${own?' AND reported_by=?':''}`,...vals);
 return ok({from,to,trips:trips.n,completedTrips:trips.completed,fuelLiters:Number(fuel.liters.toFixed(3)),fuelAmount:Number(fuel.amount.toFixed(2)),issues:issues.n,openIssues:issues.open});
}
