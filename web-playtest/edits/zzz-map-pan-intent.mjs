// A swipe must never call the board-action handler. The shipped recognizers
// overlap: pan activates at 5 CSS px but tap/hold still permit 10/8 CSS px.
export default function ({edit}) {
  const map=(before,after)=>edit('client',896,before,after);
  map('Te=(0,c.useSharedValue)(!1),Ae=', 'Te=(0,c.useSharedValue)(!1),panWon=(0,c.useSharedValue)(!1),Ae=');
  map('onBegin:(function([e,t,o,l,u,n]){const c=function(){t(o),t(l),u.value=!1,n.value=0};return c.__closure=[t,o,l,u,n],c.__workletHash=0xb4738f3321e,c.__initData=e,c})([M,c.cancelAnimation,re,ve,Te,Ae]),',
      'onBegin:(function([e,t,o,l,u,n,p]){const c=function(){t(o),t(l),u.value=!1,n.value=0,p.value=!1};return c.__closure=[t,o,l,u,n,p],c.__workletHash=0x4591177da1,c.__initData=e,c})([M,c.cancelAnimation,re,ve,Te,Ae,panWon]),onActivate:(function(p){const f=function(){p.value=!0};return f.__closure=[p],f.__workletHash=0x4591177da2,f.__initData=mapPanActivated,f})(panWon),');
  map('maxDuration:320,maxDistance:10','maxDuration:320,maxDistance:4');
  map('minDuration:330,numberOfPointers:1,maxDistance:8','minDuration:330,numberOfPointers:1,maxDistance:4');
  for(const [data,cb,oldHash,newHash] of [['P','Ye',5175985456022,'0x4591177da3'],['z','Ne',2809734397079,'0x4591177da4']]){
    map(`onActivate:(function([e,t,o,l,u,n,c]){const s=function(e){t.value||o(l,(e.x-u.value)/n.value,(e.y-c.value)/n.value)};return s.__closure=[t,o,l,u,n,c],s.__workletHash=${oldHash},s.__initData=e,s})([${data},Te,s.scheduleOnRN,${cb},re,he,ve])`,
        `onActivate:(function([e,t,o,l,u,n,c,p]){const s=function(e){t.value||p.value||o(l,(e.x-u.value)/n.value,(e.y-c.value)/n.value)};return s.__closure=[t,o,l,u,n,c,p],s.__workletHash=${newHash},s.__initData=e,s})([${data},Te,s.scheduleOnRN,${cb},re,he,ve,panWon])`);
  }
  map('lastPanAt]=this.__closure;cancelAnimation(tx);cancelAnimation(ty);multiTouch.value=false;lastPanAt.value=0;','lastPanAt,panWon]=this.__closure;cancelAnimation(tx);cancelAnimation(ty);multiTouch.value=false;lastPanAt.value=0;panWon.value=false;');
  map('if(multiTouch.value)return;scheduleOnRN(selectAt,','if(multiTouch.value||panWon.value)return;scheduleOnRN(selectAt,');
  map('selectAt,tx,zoom,ty]=this.__closure;','selectAt,tx,zoom,ty,panWon]=this.__closure;');
  map('if(multiTouch.value)return;scheduleOnRN(holdAt,','if(multiTouch.value||panWon.value)return;scheduleOnRN(holdAt,');
  map('holdAt,tx,zoom,ty]=this.__closure;','holdAt,tx,zoom,ty,panWon]=this.__closure;');
  map('};const X=l.default.create({fill:{flex:1}})', '},mapPanActivated={code:"(function MapPanActivated(){const[panWon]=this.__closure;panWon.value=true;})"};const X=l.default.create({fill:{flex:1}})');
}
