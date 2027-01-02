import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {solder} from './joint-finish.js';

export const contactCentre=4.55;

// The lug, folded ears and solder belong to the guide, not the side pans.
// Local Z is already in millimetres, even on a narrow 1:32 body.
export function pickupLugs(metal){
 const stamp=[],copper=0xc9794b,brass=0xe5b86b,tin=0xb6b8bf;
 function add(g,colour,x,y,z){
  g.translate(x,y,z);
  if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
  const rgb=new T.Color(colour),a=new Float32Array(3*g.attributes.position.count);
  for(let i=0;i<a.length;i+=3)rgb.toArray(a,i);
  g.setAttribute('color',new T.BufferAttribute(a,3));
  stamp.push(g);
 }
 for(const sign of [-1,1]){
  const z=sign*contactCentre;
  add(new RoundedBoxGeometry(8.35,.32,3.55,1,.13),copper,7.99,3.57,z);
  // A pair of shallow transverse impressions on the sprung end.
  for(const x of [9.56,10.48]){
   add(new T.CylinderGeometry(.13,.13,3.18,8).rotateX(Math.PI/2),brass,x,3.68,z);
  }
  for(const side of [-1,1]){
   add(new RoundedBoxGeometry(3.66,1.02,.34,1,.14).rotateX(-side*.19),
    brass,5.87,4.14,z+side*1.25);
  }
  // Solder spreads onto the copper under the short stripped tip.
  add(solder(new T.SphereGeometry(1,18,10)).scale(1.81,.94,1.14),tin,5.86,4.38,z);
  add(new T.CylinderGeometry(.41,.44,1.87,14).rotateZ(Math.PI/2),copper,7.36,4.1,z);
  add(solder(new T.SphereGeometry(1,14,8)).scale(1.05,.44,.74),tin,7.63,3.93,z);
 }
 const finish=metal(0xffffff,.64,.31);
 finish.vertexColors=true;
 const lugs=new T.Mesh(mergeGeometries(stamp),finish);
 lugs.name='guide-terminals';
 return lugs;
}

// The last loop changes its bow as the terminal swings. Work with the
// centre of each tube ring so the wire stays round as it folds.
function freeLoop(mesh,base,g,unit,formula){
 const {position:xyz,normal:dir}=mesh.geometry.attributes;
 const {radialSegments:r,tubularSegments:m}=g.parameters;
 const stride=r+1,step=g.userData.lead/m;
 const span=formula?45:g.userData.longLoop?36:28;
 const first=Math.max(0,m-Math.ceil(span/step)),start=base+first*stride;
 const count=(m-first+1)*stride;
 // The last vertex in each ring repeats the first at the UV seam.
 const rings=[],p=new T.Vector3(),axis=new T.Vector3(),q=new T.Quaternion();
 let length=0;
 for(let j=first;j<=m;j++){
  const centre=new T.Vector3();
  for(let i=0;i<r;i++)centre.add(p.fromBufferAttribute(xyz,base+j*stride+i));
  centre.divideScalar(r);
  if(rings.length)length+=p.subVectors(centre,rings.at(-1).centre).multiply(unit).length();
  const remaining=(m-j)*step;
  const w=1-T.MathUtils.smoothstep(remaining,1.35,formula?17:g.userData.longLoop?25:28);
  // On Formula the slack is behind the axle. Only the short section
  // ahead of it swivels, leaving the passage by the upright clear.
  const v=g.userData.longLoop?T.MathUtils.smoothstep(remaining,3,36):w;
  const bow=formula?1-T.MathUtils.smoothstep(Math.abs(centre.x-34),0,7.7):4*v*(1-v);
  rings.push({centre,posed:centre.clone(),w,bow,forward:new T.Vector3()});
 }
 function tangent(i,field,target){
  const next=rings[Math.min(i+1,rings.length-1)],prev=rings[Math.max(i-1,0)];
  return target.subVectors(next[field],prev[field]).normalize();
 }
 for(let i=0;i<rings.length;i++)tangent(i,'centre',rings[i].forward);
 const positions=xyz.array.slice(3*start,3*(start+count));
 const normals=dir.array.slice(3*start,3*(start+count));
 function pose(matrix){
  for(const a of rings)a.posed.copy(a.centre).applyMatrix4(matrix).lerp(a.centre,1-a.w);
  // A compressed loop follows the lug instead of twisting the entire
  // bend around the post. Relax the inner and outer arcs at high yaw
  // while keeping the anchor and solder point fixed.
  const tip=rings.at(-1),yaw=matrix.elements[8];
  const inner=T.MathUtils.smoothstep(-Math.sign(tip.centre.z)*yaw,.12,.64);
  if(inner>0)for(const a of rings){
   const f=a.centre.x+(tip.posed.x-tip.centre.x)*a.w;
   a.posed.x+=inner*(f-a.posed.x)*(formula?1:1.55);
  }
  const smooth=T.MathUtils.smoothstep(Math.abs(yaw),.15,.66)*.5;
  if(smooth>0)for(let pass=0;pass<8;pass++){
   p.copy(rings[0].posed);
   for(let i=1;i<rings.length-1;i++){
    const a=rings[i].posed;
    axis.copy(a);
    a.lerp(p.lerp(rings[i+1].posed,.5),smooth);
    p.copy(axis);
   }
  }
  // Solve the one free displacement against the original arc length.
  // Limit travel if a detached car is drawn at an extreme angle.
  const x=formula?0:yaw*.35*(1-inner);
  let offset=0;
  for(let k=0;k<6;k++){
   let total=0,slope=0;
   for(let j=1;j<rings.length;j++){
    const a=rings[j],b=rings[j-1],dz=a.bow-b.bow;
    p.subVectors(a.posed,b.posed);
    p.x+=offset*dz*x;p.z+=offset*dz;p.multiply(unit);
    const d=p.length();
    total+=d;
    if(d>1e-8)slope+=dz*(x*unit.x*p.x+unit.z*p.z)/d;
   }
   if(Math.abs(length-total)<.0001||Math.abs(slope)<.01)break;
   offset=T.MathUtils.clamp(offset+(length-total)/slope,-11,11);
  }
  for(const a of rings){a.posed.z+=a.bow*offset;a.posed.x+=a.bow*offset*x}
  for(let i=1;i<rings.length;i++){
   const a=rings[i];
   q.setFromUnitVectors(a.forward,tangent(i,'posed',axis));
   for(let j=i*stride;j<(i+1)*stride;j++){
    p.fromArray(positions,j*3).sub(a.centre).applyQuaternion(q).add(a.posed);
    xyz.setXYZ(start+j,p.x,p.y,p.z);
    p.fromArray(normals,j*3).applyQuaternion(q);
    dir.setXYZ(start+j,p.x,p.y,p.z);
   }
  }
  for(const attribute of [xyz,dir]){
   attribute.addUpdateRange(start*3,count*3);
   attribute.needsUpdate=true;
  }
 }
 return {xyz,dir,pose};
}

// Keep the original material batches and the cutoffs used by the
// soldering iron and bare frame views. Don't re-upload wires under a shell.
export function leadMotion(car,frame,guide,formula){
 const identity=new T.Matrix4(),last=new T.Matrix4(),toFrame=new T.Matrix4(),bend=new T.Matrix4();
 const unit=car.scale.clone().multiplyScalar(1000);
 const sections=[];
 guide.updateMatrix();
 const rest=new T.Matrix4().makeScale(1,1,frame.scale.z).multiply(guide.matrix).invert();
 function register(mesh,parts){
  let base=0;
  for(const g of parts){
   if(g.userData.lead)sections.push(freeLoop(mesh,base,g,unit,formula));
   base+=g.attributes.position.count;
  }
 }
 // The post is fixed to the guide while the frame tilts as tyres wear.
 // Accumulate local transforms only. A preview may sit inside a scaled
 // workbench, or be turned upside down, with no change to the bend.
 car.syncLeads=()=>{
  if(!car.showLeads&&last.equals(identity))return;
  toFrame.identity();
  for(let part=frame;part!==car;part=part.parent){
   if(part.matrixAutoUpdate)part.updateMatrix();
   toFrame.premultiply(part.matrix);
  }
  if(car.showLeads)bend.copy(toFrame).invert().multiply(guide.matrix).multiply(rest);
  else bend.identity();
  if(last.equals(bend))return;
  last.copy(bend);
  for(const {xyz,dir} of sections){
   xyz.clearUpdateRanges();dir.clearUpdateRanges();
  }
  for(const section of sections)section.pose(bend);
 };
 return register;
}
