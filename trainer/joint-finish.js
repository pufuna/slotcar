// Hardware is untextured. Keep the finish masks in the stock UV
// buffer through the existing indexed merges, with no extra mesh passes.
// These negative tags are outside the planar UV range of the stampings.
export const solderTag=-1024,tubeTag=-1025,gearTag=-1026,collectorTag=-1027,varnishTag=-1028;
export const shaftTag=-1029,caseTag=-1030;

// Keep the tags on the original parts before any axial translation,
// including spindles that are merged with the stationary frame.
export function steelFinish(g,tag=shaftTag){
 const {uv,position:p,normal:n}=g.attributes;
 for(let i=0;i<uv.count;i++){
  const inside=p.getX(i)*n.getX(i)+p.getY(i)*n.getY(i)<-.02;
  uv.setXY(i,tag,inside?.34:1);
 }
 return g;
}

export function brushTrack(geometry){
 const {uv,position:p,normal:n}=geometry.attributes;
 for(let i=0;i<uv.count;i++){
  // The cut side walls have tangential normals. Keep them dark even
  // with a bright environment map shining directly into the groove.
  const facing=(p.getX(i)*n.getX(i)+p.getY(i)*n.getY(i))/2.39;
  const exposure=Math.max(Math.abs(n.getZ(i)),facing);
  uv.setXY(i,collectorTag,.075+.925*Math.min(1,exposure*exposure*1.03));
 }
 return geometry;
}
export function solder(g){
 const uv=g.attributes.uv;
 // Latitude goes from the outside of the wetting area to the crown on
 // both the turned lands and pressed oval beads.
 for(let i=0;i<uv.count;i++)uv.setX(i,solderTag);
 return g;
}

// Heat follows the actual solder positions. Leave the bore and the cut
// ends of the tube bright. k.sz maps the mould back into physical mm.
export function tubeFinish(g,k,station,side){
 const {position:p,uv}=g.attributes;
 for(let i=0;i<p.count;i++){
  const z=k.end+side*p.getZ(i),y=p.getY(i)*k.sy;
  const r=Math.hypot(p.getX(i)*k.sx,y);
  const nearest=Math.min(...station.joints.map(a=>Math.abs(a-z)*k.sz));
  const mask=r<k.radius-.01?0:(1-.64*Math.max(0,y/k.radius))*Math.exp(-1.6*nearest*nearest);
  uv.setXY(i,tubeTag,mask);
 }
 return g;
}
