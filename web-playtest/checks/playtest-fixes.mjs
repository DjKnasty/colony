// Playtest regressions: forage need, stacking/goals, End Turn, waiting, reconnect.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';

const {messages,browser,worker,web}=await import(pathToFileURL(process.cwd()+'/release-wide-maps/probe.mjs'));

function forageTargets(sim, stocks){
  const world=sim.newMatch(11,undefined,sim.makeSeats('red_ants',2),{variableStarts:true,siegeCounterplay:true});
  world.turn=6;
  const colony=world.colonies.col1;
  Object.assign(colony.ledger.amounts, stocks);
  for(const member of colony.living()){
    if(member.caste==='queen') continue;
    member.data.job='forage';
    delete member.data.cargo;
    member.target='';
    member.data.mp_used=0;
  }
  sim.runAutopilot(world);
  return colony.living().filter(m=>m.caste==='worker'||m.caste==='replete').map(m=>{
    const node=world.nodes[m.target];
    return node?.type ?? m.data.cargo?.resource ?? null;
  });
}

// Prefer the public simulation autopilot from the Worker bundle.
assert.equal(typeof worker.runAutopilot,'function');
{
  const protein=forageTargets(worker,{sugar:40,protein:2,material:20});
  assert(protein.some(type=>type==='protein'), 'low protein should pull Auto Forage to protein, got '+protein.join(','));
}
{
  const sugar=forageTargets(worker,{sugar:2,protein:40,material:20});
  assert(sugar.some(type=>type==='sugar'), 'low honeydew should pull Auto Forage to honeydew, got '+sugar.join(','));
}
{
  const material=forageTargets(worker,{sugar:30,protein:30,material:2});
  assert(material.some(type=>type==='material'), 'low materials with comfortable food should pull Auto Forage to material, got '+material.join(','));
}
{
  const world=worker.newMatch(11,undefined,worker.makeSeats('red_ants',2),{variableStarts:true,siegeCounterplay:true});
  world.turn=6;
  const colony=world.colonies.col1;
  for(const member of colony.living()){
    if(member.caste==='queen') continue;
    member.data.job='forage';
    member.data.mp_used=0;
  }
  worker.runAutopilot(world);
  assert(colony.living().some(m=>m.hp>0), 'autopilot must finish without throwing');
}
console.log('Auto Forage prioritizes the colony deficit for protein, honeydew and materials.');

// Stacking + victory goal helpers live in the patched game screen factory.
const screen=String(messages.get(878).factory);
assert(screen.includes('Joined stack'), 'tapping a friendly stack should join');
assert(screen.includes('Review idle'), 'End Turn should advertise idle review before the first tap');
assert(screen.includes('End now'), 'End now stays available');
assert(screen.includes('victoryGoalLine'), 'victory goal tracker is present');
assert(screen.includes('bottomInset:be'), 'map is inset above the bottom HUD');
assert(screen.includes('Moved · stack of'), 'moves confirm stack size');
const map=String(messages.get(896).factory);
assert(map.includes('stackAt'), 'tap targeting prefers nearby stacks');
assert(map.includes('maxDistance:8'), 'tap slop is forgiving');
assert(String(messages.get(1269).factory).includes("pointerEvents:'auto'"), 'Continue is tappable immediately');
assert(String(messages.get(1294).factory).includes('tap a friendly stack to combine'), 'stack size guidance is visible');
console.log('Stacking, victory goals, tap targets, HUD inset and Continue affordances are in the client.');

// Controller: waiting roster, End Turn resync, missed report, accurate 409 copy.
const controller=messages.get(1296);
let timer;
const make=vm.runInNewContext('('+controller.factory+')',{
  AbortController,document:{hidden:false,addEventListener(){},removeEventListener(){}},
  window:{addEventListener(){},removeEventListener(){}},
  setTimeout(fn,ms){timer={fn,ms};return timer},
  clearTimeout(){timer=null}
});
const net={},exported={};
const dep=id=>({1279:{feedback:{play(){}}},1175:web(1175),1134:browser,1297:net})[id];
make({},dep,dep,dep,{exports:exported},exported,controller.deps);
const world=browser.newMatch(7,undefined,browser.makeSeats('red_ants',3)).toJSON();
const view=(revision,ready={},turn=1,report=null)=>({
  world:{...world,turn},status:'playing',revision,seat:'col1',
  ready:{col1:false,col2:false,col3:false,...ready},report
});
const game=new exported.GameController();
const reports=[];
game.events.on('turnEnded',report=>reports.push(report));
game.startOnline({seat:'col1'},view(1,{},1,{turn:1,colonies:{},log:[]}));
assert.equal(reports.length,1,'reconnect should surface the missed round summary');
game.onlineView=view(2,{col1:true,col2:true,col3:false});
assert.match(game.onlineStatus,/still playing/);
assert.match(game.onlineStatus,/ready:/);
assert.doesNotMatch(game.onlineStatus,/Waiting for friend/);
game.onlineView=view(3);

let posts=0, seen=[], reads=3;
net.seatView=async()=>view(++reads);
net.seatOrder=async(_seat,_verb,req)=>{
  posts++; seen.push(req.revision);
  if(posts===1) throw Object.assign(new Error('Match changed. Refresh and try again.'),{status:409,roomApi:true});
  return {...view(reads+1,{col1:true}),result:{ok:true}};
};
const ended=await game.submitOnline('end');
assert.equal(ended?.ok!==false,true);
assert(posts>=2,'End Turn should refresh and retry after a stale 409');
assert.equal(seen[0],4,'End Turn should sync before sending');
game.stop();

const lost=new exported.GameController();
lost.startOnline({seat:'col1'},view(5));
net.seatView=async()=>view(6);
net.seatOrder=async()=>{throw Object.assign(new Error('Match changed. Refresh and try again.'),{status:409,roomApi:true})};
const failed=await lost.submitOnline('end');
assert.equal(failed.ok,false);
assert.match(failed.error,/End Turn/);
assert.doesNotMatch(failed.error,/tile/);
lost.stop();
console.log('End Turn resync, waiting roster, reconnect summary and 409 copy passed.');

assert(String(messages.get(876).factory).includes('savedSeat)()'), 'reload should reopen the saved online seat');
assert(String(messages.get(1351).factory).includes('open(true)'), 'lobby should auto-resume the last seat');
assert(String(messages.get(1297).factory).includes('document.cookie'), 'seat persistence survives in-app browsers');
console.log('Session persistence and auto-reconnect hooks are present.');
