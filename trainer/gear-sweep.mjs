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
    const sampled=new Set(frame==='salon'?options:[options[0],options.at(-1)]);
    for(const p of sampled){
     const car=buildModel(id,undefined,false,null,false,p.setup);
     const get=n=>car.getObjectByName(n);
     const gear=get('driven-gear'),pinion=get('drive-pinion');
     const state=new TyreSet(id,p.setup);
     const inner=p.wheels.edge-p.wheels.rim.width;
     // Pitch distance is measured in the plane normal to the axle.
     // Check axial engagement independently, including the narrow Salon.
     const delta=pinion.getWorldPosition(new Vector3()).sub(gear.getWorldPosition(new Vector3())).multiplyScalar(1000);
     assert.ok(Math.abs(Math.hypot(delta.x,delta.y)-distance(p))<.0001);
     assert.ok(Math.abs(delta.z-(frame==='salon'?.30:0))<.0001);
     assert.ok(Math.abs(delta.z)<gearDimensions(id,p.setup).width/2);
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
     const rear=gear.getWorldPosition(new Vector3()).multiplyScalar(1000);
     for(const m of get('motor-assembly').children){
      if(!['can-cheek','field-strap','armature'].includes(m.name))continue;
      // A box spans the empty corners of the curved cutout in a
      // Euro strap. Measure the actual clearance to the cylindrical
      // axle there. Keep the conservative box bound elsewhere.
      const edge=new Box3().setFromObject(m,true).min.x*1000-rear.x;
      let dist=edge;
      if(m.name==='field-strap'){
       assert.ok(edge>0);
       dist=Infinity;
       const pos=m.geometry.attributes.position,idx=m.geometry.index;
       const point=(v,i)=>v.fromBufferAttribute(pos,idx?idx.getX(i):i).applyMatrix4(m.matrixWorld).multiplyScalar(1000).sub(rear);
       const a=new Vector3(),v=new Vector3();
       for(let i=0;i<(idx?.count??pos.count);i++){
        point(a,i);point(v,i%3===2?i-2:i+1).sub(a);
        const t=Math.max(0,Math.min(1,-(a.x*v.x+a.y*v.y)/(v.x*v.x+v.y*v.y||1)));
        dist=Math.min(dist,Math.hypot(a.x+t*v.x,a.y+t*v.y));
       }
      }
      axle=Math.min(axle,dist-p.wheels.axle/2);
     }
    }
    assert.ok(wheel>.05&&axle>.05&&gap>0,[id,frame,drive,module,cut,wheel,axle,gap].join(' '));
    console.log([id,frame,drive,module,cut,options.length,sampled.size,...[wheel,axle,gap].map(v=>v.toFixed(3))].join(','));
   }
  }
 }
}
