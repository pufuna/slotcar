import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Stamp in true mm first, then convert to the chassis grid. This matters
// for ES-32, where X and Z scales differ. The adhesive sits under each
// cut so a shortened top layer never spans an unsupported gap.
export function leadPair(plan,metal){
 const {x,z,sx,sy,sz,width,angle,radius,thickness,tape,rightSign,leftCuts,rightCuts}=plan;
 const assembly=new T.Group();
 assembly.name='ballast';
 assembly.position.x=x/sx;
 const lead=[],glue=[];
 function strip(length,bottom,t,inset,side){
  const u=length/2-inset,v=width/2-inset,r=radius-inset;
  const outline=new T.Shape();
  for(let i=0;i<4;i++){
   const a=i*Math.PI/2;
   outline.absarc(i===0||i===3?u-r:r-u,i<2?v-r:r-v,r,a,a+Math.PI/2);
  }
  outline.closePath();
  const g=new T.ExtrudeGeometry(outline,{depth:t,curveSegments:4,bevelEnabled:false});
  return g.rotateX(Math.PI/2).rotateY(-side*angle)
   .translate(0,bottom+t,side*z).scale(1/sx,1/sy,1/sz);
 }
 for(const side of [-1,1])for(const {length,bottom} of side===rightSign?rightCuts:leftCuts){
  lead.push(strip(length,bottom,thickness,0,side));
  glue.push(strip(length,bottom-tape,tape,.08,side));
 }
 function batch(name,parts,material){
  const m=new T.Mesh(mergeGeometries(parts),material);
  m.name=name;assembly.add(m);
 }
 batch('lead-strips',lead,metal(0x484753,.44,.49));
 batch('lead-tape',glue,metal(0xc89758,.11,.58));
 return assembly;
}
