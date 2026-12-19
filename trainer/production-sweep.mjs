// Run with node production-sweep.mjs. Dimensions are millimetres in the
// assembled model, independent of plan view scale or a driver's camera.
import assert from 'node:assert/strict';
import {Box3} from 'three';
import {buildModel} from './model.js';
import {choices,tunedProfile} from './setup.js';
import {withBareFrame} from './inspection.js';
import {frameDrive,frameList} from './equipment.js';

const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

function bearingEdge(car){
 // The chassis is mirrored, so local +Z is the negative world side.
 let edge=0;
 withBareFrame(car,()=>{
  car.traverseVisible(o=>{
   if(!o.isMesh)return;
   const g=o.geometry,p=g.attributes.position;
   for(let i=0;i<g.drawRange.count;i++){
    const v=g.index.getX(i);
    if(p.getX(v)<-39)edge=Math.max(edge,p.getZ(v));
   }
  });
 });
 assert.ok(edge>0);
 return edge*car.scale.z*1000;
}

console.log('model,frame,drive,pairs,poses,min_wheel_mm,min_bearing_mm');
for(const id of ['prod24','prod32'])for(const [frame] of frameList(id)){
 const fixed=frameDrive(id,frame);
 for(const drive of fixed?[fixed]:['dc','bldc']){
  const config=choices(id,{frame,drive});
  let pairs=0,poses=0,minWheel=Infinity,minBearing=Infinity;
  for(const pinion of config.pinion[1])for(const spur of config.spur[1]){
   const {setup}=tunedProfile(id,null,{frame,drive,pinion,spur});
   assert.deepEqual([setup.frame,setup.drive,setup.pinion,setup.spur],[frame,drive,pinion,spur]);
   const car=buildModel(id,undefined,false,null,false,setup);
   const get=k=>car.getObjectByName(k);
   const gear=get('driven-gear'),rear=get('rear-wheels'),kit=rear.userData.kit;
   const inner=kit.edge-kit.rim.width;
   car.showChassis(true);car.setWear(.55);
   const pivot=get('rear-ride-height'),rake=pivot.rotation.z;
   const outer=bearingEdge(car);
   assert.equal(pivot.rotation.z,rake);
   for(let turn=0;turn<8;turn++){
    car.setWheelTravel(.0037*(turn+1));car.updateMatrixWorld(true);
    assert.equal(gear.rotation.z,rear.rotation.z);
    assert.equal(get('armature').rotation.z,get('drive-pinion').rotation.z);
    const box=new Box3().setFromObject(gear,true);
    const wheelGap=inner+box.min.z*1000,bearingGap=-box.max.z*1000-outer;
    assert.ok(wheelGap>0&&bearingGap>0,[id,frame,drive,pinion,spur,turn,wheelGap,bearingGap].join(' '));
    minWheel=Math.min(minWheel,wheelGap);minBearing=Math.min(minBearing,bearingGap);
    poses++;
   }
   pairs++;
  }
  console.log([id,frame,drive,pairs,poses,minWheel.toFixed(3),minBearing.toFixed(3)].join(','));
 }
}
