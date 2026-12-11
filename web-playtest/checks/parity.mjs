// Read both real engines via the shipped offline probe. No user save files.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

const inRuntime=file=>import(pathToFileURL(process.cwd()+'/'+file));
const {browser,worker,web}=await inRuntime('release-wide-maps/probe.mjs');
const {default:server}=await inRuntime('dist/server/index.js');
const seats=[{owner:'human:1',faction:'carpenter_ants'},{owner:'human:2',faction:'red_ants'}];
const fresh=s=>s.newMatch(7,undefined,seats);
const roster=c=>Array.from(c.living(),a=>a.caste).sort();
const current=roster(fresh(browser).colonies.col1);
assert.equal(current.filter(c=>c==='timber_worker').length,8);
assert(!current.includes('worker'));
assert.deepEqual(roster(fresh(worker).colonies.col1),current);

// Derive a pre-Timber record at runtime and feed the same bytes into both loaders.
const fixture=JSON.parse(JSON.stringify(fresh(worker).toJSON()));
const old=fixture.colonies.find(c=>c.id==='col1').members.find(a=>a.caste==='timber_worker');
old.caste='worker';
old.data.job='forage';
old.data.cargo={resource:'material',amount:2};
const bytes=JSON.stringify(fixture);
for(const engine of [browser,worker]){
  const colony=engine.World.fromJSON(JSON.parse(bytes)).colonies.col1;
  assert.deepEqual(roster(colony),current);
  const restored=colony.living().find(m=>m.id===old.id);
  assert.equal(restored.caste,'timber_worker');
  assert.equal(restored.data.job,'forage');
  assert.equal(restored.data.cargo.amount,2);
}

// Include the authenticated, compact wire format. A server-only regression
// must fail even if both local simulation exports still agree.
const db=new DatabaseSync(':memory:');
db.exec(readFileSync('dist/.openai/drizzle/0000_colony_online.sql','utf8'));
const DB={prepare(sql){
  const stmt=db.prepare(sql);
  return {bind(...args){return {
    first:()=>stmt.get(...args)??null,
    run:()=>({success:true,meta:{changes:stmt.run(...args).changes}})
  }}};
}};
async function request(url,body,token,expected){
  const headers={'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const res=await server.fetch(new Request('http://local.test/api/rooms'+url+'?compact=1',{
    method:body?'POST':'GET',headers,body:JSON.stringify(body)
  }),{DB});
  if(expected)return assert.equal(res.status,expected);
  assert(res.ok,'Local room response '+res.status);
  return res.json();
}
try{
  const a=await request('',{faction:seats[0].faction}),url='/'+a.roomId;
  const b=await request(url+'/join',{faction:seats[1].faction,invite:a.invite});
  const expand=web(1298).expandSeatView;
  const view=expand(await request(url,undefined,a.seatToken));
  const me=browser.World.fromJSON(view.world).colonies[view.seat];
  assert.deepEqual(roster(me),current);
  const one=expand(await request(url+'/end',{revision:view.revision},a.seatToken));
  assert.equal(one.world.turn,view.world.turn);
  assert(one.ready[a.seat]);
  const two=expand(await request(url+'/end',{revision:one.revision},b.seatToken));
  assert.equal(two.world.turn,view.world.turn+1);
  assert.deepEqual(Object.keys(two.report.colonies),[b.seat]);
  // Expire disposable records, leaving the real TTL and seat checks intact.
  const waiting=await request('',{faction:seats[0].faction});
  db.exec('UPDATE colony_rooms SET expires_at=0');
  await request('/'+waiting.roomId+'/join',{invite:waiting.invite},undefined,404);
  await request(url,undefined,a.seatToken,403);
  await request(url+'/end',{revision:two.revision},b.seatToken,403);
  console.log('Expired invite, seat and write rejected.');
  console.log('Parity passed: Carpenter start, legacy cargo and job, compact room roster and two-seat round.');
}finally{db.close()}
