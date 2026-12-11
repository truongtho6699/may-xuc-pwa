// Local preview compatibility: existing UI calculates some KPIs from events.
// Collect pages without changing UI markup or production assets; fail visibly
// rather than silently truncate an excessively broad range.
export function pagedHistoryFetch(fetchImpl,base){
 return async function(input,init){
  const url=new URL(typeof input==='string'||input instanceof URL?input:input.url,base);
  const method=init?.method||(typeof input==='object'?input.method:null)||'GET';
  const eligible=url.origin===new URL(base).origin&&url.pathname==='/api/nghi-son-history-api'&&method==='GET'&&(url.searchParams.get('action')||'history')==='history'&&!url.searchParams.has('offset')&&!url.searchParams.has('limit');
  const response=await fetchImpl(input,init);if(!eligible||!response.ok)return response;
  const body=await response.clone().json();if(!body.success||!body.data?.pagination?.hasMore)return response;
  const data=body.data,events=[...data.events];let page=data.pagination;
  if(page.total>10000)return new Response(JSON.stringify({success:false,message:'Khoảng thời gian quá rộng. Vui lòng chọn tuần hoặc tháng để tải Nhật ký.'}),{status:413,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  const seen=new Set(events.map(e=>`${e.type}:${e.id}`));
  let pages=1;while(page.hasMore){
   if(++pages>50)throw Error('Khoảng Nhật ký quá rộng. Vui lòng thu hẹp thời gian.');
   if(!Number.isSafeInteger(page.nextOffset)||page.nextOffset<=page.offset)throw Error('Phân trang Nhật ký không hợp lệ.');
   url.searchParams.set('offset',String(page.nextOffset));
   const next=await fetchImpl(url.toString(),init),j=await next.json();
   if(!next.ok||!j.success)throw Error(j.message||'Không tải đủ Nhật ký.');
   for(const e of j.data.events){const key=`${e.type}:${e.id}`;if(!seen.has(key)){seen.add(key);events.push(e);}}
   page=j.data.pagination;if(events.length>10000)throw Error('Khoảng Nhật ký quá rộng.');
  }
  data.events=events;data.pagination={...page,offset:0,limit:events.length};
  const headers=new Headers(response.headers);headers.delete('Content-Length');headers.delete('Content-Encoding');
  return new Response(JSON.stringify(body),{status:response.status,headers});
 };
}
