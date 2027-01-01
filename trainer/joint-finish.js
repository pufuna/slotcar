// Hardware is untextured. Keep the finish masks in the stock UV
// buffer through the existing indexed merges, with no extra mesh passes.
// These negative tags are outside the planar UV range of the stampings.
export const solderTag=-1024,tubeTag=-1025,gearTag=-1026,collectorTag=-1027,varnishTag=-1028;
export const shaftTag=-1029,caseTag=-1030;
// Preserve the profile coordinate before turning a support over, shifting
// it into the frame batch or scaling an ES-32 into shell coordinates.
export const raceTag=-1031,shieldTag=-1032,bronzeTag=-1033,ballTag=-1034,cageTag=-1035;
export function supportFinish(g,tag,datum=0){
 const {position:p,uv}=g.attributes;
 for(let i=0;i<uv.count;i++){
  const x=p.getX(i),y=p.getY(i),r=Math.hypot(x,y);
  // x stays within ±4 mm on these supports. The nearest integer is
  // the finish code. The vector length is the distance from the bore.
  const unit=(r-datum)/r;
  uv.setXY(i,tag+unit*x/8,unit*y);
 }
 return g;
}

export function flipSupport(g){
 const {uv}=g.attributes;
 for(let i=0;i<uv.count;i++){
  const u=uv.getX(i);
  uv.setX(i,2*Math.round(u)-u);
 }
 return g.rotateY(Math.PI);
}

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
