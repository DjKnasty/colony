// Client-only advisory. Never use remembered or hidden enemy positions, and
// never move, split, or cancel an order for the player.
export function gathererDanger(world,colony,vision,sim){
  if(!colony||colony.eliminated||!vision||world.winner)return [];
  const targets=new Map();
  for(const ant of colony.living()){
    if(!sim.canAssignForage(ant))continue;
    const honey=ant.caste==='replete'||ant.data.cargo?.resource==='sugar';
    if(!honey&&ant.layer!==sim.Layer.SURFACE&&sim.jobOf(ant)!=='forage'&&
       !sim.hasForageAssignment(ant)&&!ant.data.cargo)continue;
    const at=sim.onLayer(ant,ant.layer),key=sim.hkey(at);
    if(!targets.has(key))targets.set(key,{key,at,honey:0,foragers:0,rivals:new Set()});
    const row=targets.get(key);
    if(honey)row.honey++;
    else row.foragers++;
  }
  if(!targets.size)return [];
  for(const rival of world.colonyList()){
    if(rival.id===colony.id||rival.eliminated)continue;
    const checked=new Set();
    for(const ant of rival.living()){
      if(!sim.isVisible(vision,ant)||ant.data.scentRole||ant.data.shipment||
         ant.data.broodCargo||sim.memberDef(ant).attack<=0||
         (sim.memberRole(ant)==='worker'&&!ant.data.draft)||sim.maxMP(ant,rival)<=0)continue;
      const key=sim.hkey(ant);
      if(checked.has(key))continue;
      checked.add(key);
      for(const edge of sim.edges(world,ant,rival)){
        targets.get(sim.hkey(edge.to))?.rivals.add(rival.faction.name);
      }
    }
  }
  return [...targets.values()].filter(row=>row.rivals.size).sort((a,b)=>
    Number(b.honey>0)-Number(a.honey>0)||b.honey+b.foragers-a.honey-a.foragers||
    a.key.localeCompare(b.key)).map(({key,at,honey,foragers,rivals})=>{
    const groups=[];
    if(honey)groups.push(honey===1?'1 Honeydew carrier':honey+' Honeydew carriers');
    if(foragers)groups.push(foragers===1?'1 Forager':foragers+' Foragers');
    return {key,at,title:groups.join(' + ')+' in danger',detail:[...rivals].sort().join(', ')+' nearby'};
  });
}

export default function({edit}){
  const screen=(before,after)=>edit('client',878,before,after);
  screen('function G({game:e,onExit:G,onNewGame:I})',gathererDanger.toString()+'\nfunction G({game:e,onExit:G,onNewGame:I})');
  screen('[turnReview,setTurnReview]=(0,o.useState)(null),','[turnReview,setTurnReview]=(0,o.useState)(null),[dangerChoice,setDangerChoice]=(0,o.useState)(null),');
  screen('const rivalRace=',`const dangerRows=(0,o.useMemo)(()=>gathererDanger(we,Re,Le,y),[we,Re,Le,V]);
  const dangerIndex=Math.max(0,dangerRows.findIndex(row=>row.key===dangerChoice));
  const danger=ce.kind==='none'&&de.kind==='normal'?dangerRows[dangerIndex]:null;
  const rivalRace=`);
  screen('raceThreat:raceVisible?rivalRace:void 0}',`raceThreat:raceVisible?rivalRace:void 0,danger,
    dangerIndex,dangerCount:dangerRows.length,
    onNextDanger:()=>setDangerChoice(dangerRows[(dangerIndex+1)%dangerRows.length]?.key),
    onViewDanger:()=>{if(!danger)return;const at=danger.at;Ge();J(at.layer);X(at);ee(at);z(at)}
  }`);
  screen("!Ae&&'none'===ce.kind&&!e.over","!Ae&&!danger&&'none'===ce.kind&&!e.over");
  const hud=(before,after)=>edit('client',1284,before,after);
  hud('onVictory,raceThreat})','onVictory,raceThreat,danger,dangerIndex,dangerCount,onNextDanger,onViewDanger})');
  hud('children:raceThreat.action})]})]})},_e.BottomBar=',`children:raceThreat.action})]}),danger&&(0,m.jsxs)(s.default,{
    style:{flexDirection:'row',marginTop:4,borderRadius:8,borderWidth:1,borderColor:'#e19663',backgroundColor:'#3d2019',alignItems:'stretch'},
    children:[(0,m.jsxs)(n.default,{
      onPress:onViewDanger,accessibilityRole:'button',accessibilityLabel:danger.title+'. '+danger.detail+'. View stack',
      style:{flex:1,minHeight:44,paddingHorizontal:8,paddingVertical:4,justifyContent:'center'},
      children:[(0,m.jsx)(l.default,{style:{color:'#ffe4d8',fontSize:14,fontWeight:'800'},accessibilityLiveRegion:'polite',children:danger.title}),
        (0,m.jsx)(l.default,{numberOfLines:1,style:{color:'#ffcd9e',fontSize:13},children:danger.detail+' · View stack'})]
    }),dangerCount>1&&(0,m.jsx)(n.default,{
      accessibilityRole:'button',accessibilityLabel:'Next danger warning. '+(dangerIndex+1)+' of '+dangerCount,
      onPress:onNextDanger,style:{minWidth:60,minHeight:44,alignItems:'center',justifyContent:'center',borderLeftWidth:1,borderLeftColor:'#a66046'},
      children:(0,m.jsx)(l.default,{style:{color:'#ffe4d8',fontSize:14,fontWeight:'800'},children:(dangerIndex+1)+'/'+dangerCount+' ›'})
    })]
  })]})},_e.BottomBar=`);
}
