// Run from trainer with node gear-sweep.mjs. Sample both ends of each
// bearing/mesh travel range on the actual 3D assembly.
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {buildModel} from './model.js';
import {gearChoices,gearDimensions} from './gearing.js';
import {frameDrive,frameList} from './equipment.js';
import {tunedProfile} from './setup.js';
import {packCar,readCar} from './grid.js';
import {TyreSet} from './wear.js';

const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

console.log('model,frame,drive,module,angle,pairs,measured,min_wheel_mm,min_axle_mm,min_track_mm');
for(const id of ['prod24','prod32','es24','es32'])for(const [frame] of frameList(id)){
 const fixed=frameDrive(id,frame);
 for(const drive of fixed?[fixed]:['dc','bldc']){
  const base=tunedProfile(id,null,{frame,drive}).setup;
  for(const module of gearChoices(id,base).module[1]){
   const spec={...base,module};
   for(const cut of gearChoices(id,spec).cut?.[1]??[0]){
    const c=gearChoices(id,{...spec,cut});
    const options=[];
    for(const spur of c.spur[1])for(const pinion of c.pinion[1]){
     const p=tunedProfile(id,null,{...spec,cut,pinion,spur});
     assert.deepEqual([p.setup.pinion,p.setup.spur,p.setup.module,p.setup.cut??0],[pinion,spur,module,cut]);
     const peer=readCar({model:id,format:'club',limit:'any'},packCar(p,'mint')).profile;
     assert.deepEqual(peer.setup,p.setup);
     assert.equal(p.kit.issues.some(v=>v.includes('4.3.9')),id==='prod32'&&(module!==.4||pinion<8));
     options.push(p);
    }
    const distance=p=>gearDimensions(id,p.setup).center;
    options.sort((a,b)=>distance(a)-distance(b));
    let wheel=Infinity,axle=Infinity,gap=Infinity;
    const sampled=new Set([options[0],options.at(-1)]);
    for(const p of sampled){
     const car=buildModel(id,undefined,false,null,false,p.setup);
     const get=n=>car.getObjectByName(n);
     const gear=get('driven-gear'),pinion=get('drive-pinion');
     const state=new TyreSet(id,p.setup);
     const inner=p.wheels.edge-p.wheels.rim.width;
     const center=gear.getWorldPosition(new Vector3()).distanceTo(pinion.getWorldPosition(new Vector3()));
     assert.ok(Math.abs(center*1000-distance(p))<.0001);
     let lowest=Infinity;
     for(let i=0;i<8;i++){
      car.setWheelTravel(Math.PI*state.diameter*.001*i/8/p.setup.spur);
      car.updateMatrixWorld(true);
      for(const node of [gear,pinion]){
       const box=new Box3().setFromObject(node,true);
       wheel=Math.min(wheel,inner+box.min.z*1000);
       lowest=Math.min(lowest,box.min.y*1000);
      }
     }
     assert.ok(Math.abs(lowest-state.gearGap)<.05,id+' '+p.setupKey+' '+lowest+' '+state.gearGap);
     gap=Math.min(gap,lowest);
     const rear=gear.getWorldPosition(new Vector3()).x*1000;
     for(const m of get('motor-assembly').children){
      if(!['can-cheek','field-strap','armature'].includes(m.name))continue;
      const edge=new Box3().setFromObject(m,true).min.x*1000;
      axle=Math.min(axle,edge-rear-p.wheels.axle/2);
     }
    }
    assert.ok(wheel>.05&&axle>.05&&gap>0,[id,frame,drive,module,cut,wheel,axle,gap].join(' '));
    console.log([id,frame,drive,module,cut,options.length,sampled.size,...[wheel,axle,gap].map(v=>v.toFixed(3))].join(','));
   }
  }
 }
}
