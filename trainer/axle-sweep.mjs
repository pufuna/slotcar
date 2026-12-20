// node axle-sweep.mjs
// Check the bounding planes on the spur side, in mm, for both extremes
// of each tooth series. Use the bare frame to exclude the axle itself.
import {gearChoices} from './gearing.js';
import {frameList} from './equipment.js';
import {tunedProfile} from './setup.js';
import {buildModel} from './model.js';
import {withBareFrame} from './inspection.js';
import {Box3} from 'three';
import assert from 'node:assert/strict';
const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
for(const id of ['prod32','junior32','prod24']){
 let count=0,minGap=Infinity,wheelGap=Infinity;
 for(const [frame] of frameList(id)){
  for(const module of gearChoices(id,{}).module[1])for(const cut of gearChoices(id,{module}).cut?.[1]??[0]){
   const opts=gearChoices(id,{module,cut}),spurs=opts.spur[1];
   for(const spur of new Set([Math.min(...spurs),Math.max(...spurs)])){
    const p=tunedProfile(id,'black',{frame,module,cut,spur,brace:1.6});
    assert.equal(p.setup.frame,frame);
    const car=buildModel(id,'mint',false,null,false,p.setup);
    car.showChassis(true);car.updateMatrixWorld(true);
    const ch=car.getObjectByName('chassis'),scale=car.scale.z*1000;
    const g=new Box3().setFromObject(car.getObjectByName('driven-gear'),true);
    const hub=p.wheels.edge-p.wheels.rim.width;
    wheelGap=Math.min(wheelGap,hub+g.min.z*1000);
    let edge=0;
    withBareFrame(car,()=>{
     for(const o of ch.children)if(o.visible){
      const {index,attributes:{position},drawRange:{count}}=o.geometry;
      for(let i=0;i<count;i++){
       const v=index.getX(i);
       if(position.getX(v)<-45)edge=Math.max(edge,position.getZ(v)*scale);
      }
     }
    });
    const gap=-g.max.z*1000-edge;
    assert.ok(gap>0&&wheelGap>0,JSON.stringify([frame,module,cut,spur,gap,wheelGap]));
    minGap=Math.min(minGap,gap);
    count++;
    car.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});
   }
  }
 }
 console.log({id,count,minGap,wheelGap});
}
