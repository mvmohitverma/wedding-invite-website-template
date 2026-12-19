import { describe,test,expect,mock,beforeAll } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
const sqlite=new Database(':memory:');
sqlite.exec(readFileSync(new URL('../migrations/0001_wedding_rsvp.sql',import.meta.url),'utf8'));
const adapter={prepare(sql:string){let values:any[]=[];const statement={bind(...v:any[]){values=v;return statement},async first(){return sqlite.query(sql).get(...values)},async all(){return {results:sqlite.query(sql).all(...values)}},async run(){return sqlite.query(sql).run(...values)}};return statement}};
mock.module('../src/lib/bindings.server',()=>({bindings:()=>({DB:adapter,WEDDING_ADMIN_KEY:'local-test-access-code-not-production'})}));
const {WEDDING}=await import('../src/wedding.config');WEDDING.whatsappNumber='910000000000';
const {weddingPost,weddingGet}=await import('../src/lib/wedding.server');
const origin='https://wedding.example';
function post(body:unknown,headers:Record<string,string>={}){return new Request(origin+'/api/wedding',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...headers},body:JSON.stringify(body)})}
const payload={action:'rsvp',submissionKey:crypto.randomUUID(),name:'Test Family',phone:'+910000000000',attendance:'yes',partySize:4,events:['haldi','wedding'],arrivalDate:'2030-01-01',arrivalTime:'15:30',arrivalPlace:'Your City',notes:'=not-a-formula',consent:true,company:''};
let cookie='';
describe('Wedding RSVP privacy and storage',()=>{
 test('anonymous users cannot list guests',async()=>{expect((await weddingGet(new Request(origin+'/api/wedding'))).status).toBe(401)});
 test('cross-origin submission is rejected',async()=>{expect((await weddingPost(post(payload,{Origin:'https://other.example'}))).status).toBe(403)});
 test('invalid attending guest count is rejected',async()=>{expect((await weddingPost(post({...payload,partySize:0}))).status).toBe(400)});
 test('a valid response is saved with WhatsApp draft',async()=>{const r=await weddingPost(post(payload));expect(r.status).toBe(200);const d=await r.json();expect(d.whatsappUrl).toStartWith('https://wa.me/910000000000?text=');const txt=decodeURIComponent(d.whatsappUrl.split('?text=')[1]);expect(txt).toContain('Haldi & Wedding');expect(txt).toContain('4 guests');expect(txt).toContain('3:30 PM');expect(sqlite.query('SELECT COUNT(*) n FROM wedding_rsvps').get()).toEqual({n:1})});
 test('retry does not create duplicate guests',async()=>{await weddingPost(post(payload));expect(sqlite.query('SELECT COUNT(*) n FROM wedding_rsvps').get()).toEqual({n:1})});
 test('declines never contribute a guest count',async()=>{await weddingPost(post({...payload,submissionKey:crypto.randomUUID(),name:'Declined Test',attendance:'no',partySize:8}));expect(sqlite.query("SELECT party_size,events FROM wedding_rsvps WHERE attendance='no'").get()).toEqual({party_size:0,events:'[]'})});
 test('wrong admin code is rejected',async()=>{expect((await weddingPost(post({action:'login',password:'wrong-code'}))).status).toBe(401)});
 test('admin login uses a secure HttpOnly session',async()=>{const r=await weddingPost(post({action:'login',password:'local-test-access-code-not-production'}));expect(r.status).toBe(200);const c=r.headers.get('set-cookie')||'';expect(c).toContain('HttpOnly');expect(c).toContain('Secure');expect(c).toContain('SameSite=Strict');cookie=c.split(';')[0]});
 test('admin summary and function totals are accurate',async()=>{const r=await weddingGet(new Request(origin+'/api/wedding',{headers:{Cookie:cookie}}));const d=await r.json();expect(r.status).toBe(200);expect(d.summary.guests).toBe(4);expect(d.summary.responses).toBe(2);expect(d.summary.declined).toBe(1);expect(d.events).toContainEqual({event:'haldi',guests:4});expect(d.arrivals[0].arrival_place).toBe('Your City')});
 test('CSV export neutralizes spreadsheet formulas',async()=>{const r=await weddingGet(new Request(origin+'/api/wedding?csv=1',{headers:{Cookie:cookie}}));expect(r.status).toBe(200);expect(await r.text()).toContain("'=not-a-formula")});
 test('oversized request is rejected',async()=>{expect((await weddingPost(post({...payload,notes:'x'.repeat(20000)}))).status).toBe(400)});
 test('forged cookie cannot read guest details',async()=>{expect((await weddingGet(new Request(origin+'/api/wedding',{headers:{Cookie:'wedding_admin=9999999999999.fake.fake'}}))).status).toBe(401)});
});
