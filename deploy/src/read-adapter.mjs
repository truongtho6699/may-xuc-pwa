import schema from '../migration/source-schema.json' with {type:'json'};
const tables = new Map();
for (const c of schema.columns) { if(!tables.has(c.table_name)) tables.set(c.table_name,new Map()); tables.get(c.table_name).set(c.column_name,c); }
const q = s => {if(!/^[a-z_][a-z_0-9]*$/i.test(s)) throw Error('Invalid identifier'); return '"'+s+'"';};
function split(s) { let depth=0,start=0,out=[]; for(let i=0;i<s.length;i++){if(s[i]==='(')depth++;if(s[i]===')')depth--;if(s[i]===','&&depth===0){out.push(s.slice(start,i));start=i+1;}}out.push(s.slice(start));return out; }
const relations = schema.constraints.filter(c=>c.type==='f'&&!c.definition.includes('auth.users')).map(c=>{
 const m=c.definition.match(/FOREIGN KEY \((\w+)\) REFERENCES (\w+)\((\w+)\)/);return {from:c.table,key:m[1],to:m[2],target:m[3]};
});
export function readAdapter(db,{pageAll=false}={}) {
 const cache=new Map();
 function read(path,init={}){if(init.method&&init.method!=='GET')return execute(path,init);if(!cache.has(path))cache.set(path,execute(path,init));return cache.get(path);}
 async function execute(path, init={}) {
  const [table,query='']=path.split('?'); const cols=tables.get(table);if(!cols)throw Error('Unknown table');
  const p=new URLSearchParams(query); const args=[],where=[];
  function column(k){if(!cols.has(k))throw Error('Unknown column'); return q(k);}
  for(const [k,v] of p){if(['select','order','limit','offset'].includes(k))continue;
   const pos=v.indexOf('.'),op=v.slice(0,pos),value=v.slice(pos+1);let col=column(k);
   if(cols.get(k).data_type==='timestamp with time zone')col=`julianday(${col})`;
   if(cols.get(k).data_type==='numeric')col=`CAST(${col} AS NUMERIC)`;
   const val = value==='true'?1:value==='false'?0:value;
   const placeholder=cols.get(k).data_type==='timestamp with time zone'?'julianday(?)':'?';
   if(op==='in'){const list=value.slice(1,-1).split(',');where.push(`${col} IN (${list.map(()=>'?').join(',')})`);args.push(...list);}
   else if(op==='is'&&value==='null')where.push(`${col} IS NULL`);
   else {const operators={eq:'=',neq:'!=',gt:'>',gte:'>=',lt:'<',lte:'<='};if(!operators[op])throw Error('Unsupported filter');where.push(`${col}${operators[op]}${placeholder}`);args.push(val);}
  }
  if(init.method&&init.method!=='GET') {
   // Source auth touches last_seen_at. No business write is allowed through this adapter.
   const body=JSON.parse(init.body||'{}');
   const touch=table==='app_sessions'?'last_seen_at':table==='sheet_sync_tokens'?'last_used_at':null;
   if(!touch||init.method!=='PATCH'||Object.keys(body).some(k=>k!==touch)||!p.has('id'))throw Error('READ_ONLY_ADAPTER');
   await db.prepare(`UPDATE ${q(table)} SET ${q(touch)}=? WHERE ${where.join(' AND ')}`).bind(body[touch],...args).run();return [];
  }
  let order='';if(p.has('order'))order=' ORDER BY '+split(p.get('order')).map(v=>{const [c,d,n]=v.split('.');return column(c)+(d==='desc'?' DESC':' ASC')+(n==='nullslast'?' NULLS LAST':'');}).join(',');
  let limit=1000;if(p.has('limit')){limit=Number(p.get('limit'));if(!Number.isInteger(limit)||limit<0||limit>1000)throw Error('Invalid limit');}
  const offset=Number(p.get('offset')||0);if(!Number.isSafeInteger(offset)||offset<0)throw Error('Invalid offset');
  const results=[];let cursor=offset;const all=pageAll&&!p.has('limit');
  do{const batch=await db.prepare(`SELECT * FROM ${q(table)}${where.length?' WHERE '+where.join(' AND '):''}${order||' ORDER BY id'} LIMIT ? OFFSET ?`).bind(...args,all?500:limit,cursor).all();results.push(...batch.results);if(!all||batch.results.length<500)break;cursor+=500;if(results.length>=100000)throw Error('Export exceeds safe request size; use offline export');}while(all);
  const selections=split(p.get('select')||'*');
  return Promise.all(results.map(async row=>{
   for(const [k,v] of Object.entries(row)){if(v===null)continue;const type=cols.get(k)?.data_type;if(type==='boolean')row[k]=!!v;else if(type==='jsonb')row[k]=JSON.parse(v);else if(type==='numeric')row[k]=Number(v);}
   const out={};
   for(const s of selections){if(s==='*'){Object.assign(out,row);continue;}const m=s.match(/^([\w:!]+)\((.*)\)$/);if(!m){column(s);out[s]=row[s];continue;}
    const [alias,ref]=m[1].includes(':')?m[1].split(':'):[m[1],m[1]];
    let rel=relations.filter(r=>r.from===table&&(r.to===ref||r.key===ref));
    if(rel.length>1){const preferred={transport_trips:'driver_profile_id',operation_sessions:'operator_profile_id',fuel_logs:'operator_profile_id',maintenance_logs:'reported_by'}[table];rel=rel.filter(r=>r.key===preferred);}
    if(rel.length!==1)throw Error(`Ambiguous relation ${table}.${ref}`);
    const r=rel[0];out[alias]=row[r.key]==null?null:(await read(`${r.to}?${r.target}=eq.${encodeURIComponent(row[r.key])}&select=${encodeURIComponent(m[2])}&limit=1`))[0]||null;
   }return out;
  }));
 }
 return read;
}
