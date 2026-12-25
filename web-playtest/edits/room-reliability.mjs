// Distinguish application seat expiry from a CDN/network interruption, and
// resume reads when Safari restores a page or the network reconnects.
export default function({edit}){
  const controller=(from,to)=>edit('client',1296,from,to);
  const http=(from,to)=>edit('client',1297,from,to);
  http("const s=await o.json();if(!o.ok){const e=new Error('string'==typeof s.error?s.error:'Could not reach the match. Please try again.');throw Object.assign(e,{status:o.status})}return s", `
    const workerJson=(o.headers.get('content-type')||'').toLowerCase().includes('application/json');
    let payload;
    if(workerJson)try{payload=await o.json()}catch(error){if(o.ok)throw error}
    if(!o.ok){
      const roomApi=workerJson && typeof payload?.error==='string';
      const message=roomApi?payload.error:'Could not reach the match. Reconnecting…';
      throw Object.assign(new Error(message),{status:o.status,roomApi,roomExpired:
        roomApi&&o.status===403&&payload.error==='Seat or room expired'});
    }
    if(!workerJson)throw new Error('Could not reach the match. Reconnecting…');
    return payload
  `);
  controller('if(error.status===403)return this.expireRoom()', 'if(error.roomExpired)return this.expireRoom()');
  controller("if(e.status===403){this.expireRoom();return {ok:false,error:'Room expired'}}",
    "if(e.roomExpired){this.expireRoom();return {ok:false,error:'Room expired'}}");
  controller("if('end'!==t||409!==e.status||this.online!==o)throw e;",
    "if('end'!==t||!e.roomApi||409!==e.status||this.online!==o)throw e;");
  controller("const failure=e.status===409?", "const failure=e.roomApi&&e.status===409?");
  controller("e.status && e.status<500?e.message:", "e.roomApi && e.status<500?e.message:");
  controller("if(!e.status || e.status>=500)this.recentWrite=", "if(!e.roomApi || e.status>=500)this.recentWrite=");
  controller("onlineBusy=!1;onlineRetry=!1;",`
    onOnlineReturn=()=>{
      if(!this.online||this.onlineBusy||this.onlineExpired||this.over||
         typeof document!=='undefined'&&document.hidden)return;
      this.cancelOnlinePoll();
      this.onlineIdleSince=Date.now();
      this.scheduleOnline(0);
    };
    onlineBusy=!1;onlineRetry=!1;`);
  controller("document.addEventListener('visibilitychange',this.onOnlineVisibility),this.scheduleOnline()",`
    document.addEventListener('visibilitychange',this.onOnlineVisibility),
    typeof window!=='undefined'&&(window.addEventListener('online',this.onOnlineReturn),
      window.addEventListener('pageshow',this.onOnlineReturn)),
    this.scheduleOnline()`);
  controller("document.removeEventListener('visibilitychange',this.onOnlineVisibility),this.onlineBusy",`
    document.removeEventListener('visibilitychange',this.onOnlineVisibility),
    typeof window!=='undefined'&&(window.removeEventListener('online',this.onOnlineReturn),
      window.removeEventListener('pageshow',this.onOnlineReturn)),
    this.onlineBusy`);
}
