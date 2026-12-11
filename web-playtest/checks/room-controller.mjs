// Exercise the actual emitted GameController. Only transport, timers and sound
// are substituted. No room credentials, snapshots or player data are fixtures.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';

const {messages,browser,web}=await import(pathToFileURL(process.cwd()+'/release-wide-maps/probe.mjs'));
const controller=messages.get(1296);
let timer;
const make=vm.runInNewContext('('+controller.factory+')',{
  AbortController,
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
net.seatOrder=async()=>{posts++;throw Object.assign(Error('rejected'),{status:400})};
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
assert.equal(game.onlineStatus,'Waiting for friend');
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
net.seatOrder=async()=>{posts++;throw Object.assign(Error('conflict'),{status:409})};
net.seatView=async()=>view(5,false,3);
await game.submitOnline('end');
assert.equal(posts,4);
assert.equal(game.world.turn,3);
assert.equal(game.applyOnline(view(4,false,2)),false);
net.seatView=async()=>{throw Object.assign(Error('expired'),{status:403})};
await timer.fn();
assert.equal(game.onlineStatus,'Room expired');
assert.equal(timer,null);
game.retryRoom();
await game.submitOnline('end');
assert.equal(timer,null);
assert.equal(posts,4);
game.stop();
console.log('Controller passed: pending, duplicate, rejection, lost response, retry, polling, stale End and expiry.');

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
