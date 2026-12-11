export const uid=()=>crypto.randomUUID();
export const now=()=>new Date().toISOString();
export const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export const ok=data=>new Response(JSON.stringify({success:true,data}),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export class ApiError extends Error {constructor(message,code='BAD_REQUEST',status=400){super(message);this.code=code;this.status=status;}}
export const reject=(message,code,status)=>{throw new ApiError(message,code,status);};
export const one=(db,sql,...args)=>db.prepare(sql).bind(...args).first();
export const stmt=(db,sql,...args)=>db.prepare(sql).bind(...args);
export function role(a,allowed){if(!allowed.includes(a.role_code))reject('Bạn không có quyền thực hiện.','FORBIDDEN',403);}
export const admins=['ADMIN','OWNER'];
export const managers=['ADMIN','OWNER','MANAGER'];
export function required(v,label,max=500){const s=String(v??'').trim();if(!s||s.length>max)reject(`${label} không hợp lệ.`);return s;}
export function number(v,label,{min=0,nullable=false}={}){if(v==null||v===''){if(nullable)return null;reject(`Thiếu ${label}.`);}const n=Number(v);if(!Number.isFinite(n)||n<min)reject(`${label} không hợp lệ.`);return n;}
export function phone(v){let p=String(v||'').replace(/[\s.\-()]/g,'');if(p.startsWith('+84'))p='0'+p.slice(3);else if(p.startsWith('84')&&p.length===11)p='0'+p.slice(2);if(!/^0\d{9}$/.test(p))reject('Số điện thoại không hợp lệ.');return p;}
export function password(v){const p=String(v||'');if(p.length<4||p.length>30)reject('Mật khẩu phải từ 4 đến 30 ký tự.');return p;}
export function gps(b){for(const [k,max] of [['lat',90],['lng',180]])if(b[k]!=null&&(!Number.isFinite(Number(b[k]))||Math.abs(Number(b[k]))>max))reject('Tọa độ không hợp lệ.');return {lat:b.lat==null?null:Number(b.lat),lng:b.lng==null?null:Number(b.lng)};}
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
export async function receipt(db,a,action,b){
 const cid=required(b.clientTransactionId,'Mã giao dịch',128),clean={...b};delete clean.token;
 const hash=await digest(JSON.stringify(canonical(clean)));
 const read=()=>one(db,'SELECT request_hash,response FROM request_receipts WHERE account_id=? AND action=? AND client_id=?',a.id,action,cid);
 const check=r=>{if(!r)return null;if(r.request_hash!==hash)reject('Mã giao dịch đã dùng cho nội dung khác.','IDEMPOTENCY_CONFLICT',409);return {...JSON.parse(r.response),DUPLICATE:true};};
 const existing=check(await read());
 return {cid,existing,read:async()=>check(await read()),statement:result=>stmt(db,'INSERT INTO request_receipts(account_id,action,client_id,request_hash,response) VALUES(?,?,?,?,?)',a.id,action,cid,hash,JSON.stringify(result))};
}
export function insert(db,table,values){const keys=Object.keys(values);return stmt(db,`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`,...keys.map(k=>values[k]));}
