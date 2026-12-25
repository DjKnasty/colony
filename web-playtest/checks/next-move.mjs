import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {browser:sim,messages}=await import(pathToFileURL(process.cwd()+'/release-wide-maps/probe.mjs'));
const {SURFACE:S}=sim.Layer;
const w=sim.newMatch(7,undefined,sim.makeSeats('red_ants',12,'large'),{mapSize:'large',variableStarts:true,siegeCounterplay:true});
const c=w.colonies.col1;
w.turn=13;
for(const x of c.living())if(x.caste!=='queen')x.hp=0;
const main=sim.onLayer(c.entrance,S);
const land=w.map.tiles(S).filter(x=>!x.entrance&&sim.distance(x,main)<7)
    .sort((a,b)=>sim.distance(a,main)-sim.distance(b,main)||a.q-b.q||a.r-b.r);
for(const t of land){t.biome='grass';c.visit(t,S);}
const a=sim.onLayer(land.at(-1),S),b=sim.onLayer(land.at(-10),S);
assert(!sim.eq(a,b));
const create=(kind,at,job,extras={})=>{
    const x=c.addMember(kind);Object.assign(x,at);
    Object.assign(x.data,{job,...extras});return x;
};
const a1=create('soldier',a,'hold'),a2=create('soldier',a,'hold');
const b1=create('soldier',b,'hold');
create('replete',a,'forage');
const queued=create('soldier',a,'hold');
c.flags.travel_orders=[{ids:[queued.id],to:{...a,q:a.q-1},paused:'danger'}];
create('soldier',a,'hold',{rally:main});
create('soldier',main,'guard');
create('scout',a,'explore');
create('soldier',b,'hold',{mp_used:2});
create('worker',b,'forage',{foragePatch:'testing'});
create('worker',b,'hold',{workerShelter:{lastDanger:w.turn}});
create('replete',b,'hold',{shipment:{cargo:1}});
const jsx=(type,props)=>({type,props});
const noop=()=>{};
let s=[],i=0,ends=0;
const React={useState(x){const j=i++;if(!(j in s))s[j]=typeof x==='function'?x():x;return[s[j],v=>s[j]=typeof v==='function'?v(s[j]):v]},useEffect:noop,useLayoutEffect:noop,useRef:x=>({current:x}),useMemo:f=>f(),useCallback:f=>f};
const q=messages.get(878),mod={exports:{}};
const dep={
 0:{StatusBar:'status'},1:React,2:'loading',4:'press',5:'scroll',6:{create:x=>x,absoluteFill:{}},
 7:'text',8:'view',9:{},10:{},11:{useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})},
 12:{MapView:'map'},13:{useArt:()=>({})},14:sim,15:{visibleNestAlert:()=>null},16:{useGameVersion:()=>1},
 17:{},18:{},19:{},20:{},21:{},22:{useMatchMusic:noop},23:{},24:{},25:sim,
 26:{},27:{raceRows:()=>({alerts:[]})},28:{BottomBar:'bottom',TopBar:'top',Fab:'fab',describeHex:()=>''},29:{},30:{},31:{},32:{},33:{},
 34:{UnitPanel:'unit'},35:{ui:{}},36:{jsx,jsxs:jsx}
};
const lookup=id=>dep[q.deps.indexOf(id)]??{};
q.factory({},lookup,lookup,lookup,mod,mod.exports,q.deps);
const game={world:w,localColony:c,localColonyId:c.id,vision:sim.currentVision(w,c),resolving:false,over:false,
  lastReport:null,events:{on:()=>noop},endTurn(){ends++},
  hasRevealed(at){return sim.isRevealed(c,this.vision,at)},
  localGroupAt(at){return sim.groupAt(c,at)},
  movers(at,castes,ids){return sim.moversAt(c,at,castes,ids)},
  reachableFrom(at,castes,ids){
     const list=this.movers(at,castes,ids);
     return [...sim.reachable(w,c,at,sim.groupMP(list,c),list,sim.revealedRoute(c,this.vision)).values()].map(t=>t.at);
  },
  targetsFrom(at,castes,ids){return sim.attackTargets(w,c,at,castes,ids).filter(x=>this.hasRevealed(x))}
};
const flat=x=>Array.isArray(x)?x.flatMap(flat):x&&typeof x==='object'?[x,...flat(x.props?.children)]:[];
const screen=()=>{i=0;return flat(mod.exports.default({game,onExit:noop,onNewGame:noop}));};
const comp=(t,n)=>t.find(x=>x.type===n)?.props;
let t=screen(), footer=comp(t,'bottom');
assert(footer);assert.equal(footer.endLabel,'Review idle');
assert.equal(typeof footer.onEndNow,'function');
footer.onEndTurn();assert.equal(ends,0);
t=screen();footer=comp(t,'bottom');
assert.equal(footer.endLabel,'Next idle stack');
const first=comp(t,'unit');
assert.deepEqual([...first.ids].sort(),[a1.id,a2.id].sort());
assert(sim.eq(comp(t,'map').focusRequest,a));
footer.onEndTurn();assert.equal(ends,0);
t=screen();footer=comp(t,'bottom');
assert.equal(footer.endLabel,'End Turn');
assert.deepEqual([...comp(t,'unit').ids],[b1.id]);
assert(sim.eq(comp(t,'map').focusRequest,b));
footer.onEndTurn();assert.equal(ends,1);
w.turn++;
t=screen();footer=comp(t,'bottom');
assert.equal(footer.endLabel,'Review idle');
footer.onEndTurn();
t=screen();footer=comp(t,'bottom');
assert.equal(footer.endLabel,'Next idle stack');
footer.onEndNow();assert.equal(ends,2);
game.resolving=true;game.onlineStatus='Waiting · ready: You · still playing: Leafcutters';
t=screen();footer=comp(t,'bottom');footer.onEndTurn();
assert.equal(ends,2);
assert.equal(footer.endLabel,'Waiting · ready: You · still playing: Leafcutters');
console.log('GameScreen labels idle review before the first tap, still cycles idle stacks, supports End now, and shows the waiting roster.');
