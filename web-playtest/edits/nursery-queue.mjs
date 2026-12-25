// Read-only Brood panel. Derive the view from the player's current confirmed
// world; never infer enemy queues, spend supplies, or predict future Labor.
export default function ({ edit }) {
  const inNest = (before, after) => edit('client', 1286, before, after);
  inNest("A=Math.floor(l.ledger.get('larvae'))", "[showBroodQueue,setShowBroodQueue]=(0,t.useState)(false),A=Math.floor(l.ledger.get('larvae'))");
  inNest(']}),J&&(0,w.jsxs)(c.default,{style:C.advice', `]}),
      void 0===B&&(0,w.jsx)(BroodQueue,{world:e,colony:l,expanded:showBroodQueue,toggle:()=>setShowBroodQueue(!showBroodQueue)}),
      J&&(0,w.jsxs)(c.default,{style:C.advice`);
  inNest('function v({id:e})', `function BroodQueue({world,colony,expanded,toggle}){
    const groups=new Map();
    for(const brood of colony.brood){
      const turns=Math.max(1,Math.ceil(brood.turns_left));
      const key=brood.caste+':'+turns;
      if(!groups.has(key))groups.set(key,{caste:brood.caste,turns,count:0});
      groups.get(key).count++;
    }
    const timeRows=[...groups.values()].sort((a,b)=>a.turns-b.turns).map(row=>({
      key:'hatch:'+row.caste+':'+row.turns,
      title:(row.count>1?row.count+' × ':'')+(0,y.casteName)(row.caste),
      status:row.turns===1?'Hatches next turn':'Hatches in '+row.turns+' turns',
      active:row.turns===1
    }));
    const gates=(0,u.nestEntrances)(world,colony);
    const districts=gates.some(gate=>gate.projects?.some(project=>project.cocoon))?
      (0,u.nestDistricts)(world,colony):null;
    const laborRows=gates.flatMap((gate,gateIndex)=>(gate.projects??[]).flatMap((project,position)=>{
      if(!project.cocoon)return [];
      const def=(0,u.projectDef)(project);
      const pending=position>0;
      const label=(gates.length>1?'Nest '+(gateIndex+1)+' · ':'')+(pending?'Queue #'+(position+1):'Front of queue');
      const progress=Math.max(0,Math.min(def.labor,Number((0,u.projectProgress)(project,world.turn))||0));
      const progressText=Math.floor(progress)+'/'+def.labor+' Labor';
      let state;
      if(pending)state=project.paid?'Waiting · '+progressText:'Waiting in queue';
      else if((0,u.productionLabor)(world,colony,gate,districts).royal)state='Paused by siege';
      else if(!project.paid)state=colony.ledger.canAfford((0,u.projectCost)(colony,project))?'Starts at production':'Waiting for supplies';
      else if(progress>=def.labor)state='Labor complete · Awaiting hatch';
      else state=progressText;
      return [{
        key:'nest:'+gate.q+','+gate.r+':'+position,
        title:(0,y.casteName)(project.cocoon.caste),
        status:label+' · '+state,
        active:!pending
      }];
    }));
    const rows=timeRows.concat(laborRows),count=colony.brood.length+laborRows.length;
    return (0,w.jsxs)(c.default,{style:[C.guideBox,{marginTop:10,gap:6}],children:[
      (0,w.jsx)(o.default,{accessibilityRole:'header',style:C.name,children:'Larva production queue'}),
      count===0?(0,w.jsx)(o.default,{style:m.ui.body,children:'Nothing queued. Raise a larva below to start.'}):
        (0,w.jsx)(o.default,{style:m.ui.small,accessibilityLiveRegion:'polite',children:count+' in production'}),
      rows.slice(0,expanded?rows.length:4).map(row=>(0,w.jsxs)(c.default,{
        style:{paddingVertical:4,borderTopColor:'#66492a',borderTopWidth:l.default.hairlineWidth},
        children:[(0,w.jsx)(o.default,{style:C.name,children:row.title}),
          (0,w.jsx)(o.default,{style:[m.ui.body,{fontSize:14,color:row.active?'#e7c675':m.INK}],children:row.status})]
      },row.key)),
      rows.length>4&&(0,w.jsx)(i.default,{accessibilityRole:'button',accessibilityState:{expanded},
        onPress:toggle,style:[m.ui.btn,{minHeight:44,alignSelf:'flex-start'}],
        children:(0,w.jsx)(o.default,{style:m.ui.btnTxt,children:expanded?'Show less':'Show '+(rows.length-4)+' more'})
      })
    ]});
  }
  function v({id:e})`);
}
