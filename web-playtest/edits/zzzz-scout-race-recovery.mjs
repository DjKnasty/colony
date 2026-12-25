// A server-rejected stale movement is safe to retry once. A timeout,
// gateway rejection, or unconfirmed response is not. Keep the replay on the
// same turn, same seat, same units, and leave legality to the Worker.
export default function({edit}){
  edit('client',1296,
    `try{const s=this.world.turn;let h;try{h=await(0,l.seatOrder)(o,t,{...n,revision:this.onlineView.revision})}catch(e){if('end'!==t||!e.roomApi||409!==e.status||this.online!==o)throw e;`,
    `try{const s=this.world.turn;
      const sentRevision=this.onlineView.revision;
      const move=t==='order'&&(n.type==='move_group'||n.type==='queue_travel')?n.payload:null;
      const originalIds=move?.from?
        (Array.isArray(move.ids)?move.ids:this.movers(move.from,move.castes).map(unit=>unit.id)):[];
      let h;
      try{h=await(0,l.seatOrder)(o,t,{...n,revision:sentRevision})}
      catch(e){
        if(originalIds.length&&this.online===o&&e.roomApi&&e.status===409&&
           e.message==='Match changed. Refresh and try again.'){
          const fresh=await(0,l.seatView)(o);
          if(this.online!==o)return;
          if(fresh?.seat!==o.seat||!Number.isSafeInteger(fresh.revision)||fresh.revision<=sentRevision)throw e;
          const own=fresh.world?.colonies?.find(colony=>colony.id===o.seat);
          const at=move.from;
          const present=new Set((own?.members??[]).filter(unit=>
            unit.hp>0&&unit.q===at.q&&unit.r===at.r&&unit.layer===at.layer).map(unit=>unit.id));
          if(fresh.status!=='playing'||fresh.world?.winner||fresh.world?.turn!==s||
             fresh.ready?.[o.seat]!==false||!originalIds.every(id=>present.has(id))){
            this.applyOnline(fresh,false);
            this.onlineRetry=false;
            this.onlineFailures=0;
            return {ok:false,error:'Board updated. Check the tile and try again.'};
          }
          // Don't apply the intermediate map: a successful reply renders one
          // authoritative snapshot. An implicit stack stays pinned to its
          // original movers instead of targeting newcomers on the tile.
          h=await(0,l.seatOrder)(o,'order',{...n,
            payload:{...move,ids:originalIds},revision:fresh.revision});
        }else{
          if('end'!==t||!e.roomApi||409!==e.status||this.online!==o)throw e;`);
  edit('client',1296,
    `await(0,l.seatOrder)(o,'end',{revision:n.revision})}if(h&&this.online===o)`,
    `await(0,l.seatOrder)(o,'end',{revision:n.revision})}}if(h&&this.online===o)`);
}
