// Render the emitted v31 NestSheet with real game state/rules and lightweight
// host components. Read-only fixture; no accounts, live rooms or saves.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const {messages,browser,web}=await import(pathToFileURL(process.cwd()+'/release-wide-maps/probe.mjs'));
const world=browser.newMatch(17,undefined,browser.makeSeats('red_ants',2));
const colony=world.colonies.col1;
const rival=world.colonies.col2;
const jsx=(type,props)=>typeof type==='function'?type(props):({type,props});
const style={create:x=>x,hairlineWidth:1};
let cells=[],cursor=0,orders=0;
const useState=value=>{const i=cursor++;if(!(i in cells))cells[i]=value;return[cells[i],next=>{cells[i]=next}]};
const deps={
  89:{useState},236:'image',885:'button',24:style,321:'switch',246:'text',158:'group',
  1134:browser,1197:{UNIT_SOURCES:{},PROP_SOURCES:{},unitSpriteKey:()=>''},1282:{FieldNote:'field-note'},
  1269:{Sheet:'sheet'},1272:web(1272),895:{ui:{}},1287:{ProductionPanel:'production'},
  1288:{TradePanel:'trade'},1289:{forecastBroodFood:()=>undefined},1290:web(1290),
  22:{jsx,jsxs:jsx},
};
const m={exports:{}},module=messages.get(1286),load=id=>deps[id];
module.factory({},load,load,load,m,m.exports,module.deps);
const walk=x=>Array.isArray(x)?x.flatMap(walk):x&&typeof x==='object'?[x,...walk(x.props?.children)]:[];
const words=x=>Array.isArray(x)?x.map(words).join(''):x&&typeof x==='object'?words(x.props?.children):typeof x==='boolean'?'':String(x??'');
const onRaise=()=>{orders++};
const render=(extra={})=>{cursor=0;return m.exports.NestSheet({world,colony,onRaise,...extra})};
const get=(screen,text)=>walk(screen).find(x=>x.type==='text'&&words(x)===text);

let screen=render(),body=words(screen);
assert(body.indexOf('Larva production queue')<body.indexOf('Fred recommends'));
assert(get(screen,'Nothing queued. Raise a larva below to start.'));
assert.equal(orders,0);

colony.brood.push({caste:'worker',turns_left:3},{caste:'worker',turns_left:1},
  {caste:'worker',turns_left:1},{caste:'scout',turns_left:2});
rival.brood.push({caste:'worker',turns_left:99});
const [gate]=browser.nestEntrances(world,colony);
const [enemyGate]=browser.nestEntrances(world,rival);
const cocoon=(id,caste,progress,paid,expiresAt)=>({site:colony.royal,
  cocoon:{caste,larva:{id}},progress,paid,expiresAt});
const major=browser.caste('commander_major');
gate.projects=[cocoon(11,'commander_major',4,true),cocoon(12,'commander_major',8,true,world.turn)];
enemyGate.projects=[cocoon(3,'commander_major',0,true)];
const before=JSON.stringify(world.toJSON());

screen=render();body=words(screen);
assert(get(screen,'6 in production'));
assert(get(screen,'2 × Forager'));
assert(body.indexOf('Hatches next turn')<body.indexOf('Hatches in 2 turns'));
assert(body.indexOf('Hatches in 2 turns')<body.indexOf('Hatches in 3 turns'));
assert(get(screen,'Front of queue · 4/'+major.labor+' Labor'));
assert(!body.includes('Queue #2'));
const more=walk(screen).find(x=>x.type==='button'&&words(x)==='Show 1 more');
assert.equal(more.props.accessibilityState.expanded,false);
more.props.onPress();
screen=render();
assert(get(screen,'Queue #2 · Waiting · 0/'+major.labor+' Labor'));
assert.equal(JSON.stringify(world.toJSON()),before);
assert.equal(orders,0);

gate.projects[0].progress=major.labor;
screen=render();
assert(get(screen,'Front of queue · Labor complete · Awaiting hatch'));
const friendQueue=colony.brood.length;
colony.brood[0].turns_left=2;
screen=render();
assert.equal(colony.brood.length,friendQueue);
assert(!words(screen).includes('Hatches in 99 turns'));
cells=[];
assert(!words(render({selectedLarva:1})).includes('Larva production queue'));
cells=[];
assert(!words(render({initialTab:'chambers'})).includes('Larva production queue'));
assert.equal(orders,0);
console.log('Nest Brood queue: Fred ordering, empty, grouped hatches, Labor and expired progress, expanded rows, no opponent data or mutation.');

// The Chambers feature is optional so this regression can also test just the
// Brood change in isolation when integrating the separate recipes.
if(get(render({initialTab:'chambers'}),'Building production queue')){
  cells=[];
  const maxOut={material:100,sugar:100,protein:100};
  for(const [resource,count] of Object.entries(maxOut))colony.ledger.add(resource,count,'test');
  const tender=colony.living().find(ant=>ant.caste==='worker');
  assert(tender);
  Object.assign(tender,{layer:browser.Layer.UNDERGROUND,...colony.royal});
  const site=browser.neighbors(colony.royal).find(at=>world.map.get(at,browser.Layer.UNDERGROUND)?.f==='');
  assert(site);
  world.map.excavate(site,colony.id,'tunnel');
  gate.projects=[];
  const [at,other]=[gate,enemyGate];
  const options={initialTab:'chambers',onBuild:id=>{orders++;assert.equal(id,'granary')}};
  screen=render(options);body=words(screen);
  assert(body.indexOf('Building production queue')<body.indexOf('Fred recommends'));
  assert(body.indexOf('Fred recommends')<body.indexOf('Instant rooms'));
  assert(get(screen,'No buildings queued.'));
  assert(get(screen,'Build a Granary'));
  assert.equal(orders,0);
  const pick=walk(screen).find(x=>x.props?.accessibilityLabel==='Choose a tunnel for Granary');
  assert(pick);
  pick.props.onPress();
  assert.equal(orders,1);

  const nursery=browser.chamber('nursery'),war=browser.chamber('war_chamber');
  const building=(chamber,progress,paid)=>({chamber,progress,paid,site:colony.royal});
  at.projects=[building(nursery.id,0,false),building(war.id,4,true),cocoon(33,'commander_major',3,true)];
  other.projects=[building('raft_chamber',0,true)];
  for(const [resource] of Object.entries(browser.projectCost(colony,at.projects[0])))
    colony.ledger.spend({[resource]:colony.ledger.get(resource)},'test');
  const pre=JSON.stringify(world.toJSON());
  screen=render(options);body=words(screen);
  assert(get(screen,'2 queued'));
  assert(body.includes('Front of queue · Need '));
  assert(get(screen,'Queue #2 · Waiting · 4/'+war.labor+' Labor'));
  assert(!get(screen,'Commander Major'));
  assert(!get(screen,'Your opponent’s queue'));
  assert(body.includes('Manage production'));
  assert.equal(JSON.stringify(world.toJSON()),pre);
  assert.equal(orders,1);
  assert.equal(walk(screen).filter(x=>x.type==='production').length,1);
  console.log('Chambers queue: top placement, empty and paid/unpaid rows, recommendation uses placement, management retained, no mutation.');
}
