import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';

const {messages,browser,web}=await import(pathToFileURL(process.cwd()+'/release-wide-maps/probe.mjs'));
const controller=messages.get(1296), exported={},net={};
const dep=id=>({1279:{feedback:{play(){}}},1175:web(1175),1134:browser,1297:net})[id];
const make=vm.runInNewContext('('+controller.factory+')',{
  AbortController,setTimeout(){},clearTimeout(){}
});
make({},dep,dep,dep,{exports:exported},exported,controller.deps);
const freshWorld=()=>browser.newMatch(7,undefined,browser.makeSeats('red_ants',2)).toJSON();
const world=freshWorld();
const member=world.colonies[0].members.find(unit=>unit.caste==='worker'&&unit.layer===0);
const from={q:member.q,r:member.r,layer:member.layer};
const to={...from,q:from.q+1};
const choice={from,to,ids:[member.id]};
const seat={roomId:'test',seat:'col1'};
const view=(revision,options={})=>({
  revision,seat:'col1',status:'playing',ready:{col1:false,col2:false},world:freshWorld(),...options
});
const conflict=()=>Object.assign(new Error('Match changed. Refresh and try again.'),{status:409,roomApi:true});
async function test(name,{type='move_group',payload=choice,fresh=()=>view(2),rejection=conflict,
  after=(_seat,_verb,request)=>({...view(request.revision+1),result:{ok:true}}),count,accepted=false,endRevision}){
  const game=new exported.GameController();
  game.startOnline(seat,view(1));
  const writes=[], snapshots=[];
  const apply=game.applyOnline.bind(game);
  game.applyOnline=(v,...rest)=>{snapshots.push(v.revision);return apply(v,...rest)};
  net.seatOrder=async(s,v,req)=>{
    assert.equal(s,seat);
    writes.push(JSON.parse(JSON.stringify(req)));
    if(writes.length===1)throw rejection();
    return after(s,v,req);
  };
  net.seatView=async(s)=>{assert.equal(s,seat);return fresh()};
  const result=await game.submitOnline('order',{type,payload});
  assert.equal(result?.ok,accepted,name);
  assert.equal(writes.length,count,name);
  if(count===2){
    assert.equal(writes[0].revision,1,name);
    assert.equal(writes[1].revision,2,name);
    assert.deepEqual(writes[1].payload.from,from,name);
    assert.deepEqual(writes[1].payload.to,to,name);
    assert(writes[1].payload.ids.includes(member.id),name);
  }
  if(accepted){
    assert.deepEqual(snapshots,[3],name);
    assert.equal((await game.submitOnline('order',{type,payload})).ok,false,name);
    assert.equal(writes.length,count,name);
  }
  if(endRevision!==undefined)assert.equal(game.onlineRevision,endRevision,name);
  game.stop();
}
await test('two simultaneous scout moves',{count:2,accepted:true});
await test('pin implicit stack to original movers',{payload:{from,to,castes:['worker']},count:2,accepted:true});
await test('two simultaneous queued scout moves',{type:'queue_travel',count:2,accepted:true});
await test('proxy 409',{rejection:()=>Object.assign(Error('gateway'),{status:409,roomApi:false}),count:1});
await test('other authoritative 409',{rejection:()=>Object.assign(Error('Your turn is already submitted'),{status:409,roomApi:true}),count:1});
await test('ambiguous line loss after possible acceptance',{rejection:()=>Error('timeout'),count:1,endRevision:2});
await test('turn advanced',{fresh:()=>{const v=view(2);v.world.turn=2;return v},count:1,endRevision:2});
await test('seat readied',{fresh:()=>view(2,{ready:{col1:true,col2:false}}),count:1,endRevision:2});
await test('selected scout moved by same seat on another tab',{fresh:()=>{const v=view(2);
  v.world.colonies[0].members.find(unit=>unit.id===member.id).q++;return v;
},count:1,endRevision:2});
await test('selected scout defeated',{fresh:()=>{const v=view(2);
  v.world.colonies[0].members.find(unit=>unit.id===member.id).hp=0;return v;
},count:1,endRevision:2});
await test('changed legal path, Worker rejects replay',{after:()=>{throw Object.assign(Error('Move blocked'),{
  status:422,roomApi:true
})},count:2,endRevision:2});
await test('second race should not cause a third request',{after:()=>{throw conflict()},count:2,endRevision:2});
await test('other orders still not auto-replayed',{type:'attack',count:1,endRevision:2});
console.log('Scout race recovery passed: immediate single replay, implicit stack identity, changed turn/seat readiness, stale units, non-replayed edge errors and final-state-only rendering.');
