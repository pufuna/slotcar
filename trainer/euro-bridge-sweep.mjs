// Run from trainer with node euro-bridge-sweep.mjs. The gear, the
// inspection view and the fitted hardware all use the assembled car.
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {buildModel} from './model.js';
import {frameList} from './equipment.js';
import {tunedProfile,choices} from './setup.js';
import {withBareFrame} from './inspection.js';
import {packCar,readCar} from './grid.js';

const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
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
 const inner=tyre+gearBox.min.z*1000;
 const origin=shaft.getWorldPosition(new Vector3());
 const point=new Vector3(),triangle=new Box3();
 let outside=0;
 withBareFrame(car,()=>{
  car.updateMatrixWorld(true);
  for(const o of chassis.children)if(o.visible){
   const {index,attributes:{position},drawRange:{count}}=o.geometry;
   for(let i=0;i<count;i+=3){
    triangle.makeEmpty();
    for(let k=0;k<3;k++){
     point.fromBufferAttribute(position,index.getX(i+k)).applyMatrix4(o.matrixWorld);
     triangle.expandByPoint(point);
    }
    // Conservative bound on any triangle inside the swept XY envelope.
    if(triangle.min.x>gearBox.max.x||triangle.max.x<gearBox.min.x||
     triangle.min.y>gearBox.max.y||triangle.max.y<gearBox.min.y)continue;
    outside=Math.max(outside,(origin.z-triangle.min.z)*1000);
   }
  }
 },'posts');
 const gap=(origin.z-gearBox.max.z)*1000-outside;
 assert.ok(gap>0&&inner>0,JSON.stringify({id:p.id,setup:p.setup,gap,inner}));
 car.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});
 return [gap,inner];
}
console.log('class,frame,module,angle,spur_teeth,hardware_mm,rim_mm');
for(const id of ['es32','es24'])for(const [frame] of frameList(id)){
 const base=tunedProfile(id,null,{frame}).setup;
 for(const module of choices(id,base).module[1]){
  const spec={...base,module};
  for(const cut of choices(id,spec).cut?.[1]??[0]){
   const opts=choices(id,{...spec,cut}),spurs=opts.spur[1];
   for(const spur of new Set([Math.min(...spurs),Math.max(...spurs)])){
    const p=tunedProfile(id,null,{...spec,cut,spur});
    assert.deepEqual([p.setup.frame,p.setup.module,p.setup.cut??0,p.setup.spur],[frame,module,cut,spur]);
    const other=readCar({model:id,format:'club',limit:'any'},packCar(p,'mint')).profile;
    assert.deepEqual(other.wheels.spindle,p.wheels.spindle);
    console.log([id,frame,module,cut,spur,...inspect(p).map(v=>v.toFixed(4))].join(','));
   }
  }
 }
}
