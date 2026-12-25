import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=process.cwd();
const {browser:s,messages,web}=await import(pathToFileURL(root+'/release-wide-maps/probe.mjs'));
const screen=messages.get(878).factory.toString(), hud=messages.get(1284);
const danger=vm.runInNewContext('('+screen.slice(screen.indexOf('function gathererDanger('),screen.indexOf('\nfunction G({game:'))+')');
const seats=[{owner:'human:1',faction:'red_ants'},{owner:'human:2',faction:'leafcutters'}];
const w=s.newMatch(7,undefined,seats), home=w.colonies.col1, rival=w.colonies.col2;
const tile=w.map.tiles(s.Layer.SURFACE).find(t=>s.neighbors(t).every(h=>w.map.has(h,s.Layer.SURFACE)));
const [north,south]=s.neighbors(tile);
home.members=[];rival.members=[];
const add=(c,id,caste,at,layer=s.Layer.SURFACE,data={})=>{
  const a=s.makeMember(id,caste);
  Object.assign(a,{q:at.q,r:at.r,layer,data});
  c.members.push(a);return a;
};
const h=add(home,'h','replete',north),f=add(home,'f','worker',north);
add(home,'f2','timber_worker',south);
const guard=add(rival,'s','soldier',tile);
const off=add(rival,'m','worker',tile);
const vision=s.currentVision(w,home);
const rows=()=>danger(w,home,vision,s);
assert.equal(rows().length,2);
assert.match(rows()[0].title,/Honeydew carrier.*Forager.*in danger/);
assert.equal(rows()[0].at.q,north.q);assert.equal(rows()[0].at.r,north.r);
assert.match(rows()[1].title,/Forager in danger/);
assert.match(rows()[0].detail,/nearby/);
assert.equal(new Set(rows().map(row=>row.key)).size,2);
const bytes=JSON.stringify(w.toJSON());
rows();assert.equal(JSON.stringify(w.toJSON()),bytes,'read-only');
const mark=s.key(tile);
vision.surface.delete(mark);assert.equal(rows().length,0,'fog is not revealed by warnings');vision.surface.add(mark);
guard.hp=0;assert.equal(rows().length,0,'dead fighters and ordinary passing workers excluded');
off.data.draft=true;assert.equal(rows().length,2,'drafted militia is a threat');
off.data.draft=false;guard.hp=4;
guard.layer=s.Layer.UNDERGROUND;assert.equal(rows().length,0,'different layer without an entrance');
guard.layer=s.Layer.SURFACE;h.hp=0;
assert.match(rows()[0].title,/^1 Forager/);
f.data.cargo={resource:'sugar',amount:2};
assert.match(rows()[0].title,/Honeydew carrier/);
rival.eliminated=true;assert.equal(rows().length,0);
rival.eliminated=false;
w.winner='col1';assert.equal(rows().length,0);w.winner=null;

// Render the shipped entry’s real HUD factory with a test JSX renderer.
const jsx=(type,props)=>({type,props}),m={exports:{}};
const dep=hud.deps;
const hudSource=hud.factory.toString();
const binding=(name)=>+hudSource.match(new RegExp('[,; ]'+name+'=(?:e\\()?r\\(d\\[(\\d+)\\]'))[1];
const injected=new Map([
 [dep[binding('n')],'Pressable'],[dep[binding('l')],'Text'],[dep[binding('s')],'View'],
 [dep[binding('t')],'Image'],[dep[binding('c')],()=>({width:375})],
 [dep[binding('f')],{useSafeAreaInsets:()=>({top:0,left:0,right:0,bottom:0})}],
 [dep[binding('m')],{jsx,jsxs:jsx}]
]);
const style=hudSource.match(/([a-zA-Z])\.default\.create\(/);
if(style)injected.set(dep[binding(style[1])],{create:x=>x});
injected.set(dep[binding('u')],s);
injected.set(dep[binding('h')],{RESOURCE_ICONS:{}});
const req=id=>injected.has(id)?injected.get(id):{};
hud.factory({},req,req,req,m,m.exports,dep);
let focus=0,next=0;
const tree=m.exports.TopBar({world:w,colonyId:home.id,danger:rows()[0],dangerIndex:0,
  dangerCount:2,onViewDanger:()=>focus++,onNextDanger:()=>next++});
function find(node,label){
  if(!node||typeof node!=='object')return null;
  if(node.props?.accessibilityLabel?.includes(label))return node;
  for(const child of [node.props?.children].flat(Infinity)){const hit=find(child,label);if(hit)return hit;}
  return null;
}
const button=find(tree,'View stack'), cycle=find(tree,'Next danger warning');
assert(button);assert(cycle);
assert(button.props.style.minHeight>=44 && cycle.props.style.minHeight>=44);
button.props.onPress();cycle.props.onPress();
assert.equal(focus,1);assert.equal(next,1);
assert.match(screen,/onViewDanger:\(\)=>\{if\(!danger\)return;const at=danger\.at;Ge\(\);J\(at\.layer\);X\(at\);ee\(at\);z\(at\)\}/);
const normal=m.exports.TopBar({world:w,colonyId:home.id,danger:null});
assert(!find(normal,'View stack'));
console.log('Gatherer danger: real client sight, danger lifecycle, compact HUD, focus and cycling checks passed');
