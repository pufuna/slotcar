// node pickup-sweep.mjs — check the assembled meshes, independent of the flex solver.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {Vector3} from 'three';
import {frontAxle} from './formula-spec.js';
import {guided,bladeTravel} from './motion.js';
import {lane,circuit,venues} from './track.js';
import {classes} from './classes.js';
import {buildModel} from './model.js';
import {tunedProfile} from './setup.js';

export function checkPickupTravel(car,angles,tyres=[0,{leftLoss:.6,rightLoss:.1}]){
 const frame=car.getObjectByName('chassis');
 const wires=frame.children.filter(m=>m.userData.beforeLeads!=null);
 const front=car.getObjectByName('front-axle');
 const rest=new Map(),sample=new Vector3(),centre=new Vector3(),prev=new Vector3();
 const unit=car.scale.clone().multiplyScalar(1000);
 const segment=new Vector3(),previous=new Vector3(),chord=new Vector3();
 const minBendMM=1; // keep the centreline radius clear of the 0.86 mm jacket
 let gap=Infinity,error=0,drift=0,poses=0;
 assert.ok(car.guide.getObjectByName('guide-terminals'));
 car.showChassis(true);
 for(const wear of tyres){
  car.setWear(wear);
  for(const degrees of angles){
   if(typeof degrees==='number')car.aimPickup(degrees*Math.PI/180);
   else{
    const b=degrees;
    car.position.set(b.x,b.y,b.z);car.rotation.set(0,-b.yaw,b.pitch,'YXZ');
    car.aimPickup(b.heading,b.grade);
   }
   car.updateMatrixWorld(true);
   const tips=[];
   for(const wire of wires){
    const g=wire.geometry,{position,uv}=g.attributes;
    assert.ok(position.updateRanges.length<=2);
    // Each wire has nine sides plus the duplicate vertex at the UV seam.
    // Formula and Euro chassis may share both leads in one material batch.
    const first=g.index.getX(wire.userData.beforeLeads);
    let length=0;
    for(let i=first;i<position.count;i+=10){
     centre.set(0,0,0);
     for(let j=0;j<9;j++){
      sample.fromBufferAttribute(position,i+j);
      centre.add(sample);
      const radius=Math.hypot(sample.x-car.guide.position.x,sample.z);
      gap=Math.min(gap,(radius-4.7)*Math.min(unit.x,unit.z));
      if(front&&sample.x>frontAxle.back-1&&sample.x<frontAxle.tip+1){
       // The stub and sleeve project 1.6 mm past the upright.
       assert.ok(Math.abs(sample.z)<frontAxle.post-1.6,JSON.stringify({degrees,sample}));
      }
     }
     centre.multiplyScalar(1/9);
     if(uv.getX(i)===0){
      const key=wire.id+'base'+i;
      if(!rest.has(key))rest.set(key,centre.clone());
      assert.ok(centre.equals(rest.get(key)));
      length=0;
     }else{
      segment.subVectors(centre,prev).multiply(unit);
      // A sharp fold can invert the inside of a tube without changing
      // its length. Measure the bend through three successive ring centres.
      if(length>0&&prev.x>car.guide.position.x-14&&typeof degrees==='number'){
       const product=segment.length()*previous.length()*chord.addVectors(segment,previous).length();
       const twiceArea=chord.crossVectors(segment,previous).length();
       if(product<=2*twiceArea*minBendMM)
        assert.fail(JSON.stringify({degrees,wear,prev,radius:product/(2*twiceArea)}));
      }
      length+=segment.length();
      previous.copy(segment);
     }
     prev.copy(centre);
     if(uv.getX(i)!==1)continue;
     const key=wire.id+'length'+i;
     if(!rest.has(key))rest.set(key,length);
     drift=Math.max(drift,Math.abs(length-rest.get(key)));
     car.guide.worldToLocal(wire.localToWorld(centre));
     tips.push(Math.sign(centre.z));
     error=Math.max(error,Math.hypot(centre.x-5,centre.y-4.63,Math.abs(centre.z)-4.55));
    }
   }
   assert.deepEqual(tips.sort(),[-1,1]);
   assert.ok(error<.00002&&drift<.001&&gap>.2,JSON.stringify({degrees,wear,error,drift,gap}));
   poses++;
  }
 }
 car.showChassis(false);
 const versions=wires.map(w=>w.geometry.attributes.position.version);
 car.aimPickup(.45);car.setWear(0);car.aimPickup(-.45);
 assert.deepEqual(wires.map(w=>w.geometry.attributes.position.version),versions);
 return {gap,error,drift,poses};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const angles=[0,...Array.from({length:45},(_,i)=>[i+1,-i-1]).flat()];
 let poses=0,maxLengthDeltaMM=0,minRadialMarginMM=Infinity;
 const slide=process.argv.includes('--slide');
 const preview=slide||process.argv.includes('--track');
 const paths=preview?venues.flatMap(v=>Array.from({length:8},(_,i)=>lane(i,circuit(v.id)))):[];
 function* slot(profile){
  for(const path of paths)for(let i=0;i<160;i++){
   const s=i*path.length/160;
   const pose=path.pose(s);
   if(slide){
    // Use the full rear-slip range on both entries and exits, including
    // the pitch just before the blade clears the slot.
    for(const side of [-1,1])yield guided(pose,.97*side,profile,.18*side,path,s,0,i%2?bladeTravel(profile):0);
   }else yield guided(pose,0,profile,0,path,s);
  }
 }
 for(const profile of classes)for(const drive of preview?['dc']:['dc','bldc']){
  const {id}=profile;
  const {setup}=tunedProfile(id,null,{drive});
  assert.equal(setup.drive,drive);
  const car=buildModel(id,undefined,false,null,false,setup);
  const result=preview?checkPickupTravel(car,slot(profile),[{leftLoss:.6,rightLoss:.1}]):checkPickupTravel(car,angles);
  console.log(id,drive,JSON.stringify(result));
  poses+=result.poses;
  maxLengthDeltaMM=Math.max(maxLengthDeltaMM,result.drift);
  minRadialMarginMM=Math.min(minRadialMarginMM,result.gap);
 }
 console.log(JSON.stringify({poses,maxLengthDeltaMM,minRadialMarginMM}));
}
