import { bindings } from './bindings.server';
import { z } from 'zod';
import { WEDDING, COUPLE, EVENT_KEYS, CITIES } from '../wedding.config';

const enc=new TextEncoder();
const dateSchema=z.string().max(10).refine(v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v),'Enter a valid arrival date');
const schema=z.object({submissionKey:z.string().uuid(),name:z.string().trim().min(2).max(100),phone:z.string().trim().max(25).regex(/^[+\d ()-]*$/),attendance:z.enum(['yes','no','maybe']),partySize:z.number().int().min(0).max(30),events:z.array(z.string().refine(v=>EVENT_KEYS.includes(v))).max(EVENT_KEYS.length),arrivalDate:dateSchema,arrivalTime:z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/),arrivalPlace:z.string().refine(v=>['','Other',...CITIES].includes(v)),notes:z.string().trim().max(1000),consent:z.literal(true),company:z.string().max(200).optional()}).superRefine((v,c)=>{if(v.attendance!=='no'&&(v.partySize<1||!v.events.length))c.addIssue({code:'custom',message:'Choose a function and enter your guest count.'});if(v.arrivalTime&&!v.arrivalDate)c.addIssue({code:'custom',message:'Choose an arrival date as well as time.'});});
function json(body:unknown,status=200,headers:Record<string,string>={}){return Response.json(body,{status,headers:{'Cache-Control':'no-store',...headers}})}
function db(){const v=bindings().DB;if(!v)throw new Error('Storage not configured');return v}
function secret(){const v=bindings().WEDDING_ADMIN_KEY;if(!v)throw new Error('Admin access not configured');return v}
function b64(bytes:Uint8Array){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'')}
function unb64(s:string){const v=s.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(v.padEnd(Math.ceil(v.length/4)*4,'=')),c=>c.charCodeAt(0))}
async function key(s:string){return crypto.subtle.importKey('raw',enc.encode(s),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function sign(s:string){return b64(new Uint8Array(await crypto.subtle.sign('HMAC',await key(secret()),enc.encode(s))))}
async function verify(s:string,sig:string){try{return await crypto.subtle.verify('HMAC',await key(secret()),unb64(sig),enc.encode(s))}catch{return false}}
async function authorized(r:Request){const token=(r.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('wedding_admin='))?.slice(14);if(!token)return false;const parts=token.split('.');if(parts.length!==3||Number(parts[0])<Date.now())return false;return verify(parts[0]+'.'+parts[1],parts[2])}
async function rate(r:Request,type:string,max:number){const ip=r.headers.get('cf-connecting-ip')||'unknown';const digest=await crypto.subtle.digest('SHA-256',enc.encode(ip+'|'+(bindings().WEDDING_ADMIN_KEY||'wedding-rsvp')));const window=Math.floor(Date.now()/600000);const bucket=type+':'+b64(new Uint8Array(digest))+':'+window;const row=await db().prepare('INSERT INTO wedding_rate_limits(bucket,hits,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits').bind(bucket,Date.now()+1200000).first<{hits:number}>();await db().prepare('DELETE FROM wedding_rate_limits WHERE expires < ?').bind(Date.now()).run();return (row?.hits??max+1)<=max}
async function boundedBody(r:Request){if(!r.headers.get('content-type')?.includes('application/json'))throw new Error('Expected JSON');const reader=r.body?.getReader();if(!reader)throw new Error('Empty body');const chunks:Uint8Array[]=[];let size=0;while(true){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>12000){await reader.cancel();throw new Error('Request too large')}chunks.push(v.value)}const all=new Uint8Array(size);let at=0;for(const c of chunks){all.set(c,at);at+=c.length}return JSON.parse(new TextDecoder().decode(all))}
export async function weddingPost(request:Request){try{
 const origin=request.headers.get('origin');if(!origin||origin!==new URL(request.url).origin)return json({error:'Request origin not allowed'},403);
 let body;try{body=await boundedBody(request)}catch{return json({error:'Invalid request'},400)}
 if(body.action==='login'){
  if(!await rate(request,'login',8))return json({error:'Too many attempts. Please wait ten minutes.'},429);
  if(typeof body.password!=='string'||body.password.length<8||body.password.length>200)return json({error:'Incorrect access code'},401);
  const check=await crypto.subtle.sign('HMAC',await key(secret()),enc.encode('wedding-admin-access'));
  if(!await crypto.subtle.verify('HMAC',await key(body.password),check,enc.encode('wedding-admin-access')))return json({error:'Incorrect access code'},401);
  const payload=String(Date.now()+86400000)+'.'+crypto.randomUUID();return json({ok:true},200,{'Set-Cookie':`wedding_admin=${payload}.${await sign(payload)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400`});
 }
 if(body.action==='logout')return json({ok:true},200,{'Set-Cookie':'wedding_admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0'});
 if(body.action!=='rsvp')return json({error:'Unknown action'},400);
 if(!await rate(request,'rsvp',20))return json({error:'Too many submissions. Please wait ten minutes.'},429);
 const parsed=schema.safeParse(body);if(!parsed.success)return json({error:parsed.error.issues[0]?.message||'Please check your details'},400);const v=parsed.data;
 if(v.company)return json({error:'Please reload the form and try again'},400);
 const events=Array.from(new Set(v.events));const size=v.attendance==='no'?0:v.partySize;
 const id=crypto.randomUUID();
 const inserted=await db().prepare('INSERT INTO wedding_rsvps(id,submission_key,guest_name,phone,attendance,party_size,events,arrival_date,arrival_time,arrival_place,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(submission_key) DO NOTHING').bind(id,v.submissionKey,v.name,v.phone,v.attendance,size,JSON.stringify(v.attendance==='no'?[]:events),v.attendance==='no'?'':v.arrivalDate,v.attendance==='no'?'':v.arrivalTime,v.attendance==='no'?'':v.arrivalPlace,v.notes).run();
 const record=await db().prepare('SELECT id FROM wedding_rsvps WHERE submission_key=?').bind(v.submissionKey).first<{id:string}>();
 // a copy of each new RSVP in Google Sheets (an Apps Script web app); it never holds up or fails the RSVP itself
 const sheets=bindings().SHEETS_URL;if(sheets&&(inserted.meta?.changes??0)>0){const label={yes:'Attending',no:'Not attending',maybe:'Not sure yet'}[v.attendance];const no=v.attendance==='no';try{await fetch(sheets,{method:'POST',headers:{'Content-Type':'application/json'},redirect:'follow',signal:AbortSignal.timeout(6000),body:JSON.stringify({token:bindings().SHEETS_TOKEN||'',time:new Date().toISOString(),name:v.name,phone:v.phone,response:label,guests:size,functions:no?'':events.map(e=>e[0].toUpperCase()+e.slice(1)).join(', '),arrival_date:no?'':v.arrivalDate,arrival_time:no?'':v.arrivalTime,arrival_place:no?'':v.arrivalPlace,notes:v.notes,reference:record?.id})})}catch{/* the RSVP is saved; the sheet can be refilled from the dashboard's CSV */}}
 const msg=whatsappMessage({name:v.name,phone:v.phone,attendance:v.attendance,size,events,arrivalDate:v.arrivalDate,arrivalTime:v.arrivalTime,arrivalPlace:v.arrivalPlace,notes:v.notes});
 return json({ok:true,id:record?.id,whatsappUrl:WEDDING.whatsappNumber?`https://wa.me/${WEDDING.whatsappNumber}?text=${encodeURIComponent(msg)}`:undefined});
 }catch{return json({error:'We could not save the response right now. Please try again.'},503)}}
/* The WhatsApp message a guest sends after their RSVP: warm and short. Functions by name only (the hosts know where and
   when each one is), the arrival written the way people say it, and blank details left out. */
const FUNCTION_NAMES:Record<string,string>=Object.fromEntries(WEDDING.events.map(e=>[e.key,e.title]));
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function listAnd(items:string[]){return items.length<2?items.join(''):items.slice(0,-1).join(', ')+' & '+items[items.length-1]}
function niceDate(d:string){const [y,m,day]=d.split('-').map(Number);return y&&m&&day?`${day} ${MONTHS[m-1]}`:d}
function niceTime(t:string){const [h,m]=t.split(':').map(Number);if(Number.isNaN(h)||Number.isNaN(m))return t;return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`}
export function whatsappMessage(v:{name:string;phone:string;attendance:'yes'|'no'|'maybe';size:number;events:string[];arrivalDate:string;arrivalTime:string;arrivalPlace:string;notes:string}){
 const solo=v.size<=1;const coming=v.attendance!=='no';
 const lead={yes:solo?'Count me in for your wedding 💐':'Count us in for your wedding 💐',maybe:solo?"I'm trying my best to make it 🤞":"We're trying our best to make it 🤞",no:"Sorry I can't make it, but sending you lots of love and blessings 💐"}[v.attendance];
 const close={yes:"Can't wait to celebrate with you! "+WEDDING.hashtag,maybe:'Will confirm soon! '+WEDDING.hashtag,no:WEDDING.hashtag}[v.attendance];
 const arrival=[v.arrivalDate?niceDate(v.arrivalDate):'',v.arrivalTime?niceTime(v.arrivalTime):''].filter(Boolean).join(', ');
 const details=[
  `👤 ${v.name}${coming?` · ${v.size} ${v.size===1?'guest':'guests'}`:''}`,
  coming&&v.events.length?`🪔 ${listAnd(v.events.map(e=>FUNCTION_NAMES[e]))}`:'',
  coming?`🚗 ${arrival?'Arriving '+arrival:'Arrival to be confirmed'}${v.arrivalPlace?' · '+v.arrivalPlace:''}`:'',
  v.phone?`📞 ${v.phone}`:'',
  v.notes?`📝 ${v.notes}`:'',
 ].filter(Boolean);
 return [`Hi ${COUPLE}! 🎉`,lead,'',...details,'',close].join('\n');
}
function csvCell(v:unknown){let s=String(v??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
export async function weddingGet(request:Request){try{if(!await authorized(request))return json({error:'Please sign in'},401);const u=new URL(request.url);if(u.searchParams.get('session')==='1')return json({ok:true});
 const summary=await db().prepare("SELECT COUNT(*) responses, SUM(CASE WHEN attendance='yes' THEN party_size ELSE 0 END) guests, SUM(CASE WHEN attendance='yes' THEN 1 ELSE 0 END) attending, SUM(CASE WHEN attendance='no' THEN 1 ELSE 0 END) declined, SUM(CASE WHEN attendance='maybe' THEN 1 ELSE 0 END) tentative, SUM(CASE WHEN attendance='yes' AND arrival_date='' THEN 1 ELSE 0 END) arrival_pending FROM wedding_rsvps").first();
 const events=await db().prepare("SELECT j.value event,SUM(r.party_size) guests FROM wedding_rsvps r,json_each(r.events) j WHERE r.attendance='yes' GROUP BY j.value").all();
 const arrivals=await db().prepare("SELECT arrival_date,arrival_place,SUM(party_size) guests FROM wedding_rsvps WHERE attendance='yes' AND arrival_date<>'' GROUP BY arrival_date,arrival_place ORDER BY arrival_date LIMIT 200").all();
 const page=Math.min(10000,Math.max(0,parseInt(u.searchParams.get('page')||'0')||0));const attendance=u.searchParams.get('attendance')||'';const search=(u.searchParams.get('search')||'').slice(0,100);const filter=['yes','no','maybe'].includes(attendance)?attendance:'';
 const where=' WHERE (? = \'\' OR attendance=?) AND (?=\'\' OR guest_name LIKE ? OR phone LIKE ?)';const values=[filter,filter,search,'%'+search+'%','%'+search+'%'];
 const count=await db().prepare('SELECT COUNT(*) n FROM wedding_rsvps'+where).bind(...values).first<{n:number}>();
 const rows=await db().prepare('SELECT id,guest_name,phone,attendance,party_size,events,arrival_date,arrival_time,arrival_place,notes,created_at FROM wedding_rsvps'+where+' ORDER BY created_at DESC LIMIT ? OFFSET ?').bind(...values,u.searchParams.has('csv')?10000:50,u.searchParams.has('csv')?0:page*50).all<Record<string,unknown>>();
 if(u.searchParams.has('csv')){const fields=['guest_name','phone','attendance','party_size','events','arrival_date','arrival_time','arrival_place','notes','created_at'];const csv='\uFEFF'+[fields.map(csvCell).join(','),...rows.results.map(r=>fields.map(f=>csvCell(r[f])).join(','))].join('\r\n');return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="wedding-rsvps.csv"','Cache-Control':'no-store'}})}
 return json({rows:rows.results,total:count?.n||0,page,summary,events:events.results,arrivals:arrivals.results});
 }catch{return json({error:'Guest list is temporarily unavailable'},503)}}
