// Run from trainer with node euro-bridge-sweep.mjs. The gear, the
// inspection view and the fitted hardware all use the assembled car.
import assert from 'node:assert/strict';
import {Box3,Vector3,Raycaster} from 'three';
import {buildModel} from './model.js';
import {frameList} from './equipment.js';
import {tunedProfile,choices} from './setup.js';
import {withBareFrame} from './inspection.js';
import {axleReading} from './axle-gauge.js';
import {packCar,readCar} from './grid.js';

const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
// --machined measures the anglewinder G-7 and the inline F1-32.
// The F1 crown sits *between* the posts. Test both axial faces.
// --junior --pinions also checks every matching drive pinion on ES-24U.
const classes=process.argv.includes('--machined')?['g7','f132']:
 process.argv.includes('--junior')?['junior24']:['es32','es24'];
const allPinions=classes.includes('junior24')&&process.argv.includes('--pinions');
// An axial bounding box around the entire crown includes the empty
// corner between its boss and the chassis. A box also reaches the far
// edge of the ES-24U motor window. Use one cylindrical envelope
// per moving mesh. Compare against the closest possible radius of each
// stationary triangle, with the same world-space rear axis.
function envelope(gear,origin){
 const point=new Vector3(),zones=[];
 gear.traverse(o=>{
  if(!o.isMesh)return;
  const pos=o.geometry.attributes.position;
  let radius=0,lo=Infinity,hi=-Infinity;
  for(let i=0;i<pos.count;i++){
   point.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
   radius=Math.max(radius,Math.hypot(point.x-origin.x,point.y-origin.y));
   lo=Math.min(lo,point.z);hi=Math.max(hi,point.z);
  }
  zones.push({radius,lo,hi});
 });
 return zones;
}
// Clip the triangle to a circumscribed cylinder before measuring z.
// The diagonal sides of the Mack V extend beyond the gear at low z.
// 64 tangent planes overestimate the radius by at most 0.121%.
const normals=Array.from({length:64},(_,i)=>[Math.cos(i*Math.PI/32),Math.sin(i*Math.PI/32)]);
function clippedGap(polygon,centre,{radius,lo,hi}){
 for(const [nx,ny] of normals){
  const dist=p=>radius-nx*(p.x-centre.x)-ny*(p.y-centre.y);
  let last=polygon.at(-1),a=dist(last);
  const inside=[];
  for(const p of polygon){
   const b=dist(p);
   if((a>=0)!==(b>=0))inside.push(last.clone().lerp(p,a/(a-b)));
   if(b>=0)inside.push(p);
   a=b;last=p;
  }
  if(!inside.length)return Infinity;
  polygon=inside;
 }
 const ends=polygon.map(p=>p.z);
 return Math.max(Math.min(...ends)-hi,lo-Math.max(...ends));
}
function inspect(p){
 const car=buildModel(p.id,'mint',false,null,false,p.setup);
 car.showChassis(true);
 const gear=car.getObjectByName('driven-gear');
 const shaft=car.getObjectByName('rear-axle');
 const chassis=car.getObjectByName('chassis');
 const gearBox=new Box3();
 for(let i=0;i<8;i++){
  car.setWheelTravel(Math.PI*p.wheels.radius*.002*i/(8*p.setup.spur));
  car.updateMatrixWorld(true);
  gearBox.union(new Box3().setFromObject(gear,true));
 }
 const tyre=p.wheels.edge-p.wheels.rim.width;
 const swept=p.id==='f132'||p.id==='junior24';
 const inner=tyre-Math.max(-gearBox.min.z,gearBox.max.z)*1000;
 const origin=shaft.getWorldPosition(new Vector3());
 const zones=swept?envelope(gear,origin):[];
 const vertices=[new Vector3(),new Vector3(),new Vector3()];
 const point=new Vector3(),triangle=new Box3();
 let outside=0,sweptGap=Infinity;
 withBareFrame(car,()=>{
  car.updateMatrixWorld(true);
  for(const o of chassis.children)if(o.visible){
   const {index,attributes:{position},drawRange:{count}}=o.geometry;
   for(let i=0;i<count;i+=3){
    triangle.makeEmpty();
    for(let k=0;k<3;k++){
     point.fromBufferAttribute(position,index.getX(i+k)).applyMatrix4(o.matrixWorld);
     triangle.expandByPoint(point);
     if(swept)vertices[k].copy(point);
    }
    // Conservative bound on any triangle inside the swept XY envelope.
    if(triangle.min.x>gearBox.max.x||triangle.max.x<gearBox.min.x||
     triangle.min.y>gearBox.max.y||triangle.max.y<gearBox.min.y)continue;
    if(swept){
     triangle.clampPoint(origin,point);
     const nearest=Math.hypot(point.x-origin.x,point.y-origin.y);
     for(const z of zones){
      if(nearest>z.radius)continue;
      const free=clippedGap(vertices,origin,z);
      sweptGap=Math.min(sweptGap,1000*free);
     }
    }
    outside=Math.max(outside,(origin.z-triangle.min.z)*1000);
   }
  }
 },'posts');
 const gap=swept?sweptGap:(origin.z-gearBox.max.z)*1000-outside;
 // The gear and both wheels shift together, so their relative gap
 // stays constant. Inward movement brings the gear closer to the post.
 const stops=chassis.getObjectByName('rear-spindle')?.userData.stops;
 if(stops){
  assert.ok(gap>stops.drive,JSON.stringify({setup:p.setup,gap,stop:stops.drive}));
  // Probe the filed edge below the axle on the actual assembled model.
  // Read the inboard extent of the entire tooth band independently of
  // the bearing and collar. This is the axial projection on the bench.
  const teeth=gear.getObjectByName('teeth');
  for(const sample of [-stops.wheel,0,.042,stops.drive]){
   const reading=axleReading(car,sample);
   withBareFrame(car,()=>{
    car.updateMatrixWorld(true);
    const ray=new Raycaster(new Vector3(origin.x,.0021,-.019),new Vector3(0,0,1),0,.004);
    const hit=ray.intersectObjects(chassis.children.filter(m=>m.visible&&m.userData.frameCount),false)[0];
    const face=new Box3().setFromObject(teeth,true).max.z;
    const projected=(hit.point.z-face)*1000;
    assert.ok(projected>0&&Math.abs(projected-reading.board)<1e-5,JSON.stringify({setup:p.setup,projected,reading}));
   },'playRest',sample);
  }
 }
 assert.ok(Number.isFinite(gap)&&gap>0&&inner>0,JSON.stringify({id:p.id,setup:p.setup,gap,inner}));
 car.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});
 return stops?[gap,inner,gap-stops.drive]:[gap,inner];
}
console.log('class,frame,module,angle,spur_teeth,hardware_mm,rim_mm'+(classes.includes('junior24')?',inward_mm':'')+(allPinions?',pinion_teeth':''));
for(const id of classes)for(const [frame] of frameList(id)){
 const base=tunedProfile(id,null,{frame}).setup;
 for(const module of choices(id,base).module?.[1]??[undefined]){
  const spec={...base,module};
  for(const cut of choices(id,spec).cut?.[1]??[0]){
   const opts=choices(id,{...spec,cut}),spurs=opts.spur[1];
   for(const spur of id==='junior24'?spurs:new Set([Math.min(...spurs),Math.max(...spurs)])){
    for(const pinion of allPinions?opts.pinion[1]:[spec.pinion]){
     const p=tunedProfile(id,null,{...spec,cut,spur,pinion});
     assert.deepEqual([p.setup.frame,p.setup.module,p.setup.cut??0,p.setup.spur],[frame,module,cut,spur]);
     if(allPinions)assert.equal(p.setup.pinion,pinion);
     const other=readCar({model:id,format:'club',limit:'any'},packCar(p,'mint')).profile;
     assert.deepEqual(other.wheels.spindle,p.wheels.spindle);
     const row=[id,frame,module,cut,spur,...inspect(p).map(v=>v.toFixed(4))];
     if(allPinions)row.push(pinion);
     console.log(row.join(','));
    }
   }
  }
 }
}
