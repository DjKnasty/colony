// Tests the real emitted Lobby and room storage with local fixtures only.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';

const {messages,browser}=await import(pathToFileURL(process.cwd()+'/release-wide-maps/probe.mjs'));
const fixture='group-tm4-'+'a'.repeat(32);
const createArgs=[],joinArgs=[],launched=[];
const base={revision:0,lobby:{mode:'trade',size:'medium',players:4,joinedCount:1,bots:['leafcutters',null]},world:null};
let invited,last,inTab,nextResponse,view=base,cleanup,poll,loseJoin=false;
const net={
  inviteFromUrl:()=>invited,savedSeat:flag=>flag===true?inTab:last,
  inviteLink:()=> 'https://example.invalid/#room=fixture',
  createRoom:async(...args)=>{createArgs.push(args);return nextResponse},
  joinRoom:async(...args)=>{joinArgs.push(args);if(loseJoin){loseJoin=false;throw new Error('Connection lost')}return nextResponse},
  groupJoinKey:id=>id.startsWith('group-')?'222222222222222222222222222222222222222222222222':undefined,
  clearGroupJoinKey(){},
  seatView:async()=>view,startRoom:async()=>({revision:6,world:{turn:1}}),
  saveSeat:room=>{last=room},clearInvite(){},
};
let state=[],cursor=0,refs=[],ref=0,effect,oldEffect;
const useState=initial=>{const i=cursor++;if(!(i in state)) state[i]=typeof initial==='function'?initial():initial;return[state[i],next=>{state[i]=typeof next==='function'?next(state[i]):next}]};
const useRef=initial=>{const i=ref++;return refs[i]??={current:initial}};
const useEffect=(callback,deps)=>{if(oldEffect!==deps[0]){oldEffect=deps[0];effect=callback;}};
const jsx=(type,props)=>({type,props});
const lobby=messages.get(1351);
const wrapped=vm.runInNewContext('('+lobby.factory+')',{
  document:{hidden:false,addEventListener(){},removeEventListener(){}},
  window:{addEventListener(){},removeEventListener(){}},
  setTimeout(fn){poll=fn;return 1},clearTimeout(){},
});
const m={exports:{}};
const d=[{useState,useRef,useEffect},'button','scroll',{create:x=>x},'text','group',{useSafeAreaInsets:()=>({top:0,bottom:0})},browser,{ui:{}},net,{jsx,jsxs:jsx,Fragment:'fragment'}];
const load=id=>d[lobby.deps.indexOf(id)];
wrapped({},load,load,load,m,m.exports,lobby.deps);
const walk=x=>Array.isArray(x)?x.flatMap(walk):x&&typeof x==='object'?[x,...walk(x.props?.children)]:[];
const words=x=>Array.isArray(x)?x.map(words).join(''):x&&typeof x==='object'?words(x.props?.children):typeof x==='boolean'?'':String(x??'');
const find=(screen,name)=>walk(screen).find(x=>x.type==='button'&&words(x)===name);
const render=()=>{
  cursor=ref=0;
  const tree=m.exports.OnlineLobby({onBack(){},onPlay:(seat,v)=>launched.push({seat,v})});
  if(effect){cleanup?.();cleanup=effect();effect=null;}
  return tree
};
const reset=()=>{cleanup?.();cleanup=null;oldEffect=undefined;effect=null;state=[];refs=[];last=inTab=invited=null};
const click=name=>{const button=find(render(),name);assert(button,name);assert(!button.props.disabled);return button.props.onPress();};

assert(words(render()).includes('No turn limit. The match ends when a victory condition is met.'));
nextResponse={roomId:fixture,seat:'col1',invite:'test-invite',seatToken:'token',view:base};
await click('Create invite');
assert.equal(JSON.stringify(createArgs.at(-1)),JSON.stringify(['red_ants',{mode:'all',size:'small',players:2,bots:[]}]));

reset();
click('4 players');
assert(find(render(),'1 CPU'));
assert(!find(render(),'2 CPU'));
click('Medium');
click('4 CPU');
assert(find(render(),'Choose CPU factions'));
assert(!find(render(),'Random'));
click('Choose CPU factions');
assert.equal(walk(render()).filter(x=>x.type==='button'&&words(x)==='Random'&&x.props.accessibilityState.selected).length,4);
const cpuRows=walk(render()).filter(x=>x.type==='group'&&x.props.style?.marginBottom===14&&words(x).startsWith('CPU '));
const firstCpu=cpuRows.find(x=>words(x).startsWith('CPU 1 faction'));
find(firstCpu,browser.factions.leafcutters.name).props.onPress();
click('Small');
assert.equal(walk(render()).filter(x=>x.type==='button'&&words(x)==='Random').length,1);
click('Medium');
click('2 CPU');
click('Trade');
await click('Create invite');
assert.equal(JSON.stringify(createArgs.at(-1)),JSON.stringify(['red_ants',{mode:'trade',size:'medium',players:4,bots:['leafcutters',null]}]));
assert(find(render(),'Copy invite link'));
assert(!find(render(),'Start match'));
view={revision:1,lobby:{...base.lobby,joinedCount:4},world:null};await poll();
assert(find(render(),'Start match'));
assert(!find(render(),'Copy invite link'));
await click('Start match');
assert.equal(launched.at(-1).seat.seat,'col1');

reset();
invited={roomId:fixture,invite:'abc'};
nextResponse={roomId:fixture,seat:'col4',seatToken:'token4',view};
assert(words(render()).includes('Trade · Medium map'));
assert(words(render()).includes('4 real players'));
assert(!words(render()).includes('CPU 2'));
loseJoin=true;
await click('Join lobby');
assert(words(render()).includes('Connection lost'));
await click('Join lobby');
assert.equal(joinArgs.at(-1)[3],joinArgs.at(-2)[3]);
assert.match(joinArgs.at(-1)[3],/^[0-9a-f]{48}$/);
assert.equal(joinArgs.at(-1)[0],fixture);
assert.equal(last.seat,'col4');
assert(words(render()).includes('CPU 2: Random'));
assert(!find(render(),'Start match'));
assert(!find(render(),'Copy invite link'));
nextResponse=null; view={revision:6,world:{turn:1}}; await poll();
assert.equal(launched.at(-1).seat.seat,'col4');

reset();
invited={roomId:fixture,invite:'abc'};last={roomId:fixture,seat:'col3',seatToken:'token3'};
const joinCount=joinArgs.length;
await click('Join lobby');
assert.equal(joinArgs.length,joinCount);
assert.equal(launched.at(-1).seat.seat,'col3');

const http=messages.get(1297);
const store=new Map();const storage={getItem:key=>store.get(key),setItem:(key,val)=>store.set(key,val),removeItem:key=>store.delete(key)};
const fetcher=vm.runInNewContext('('+http.factory+')',{localStorage:storage,sessionStorage:storage,crypto});
const nm={exports:{}};const unused=()=>({});
fetcher({},unused,unused,unused,nm,nm.exports,http.deps);
for(const seat of ['col3','col4']){
  const value={roomId:fixture,seatToken:'test-token',seat};
  nm.exports.saveSeat(value);
  assert.equal(nm.exports.savedSeat().seat,seat);
}
const nonce=nm.exports.groupJoinKey(fixture);
assert.match(nonce,/^[0-9a-f]{48}$/);
assert.equal(nm.exports.groupJoinKey(fixture),nonce);
assert.equal(nm.exports.groupJoinKey('lobby-ts-fixture'),undefined);
nm.exports.clearGroupJoinKey(fixture);
assert.notEqual(nm.exports.groupJoinKey(fixture),nonce);
console.log('Group lobby client: lost Join response reuses the same key; default no-limit payload, cap and faction settings, guest invite decode, share until full, host start, col3/4 resume.');
