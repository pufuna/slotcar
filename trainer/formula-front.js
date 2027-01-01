import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {grainFinish,unwrapFoam} from './materials.js';
import {detailLevel} from './light.js';
import {frontAxle as v,stayFoot} from './formula-spec.js';

// Local Z is the distance from the car centreline. Make both wheels
// from one section, then turn the complete left set through 180°.
function turn(path,segments=64){
 const points=path.map(([r,z])=>new T.Vector2(r,z));
 points.push(points[0].clone());
 return new T.LatheGeometry(points,segments).rotateX(Math.PI/2);
}
function mesh(name,geometry,options){
 const o=new T.Mesh(geometry,new T.MeshStandardMaterial(options));
 o.name=name;
 return o;
}
export function formulaFront(car,frame){
 const carrier=new T.Group(),rotor=new T.Group();
 carrier.name='front-axle';carrier.position.set(v.x,v.radius,0);
 rotor.name='front-wheels';rotor.userData.radius=v.radius*car.scale.y;
 carrier.add(rotor);car.add(carrier);
 const {radius:r,edge:e,width:w,shaft,inner,outer,post}=v;
 const base=e-w,bead=5.85;
 // Black, dished Dubick wheel. The inside boss extends beyond the
 // inboard face. Keep the central bore open from both ends.
 const tread=mesh('tyres',turn([[bead,base],[r-.26,base],[r-.09,base+.09],[r,base+.32],
  [r,e-.32],[r-.08,e-.11],[r-.29,e],[bead+.18,e],[bead,e-.09]]),
  {color:0x28292c,roughness:.86});
 unwrapFoam(tread.geometry);
 grainFinish(tread.material,'foam',detailLevel);
 const rim=mesh('rims',turn([[.88,inner],[1.41,inner],[1.54,inner+.11],[1.54,base-.18],
  [1.76,base],[bead,base],[bead,e-.07],[bead-.09,e],[bead-.38,e],
  [bead-.52,e-.13],[bead-.52,base+1.06],[bead-.69,base+.87],
  [1.78,base+.73],[1.59,base+.92],[1.59,outer-.16],[1.43,outer],
  [1.04,outer],[.86,outer-.14],[.86,inner+.1]]),
  {color:0x17191e,roughness:.39,metalness:.12});
 const mark=mesh('witness-marks',new T.TorusGeometry(r-.71,.102,6,12,.21)
  .scale(1,1,.09).translate(0,0,e-.003),{color:0xe4c16f,roughness:.64});
 const wheel=new T.Group();wheel.name='front-wheel';wheel.add(tread,rim,mark);
 const rod=shaft/2,start=post-1.6,end=e-.39;
 // The diagonal stay is soldered to the removable stub, so the bare
 // frame shows the attachment point only.
 const foot=stayFoot(frame),joint=new T.Vector3(0,-.92,22.6);
 const tab=new T.Vector3(foot.x-v.x,1.9-r,foot.z),delta=joint.clone().sub(tab);
 const stay=new T.CylinderGeometry(.36,.36,delta.length(),14);
 stay.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()));
 const steel=mesh('stub-shaft',mergeGeometries([
  stay.translate(...tab.lerp(joint,.5).toArray()),
  new T.SphereGeometry(1,12,8).scale(.59,.94,.98).translate(0,-.69,22.6),
  new T.CylinderGeometry(rod,rod,end-start,40).rotateX(Math.PI/2).translate(0,0,(start+end)/2),
  turn([[.805,inner-1.34],[1.29,inner-1.34],[1.36,inner-1.27],[1.36,inner-.16],
   [1.26,inner-.06],[.805,inner-.06]],40)
 ]),{color:0xbbbdbe,metalness:.64,roughness:.29});
 // Press fit in the folded post. Separate retainer and shaft do not
 // spin with the wheel. The two end clearances add up to 0.16 mm.
 const bore=v.eye/2;
 const retainer=mesh('front-retainer',turn([[bore,outer+.10],[1.58,outer+.10],
  [1.68,outer+.18],[1.68,outer+.44],[1.61,outer+.51],[1.19,outer+.51],
  [1.13,outer+.57],[1.13,end-.22],[1.07,end-.16],[bore,end-.16]],48),
  {color:0xd29a46,metalness:.58,roughness:.28});
 for(const sign of [1,-1]){
  for(const original of [steel,retainer,wheel]){
   const part=sign===1?original:original.clone();
   part.userData.side=sign;
   part.rotation.y=sign===1?0:Math.PI;
   (original===wheel?rotor:carrier).add(part);
  }
 }
 return rotor;
}
