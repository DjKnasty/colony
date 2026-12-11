// Installed at document start only by the local Playwright test. No URLs, request
// bodies, identifiers or game snapshots enter the measurements.
(() => {
  const now=()=>performance.timeOrigin+performance.now();
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const m=window.timings={delay:0,posts:0,accepted:0,conflicts:0,polls:0,empty:0,draws:0};
  const request=window.fetch;
  window.fetch=async function(url,options){
    if(typeof url!=='string'||!url.startsWith('/api/rooms/'))return request(url,options);
    const write=/\/(order|end)\?/.test(url);
    if(write)m.posts++;
    if(options.method==='GET')m.polls++;
    const lag=m.delay;
    if(lag)await delay(lag/2);
    if(m.offline)throw new TypeError('offline');
    if(m.expire)return new Response('{"error":"Seat or room expired"}',{status:403});
    const response=await request(url,options);
    if(write){
      m.reply=now();
      m.code=response.status;
      if(response.ok)m.accepted++;
      if(response.status===409)m.conflicts++;
      if(m.drop){m.drop=false;throw new TypeError('lost response')}
    }
    if(lag)await delay(lag/2);
    if(response.status===204)m.empty++;
    if(write)m.delivered=now();
    return response;
  };
  window.arm=()=>{
    for(const k of ['tap','pending','reply','code','delivered','settled','visible','paint'])delete m[k];
    document.addEventListener('pointerdown',()=>m.tap=now(),{once:true,capture:true});
  };
  new MutationObserver(()=>{
    if(!document.body)return;
    const text=document.body.textContent;
    const pending=/Syncing|Sending order|Sending turn/.test(text);
    if(m.tap&&pending&&!m.pending){
      m.pending=now();
      requestAnimationFrame(()=>{
        if(/Syncing|Sending order|Sending turn/.test(document.body.textContent))m.visible=now();
      });
    }
    if(m.tap&&m.delivered&&!pending&&!m.settled)m.settled=now();
    if(text.includes('Turn 2')&&!m.round){
      m.round=now();
      requestAnimationFrame(()=>m.roundFrame=now());
    }
  }).observe(document,{childList:true,subtree:true,characterData:true});
  for(const name of ['WebGLRenderingContext','WebGL2RenderingContext']){
    const proto=window[name]?.prototype;
    if(!proto)continue;
    for(const method of ['drawElements','drawArrays']){
      const draw=proto[method];
      proto[method]=function(...args){
        if(this.canvas.clientWidth>=300){
          m.draws++;
          if(m.drag&&!m.dragDraw)m.dragDraw=now();
          if(m.round&&!m.roundDraw)m.roundDraw=now();
        }
        return draw.apply(this,args);
      };
    }
  }
  document.addEventListener('pointermove',()=>{
    if(m.dragging&&!m.drag){m.drag=now();requestAnimationFrame(()=>m.dragFrame=now())}
  },true);
})();
