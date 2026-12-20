import assert from 'node:assert/strict';
import {lane,circuit,venues} from './track.js';
import {classes} from './classes.js';
import {guided} from './motion.js';
import {pilotStation} from './lanes.js';
import {mobileView,follow} from './sight.js';
import {lensFor} from './race-view.js';
import {Vector3,PerspectiveCamera} from 'three';
let N=0;
const max={pilot:0,chase:0,all:0};
const project=(mode,cam,aim,v)=>{
 cam.lookAt(aim);cam.updateProjectionMatrix();cam.updateMatrixWorld();
 const p=v.clone().project(cam), radius=Math.max(Math.abs(p.x),Math.abs(p.y));
 assert.ok(radius<1&&Math.abs(p.z)<1,mode+' '+JSON.stringify(p));
 max[mode]=Math.max(max[mode],radius);
};
for(const {id} of venues) {
 const course=circuit(id);
 for(let i=0;i<8;i++){
  const t=lane(i,course),post=pilotStation(course,i);
  for(const aspect of [16/9,4/3]){
   const cam=new PerspectiveCamera(54,aspect,.025,50);
   const v=new Vector3(),aim=new Vector3(),prefs=Object.freeze({roadFov:aspect>1.5?62:76,chaseGap:aspect>1.5?24:38,chaseHeight:66});
   const pilot=lensFor('pilot',true,aspect>1.5?1.39:1.65,prefs);
   const chase=lensFor('chase',true,1,prefs),hood=lensFor('hood',true,1,prefs);
   const h=Math.max((course.halfDepth+.32)*1.32,(course.halfWidth+.52)/aspect)/Math.tan(35*Math.PI/360);
   for(const car of classes)for(let j=0;j<240;j++){
    const d=t.length*j/240,pose=t.pose(d),b=guided(pose,.55,car,.04,t,d);
    v.set(b.x,b.y+.04,b.z);
    cam.position.set(post.x,aspect>1.5?.78:1.32,post.eyeZ);cam.near=.025;
    cam.fov=follow(cam.position,aim,v,t.at(d+.81),cam.fov,aspect,pilot.zoom,1/75,true);
    project('pilot',cam,aim,v);
    cam.position.set(0,h,.001);cam.fov=35;aim.set(0,.03,0);project('all',cam,aim,v);
    mobileView(cam,aim,'chase',t,d,b,car.scale,false,chase.prefs);v.y=b.y+.018;
    project('chase',cam,aim,v);
    mobileView(cam,aim,'hood',t,d,b,car.scale,false,hood.prefs);
    assert.ok(cam.position.y>b.y+.03&&cam.fov===hood.prefs.roadFov);
    const heading=aim.sub(cam.position);
    assert.ok(heading.x*Math.cos(b.yaw)+heading.z*Math.sin(b.yaw)>.99);
    N++;
   }
  }
 }
 console.log(id,N,max);
}
console.log('OK',classes.length,'classes and',N,'samples');
