// Put a read-only building queue and one legal recommendation at the top of
// Chambers. The existing order controls, costs and placement are unchanged.
export default function ({ edit }) {
  const inNest = (before, after) => edit('client', 1286, before, after);
  inNest("A=Math.floor(l.ledger.get('larvae'))", "[showBuildingQueue,setShowBuildingQueue]=(0,t.useState)(false),A=Math.floor(l.ledger.get('larvae'))");
  inNest("(0,w.jsx)(i.default,{accessibilityRole:'button',accessibilityLabel:retreatActive", `q==='chambers'&&(0,w.jsx)(ChambersAtAGlance,{world:e,colony:l,canBuild:K,hasSite:!!V,hasWorkers:!!Y,build:k,
      expanded:showBuildingQueue,toggle:()=>setShowBuildingQueue(!showBuildingQueue)}),
    (0,w.jsx)(i.default,{accessibilityRole:'button',accessibilityLabel:retreatActive`);
  inNest('children:"Production queue"}),(0,w.jsx)(x.ProductionPanel', 'children:"Manage production"}),(0,w.jsx)(x.ProductionPanel');
  inNest('function v({id:e})', `function ChambersAtAGlance({world,colony,canBuild,hasSite,hasWorkers,build,expanded,toggle}){
    const gates=(0,u.nestEntrances)(world,colony);
    const districts=gates.some(gate=>gate.projects?.some(project=>!project.cocoon))?
      (0,u.nestDistricts)(world,colony):null;
    const rows=gates.flatMap((gate,gateIndex)=>(gate.projects??[]).flatMap((project,position)=>{
      if(project.cocoon)return [];
      const def=(0,u.projectDef)(project);
      const label=(gates.length>1?'Nest '+(gateIndex+1)+' · ':'')+(position?'Queue #'+(position+1):'Front of queue');
      const progress=Math.max(0,Math.min(def.labor,Number((0,u.projectProgress)(project,world.turn))||0));
      const labor=Math.floor(progress)+'/'+def.labor+' Labor';
      let state;
      if(position)state=project.paid?'Waiting · '+labor:'Waiting in queue';
      else if((0,u.productionLabor)(world,colony,gate,districts).royal)state='Paused by siege';
      else if(!project.paid){
        const short=Object.fromEntries(Object.entries((0,u.projectCost)(colony,project))
          .map(([resource,cost])=>[resource,Math.ceil((cost-colony.ledger.get(resource))*10)/10])
          .filter(([,amount])=>amount>0));
        state=Object.keys(short).length?'Need '+(0,j.chamberCostLabel)(short):'Supplies ready · Starts at production';
      }else state=progress>=def.labor?'Labor complete · Awaiting construction':labor;
      return [{key:'building:'+gate.q+','+gate.r+':'+position,title:def.name,status:label+' · '+state}];
    }));
    const ready=canBuild&&hasSite?(0,u.buildableChambers)(colony).filter(choice=>choice.ok):[];
    const priorities=['granary','fungus_garden','pantry_satellite','tunnel_workshop','venom_gallery','raft_chamber'];
    const pending=new Set(gates.flatMap(gate=>(gate.projects??[]).filter(project=>!project.cocoon).map(project=>project.chamber)));
    const pick=priorities.map(id=>ready.find(option=>option.id===id&&!pending.has(id)&&!colony.chamberCount(id))).find(Boolean)
      ??ready.find(option=>!pending.has(option.id));
    const reason=!canBuild?'This colony uses a temporary camp instead of permanent chambers.':
      !hasWorkers?'Move a worker underground to unlock construction.':
      !hasSite?'Dig an empty tunnel before starting another room.':
      rows.length?'Keep a worker on Tend to move your queued buildings along.':'Check room costs and requirements below.';
    return (0,w.jsxs)(c.default,{style:{gap:4,marginBottom:6},children:[
      (0,w.jsxs)(c.default,{style:[C.guideBox,{gap:6}],children:[
        (0,w.jsx)(o.default,{accessibilityRole:'header',style:C.name,children:'Building production queue'}),
        (0,w.jsx)(o.default,{style:m.ui.body,accessibilityLiveRegion:'polite',
          children:rows.length?rows.length+' queued':'No buildings queued.'}),
        rows.slice(0,expanded?rows.length:4).map(row=>(0,w.jsxs)(c.default,{
          style:{paddingVertical:4,borderTopColor:'#66492a',borderTopWidth:l.default.hairlineWidth},
          children:[(0,w.jsx)(o.default,{style:C.name,children:row.title}),
            (0,w.jsx)(o.default,{style:[m.ui.body,{fontSize:14}],children:row.status})]
        },row.key)),
        rows.length>4&&(0,w.jsx)(i.default,{accessibilityRole:'button',accessibilityState:{expanded},
          style:[m.ui.btn,{minHeight:44,alignSelf:'flex-start'}],onPress:toggle,
          children:(0,w.jsx)(o.default,{style:m.ui.btnTxt,children:expanded?'Show less':'Show '+(rows.length-4)+' more'})
        })
      ]}),
      (0,w.jsxs)(c.default,{style:C.advice,children:[
        (0,w.jsx)(o.default,{accessibilityRole:'header',style:C.name,children:'Fred recommends'}),
        (0,w.jsx)(o.default,{style:m.ui.body,children:pick?'Build a '+u.chambers[pick.id].name:'No room ready to build'}),
        (0,w.jsx)(o.default,{style:[m.ui.body,{fontSize:14}],children:pick?
          ((0,j.chamberDescription)(pick.id).purpose||(0,j.chamberDescription)(pick.id).effect)+' · '+(0,j.chamberCostLabel)(pick.cost):reason}),
        pick&&(0,w.jsx)(i.default,{accessibilityRole:'button',accessibilityLabel:'Choose a tunnel for '+u.chambers[pick.id].name,
          style:[m.ui.btn,C.adviceButton,{minHeight:44}],onPress:()=>build(pick.id),
          children:(0,w.jsx)(o.default,{style:m.ui.btnTxt,children:'Choose a tunnel'})
        })
      ]})
    ]});
  }
  function v({id:e})`);
}
