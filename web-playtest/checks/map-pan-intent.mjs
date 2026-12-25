// Execute the actual gesture callbacks emitted in MapView, while replacing
// rendering/gesture registration to make racing callbacks deterministic.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
const {messages}=await import(pathToFileURL(process.cwd()+'/release-wide-maps/probe.mjs'));
const source=String(messages.get(896).factory);
const gestureSrc=source.slice(source.indexOf('Te=(0,c.useSharedValue)'),source.indexOf(',ke=(0,o.useRef)'));
const tapSrc=source.slice(source.indexOf('Re=(0,n.useTapGesture)'),source.indexOf(',je=(0,n.useSimultaneousGestures)'));
const start=source.indexOf('M={code:');
const workletSrc=source.slice(start,source.indexOf(';const X=l.default.create',start));
const shared=value=>({value});
const px=shared(0),py=shared(0),zoom=shared(2);
const events=[];
const n={usePanGesture:options=>options,usePinchGesture:options=>options,useTapGesture:options=>options,useLongPressGesture:options=>options};
const worldContext={c:{useSharedValue:shared,cancelAnimation(){},Easing:{},withTiming(){}},
  n,h:{clampAxis:(x)=>x,swipeCoast:()=>({x:0,y:0}),zoomAt:()=>({zoom:1,x:0,y:0})},
  re:px,ve:py,he:zoom,Me(){},xe:shared(390),de:shared(844),we:0,be:0,pe:0,ge:0,
  Ye:(x,y)=>events.push(['tap',x,y]),Ne:(x,y)=>events.push(['hold',x,y]),s:{scheduleOnRN:(fn,...args)=>fn(...args)}};
const {pan,pinch,tap,hold}=vm.runInNewContext('const '+workletSrc+';const '+gestureSrc+';const '+tapSrc+';({pan:Se,pinch:Xe,tap:Re,hold:He})',worldContext);
assert(tap.maxDistance<=8);
assert(hold.maxDistance<=8);
assert(pan.minDistance<=5);
const at={x:90,y:150};
pan.onBegin();
pan.onActivate();
pan.onUpdate({numberOfPointers:1,changeX:10,changeY:30,velocityX:0,velocityY:0});
assert.deepEqual([px.value,py.value],[10,30]);
tap.onActivate(at);hold.onActivate(at);
assert.deepEqual(events,[]);
pan.onDeactivate({canceled:true});
tap.onActivate(at);
assert.deepEqual(events,[]);
pan.onBegin();
tap.onActivate(at);hold.onActivate(at);
assert.deepEqual(events,[['tap',40,60],['hold',40,60]]);
events.length=0;
pan.onBegin();
pan.onTouchesDown({numberOfTouches:2});
pinch.onActivate();
tap.onActivate(at);hold.onActivate(at);
assert.deepEqual(events,[]);
pan.onBegin();
tap.onActivate(at);
assert.deepEqual(events,[['tap',40,60]]);

// Keep emitted browser callbacks and serialized worklet copies in agreement.
const callWorklet=(cb,args=[])=>vm.runInNewContext(cb.__initData.code).apply({__closure:cb.__closure},args);
events.length=0;
callWorklet(pan.onBegin);
callWorklet(pan.onActivate);
callWorklet(tap.onActivate,[at]);
callWorklet(hold.onActivate,[at]);
assert.deepEqual(events,[]);
callWorklet(pan.onBegin);
callWorklet(tap.onActivate,[at]);
assert.deepEqual(events,[['tap',40,60]]);
console.log('Map input: disjoint tap/hold and pan slop, no tap/hold after a swipe or pinch, deliberate taps work after cancel and next touch.');
