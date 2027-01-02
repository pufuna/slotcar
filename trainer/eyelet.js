// Widen the lower chamfer just at the two new holes. The flared
// ends of the eyelets must stay flush with the underside at 0.8 mm.
export function drillEyelets(holes,pins){
 for(const [x,z] of pins){
  holes.push(Array.from({length:40},(_,i)=>[x+.68*Math.cos(i*Math.PI/20),z+.68*Math.sin(i*Math.PI/20)]));
 }
 return g=>recess(g,pins);
}

function recess(g,pins){
 const p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  if(p.getY(i)>-.074)continue;
  for(const [x,z] of pins){
   const dx=p.getX(i)-x,dz=p.getZ(i)-z;
   if(Math.abs(Math.hypot(dx,dz)-.68)<.001)p.setXYZ(i,x+dx*.96/.68,p.getY(i),z+dz*.96/.68);
  }
 }
 g.computeVertexNormals();
 return g;
}
