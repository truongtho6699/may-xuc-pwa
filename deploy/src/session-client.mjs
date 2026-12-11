export function sessionAwareFetch(fetchImpl,base,storage,onExpired){
 let expired=false;
 return async(input,init)=>{
  const response=await fetchImpl(input,init);
  const url=new URL(typeof input==='string'||input instanceof URL?input:input.url,base);
  const isApp=url.origin===new URL(base).origin&&url.pathname.startsWith('/api/nghi-son-');
  if(response.status===401&&isApp&&url.searchParams.get('action')!=='login'&&storage.getItem('auth_token')&&!expired){
   expired=true;storage.removeItem('auth_token');storage.removeItem('auth_user');onExpired();
  }
  return response;
 };
}
