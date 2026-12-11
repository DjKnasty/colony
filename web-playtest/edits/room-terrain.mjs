// A newly scouted hex replaces a masked server tile, invalidating v31's
// synchronous terrain preview. Bound that temporary image to the existing
// reveal clip plus its normal margin. Preserve world coordinates, textures,
// full-map camera bounds, visibility checks and the high-resolution tile pass.
export default function({edit}){
  const map=(from,to)=>edit('client',896,from,to);
  const terrain=(from,to)=>edit('client',1263,from,to);
  terrain('function c(t,o,r=1.6){','function c(t,o,r=1.6,known){');
  terrain('for(const r of t.map.tiles(a.Layer.SURFACE))',
          'for(const r of known?.length?known:t.map.tiles(a.Layer.SURFACE))');
  terrain('e.bakeTerrain=function(t,a,o,r,n=d){const i=c(t,r,2.2)',
          'e.bakeTerrain=function(t,a,o,r,n=d,known){const i=c(t,r,2.2,known)');
  map('(0,y.bakeTerrain)(e,Y,N,$)','(0,y.bakeTerrain)(e,Y,N,$,void 0,k?Q:void 0)');
  // Two differently sized reveals may have identical placeholder biomes.
  map('if(!ce||ce.rev!==ne){','if(!ce||ce.rev!==ne||k&&ce.known!==J){');
  map('ce={rev:ne,preview:o','ce={rev:ne,known:J,preview:o');
}
