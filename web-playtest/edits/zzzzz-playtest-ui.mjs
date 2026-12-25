// Playtest UX: stacking, victory goals, End Turn labels, tap targets, HUD
// clearance, Continue, and automatic seat resume.
export default function({edit}){
  const map=(from,to)=>edit('client',896,from,to);
  const screen=(from,to)=>edit('client',878,from,to);
  const hud=(from,to)=>edit('client',1284,from,to);
  const unit=(from,to)=>edit('client',1294,from,to);
  const sheet=(from,to)=>edit('client',1269,from,to);
  const app=(from,to)=>edit('client',876,from,to);
  const lobby=(from,to)=>edit('client',1351,from,to);
  const net=(from,to)=>edit('client',1297,from,to);
  const report=(from,to)=>edit('client',1293,from,to);

  map(
    '_e.MapView=function({world:e,version:l,online:k,layer:Y,art:N,selected:R,highlights:H=[],focus:j,focusRequest:F,onSelect:E,localId:I,onBrood:B,onHold:C,movementPath:G,forageRoutes:q,revealed:Z,minimapLeft:L,minimapBottom:U})',
    '_e.MapView=function({world:e,version:l,online:k,layer:Y,art:N,selected:R,highlights:H=[],focus:j,focusRequest:F,onSelect:E,localId:I,onBrood:B,onHold:C,movementPath:G,forageRoutes:q,revealed:Z,minimapLeft:L,minimapBottom:U,bottomInset:BI=0})'
  );
  map(
    'const Ye=(0,o.useMemo)(()=>(e,t)=>{const{onSelect:o,world:l,layer:u,revealed:n}=ke.current,c=$.fromPixel(e,t);if(l.map.has(c,u)){if(n.has((0,i.key)(c))){if(u===i.Layer.UNDERGROUND&&ke.current.onBrood){const o=(0,f.hitBrood)(l,$,ke.current.localId,e,t);if(o)return void ke.current.onBrood(o)}try{o(c)}catch(e){console.error(\'tap handler failed\',e)}}}else o(null)},[$])',
    `const Ye=(0,o.useMemo)(()=>(e,t)=>{const{onSelect:o,world:l,layer:u,revealed:n,localId:id}=ke.current;let c=$.fromPixel(e,t);
      const stackAt=hex=>{
        if(!hex||!l.map.has(hex,u)||!n.has((0,i.key)(hex)))return false;
        return l.colonyList().some(col=>col.living().some(m=>m.q===hex.q&&m.r===hex.r&&m.layer===u));
      };
      if(!stackAt(c)){
        let best=null,bestD=$.size*0.72;
        for(const hex of [c,...(0,i.neighbors)(c)]){
          if(!stackAt(hex))continue;
          const p=$.toPixel(hex),d=Math.hypot(p.x-e,p.y-t);
          if(d<bestD){best=hex;bestD=d}
        }
        if(best)c=best;
      }
      if(l.map.has(c,u)){if(n.has((0,i.key)(c))){if(u===i.Layer.UNDERGROUND&&ke.current.onBrood){const hit=(0,f.hitBrood)(l,$,ke.current.localId,e,t);if(hit)return void ke.current.onBrood(hit)}try{o(c)}catch(err){console.error('tap handler failed',err)}}}else o(null)},[$])`
  );
  map('maxDuration:320,maxDistance:4','maxDuration:320,maxDistance:8');
  map('minDuration:330,numberOfPointers:1,maxDistance:4','minDuration:330,numberOfPointers:1,maxDistance:8');
  map(
    'return(0,_.jsxs)(u.default,{style:X.fill,onLayout:e=>{const{width:t,height:o}=e.nativeEvent.layout;xe.value=t,de.value=o,W({w:t,h:o})}',
    'return(0,_.jsxs)(u.default,{style:[X.fill,BI?{paddingBottom:BI}:null],onLayout:e=>{const{width:t,height:o}=e.nativeEvent.layout;xe.value=t,de.value=o,W({w:t,h:o})}'
  );

  screen('MapView,{world:we,','MapView,{bottomInset:be,world:we,');
  screen(
    "e.over||me({kind:'report',report:n})",
    "e.over||requestAnimationFrame(()=>me({kind:'report',report:n}))"
  );
  screen(
    "return()=>{t(),n(),o()}},[e,je]);",
    "if(e.lastReport&&!e.over)requestAnimationFrame(()=>me({kind:'report',report:e.lastReport}));return()=>{t(),n(),o()}},[e,je]);"
  );
  screen(
    "reviewNow=turnReview?.key===[we.gameId??we.seed,we.turn,Re.id].join(':')?turnReview:null,reviewRemaining=(0,o.useMemo)(()=>reviewNow?colonyIdleGroups(e,y,reviewNow.seen).length:0,[e,V,reviewNow])",
    "reviewNow=turnReview?.key===[we.gameId??we.seed,we.turn,Re.id].join(':')?turnReview:null,idleReady=(0,o.useMemo)(()=>colonyIdleGroups(e,y).length,[e,V,we.turn]),reviewRemaining=(0,o.useMemo)(()=>reviewNow?colonyIdleGroups(e,y,reviewNow.seen).length:0,[e,V,reviewNow]),[goalPath,setGoalPath]=(0,o.useState)(we.flags.victory_goal||'')"
  );
  screen(
    "endLabel:e.over?'Results':(e.online?.seat?void 0:e.onlineStatus)??(reviewRemaining?'Next Move':'End Turn'),onEndNow:reviewNow&&!e.over&&!e.resolving?()=>{setTurnReview(null);Ge();ue({kind:'normal'});e.endTurn()}:void 0",
    "endLabel:e.over?'Results':(e.online?.seat?void 0:e.onlineStatus)??(reviewRemaining?'Next idle stack':reviewNow?'End Turn':idleReady?'Review idle':'End Turn'),onEndNow:(reviewNow||idleReady)&&!e.over&&!e.resolving?()=>{setTurnReview(null);Ge();ue({kind:'normal'});e.endTurn()}:void 0"
  );
  screen(
    "je(next.remaining?('Idle stack selected · '+next.remaining+' more to check'):'Last idle stack selected · End Turn when ready');",
    "je(next.remaining?('Idle stack selected · '+next.remaining+' more to check. Tap End now to finish the turn.'):'Last idle stack selected. Tap End Turn or End now to finish.');"
  );
  screen(
    "const t=!(o.q===Z.q&&o.r===Z.r&&o.layer===Z.layer)&&e.localGroupAt(o).length>0,r=e.forageMapTap(Z,o,Ue,t,te??void 0);if(r)return void Promise.resolve(r).then(result=>{if(!result.ok)return void je(String(result.error));",
    `const t=!(o.q===Z.q&&o.r===Z.r&&o.layer===Z.layer)&&e.localGroupAt(o).length>0;
if(t&&Be.has((0,y.hkey)(o))){
  let joined=e.order('move_group',{from:Z,to:o,...ne?{castes:ne}:{},...null!==te?{ids:te}:{}});
  if(joined.then)joined=await joined;
  if(!joined.ok)return void je(String(joined.error||'Could not join that stack.'));
  const stack=e.localGroupAt(o),hp=stack.reduce((n,m)=>n+m.hp,0);
  X(n);ee(o);re(null);
  return void je('Joined stack · '+stack.length+' ants · '+Math.round(hp)+' HP');
}
const r=e.forageMapTap(Z,o,Ue,t,te??void 0);if(r)return void Promise.resolve(r).then(result=>{if(!result.ok)return void je(String(result.error));`
  );
  screen(
    "if(r.ok)return X(n),ee(o),void(t&&je('Auto Forage paused. Tap Auto Forage to resume.'));je(String(r.error))",
    "if(r.ok){const stack=e.localGroupAt(o);X(n);ee(o);return void je((t?'Auto Forage paused. ':'')+'Moved · stack of '+stack.length+' · '+Math.round(stack.reduce((n,m)=>n+m.hp,0))+' HP')}je(String(r.error||'Move did not register. Tap the lit tile again.'))"
  );
  screen(
    "}}X(n);const t=e.localGroupAt(o);if(!e.over&&!e.resolving&&1===t.length&&'queen'===t[0].caste)return ee(null),oe(null),re(null),void me({kind:'nest'});ee(t.length?o:null),oe(null),re(null)",
    "}}X(n);const picked=e.localGroupAt(o);if(!e.over&&!e.resolving&&1===picked.length&&'queen'===picked[0].caste)return ee(null),oe(null),re(null),void me({kind:'nest'});ee(picked.length?o:null),oe(null),re(null);if(Z&&Be.has((0,y.hkey)(o))&&!(o.q===Z.q&&o.r===Z.r))je('That lit tile did not take the move. Tap it again.')"
  );
  screen(
    "info:se?`Route: ${se.cost} movement \\xb7 tap tile to move`:ae?Je:Xe??(Z&&Ve.length&&'normal'===de.kind?(0,U.describeHex)(we,Z,Z.layer,Re.id,Le).split('\\n')[0]:Je)",
    "info:se?`Route: ${se.cost} movement \\xb7 tap tile to move`:ae?'Join mode · tap a friendly stack':Z&&Ve.length&&'normal'===de.kind?(`${Ve.length} ant${Ve.length===1?'':'s'} · ${Math.round(Ve.reduce((n,m)=>n+m.hp,0))} HP · tap a lit tile to move or a friendly stack to combine`):Xe??Je"
  );

  // Victory goal tracker: compact, dismissible, does not cover map taps.
  screen(
    "(0,B.jsx)(M.Toast,{text:xe.text,stamp:xe.stamp,bottom:Y.bottom+200})",
    `(0,B.jsx)(M.Toast,{text:xe.text,stamp:xe.stamp,bottom:be+168}),
    !e.over&&'none'===ce.kind&&(0,B.jsx)(u.default,{pointerEvents:'box-none',style:{position:'absolute',left:10,right:10,bottom:be+68},children:(0,B.jsxs)(u.default,{pointerEvents:'auto',style:{alignSelf:'flex-start',maxWidth:280,backgroundColor:'#241910',borderColor:'#8a6c3e',borderWidth:1,borderRadius:10,paddingHorizontal:10,paddingVertical:6},children:[
      (0,B.jsxs)(r.default,{accessibilityRole:'button',onPress:openRace,children:[
        (0,B.jsx)(d.default,{style:{color:'#f1cf8a',fontWeight:'800',fontSize:12},children:'Goal · '+(goalPath||we.flags.victory_goal||'Pick a victory path')}),
        (0,B.jsx)(d.default,{style:{color:'#e6dccb',fontSize:12,marginTop:2},children:victoryGoalLine(we,Re,y,goalPath||we.flags.victory_goal)})
      ]}),
      (0,B.jsxs)(u.default,{style:{flexDirection:'row',flexWrap:'wrap',gap:6,marginTop:6},children:['Domination','Trade','Evolution','Pheromone'].map(path=>(0,B.jsx)(r.default,{onPress:()=>{setGoalPath(path);e.setUiFlag('victory_goal',path)},style:{paddingHorizontal:7,paddingVertical:3,borderRadius:7,backgroundColor:((goalPath||we.flags.victory_goal)===path)?'#58401f':'#2a1f15'},children:(0,B.jsx)(d.default,{style:{color:'#ffe9bb',fontSize:11,fontWeight:'700'},children:path})},path))})
    ]})})`
  );
  screen(
    'function nextColonyIdle(game,sim,past){',
    `function victoryGoalLine(world,colony,sim,chosen){
      const path=chosen||world.flags.victory_goal||'Domination';
      if(path==='Trade'){
        const open=world.turn>=(sim.treeTributeOpenTurn?.(world)??0);
        const inf=sim.treeInfluence?.(colony)??0;
        return open?('Trade · '+inf+' influence. Deliver Great Tree shipments and hold the lead.'):'Trade · scout the Great Tree and prepare influence shipments.';
      }
      if(path==='Evolution'){
        if(!sim.evolutionEnabled?.(world)||!sim.evolutionSupported?.(colony))return 'Evolution is not available for this colony.';
        const evo=sim.evolutionStatus(world,colony);
        if(!evo.lab)return 'Build and staff a Living Lab.';
        if((evo.completed?.length??0)<4)return 'Study adaptations in the Living Lab ('+(evo.completed?.length??0)+'/4).';
        return 'Hold the Living Lab · '+(evo.holdTurns??0)+'/'+(evo.targetTurns??0)+' turns.';
      }
      if(path==='Pheromone'){
        if(!sim.scentEnabled?.(world))return 'Pheromone victory is not enabled in this match.';
        return 'Mark the Great Tree and more than half the map with Scent Bearers.';
      }
      const rivals=world.colonyList().filter(c=>c.id!==colony.id&&!c.eliminated).length;
      return 'Domination · '+rivals+' rival queen'+(rivals===1?'':'s')+' still standing. Stack ants before attacking.';
    }
    function nextColonyIdle(game,sim,past){`
  );

  unit(
    '`${R.length} on this tile`',
    '`${R.length} ants · ${Math.round(R.reduce((n,m)=>n+m.hp,0))} HP · tap a friendly stack to combine`'
  );
  unit(
    'label:"Commander & split"',
    'label:"Stack / split"'
  );

  hud(
    "onEndNow&&j==='Next Move'&&(0,m.jsx)(n.default,{onPress:onEndNow,accessibilityRole:'button',",
    "onEndNow&&(0,m.jsx)(n.default,{onPress:onEndNow,accessibilityRole:'button',"
  );

  sheet(
    "pointerEvents:S?'auto':'box-only'",
    "pointerEvents:'auto'"
  );
  sheet(
    'onPress:t,accessibilityLabel:"Close"',
    'onPress:S?t:void 0,accessibilityLabel:"Close"'
  );
  report(
    'onPress:y,style:({pressed:e})=>[h.ui.btn,h.ui.btnPrimary,{marginTop:8},e&&h.ui.pressed]',
    'onPress:y,style:({pressed:e})=>[h.ui.btn,h.ui.btnPrimary,{marginTop:8,minHeight:48},e&&h.ui.pressed]'
  );

  app(
    '[b,j]=(0,n.useState)(()=>!!(0,f.inviteFromUrl)())',
    '[b,j]=(0,n.useState)(()=>!!((0,f.inviteFromUrl)()||(0,f.savedSeat)()))'
  );
  lobby(
    'const tell=err=>',
    `t.useEffect(()=>{if(!invite&&last&&!seat&&!lock.current)open(true)},[]);
  const tell=err=>`
  );
  net(
    "_e.saveSeat=function(e){try{sessionStorage.setItem(n,JSON.stringify(e))}catch{}try{localStorage.setItem(n,JSON.stringify(e))}catch{}}",
    `_e.saveSeat=function(e){try{sessionStorage.setItem(n,JSON.stringify(e))}catch{}try{localStorage.setItem(n,JSON.stringify(e))}catch{}try{document.cookie=n+'='+encodeURIComponent(JSON.stringify(e))+';path=/;max-age=2592000;samesite=lax'}catch{}}`
  );
  net(
    "_e.savedSeat=function(e=!1){try{const t=JSON.parse(sessionStorage.getItem(n)||(e?null:localStorage.getItem(n))||'null');return t&&'string'==typeof t.roomId&&'string'==typeof t.seatToken&&/^col[1-4]$/.test(t.seat)?t:null}catch{return null}}",
    `_e.savedSeat=function(e=!1){try{let raw=sessionStorage.getItem(n)||(e?null:localStorage.getItem(n));if(!raw&&!e&&typeof document!=='undefined'){const hit=document.cookie.split('; ').find(x=>x.startsWith(n+'='));if(hit)raw=decodeURIComponent(hit.slice(n.length+1))}const t=JSON.parse(raw||'null');return t&&'string'==typeof t.roomId&&'string'==typeof t.seatToken&&/^col[1-4]$/.test(t.seat)?t:null}catch{return null}}`
  );
}
