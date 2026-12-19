import {applySecurityHeaders} from './lib/security-headers.server';
type Runtime={fetch:(request:Request,env?:unknown,context?:unknown)=>Response|Promise<Response>};
type Ctx={waitUntil?:(p:Promise<unknown>)=>void};
declare const __BUILD_ID__:string;

/* Invitation pages (/, /rahul-bhaiya …) are the same for everyone who opens the same link, so the rendered HTML is kept in
   Cloudflare's edge cache for a few minutes instead of being rendered on every visit. The cache key carries the build id,
   so a new deploy never serves HTML that points at the previous build's scripts. The API and the hosts' dashboard are
   never cached. */
const PAGE_TTL=300;
function cacheable(request:Request){const u=new URL(request.url);return request.method==='GET'&&!u.pathname.startsWith('/api/')&&u.pathname!=='/guest-dashboard'&&!u.pathname.startsWith('/assets/')&&!(request.headers.get('cookie')||'').includes('wedding_admin=')}

export default {async fetch(request:Request,env:unknown,context:Ctx){try{
 const cache=(globalThis as unknown as {caches?:{default?:Cache}}).caches?.default;
 const key=cacheable(request)&&cache?new Request(new URL(request.url).origin+new URL(request.url).pathname+'?__v='+__BUILD_ID__,{method:'GET'}):null;
 if(key&&cache){const hit=await cache.match(key);if(hit){const r=new Response(hit.body,hit);r.headers.set('Cache-Control','no-cache');r.headers.set('X-Page-Cache','HIT');return applySecurityHeaders(r)}}
 const module=await import('@tanstack/react-start/server-entry');const runtime=(module.default??module) as unknown as Runtime;
 const res=await runtime.fetch(request,env,context);
 if(key&&cache&&res.status===200&&(res.headers.get('content-type')||'').includes('text/html')){
  const body=await res.text();const headers=new Headers(res.headers);headers.delete('set-cookie');
  const stored=new Response(body,{status:200,headers:new Headers(headers)});stored.headers.set('Cache-Control',`public, max-age=0, s-maxage=${PAGE_TTL}`);
  const put=cache.put(key,stored);if(context?.waitUntil)context.waitUntil(put);else await put;
  headers.set('Cache-Control','no-cache');headers.set('X-Page-Cache','MISS');
  return applySecurityHeaders(new Response(body,{status:200,headers}))}
 return applySecurityHeaders(res)
}catch{return applySecurityHeaders(new Response('The website could not load. Please try again.',{status:500,headers:{'Content-Type':'text/plain; charset=utf-8'}}))}}};
