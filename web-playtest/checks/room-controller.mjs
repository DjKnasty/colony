// Exercise the actual emitted GameController. Only transport, timers and sound
// are substituted. No room credentials, snapshots or player data are fixtures.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';

const {messages,browser,web}=await import(pathToFileURL(process.cwd()+'/release-wide-maps/probe.mjs'));
const controller=messages.get(1296);
let timer;
function eventTarget(){
  const listeners=new Map();
  return {listeners,hidden:false,
    addEventListener:(event,callback)=>listeners.set(event,callback),
    removeEventListener:(event,callback)=>{
      if(listeners.get(event)===callback)listeners.delete(event);
    }};
}
const fakeDocument=eventTarget(),fakeWindow=eventTarget();
const make=vm.runInNewContext('('+controller.factory+')',{
  AbortController,document:fakeDocument,window:fakeWindow,
  setTimeout(fn,ms){timer={fn,ms};return timer},
  clearTimeout(){timer=null}
});
const net={},exports={};
const dep=id=>({
  1279:{feedback:{play(){}}},1175:web(1175),1134:browser,1297:net
})[id];
make({},dep,dep,dep,{exports},exports,controller.deps);
const game=new exports.GameController();
const world=browser.newMatch(7,undefined,browser.makeSeats('red_ants',2)).toJSON();
const view=(revision,ready=false,turn=1)=>({
  world:{...world,turn},status:'playing',revision,seat:'col1',ready:{col1:ready,col2:false}
});
game.startOnline({seat:'col1'},view(1));
const version=game.version;
net.seatView=async()=>null;
await timer.fn();
assert.equal(game.version,version);
assert.equal(timer.ms,950);
const order=()=>game.order('set_auto_brood',{on:true});
let release,posts=0;
net.seatOrder=()=>{posts++;return new Promise(resolve=>{release=resolve})};
const sending=order();
assert.equal(game.onlineStatus,'Sending order…');
fakeWindow.listeners.get('online')();
assert.equal(timer,null);
assert.equal(game.version,version);
assert.equal((await order()).ok,false);
assert.equal(posts,1);
release({...view(2),result:{ok:true}});
assert((await sending).ok);
assert.equal(game.onlineRevision,2);
assert.equal(game.onlineStatus,undefined);
assert.equal((await order()).ok,false);
assert.equal(posts,1);

// A confirmed rejection may be retried. Never retry an ambiguous write on
// the user's behalf, even if its immediate reconciliation read fails too.
const lost=async()=>{throw Error('offline')};
net.seatOrder=async()=>{posts++;throw Object.assign(Error('rejected'),{status:400,roomApi:true})};
net.seatView=async()=>view(2);
assert.equal((await game.order('set_auto_brood',{on:false})).ok,false);
assert.equal(game.resolving,false);
net.seatOrder=async()=>{posts++;return lost()};
net.seatView=lost;
const ending=game.submitOnline('end');
assert.equal(game.onlineStatus,'Sending turn…');
await game.submitOnline('end');
await ending;
assert.equal(game.onlineStatus,'Retry now');
assert.equal(timer.ms,900);
assert.equal(game.resolving,false);
net.seatView=async()=>view(3,true);
game.retryRoom();
assert.equal(timer.ms,0);
await timer.fn();
assert.match(game.onlineStatus,/Waiting/);
assert.match(game.onlineStatus,/still playing/);
assert.equal(timer.ms,325);
assert.equal(posts,3);
assert.equal(game.world.turn,1);
// A match won by the other seat while waiting still allows Results.
const winner=game.world.winner;
game.world.winner='col2';
assert.equal(game.resolving,false);
assert.equal(game.onlineStatus,undefined);
game.world.winner=winner;
game.onlineIdleSince-=6000;
game.recentWrite.at-=6000;
net.seatView=async()=>null;
await timer.fn();
assert.equal(timer.ms,650);
net.seatView=async()=>view(4,false,2);
await timer.fn();
assert.equal(game.world.turn,2);
assert.equal(game.resolving,false);
const roundTwo=game.version;
await timer.fn();
assert.equal(game.version,roundTwo);
net.seatView=lost;
await timer.fn();
net.seatView=async()=>null;
await timer.fn();
assert.equal(game.version,roundTwo);
assert.equal(game.resolving,false);

// Neither a stale response nor a retry of a rejected End may end turn 3.
net.seatOrder=async()=>{posts++;throw Object.assign(Error('conflict'),{status:409,roomApi:true})};
net.seatView=async()=>view(5,false,3);
const postsBeforeStaleEnd=posts;
await game.submitOnline('end');
assert.equal(posts,postsBeforeStaleEnd);
assert.equal(game.world.turn,3);
assert.equal(game.applyOnline(view(4,false,2)),false);
net.seatView=async()=>{throw Object.assign(Error('edge blocked'),{status:403,roomApi:false})};
await timer.fn();
assert.equal(game.onlineExpired,false);
assert.equal(game.onlineStatus,'Retry now');
assert.equal(game.onlineRevision,5);
fakeDocument.hidden=true;
fakeDocument.listeners.get('visibilitychange')();
assert.equal(timer,null);
fakeWindow.listeners.get('online')();
assert.equal(timer,null);
fakeDocument.hidden=false;
fakeWindow.listeners.get('pageshow')();
assert.equal(timer.ms,0);
net.seatView=async()=>null;
await timer.fn();
assert.equal(game.onlineStatus,undefined);
assert.equal(game.onlineRevision,5);
fakeWindow.listeners.get('online')();
assert.equal(timer.ms,0);
net.seatView=async()=>{throw Object.assign(Error('expired'),{status:403,roomApi:true,roomExpired:true})};
await timer.fn();
assert.equal(game.onlineStatus,'Room expired');
assert.equal(timer,null);
game.retryRoom();
await game.submitOnline('end');
assert.equal(timer,null);
assert.equal(posts,postsBeforeStaleEnd);
game.stop();
assert.equal(fakeWindow.listeners.size,0);
assert.equal(fakeDocument.listeners.size,0);
console.log('Controller passed: pending, duplicate, rejection, lost response, retry, polling, stale End, gateway 403 recovery, foreground and expiry.');

// Measure the same bounds used to allocate the temporary terrain image.
// No CanvasKit surface is needed to check the geometry.
const renderer=messages.get(1263),terrain={};
renderer.factory({},dep,dep,dep,{exports:terrain},terrain,renderer.deps);
const layout=new browser.HexLayout(terrain.HEX_SIZE);
const board=browser.World.fromJSON(world);
const full=terrain.mapBounds(board,layout,2.2);
for(const layer of [browser.Layer.SURFACE,browser.Layer.UNDERGROUND]){
  const me=board.colonies.col1;
  const known=Array.from(browser.revealedKeys(me,browser.currentVision(board,me),layer),browser.fromKey);
  const rect=terrain.mapBounds(board,layout,2.2,known);
  assert(known.length && rect.w*rect.h<full.w*full.h);
  for(const tile of known){
    const {x,y}=layout.toPixel(tile);
    assert(x-layout.size>=rect.x && x+layout.size<=rect.x+rect.w);
    assert(y-layout.size>=rect.y && y+layout.size<=rect.y+rect.h);
  }
}
assert.deepEqual(terrain.mapBounds(board,layout,2.2,[]),full);
console.log('Both online preview regions contain all known hexes and shrink the opening image.');

// Exercise the emitted network decoder with the service's actual error formats.
const networkFactory=messages.get(1297),network={};
let response;
const makeNetwork=vm.runInNewContext('('+networkFactory.factory+')',{
  AbortController,setTimeout,clearTimeout,fetch:async()=>response
});
const networkDep=()=>({expandSeatView:value=>value});
makeNetwork({},networkDep,networkDep,networkDep,{exports:network},network,networkFactory.deps);
const seat={roomId:'disposable',seatToken:'test'};
response=new Response('error code: 1010',{status:403,headers:{'Content-Type':'text/plain'}});
await assert.rejects(network.seatView(seat,5),error=>error.status===403&&!error.roomApi&&!error.roomExpired);
response=new Response('{"error":"Seat or room expired"}',{status:403,headers:{'Content-Type':'application/json; charset=utf-8'}});
await assert.rejects(network.seatView(seat),error=>error.status===403&&error.roomApi&&error.roomExpired);
response=new Response('<html>Try again</html>',{status:409,headers:{'Content-Type':'text/html'}});
await assert.rejects(network.seatView(seat),error=>error.status===409&&!error.roomApi&&!error.roomExpired);
response=new Response(null,{status:204});
assert.equal(await network.seatView(seat,5),null);
console.log('Room HTTP distinguished edge responses, authenticated expiry and unchanged polls.');
