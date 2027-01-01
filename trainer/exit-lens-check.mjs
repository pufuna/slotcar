// Run node exit-lens-check.mjs in trainer. Trace the visible part of each
// sightline to the model centre against the track cross section in hall().
// Include the underside and both walls. A top-down camera cuts away the
// upper deck and a low rear lens cuts away the barrier behind the tail.
// Start each ray at the near plane.
import assert from 'node:assert/strict';
import {lane,circuit,edge,venues} from './track.js';
import {deckThickness} from './lanes.js';
import {tunedProfile} from './setup.js';
import {classes} from './classes.js';
import {Session} from './simulation.js';
import {guided,unseated} from './motion.js';
import {driveAngle,filmAngles,filmLens,pairLens} from './exit-lens.js';
import {Box3,Ray,Vector3 as V,PerspectiveCamera,OrthographicCamera} from 'three';
const cam=new PerspectiveCamera(35,16/9,.005,50);
const aim=new V(),temp=new V(),ray=new Ray();
for(const {id} of venues){
 const c=circuit(id),w=c.halfDeck,r=c.rail;
 const spans=[];
 for(const sign of [-1,1]) {
  const section=[[w,-deckThickness],[w,.032],[r,.032],[r,0],[0,0]];
  if(sign===1)section.unshift([-w,-deckThickness]);
  const points=j=>section.map(([x,h])=>new V(...edge(j,sign*x,h,c.road)));
  let prev=points(0);
  for(let j=1;j<=c.road.length;j++){
   const now=points(j);
   for(let k=1;k<prev.length;k++){
    const points=[prev[k-1],prev[k],now[k],now[k-1]];
    spans.push({points,b:new Box3().setFromPoints(points),j,k,sign,fascia:k<prev.length-1});
   }
   prev=now;
  }
 }
 function tree(parts) {
  const b=new Box3();
  for(const p of parts)b.union(p.b);
  if(parts.length<7)return {b,parts};
  const d=b.getSize(temp),key=d.z>d.x?'z':'x';
  parts.sort((p,q)=>(p.b.max[key]+p.b.min[key])-(q.b.max[key]+q.b.min[key]));
  return {b,l:tree(parts.slice(0,parts.length>>1)),r:tree(parts.slice(parts.length>>1))};
 }
 const root=tree(spans);
 function hit(node,far,lens=cam){
  if(!ray.intersectsBox(node.b))return;
  if(!node.parts)return hit(node.l,far,lens)||hit(node.r,far,lens);
  for(const p of node.parts){
   const [a,b,c,d]=p.points;
   const near=p.fascia?(lens.userData.railCut??lens.near)-lens.near:0;
   if(ray.intersectTriangle(a,b,c,false,temp)){
    const depth=temp.distanceTo(ray.origin);
    if(depth>=near&&depth<far)return p;
   }
   if(ray.intersectTriangle(c,d,a,false,temp)){
    const depth=temp.distanceTo(ray.origin);
    if(depth>=near&&depth<far)return p;
   }
  }
 }
 // Both guides must remain visible from a single near plane, even
 // when the gap places just one of the cars under a bridge.
 const top=new OrthographicCamera(),car=tunedProfile('es24');
 let rays=0;
 for(let i=0;i<c.lanes;i++){
  const t=lane(i,c),pose=s=>guided(t.pose(s),.5,car,.04,t,s);
  for(let j=0;j<600;j++){
   const distance=t.length*j/600,body=pose(distance);
   for(const gap of [-75,-40,40,75]){
    const other=pose(distance+gap/100);
    pairLens(top,t,16/9,car.scale,{body,distance},{body:other,gap});
    for(const b of [body,other]){
     ray.origin.set(b.x,top.position.y-top.near,b.z);
     ray.direction.set(0,-1,0);
     const d=ray.origin.y-b.y-.012;
     assert.ok(d>0&&!hit(root,d,top),[id,i,j,gap,d].join(' '));
     rays++;
    }
   }
  }
 }
 console.log(id,'paired lines of sight',rays);
 const counts=filmAngles.map(()=>0),bad=filmAngles.map(()=>0);
 const exercise=process.argv.includes('--exercise');
 for(const model of ['prod24','es32']){
  const car=tunedProfile(model);
  for(let i=0;i<c.lanes;i++){
   const t=lane(i,c);
   for(let j=0;j<600;j++){
    const distance=t.length*j/600;
    const body=guided(t.pose(distance),.5,car,.04,t,distance);
    for(let angle=0;angle<filmAngles.length;angle++){
     filmLens(cam,c,t,i,car.scale,{body,distance,exercise},angle);
     aim.set(body.x,body.y+.012*car.scale,body.z);
     if(exercise){
      temp.copy(aim).project(cam);
      assert.ok(Math.abs(temp.x)<1e-6&&Math.abs(temp.y-.17)<1e-6);
     }
     ray.origin.copy(cam.position);
     ray.direction.subVectors(aim,cam.position).normalize();ray.recast(cam.near);
     const block=hit(root,ray.origin.distanceTo(aim)-.002);
     if(block&&++bad[angle]<=2)console.log(id,model,i,j,distance,angle,block.j,block.k,block.sign);
     counts[angle]++;
    }
   }
  }
 }
 console.log(id,counts,bad);
 assert.deepEqual(bad,filmAngles.map(()=>0),id+" replay camera looks through track geometry");
 // Follow each actual deslot all the way to rest. A body can spin
 // broadside and stop in front of the lens after a wall strike.
 let slides=0,frames=0;
 for(const {id:model} of classes)for(let i=0;i<c.lanes;i++){
  const s=new Session(i,tunedProfile(model),c),scale=s.car.scale;
  for(let n=0;!s.out&&n<2880;n++)s.tick(1);
  assert.ok(s.loose);
  slides++;
  do{
   const body=unseated(s.loose,s.car);
   filmLens(cam,c,s.track,i,scale,{body,distance:s.s,exercise},driveAngle);
   aim.set(body.x,body.y+.012*scale,body.z);
   ray.origin.copy(cam.position);
   ray.direction.subVectors(aim,cam.position).normalize();ray.recast(cam.near);
   const block=hit(root,ray.origin.distanceTo(aim)-.002);
   assert.ok(!block,[id,model,i,s.clock,block?.j,block?.k,block?.sign].join(' '));
   frames++;
   s.tick(0);
  }while(s.loose&&!s.loose.rest);
 }
 console.log(id,slides,'slides',frames,'rear frames');
}
