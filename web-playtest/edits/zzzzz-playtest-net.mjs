// End Turn should refresh a stale revision and retry while the seat is still
// planning. A 409 is a match update, not a missed tile tap.
export default function({edit}){
  const controller=(from,to)=>edit('client',1296,from,to);

  controller(
    `if(this.onlineView?.ready[this.localColonyId])return 'Waiting for friend';`,
    `if(this.onlineView?.ready[this.localColonyId]){
        const ready=this.onlineView.ready??{};
        const colonies=this.world?.colonyList?.()??[];
        const seatIds=Object.keys(ready);
        const colonyOf=id=>colonies.find(c=>c.id===id);
        const label=id=>id===this.localColonyId?'You':colonyOf(id)?.faction?.name??id;
        const waiting=seatIds.filter(id=>ready[id]!==true);
        const done=seatIds.filter(id=>ready[id]===true);
        const names=list=>list.map(label).join(', ');
        if(!waiting.length)return 'Round resolving…';
        return 'Waiting · ready: '+(names(done)||'none')+' · still playing: '+names(waiting);
      }`
  );

  controller(
    'this.onlineBusy=t;\n    this.notifyRoom();\n  try{const s=this.world.turn;\n      const sentRevision=this.onlineView.revision;',
    `this.onlineBusy=t;
    this.notifyRoom();
  try{const s=this.world.turn;
      if(t==='end'){try{const fresh=await(0,l.seatView)(o);if(fresh&&this.online===o)this.applyOnline(fresh,false)}catch{}}
      if(t==='end'&&this.world.turn!==s)return {ok:true};
      const sentRevision=this.onlineView.revision;`
  );

  controller(
    `if('end'!==t||!e.roomApi||409!==e.status||this.online!==o)throw e;const n=await(0,l.seatView)(o);if(this.online!==o)return;if(!n)throw e;h=n.world?.turn!==s||'playing'!==n.status||n.ready[o.seat]?n:await(0,l.seatOrder)(o,'end',{revision:n.revision})`,
    `if('end'!==t||!e.roomApi||409!==e.status||this.online!==o)throw e;
          let n=await(0,l.seatView)(o);
          if(this.online!==o)return;
          if(!n)throw e;
          for(let attempt=0;attempt<4;attempt++){
            if(n.world?.turn!==s||'playing'!==n.status||n.ready[o.seat]){h=n;break}
            try{h=await(0,l.seatOrder)(o,'end',{revision:n.revision});break}
            catch(retry){
              if(!retry.roomApi||retry.status!==409||this.online!==o)throw retry;
              const previous=n.revision;
              n=await(0,l.seatView)(o);
              if(this.online!==o)return;
              if(!n)throw retry;
              if(n.revision<=previous||attempt===3)throw retry;
            }
          }`
  );

  controller(
    `const failure=e.roomApi&&e.status===409?'Board updated. Check the tile and try again.':
      e.roomApi && e.status<500?e.message:'Response lost. Check the board before retrying.';`,
    `const failure=e.roomApi&&e.status===409?(t==='end'?'Match updated. The board was refreshed — tap End Turn again.':'Match updated. Check the board and try again.'):
      e.roomApi && e.status<500?e.message:'Response lost. Check the board before retrying.';`
  );

  controller(
    `this.start(s.World.fromJSON(t.world)),this.onlineView=t,this.lastReport=t.report??null,this.onlineIdleSince=Date.now(),this.onlineFailures=0,`,
    `this.start(s.World.fromJSON(t.world)),this.onlineView=t,this.lastReport=t.report??null,this.lastReport&&this.events.emit('turnEnded',this.lastReport),this.onlineIdleSince=Date.now(),this.onlineFailures=0,`
  );

  controller(
    `409===e.status?'Board updated. Tap the target again.'`,
    `409===e.status?'Match updated. Tap the target again.'`
  );
}
