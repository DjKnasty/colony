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
assert.equal((await request('',{faction:'red_ants',mode:'bad',size:'large'}))[0],400);
assert.equal((await request('',{faction:'red_ants',mode:'all',size:'bad'}))[0],400);
for(const [i,[mode,size]] of [['all','small'],['domination','medium'],['trade','large'],['evolution','medium'],['pheromone','small']].entries()){
 const [created,h]=await request('',{faction:'red_ants',mode,size});assert.equal(created,201);
 assert.deepEqual(h.view.lobby,{mode,size,joined:false});assert.equal(h.view.world,null);
 assert.equal((await request('/'+h.roomId+'/start',{},h.seatToken))[0],409);
 const [joined,g]=await request('/'+h.roomId+'/join',{invite:h.invite,faction:'leafcutters'});
 assert.equal(joined,201,JSON.stringify(g));assert.deepEqual(g.view.lobby,{mode,size,joined:true});assert.equal(g.view.world,null);
 assert.equal((await request('/'+h.roomId+'/start',{},g.seatToken))[0],401);
 assert.equal((await request('/'+h.roomId+'/end',{revision:1},g.seatToken))[0],409);
 assert.deepEqual((await request('/'+h.roomId+'?since=0',undefined,h.seatToken))[1].lobby,{mode,size,joined:true});
 assert.equal((await request('/'+h.roomId+'?since=1',undefined,g.seatToken))[0],204);
 const [code,v]=await request('/'+h.roomId+'/start',{},h.seatToken);assert.equal(code,200);
 assert.equal(v.status,'playing');assert.equal(v.revision,2);
 assert.equal(v.world.flags.friend_victory,i||undefined);
 assert.equal(Boolean(v.world.flags.evolution_victory),mode==='all'||mode==='evolution');
 assert.equal(Boolean(v.world.flags.pheromone_victory),mode==='all'||mode==='pheromone');
 starts[size]=v.world.map.surface.length;
 const guest=(await request('/'+h.roomId+'?since=1&compact=1',undefined,g.seatToken))[1];
 assert.equal(guest.revision,2);assert.equal(guest.world.turn,v.world.turn);
 assert.equal((await request('/'+h.roomId+'/start',{},h.seatToken))[1].revision,2);
 const [a,av]=await request('/'+h.roomId+'/end',{revision:2},h.seatToken);assert.equal(a,200);
 const [b,bv]=await request('/'+h.roomId+'/end',{revision:av.revision},g.seatToken);assert.equal(b,200);
 assert.equal(bv.world.turn,v.world.turn+1);
}
assert(starts.large>starts.medium&&starts.medium>starts.small);
const [,legacy]=await request('',{faction:'red_ants'});
const [joined,guest]=await request('/'+legacy.roomId+'/join',{invite:legacy.invite});
assert.equal(joined,201);assert.equal(guest.view.status,'playing');assert(!guest.view.lobby);
console.log('Friend lobby: five modes, three map sizes, host-only start, synchronized turns, existing invites preserved.',starts);
