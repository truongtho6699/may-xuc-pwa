import {uid,digest,insert,reject,one,managers,stmt} from './shared.mjs';
function decodeImage(value){
 if(typeof value!=='string'||value.length>14*1024*1024)reject('Ảnh quá lớn.','PHOTO_TOO_LARGE',413);
 const text=value.includes(',')?value.slice(value.indexOf(',')+1):value;let raw;
 try{raw=atob(text);}catch{reject('Ảnh không đúng mã base64.','INVALID_PHOTO');}
 if(!raw.length||raw.length>10*1024*1024)reject('Ảnh rỗng hoặc vượt 10 MiB.','PHOTO_TOO_LARGE',413);
 const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));let mime=null;
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)mime='image/jpeg';
 else if(bytes[0]===137&&raw.slice(1,4)==='PNG'&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10)mime='image/png';
 else if(raw.slice(0,4)==='RIFF'&&raw.slice(8,12)==='WEBP')mime='image/webp';
 if(!mime)reject('Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP.','INVALID_PHOTO');return {bytes,mime};
}
export async function prepareMedia(env,a,type,entityId,images){
 if(!images.length)return {statements:[],cleanup:async()=>{}};
 if(!env.MEDIA)reject('Chưa cấu hình kho ảnh.','STORAGE_NOT_READY',503);
 if(images.length>6)reject('Tối đa 6 ảnh mỗi giao dịch.');
 const decoded=images.map(({label,value})=>({label,...decodeImage(value)}));if(decoded.reduce((s,v)=>s+v.bytes.length,0)>12*1024*1024)reject('Tổng dung lượng ảnh vượt 12 MiB.','PHOTO_TOO_LARGE',413);
 const keys=[],statements=[];const cleanup=async()=>{if(keys.length){await env.MEDIA.delete(keys);await env.DB.batch(keys.map(key=>stmt(env.DB,'DELETE FROM pending_media WHERE object_key=?',key)));}};
 try{for(const {label,bytes,mime} of decoded){
  const id=uid(),key=`${a.organization_id}/${type}/${entityId}/${id}`,checksum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  await insert(env.DB,'pending_media',{object_key:key,organization_id:a.organization_id}).run();keys.push(key);await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:mime}});
  statements.push(insert(env.DB,'attachments',{id,organization_id:a.organization_id,module_code:'OPERATIONS',entity_type:type,entity_id:entityId,storage_provider:'R2',storage_bucket:'nghi-son-media',storage_path:key,file_name:label+'.'+mime.split('/')[1],mime_type:mime,file_size:bytes.length,uploaded_by:a.profile_id,upload_status:'UPLOADED',checksum}));
  statements.push(stmt(env.DB,'DELETE FROM pending_media WHERE object_key=?',key));
 }}catch(e){await cleanup();throw e;}
 return {statements,cleanup};
}
// Recovery hook for interrupted uploads. No cron is deployed automatically.
// Committed attachments are excluded even if an old pending marker survived.
export async function cleanupPendingMedia(env,organizationId){
 const {results}=await env.DB.prepare("SELECT object_key FROM pending_media p WHERE organization_id=? AND julianday(created_at)<julianday('now','-1 day') AND NOT EXISTS(SELECT 1 FROM attachments a WHERE a.storage_path=p.object_key AND a.storage_provider='R2') LIMIT 100").bind(organizationId).all();
 for(const row of results){await env.MEDIA.delete(row.object_key);await env.DB.prepare('DELETE FROM pending_media WHERE object_key=?').bind(row.object_key).run();}
 return results.length;
}
export async function readMedia(env,a,id){
 const meta=await one(env.DB,'SELECT * FROM attachments WHERE id=? AND organization_id=? AND storage_provider=\'R2\' AND upload_status=\'UPLOADED\'',String(id||''),a.organization_id);
 if(!meta||(!managers.includes(a.role_code)&&meta.uploaded_by!==a.profile_id))reject('Không tìm thấy tệp.','NOT_FOUND',404);
 const object=await env.MEDIA.get(meta.storage_path);if(!object)reject('Không tìm thấy nội dung tệp.','NOT_FOUND',404);
 return new Response(object.body,{headers:{'Content-Type':meta.mime_type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'inline'}});
}
