import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import worker from '../runtime/work/dist/server/index.js';
const db=new DatabaseSync(':memory:');
db.exec(await readFile(new URL('../runtime/work/dist/.openai/drizzle/0000_colony_online.sql',import.meta.url),'utf8'));
const DB={prepare(sql){function wrap(args){return {
  bind(...a){return wrap(a)},
  async first(){return db.prepare(sql).get(...args)??null},
  async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}},
};}return wrap([])}};
async function request(route,body,token){
 const res=await worker.fetch(new Request('https://test.invalid/api/rooms'+route,
   {method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'content-type':'application/json'}),...(token?{authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)}),{DB});
 return [res.status,res.status===204?null:await res.json()];
}
const starts={};
const posted=(url,body,token)=>request(url,body,token);
const opened=(url,token)=>request(url,undefined,token);
const choose={mode:'domination',size:'medium',players:4,bots:['leafcutters',null]};
assert.equal((await posted('',{...choose,size:'small'}))[0],400);
assert.equal((await posted('',{...choose,bots:[false]}))[0],400);
assert.equal((await posted('',{...choose,players:5}))[0],400);
const [code,host]=await posted('',choose);
assert.equal(code,201,JSON.stringify(host));assert.match(host.roomId,/^group-dm4-[a-f0-9]{32}$/);
const route='/'+host.roomId;
assert.equal(host.view.lobby.joinedCount,1);
assert.equal((await posted(route+'/start',{},host.seatToken))[0],409);
assert.equal((await posted(route+'/join',{invite:'b'.repeat(48)}))[0],404);
const keys=['a','c','d'].map(c=>c.repeat(48));
const guests=await Promise.all(keys.map(joinKey=>posted(route+'/join',{invite:host.invite,joinKey})));
for(const [status,body] of guests)assert.equal(status,201,JSON.stringify(body));
const seats=[host,...guests.map(x=>x[1])].sort((a,b)=>a.seat.localeCompare(b.seat));
assert.deepEqual(seats.map(x=>x.seat),['col1','col2','col3','col4']);
assert.equal((await posted(route+'/join',{invite:host.invite,joinKey:keys[0]}))[1].seat,guests[0][1].seat);
assert.equal((await posted(route+'/join',{invite:host.invite}))[0],409);
const [,ready]=await opened(route+'?since=0',host.seatToken);
assert.equal(ready.lobby.joinedCount,4);
assert.deepEqual(ready.lobby.bots,choose.bots);
assert(!JSON.stringify(ready).includes('hash'));
assert.equal((await posted(route+'/start',{},seats[2].seatToken))[0],401);
assert.equal((await opened(route+'?since=3','7'.repeat(48)))[0],403);
const [started,view]=await posted(route+'/start',{},host.seatToken);
assert.equal(started,200,JSON.stringify(view));
assert.equal(view.world.flags.no_turn_limit,1);
assert.equal(view.world.colonies.length,6);
assert.equal(view.world.colonies[4].faction_id,'leafcutters');
assert.equal(view.world.colonies[5].faction_id!=='leafcutters',true);
assert.deepEqual(view.world.colonies.map(c=>c.owner_id.split(':')[0]),['human','human','human','human','ai','ai']);
assert.equal((await opened(route+'?since='+view.revision,seats[3].seatToken))[0],204);
const [,seat4]=await opened(route+'?compact=1',seats[3].seatToken);assert.equal(seat4.seat,'col4');
assert(seat4.world.colonies.find(c=>c.id==='col4').members.length);
const [,acted]=await posted(route+'/order',{revision:view.revision,type:'set_auto_brood',payload:{on:true}},seats[2].seatToken);
assert.equal(acted.world.colonies[2].flags.auto_brood,1);
const [,rival]=await opened(route,host.seatToken);
assert(!rival.world.colonies[2].flags.auto_brood);
async function round(revision,turn,eligible){
 let last;
 for(const [i,s] of eligible.entries()){
   const [ok,v]=await posted(route+'/end',{revision},s.seatToken);
   assert.equal(ok,200,JSON.stringify(v)); revision=v.revision;
   assert.equal(v.world.turn,turn+(i===eligible.length-1?1:0));
   assert.equal(v.ready[s.seat],i!==eligible.length-1);
   last=v;
 }
 for(const s of eligible){
    const [,read]=await opened(route,s.seatToken);
    assert.equal(read.world.turn,last.world.turn);
    assert(Object.keys(read.report?.colonies??{}).every(col=>col===s.seat));
 }
 return last;
}
const round2=await round(acted.revision,view.world.turn,seats);
const raw=()=>JSON.parse(db.prepare('SELECT world FROM colony_rooms WHERE id=?').get(host.roomId).world);
const set=w=>db.prepare('UPDATE colony_rooms SET world=? WHERE id=?').run(JSON.stringify(w),host.roomId);
const fixture=raw();fixture.turn=99;set(fixture);
const t100=await round(round2.revision,99,seats);
assert.equal(t100.status,'playing');assert(!t100.world.winner);
const t101=await round(t100.revision,100,seats);
assert.equal(t101.status,'playing');assert(!t101.world.winner);
const after=raw();after.colonies[1].eliminated=true;set(after);
const t102=await round(t101.revision,101,seats.filter((_,i)=>i!==1));
assert.equal(t102.status,'playing');
const win=raw();for(const c of win.colonies.slice(1))c.eliminated=true;set(win);
const ending=await round(t102.revision,102,[seats[0]]);
assert.equal(ending.status,'finished');assert.equal(ending.world.win_reason,'domination');
const [two,h]=await posted('',{mode:'all',size:'small',players:2,bots:[]});assert.equal(two,201);
assert.match(h.roomId,/^group-as2-/);
console.log('Group room: four real seats, two AI, one pinned and one random, concurrent/retried joins, fog-safe per-seat turns, starts only when full, no score cutoff at turn 100, eliminated seat not required, actual Domination win.');
