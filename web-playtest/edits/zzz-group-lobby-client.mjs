// Extend the confirmed v32 lobby without coupling multiplayer setup to the
// solo setup sheet or changing how seats are authenticated.
export default function ({ edit }) {
  const lobby=(before,after)=>edit('client',1351,before,after);
  const net=(before,after)=>edit('client',1297,before,after);
  net("['col1','col2'].includes(t.seat)","/^col[1-4]$/.test(t.seat)");
  net("_e.joinRoom=function(e,t,n){return o(\"/api/rooms/\"+encodeURIComponent(e)+'/join',{invite:t,faction:n}).then(c)}",
    `_e.joinRoom=function(e,t,n,joinKey){return o("/api/rooms/"+encodeURIComponent(e)+'/join',{invite:t,faction:n,joinKey}).then(c)},
    _e.groupJoinKey=function(roomId){
      if(!roomId.startsWith('group-'))return;
      const name='colony:join-in-progress:'+roomId;
      try{
        const prior=sessionStorage.getItem(name);
        if(/^[0-9a-f]{48}$/.test(prior??''))return prior;
      }catch{}
      const key=Array.from(crypto.getRandomValues(new Uint8Array(24)),byte=>byte.toString(16).padStart(2,'0')).join('');
      try{sessionStorage.setItem(name,key)}catch{}
      return key;
    },
    _e.clearGroupJoinKey=function(roomId){
      if(!roomId?.startsWith('group-'))return;
      try{sessionStorage.removeItem('colony:join-in-progress:'+roomId)}catch{}
    }`);

  lobby("const m=/^lobby-([adtep])([sml])-/.exec(id??'');",
    "const m=/^(?:lobby|group)-([adtep])([sml])([2-4])?-[0-9a-f]{32}$/.exec(id??'');");
  lobby("size:Object.keys(lobbySizes).find(k=>lobbySizes[k]===m[2])}:null;",
    "size:Object.keys(lobbySizes).find(k=>lobbySizes[k]===m[2]),players:Number(m[3]??2)}:null;");
  lobby(";\n_e.OnlineLobby=function", ";\nconst onlineMapCaps={small:5,medium:8,large:8};\n_e.OnlineLobby=function");
  lobby("[busy,setBusy]=t.useState(''),[copy,setCopy]=t.useState(false);",
    `[busy,setBusy]=t.useState(''),[copy,setCopy]=t.useState(false),
    [players,setPlayers]=t.useState(2),[bots,setBots]=t.useState([]),[showCpus,setShowCpus]=t.useState(false);
  const cpuCap=(pick,count)=>Math.min(4,onlineMapCaps[pick]-count);
  const adjustBots=(old,count)=>Array.from({length:count},(_,index)=>old[index]??null);
  function chooseSize(next){
    setSize(next);
    setBots(old=>adjustBots(old,Math.min(old.length,cpuCap(next,players))));
  }
  function choosePlayers(next){
    const count=Number(next);
    setPlayers(count);
    setBots(old=>adjustBots(old,Math.min(old.length,cpuCap(size,count))));
  }
  function chooseCpuCount(next){setBots(old=>adjustBots(old,Number(next)))}
  function chooseCpu(index,next){setBots(old=>old.map((value,i)=>i===index?next||null:value))}
  `);
  lobby("last?.roomId===invite.roomId&&last.seat==='col2'","last?.roomId===invite.roomId&&/^col[2-4]$/.test(last.seat)");
  lobby("y.createRoom(faction,{mode,size})",
    "y.createRoom(faction,{mode,size,players,bots})");
  lobby("latest=t.useRef(null),play=t.useRef(onPlay);","latest=t.useRef(null),play=t.useRef(onPlay),pendingJoin=t.useRef(null);");
  lobby("const result=invite?await y.joinRoom(invite.roomId,invite.invite,faction||undefined)",
    `const joinKey=invite?(pendingJoin.current?.roomId===invite.roomId?pendingJoin.current.key:y.groupJoinKey(invite.roomId)):undefined;
        if(joinKey)pendingJoin.current={roomId:invite.roomId,key:joinKey};
        const result=invite?await y.joinRoom(invite.roomId,invite.invite,faction||undefined,joinKey)`);
  lobby("y.saveSeat(current);setSeat(current);",
    "y.saveSeat(current);y.clearGroupJoinKey(current.roomId);pendingJoin.current=null;setSeat(current);");
  lobby("host=seat?.seat==='col1',joined=!!view?.lobby?.joined;",
    `host=seat?.seat==='col1',lobby=view?.lobby,
    target=Number(settings?.players??2),joinedCount=lobby?.joinedCount??(lobby?.joined?2:1),
    joined=joinedCount===target;`);
  lobby("const summary=settings?text(modeLabels[settings.mode]+' · '+sizeLabels[settings.size]+' map',p.label):null;",
    `const summary=settings?jsxs(c.default,{style:{gap:4},children:[
    text(modeLabels[settings.mode]+' · '+sizeLabels[settings.size]+' map',p.label),
    text(target+' real players'+(seat?' · '+(lobby?.bots?.length??0)+' CPU': ''),p.foot),
    !!lobby?.bots?.length&&text(lobby.bots.map((id,index)=>'CPU '+(index+1)+': '+(f.factions[id]?.name??'Random')).join(' · '),p.status)
  ]}):null;
  const countChoices=(min,max,singular)=>Object.fromEntries(Array.from({length:max-min+1},(_,i)=>{
    const number=min+i;
    return [String(number),number===0?'None':number+' '+singular+(singular==='CPU'?'':number===1?'':'s')];
  }));
  const cpus=Object.fromEntries(['',...f.ROSTER].map(k=>[k,k?f.factions[k].name:'Random']));
  `);
  lobby("seat?'Both players enter the battlefield when the host starts.':invite?'Choose your colony, then meet your friend in the lobby.':'Choose the rules and map before you send the invite.'",
    "seat?'The battlefield opens for everyone when the host starts.':invite?'Choose your colony, then meet the group in the lobby.':'Choose the rules, map and seats before you send the invite.'");
  lobby("host?(joined?'Your friend is here. Ready when you are.':'Waiting for your friend to join…'):'You’re in. Waiting for the host to start…'",
    "host?(joined?'Everyone is here. Ready when you are.':joinedCount+'/'+target+' players joined · Waiting for more…'):'You’re in · '+joinedCount+'/'+target+' players joined · Waiting for the host…'");
  lobby("!invite&&mode!=='all'&&text('Last surviving colony can still win. The turn limit still applies.',p.foot)",
    "!invite&&text(mode==='all'?'No turn limit. The match ends when a victory condition is met.':'No turn limit. Last surviving colony can still win.',p.foot)");
  lobby("!invite&&row('Map size',sizeLabels,size,setSize),",
    `!invite&&row('Map size',sizeLabels,size,chooseSize),
      !invite&&row('Real players',countChoices(2,4,'player'),String(players),choosePlayers),
      !invite&&row('CPU colonies',countChoices(0,cpuCap(size,players),'CPU'),String(bots.length),chooseCpuCount),
      !invite&&text((players+bots.length)+' of '+onlineMapCaps[size]+' colonies · '+(bots.length?(bots.filter(x=>!x).length+' CPU set to Random.'):'Share one invite with all your friends.'),p.foot),
      !invite&&bots.length>0&&action(showCpus?'Hide CPU factions':'Choose CPU factions',()=>setShowCpus(!showCpus)),
      !invite&&showCpus&&bots.map((faction,index)=>row('CPU '+(index+1)+' faction',cpus,faction??'',next=>chooseCpu(index,next))),`);
}
