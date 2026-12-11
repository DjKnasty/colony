// v31 online controller and HUD. Keep all writes on the existing revision-checked
// API. The status subscription is separate from "changed" (the map/vision cache).
export default function({edit,lookup}){
  const change=(id,from,to)=>edit('client',id,from,to);
  const controller=(from,to)=>change(1296,from,to);
  const screen=(from,to)=>change(878,from,to);
  const lobby=(from,to)=>change(1351,from,to);

  const code=lookup('client',1296);
  controller(code.slice(code.indexOf('get onlineStatus()'),code.indexOf('startOnline(e,t)')), `
    get onlineStatus(){
      if(!this.online || this.over)return;
      if(this.onlineExpired)return 'Room expired';
      if(this.onlineBusy==='check')return 'Checking room…';
      if(this.onlineBusy)return this.onlineBusy==='end'?'Sending turn…':'Sending order…';
      if(this.onlineRetry)return 'Retry now';
      if(this.onlineView?.ready[this.localColonyId])return 'Waiting for friend';
    }
    notifyRoom(){this.events.emit('roomStatus',this.onlineStatus)}
    expireRoom(){
      this.onlineExpired=true;
      this.cancelOnlinePoll();
      this.notifyRoom();
    }
    retryRoom(){
      if(!this.onlineBusy && this.onlineRetry && !this.onlineExpired){
        this.cancelOnlinePoll();
        this.scheduleOnline(0);
      }
    }
  `);
  // Retrying a read must not strand the parent screen's order controls.
  // A stale write still carries its last confirmed revision to the server.
  controller('this.online?!!this.onlineStatus:this.tick.isResolving()',
    'this.online?!this.over&&!!(this.onlineBusy||this.onlineExpired||this.onlineView?.ready[this.localColonyId]):this.tick.isResolving()');
  controller('startOnline(e,t){','startOnline(e,t){this.onlineExpired=false;this.recentWrite=null;');
  controller('if(!this.online||this.over||', 'if(!this.online||this.onlineExpired||this.over||');
  // Only speed up the short wait after submitting. A long human wait keeps
  // the shipped 650 ms cadence. Backoff, visibility and active play are intact.
  controller(':n?650:',':n?(Date.now()-this.onlineIdleSince<5000?325:650):');
  controller('if(!t||!e&&(this.onlinePollRequest', 'if(!t||this.onlineExpired||!e&&(this.onlinePollRequest');
  controller('o&&this.applyOnline(o,!e)||!s||e||this.bump()', `
    o && this.applyOnline(o,!e);
    if(s && !e)this.notifyRoom()
  `);
  controller('catch{n.signal.aborted||this.online!==t||(this.onlineFailures++,this.onlineRetry||(this.onlineRetry=!0,e||this.bump()))}', `
    catch(error){
      if(n.signal.aborted || this.online!==t)return;
      if(error.status===403)return this.expireRoom();
      this.onlineFailures++;
      this.onlineRetry=true;
      if(!e)this.notifyRoom();
    }`);
  controller('this.cancelOnlinePoll(),this.onlineBusy=!0,this.bump();',`
    const key=JSON.stringify([t,n]), now=Date.now();
    if(this.recentWrite?.key===key && now-this.recentWrite.at<300)
      return {ok:false,error:'Already sent.'};
    this.cancelOnlinePoll();
    this.onlineBusy=t;
    this.notifyRoom();
  `);
  controller('if(h&&this.online===o){', 'if(h&&this.online===o){this.recentWrite={key,at:now};');
  // Never replay a write after an ambiguous error. Reconcile with the seat's
  // own view. Retain v31's one CAS retry for a *rejected* same-turn End.
  controller(code.slice(code.indexOf('const t=e.status;return this.events'),code.indexOf('}finally{this.online===o')), `
    if(e.status===403){this.expireRoom();return {ok:false,error:'Room expired'}}
    const failure=e.status===409?'Board updated. Check the tile and try again.':
      e.status && e.status<500?e.message:'Response lost. Check the board before retrying.';
    if(!e.status || e.status>=500)this.recentWrite={key,at:now};
    this.onlineBusy='check';
    this.notifyRoom();
    await this.syncOnline(true);
    if(this.online===o && !this.onlineExpired)this.events.emit('onlineNotice',failure);
    return {ok:false,error:failure}
  `);
  controller('this.onlineBusy=!1,this.bump(),this.scheduleOnline()',
             'this.onlineBusy=!1,this.bump(),this.notifyRoom(),this.scheduleOnline()');
  // Local validation and solo returns stay synchronous. Never report success
  // until the server confirms a move, build, raid, etc.
  controller("return this.submitOnline('order',{type:t,payload:n}),{ok:!0};",
             "return this.confirmedOrder(t,n);");

  // The web callbacks below only consume the result inside the handler. Wait
  // for online writes there, preserving synchronous solo success feedback.
  screen('Ie=(0,o.useCallback)(n=>{if(e.resolving)', 'Ie=(0,o.useCallback)(async n=>{if(e.resolving)');
  screen('?()=>{const quick=y.gateBreachImmediate','?async()=>{const quick=y.gateBreachImmediate');
  for(const start of [
    'depotOrder=(type,payload,success)', 'label:"Found Nest",onPress:()',
    'onWeaverAction:action',
    'onForageEscort:(worker,warrior)', 'onJob:n', 'onTrail:n',
    'onRaiseMajor:n','onRaise:n','onYoungQueen:Te?()', 'onProduction:(n,o)',
    'onTrade:(n,o)','onPick:n','onAttack:()'
  ]){
    const match=start.match(/(\([^()]*\)|\w+)$/);
    screen(start+'=>{',start.slice(0,match.index)+'async '+match[0]+'=>{');
  }
  // Use a single guarded substitution for the result declarations, including
  // the two callbacks which share the exact same minified variable names.
  const game=lookup('client',878);
  let count=0;
  const updated=game.replace(/(const |,)([a-z]+)=e\.order\(([^;]+?)\);/g,(_,prefix,name,args)=>{
    count++;
    return (prefix===','?';':'')+`let ${name}=e.order(${args});if(${name}.then)${name}=await ${name};`;
  });
  if(count!==19)throw Error('Review v31 order callbacks');
  screen(game,updated);
  change(1268,'p=(e,t)=>{const o=x(e,{carrier:R.id,...t});',
         'p=async(e,t)=>{let o=x(e,{carrier:R.id,...t});if(o.then)o=await o;');
  change(1273,'K=(t,s,l)=>{const n=e.order(t,s);',
         'K=async(t,s,l)=>{let n=e.order(t,s);if(n.then)n=await n;');
  change(1273,"onPress:()=>{K('commission_commander'", "onPress:async()=>{await K('commission_commander'");
  change(1274,'k=(t,l,n)=>{const o=e.order(t,l);',
         'k=async(t,l,n)=>{let o=e.order(t,l);if(o.then)o=await o;');

  screen('function G({game:e',`
    function RoomBar({game,sheet,...props}){
      const status=o.useSyncExternalStore(
        listener=>game.events.on('roomStatus',listener),()=>game.onlineStatus);
      const retry=status==='Retry now';
      const info=retry?'Connection lost · retrying automatically':
        game.onlineExpired?'Room expired. Return to the menu for a new invite.':props.info;
      return B.jsxs(B.Fragment,{children:[
        B.jsx(U.BottomBar,{...props,info,endLabel:status??props.endLabel,
          resolving:!retry && game.resolving,
          onEndTurn:retry?()=>game.retryRoom():props.onEndTurn}),
        sheet && status && B.jsx('div',{role:'status',style:{
          position:'fixed',top:'max(8px, env(safe-area-inset-top))',alignSelf:'center',
          color:'#ffe9bb',background:'#251c14',padding:'8px 12px',borderRadius:12,
          pointerEvents:'none',zIndex:1000,font:'bold 14px system-ui'
        },children:retry?'Connection lost · retrying':status})
      ]});
    }
    function G({game:e`);
  screen('U.BottomBar,{layer:Q','e.online?.seat?RoomBar:U.BottomBar,{game:e,sheet:ce.kind!=="none",layer:Q');
  screen("e.onlineStatus??(reviewRemaining?", "(e.online?.seat?void 0:e.onlineStatus)??(reviewRemaining?");
  screen("U.TopBar,{lastReport:e.lastReport","U.TopBar,{online:!!e.online,lastReport:e.lastReport");
  change(1284,'_e.TopBar=function({world:e','_e.TopBar=function({online,world:e');
  change(1284,"children:b?'Resolving':e.winner?'Complete':'Planning'",
    "children:online&&!e.winner?(b?'Online':e.turn>1?'Ready':'Planning'):b?'Resolving':e.winner?'Complete':'Planning'");
  change(1284,'style:R.endTxt,numberOfLines:1,children:j',
              'style:R.endTxt,accessibilityLiveRegion:"polite",numberOfLines:1,children:j');
  screen('P.TurnReportSheet,{world:we','P.TurnReportSheet,{online:!!e.online,world:we');
  change(1293,'_e.TurnReportSheet=function({world:e','_e.TurnReportSheet=function({online,world:e');
  change(1293,'title:`Turn ${n.turn} report`','title:online?`Round ${e.turn} ready · Turn ${n.turn} report`:`Turn ${n.turn} report`');

  lobby("C(e instanceof Error?e.message:'Could not open a match.')",
    "C(e.status===403?'Room expired. Create a new match.':e.status===404?'Invalid or expired invite. Ask for a new link.':e instanceof Error?e.message:'Could not open a match.')");
  lobby("e&&C(t instanceof Error?t.message:'Could not reconnect.')",
    "e&&(t.status===403?(e=false,clearInterval(o),w(null),C('Room expired. Create a new match.')):C('Connection lost · retrying…'))");
}
