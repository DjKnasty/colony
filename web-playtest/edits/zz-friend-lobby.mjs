// Versioned invitation IDs record settings without changing or migrating room data.
export default function({edit,lookup}){
  const room=(before,after)=>edit('server',0,before,after);
  const net=(before,after)=>edit('client',1297,before,after);
  const modes={all:'a',domination:'d',trade:'t',evolution:'e',pheromone:'p'};
  const sizes={small:'s',medium:'m',large:'l'};
  const modeLabels={all:'All victories',domination:'Domination',trade:'Trade',evolution:'Evolution',pheromone:'Pheromone'};
  const sizeLabels={small:'Small',medium:'Medium',large:'Large'};
  const configCode=`
const lobbyModes=${JSON.stringify(modes)},lobbySizes=${JSON.stringify(sizes)};
const roomSettings=id=>{
  const m=/^lobby-([adtep])([sml])-/.exec(id??'');
  return m?{mode:Object.keys(lobbyModes).find(k=>lobbyModes[k]===m[1]),size:Object.keys(lobbySizes).find(k=>lobbySizes[k]===m[2])}:null;
};`;
  room("const SCENT_ROOM_PREFIX = 'scent1-';","const SCENT_ROOM_PREFIX = 'scent1-';"+configCode+`
function makeLobbyWorld(id,host,guest,settings,upgraded){
  const w=sim_1.newMatch(crypto.getRandomValues(new Uint32Array(1))[0]>>>1,undefined,
    [{owner:'human:1',faction:host},{owner:'human:2',faction:guest}],
    {variableStarts:true,mapSize:settings?.size,siegeLayout:upgraded,siegeDefense:upgraded});
  w.gameId=id;
  sim_1.enableCombinedVictories(w);
  sim_1.enableTreeTradeOpening(w);
  if(upgraded&&(!settings||settings.mode==='all'||settings.mode==='pheromone'))sim_1.enablePheromoneVictory(w);
  if(settings?.mode&&settings.mode!=='all')w.flags.friend_victory=({domination:1,trade:2,evolution:3,pheromone:4})[settings.mode];
  if(settings?.mode&&!['all','evolution'].includes(settings.mode))delete w.flags.evolution_victory;
  new sim_1.Simulation(w);
  for(const c of w.colonyList())delete c.flags.auto_brood;
  return w;
}`);
  const source=lookup('server',0);
  const route=source.split('\n').find(x=>x.includes('const url = new URL')&&x.includes('scent1-'));
  room(route,route.replace('scent1-','scent1-|lobby-[adtep][sml]-').replace('join|order|end|preview','join|start|order|end|preview'));
  room("const b = await readBody(req), roomId = SCENT_ROOM_PREFIX + rand(16), seatToken = rand(24), invite = rand(24), hostFaction = checkedFaction(b.faction, 'red_ants');",`
            const b=await readBody(req),seatToken=rand(24),invite=rand(24),hostFaction=checkedFaction(b.faction,'red_ants');
            const settings=b.mode!==undefined||b.size!==undefined;
            if(settings&&(!Object.hasOwn(lobbyModes,b.mode)||!Object.hasOwn(lobbySizes,b.size)))return error('Choose a valid game mode and map size',400);
            const roomId=(settings?'lobby-'+lobbyModes[b.mode]+lobbySizes[b.size]+'-':SCENT_ROOM_PREFIX)+rand(16);`);
  room("view: { revision: 0, seat: 'col1', status: 'waiting', ready: { col1: false, col2: false }, world: null, report: null }","view: asView({id:roomId,revision:0},'col1',compact)");
  const mid=source.slice(source.indexOf("            const upgraded = id.startsWith"),source.indexOf("            const upd = await db.prepare"));
  room(mid,`
            const secret=rand(24),settings=roomSettings(id);
            if(settings){
              const result=await db.prepare('UPDATE colony_rooms SET guest_hash=?,report=?,revision=revision+1,expires_at=? WHERE id=? AND guest_hash IS NULL AND expires_at>?')
                .bind(await digest(secret),JSON.stringify({lobbyGuest:guest}),t+WAIT_TTL,id,t).run();
              if(!result.meta.changes)return error('Both seats are taken or the invite expired',409);
              return res({roomId:id,seatToken:secret,seat:'col2',view:asView({...meta,guest_hash:true,revision:meta.revision+1},'col2',compact)},201);
            }
            const w=makeLobbyWorld(id,meta.host_faction,guest,null,id.startsWith(SCENT_ROOM_PREFIX));
`);
  room("SELECT revision,host_hash,ready1,ready2,CASE","SELECT id,revision,host_hash,guest_hash,ready1,ready2,CASE");
  room("        const b = await readBody(req);\n        if (b.revision !== row.revision)",`
        if(action==='start'){
            const settings=roomSettings(id);
            if(!settings||seat!=='col1')return error('Only the host can start this match',401);
            if(row.world)return res(asView(row,seat,compact));
            if(!row.guest_hash||!row.report)return error('Waiting for your friend to join',409);
            const guest=JSON.parse(row.report).lobbyGuest;
            if(!sim_1.ROSTER.includes(guest))return error('Your friend has not finished joining',409);
            const world=makeLobbyWorld(id,row.host_faction,guest,settings,true);
            const moved=await db.prepare('UPDATE colony_rooms SET world=?,report=NULL,revision=revision+1,expires_at=? WHERE id=? AND revision=? AND world IS NULL AND expires_at>?')
              .bind(JSON.stringify(world.toJSON()),t+TTL,id,row.revision,t).run();
            if(!moved.meta.changes)return error('Lobby changed. Refresh and try again.',409);
            return res(asView({...row,revision:row.revision+1,report:null},seat,compact,world));
        }
        const b = await readBody(req);
        if (b.revision !== row.revision)`);
  room("report: safeReport(report ?? (row.report ? JSON.parse(row.report) : null), seat) };",`
        report: world?safeReport(report ?? (row.report ? JSON.parse(row.report) : null), seat):null };
    const settings=roomSettings(row.id);
    if(settings&&!world)base.lobby={...settings,joined:!!row.guest_hash};`);
  room("'great_tree_hub_v1'].includes(k)","'great_tree_hub_v1', 'friend_victory','map_size'].includes(k)");
  edit('server',56,"        const trade = (0, trade_1.advanceTradeVictory)(world);\n        const evolution = (0, evolution_1.advanceEvolutionVictory)(world);\n        const scent = (0, pheromone_1.advancePheromoneVictory)(world);",`
        const goal=world.flags.friend_victory;
        const trade=!goal||goal===2?(0,trade_1.advanceTradeVictory)(world):undefined;
        const evolution=!goal||goal===3?(0,evolution_1.advanceEvolutionVictory)(world):[];
        const scent=!goal||goal===4?(0,pheromone_1.advancePheromoneVictory)(world):[];`);
  net('_e.createRoom=function(e){return o(t,{faction:e}).then(c)}',`_e.createRoom=function(e,n){return o(t,{faction:e,...n}).then(c)},_e.startRoom=function(t){return o('/api/rooms/'+encodeURIComponent(t.roomId)+'/start',{},t).then(e.expandSeatView)}`);
  const old=lookup('client',1351),begin=old.indexOf(',_e.OnlineLobby='),end=old.indexOf(';var t=r(d[0])');
  edit('client',1351,old.slice(begin,end),';'+configCode+`
const modeLabels=${JSON.stringify(modeLabels)},sizeLabels=${JSON.stringify(sizeLabels)};
_e.OnlineLobby=function({onBack,onPlay}){
  const safe=u.useSafeAreaInsets(), [invite]=t.useState(y.inviteFromUrl),[last]=t.useState(y.savedSeat),
    [seat,setSeat]=t.useState(null),[view,setView]=t.useState(null),[faction,setFaction]=t.useState(invite?'':'red_ants'),
    [mode,setMode]=t.useState('all'),[size,setSize]=t.useState('small'),[error,setError]=t.useState(''),
    [busy,setBusy]=t.useState(''),[copy,setCopy]=t.useState(false);
  const lock=t.useRef(false),launched=t.useRef(false),latest=t.useRef(null),play=t.useRef(onPlay);
  play.current=onPlay;
  function apply(s,v){
    if(!v||launched.current)return;
    if(latest.current?.id===s.roomId&&latest.current.rev>v.revision)return;
    latest.current={id:s.roomId,rev:v.revision};
    setView(v);
    if(v.world){launched.current=true;play.current(s,v)}
  }
  const tell=err=>err?.roomExpired===true||err?.status===403&&err.message==='Seat or room expired'?'This room has expired. Ask the host for a fresh invite.':err?.status===404?'This invite is invalid or expired. Ask for a fresh link.':err?.message||'Could not open the match. Try again.';
  async function open(resume){
    if(lock.current)return;
    lock.current=true;setBusy(resume?'Reconnecting…':invite?'Joining friend…':'Creating invite…');setError('');
    try{
      const inTab=y.savedSeat(true),fromLink=invite&&(inTab?.roomId===invite.roomId?inTab:last?.roomId===invite.roomId&&last.seat==='col2'?last:null);
      let current=resume?last:fromLink,v;
      if(current){v=await y.seatView(current)}
      else{
        const result=invite?await y.joinRoom(invite.roomId,invite.invite,faction||undefined):await y.createRoom(faction,{mode,size});
        if(!result)throw new Error('The room did not respond. Try again.');
        ({view:v,...current}=result);
      }
      y.saveSeat(current);setSeat(current);y.clearInvite();apply(current,v);
    }catch(e){setError(tell(e))}finally{lock.current=false;setBusy('')}
  }
  async function start(){
    if(lock.current||!seat)return;
    lock.current=true;setBusy('Loading battlefield…');setError('');
    try{apply(seat,await y.startRoom(seat))}
    catch(e){setError(tell(e))}
    finally{lock.current=false;setBusy('')}
  }
  t.useEffect(()=>{
    if(!seat)return;
    let active=true,pending=false,timer=0;
    const poll=async()=>{
      clearTimeout(timer);
      if(!active||pending||document.hidden||launched.current)return;
      pending=true;let expired=false;
      try{
        const v=await y.seatView(seat,latest.current?.rev);
        if(active){setError('');apply(seat,v)}
      }catch(e){if(active){expired=e?.roomExpired===true||e?.status===403&&e.message==='Seat or room expired';setError(expired?tell(e):'Connection interrupted. Retrying…')}}
      finally{pending=false;if(active&&!expired&&!launched.current)timer=setTimeout(poll,1500)}
    };
    timer=setTimeout(poll,800);
    document.addEventListener('visibilitychange',poll);window.addEventListener('pageshow',poll);window.addEventListener('online',poll);
    return()=>{active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',poll);window.removeEventListener('pageshow',poll);window.removeEventListener('online',poll)}
  },[seat]);
  const jsx=b.jsx,jsxs=b.jsxs,text=(children,style,extra)=>jsx(s.default,{style,children,...extra});
  const action=(name,fn,primary=false,disabled=!!busy)=>jsx(n.default,{accessibilityRole:'button',disabled,onPress:fn,style:[h.ui.btn,primary&&h.ui.btnPrimary,p.action,disabled&&{opacity:.65}],children:text(name,h.ui.btnTxt)});
  const row=(label,choices,value,set)=>jsxs(c.default,{style:{marginBottom:14},children:[text(label,p.label),jsx(c.default,{style:p.options,children:Object.entries(choices).map(([k,label])=>jsx(n.default,{accessibilityRole:'button',accessibilityState:{selected:k===value,disabled:!!busy},disabled:!!busy,onPress:()=>set(k),style:[p.choice,k===value&&p.chosen],children:text(label,p.choiceText)},k))})]});
  const settings=view?.lobby??roomSettings(seat?.roomId??invite?.roomId),host=seat?.seat==='col1',joined=!!view?.lobby?.joined;
  const summary=settings?text(modeLabels[settings.mode]+' · '+sizeLabels[settings.size]+' map',p.label):null;
  const factions=Object.fromEntries((invite?['',...f.ROSTER]:f.ROSTER).map(k=>[k,k?f.factions[k].name:'Pick for me']));
  return jsx(o.default,{style:p.page,contentContainerStyle:[p.wrap,{paddingTop:safe.top+18,paddingBottom:safe.bottom+24}],children:jsxs(c.default,{style:p.body,children:[
    jsx(n.default,{accessibilityRole:'button',onPress:()=>{y.clearInvite();onBack()},style:p.back,children:text('Main menu',p.backText)}),
    text('COLONY ONLINE',p.kicker),text(seat?'Match lobby':invite?'Join your friend':'Play a friend',p.title,{accessibilityRole:'header'}),
    text(seat?'Both players enter the battlefield when the host starts.':invite?'Choose your colony, then meet your friend in the lobby.':'Choose the rules and map before you send the invite.',p.intro),
    seat?jsxs(c.default,{style:[h.ui.panel,p.card],children:[
      summary,
      text(busy||(host?(joined?'Your friend is here. Ready when you are.':'Waiting for your friend to join…'):'You’re in. Waiting for the host to start…'),p.status,{accessibilityLiveRegion:'polite'}),
      host&&seat.invite&&!joined&&jsxs(b.Fragment,{children:[text(y.inviteLink(seat),p.url,{selectable:true}),action(copy?'Copied!':'Copy invite link',async()=>{try{await navigator.clipboard.writeText(y.inviteLink(seat));setCopy(true)}catch{setError('Select the link above to copy it.')}},true)]}),
      host&&joined&&action(busy||'Start match',start,true)
    ]}):jsxs(c.default,{style:[h.ui.panel,p.card],children:[
      summary,!invite&&row('Game mode',modeLabels,mode,setMode),!invite&&row('Map size',sizeLabels,size,setSize),
      !invite&&mode!=='all'&&text('Last surviving colony can still win. The turn limit still applies.',p.foot),
      row('Your colony',factions,faction,setFaction),
      action(busy||(invite?'Join lobby':'Create invite'),()=>open(false),true),
      last&&!invite&&action('Resume last online match',()=>open(true))
    ]}),
    error&&text(error,p.error,{accessibilityRole:'alert'}),
    text('Online matches don’t replace your solo save.',p.foot)
  ]})})
}`);
}
