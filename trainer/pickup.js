import * as T from 'three';
import {contactCentre,pickupLugs} from './pickup-leads.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Dimensions in millimetres. Each rail is between 2 and 7 mm from the slot.
// The braid folds around the leading edge and trails back towards the axle.
export function pickups(car,guide,metal,open){
 const joint=new T.Group();
 joint.name='guide-pickup';
 joint.position.x=guide-5;
 // Keep the contact spacing constant across 1:24 and 1:32.
 joint.scale.set(1,1,.001/car.scale.z);
 car.add(joint);
 const add=(name,g,m)=>{
  const mesh=new T.Mesh(g,m);mesh.name=name;joint.add(mesh);return mesh;
 };
 const housing=metal(open?0x721e56:0x28272a,.12,.43);
 const bronze=metal(0xaf6e47,.65,.36);
 const lead=12.9;
 const back=-4.5;
 const blade=new T.Shape();
 blade.moveTo(-2.3,.92);blade.lineTo(-2.3,-4.7);blade.lineTo(9,-4.7);
 blade.lineTo(11.9,-2.5);blade.lineTo(11.9,.92);blade.closePath();
 const keel=new T.Mesh(new T.ExtrudeGeometry(blade,{depth:1.04,bevelSegments:3,bevelThickness:.14,bevelSize:.14}).translate(0,0,-.52),housing);
 keel.name='guide-blade';
 joint.add(keel);
 const pad=new RoundedBoxGeometry(15.7,2.38,13.8,1,.48).translate(4.85,1.94,0);
 add('guide-body',pad,housing);
 joint.add(pickupLugs(metal));
 function weaveGeometry(side){
  const detail=[];
  function wire(points,r,color){
   const geo=new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.max(6,points.length*2),r,5);
   const c=new T.Color(color);
   const a=new Float32Array(geo.attributes.position.count*3);
   for(let i=0;i<a.length;i+=3)c.toArray(a,i);
   geo.setAttribute('color',new T.BufferAttribute(a,3));
   detail.push(geo);
  }
  {
   const z=contactCentre*side;
   const vec=(x,y,d)=>new T.Vector3(x,y,z+d);
   // Interlocked diagonals. The sign of the relief alternates at each
   // crossing. Two fine copper filaments make up each bundle.
   for(let i=0;i<34;i++)for(const dir of [-1,1])for(const strand of [-1,1]){
    const line=[];
    for(let j=0;j<=16;j++){
     const d=j*.25-2;
     const x=back-3.5+i*.74+dir*d*.84+strand*.074;
     if(x<back||x>lead+.18)continue;
     const relief=.065*dir*Math.cos(d*.84*2*Math.PI/.74);
     line.push(vec(x,.145+relief+.027*Math.sin(i*7+d),d));
    }
    if(line.length>2)wire(line,.077,[0xe39c69,0xaf6941,0xe8b280,0xce8056,0xc0a28b][(i+(strand+1)+side+1)%5]);
   }
   for(let i=0;i<24;i++){
    const off=i*.17-1.955;
    const length=1.15+.71*Math.sin(i*19+side)+.25*Math.cos(i*13);
    const loose=[vec(back+.8,.21,off),vec(back,.16,off),vec(back-length,.15+.09*Math.sin(i),off*1.14+.15*Math.sin(i))];
    wire(loose,.071,i%3?0xbc8057:0xf5c791);
    const fold=[vec(lead-.45,.148,off),vec(lead,.083,off),vec(lead+.61,.36,off),
     vec(lead+.75,.87,off),vec(lead+.53,1.48,off),vec(lead+.5,3.15,off),vec(lead+.15,3.48,off),vec(lead-.6,3.51,off)];
    wire(fold,.083,i%4?0xd18558:0xf8c89e);
   }
  }
  return mergeGeometries(detail);
 }
 const brushes=[];
 for(const side of [-1,1]){
  const z=contactCentre*side;
  const core=new T.BoxGeometry(lead-back,.48,4.14).translate((lead+back)/2,.42,z);
  const bend=new T.CylinderGeometry(.74,.74,4.1,14).rotateX(Math.PI/2).translate(lead,.82,z);
  const clip=new T.BoxGeometry(.8,2.63,3.98).translate(lead+.08,2.15,z);
  const terminal=new T.BoxGeometry(8,.48,3.98).translate(lead-3.68,3.26,z);
  brushes.push(add(side<0?'brush-left':'brush-right',mergeGeometries([core,bend,clip,terminal]),bronze));
 }
 let weave;
 // The wrapped end remains trapped under the clip. A bent braid lifts
 // its trailing edge, taking the copper strands with it.
 car.bendPickup=damage=>{
  const brush=brushes[0];
  const tilt=-Math.atan2(.6*damage,lead-back);
  if(brush.rotation.z===tilt)return;
  brush.rotation.z=tilt;
  brush.position.set(lead*(1-Math.cos(tilt)),-lead*Math.sin(tilt),0);
  if(weave){
   weave[0].position.copy(brush.position);
   weave[0].rotation.copy(brush.rotation);
  }
 };
 const filaments=metal(0xffffff,.52,.33);
 filaments.vertexColors=true;
 car.guide=joint;
 // Use the physical contact strips during a race and resolve individual
 // strands only in the macro view.
 // Cancel the nonuniform parent scale before rotating around the guide post.
 // Otherwise the gap between the brushes changes in an ES-32 slide.
 const rotation=new T.Matrix4(),axis=new T.Quaternion(),local=new T.Quaternion();
 const scale=new T.Matrix4().makeScale(car.scale.x,car.scale.y,.001);
 const undo=new T.Matrix4().makeScale(1/car.scale.x,1/car.scale.y,1/car.scale.z);
 car.aimPickup=(angle,grade)=>{
  if(grade===undefined)rotation.makeRotationY(angle);
  else{
   axis.setFromEuler(new T.Euler(0,-angle,grade,'YXZ'));
   rotation.makeRotationFromQuaternion(local.copy(car.quaternion).invert().multiply(axis));
  }
  joint.matrixAutoUpdate=false;
  joint.matrix.copy(undo).multiply(rotation).multiply(scale).setPosition(joint.position);
  joint.matrixWorldNeedsUpdate=true;
  car.syncLeads();
 };
 car.inspectPickup=on=>{
  if(on&&!weave){
   weave=brushes.map((brush,i)=>{
    const wire=add(i?'woven-pickups-right':'woven-pickups',weaveGeometry(i?1:-1),filaments);
    // Keep the measured envelope of each rigid strip separate from loose strands.
    wire.position.copy(brush.position);
    wire.rotation.copy(brush.rotation);
    return wire;
   });
  }
  if(weave)for(const wire of weave)wire.visible=on;
  car.getObjectByName('frame-contact').visible=!on&&car.getObjectByName('shadow').visible===false;
 };
}
