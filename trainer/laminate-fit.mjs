// Run node laminate-fit.mjs. Clip each triangle of the motor assembly to
// the horizontal layer occupied by the milled board and check the window.
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {boardPlans} from './fr4.js';
import {gearChoices} from './gearing.js';
import {buildModel} from './model.js';
import {tunedProfile} from './setup.js';

const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const id='junior24',frame='kolhoza';
const {holes:[,window],base,gauge}=boardPlans(frame)[0];
function clip(poly,y,direction){
 const out=[];
 for(const [i,p] of poly.entries()){
  const q=poly[(i+1)%poly.length];
  const a=direction*(p.y-y)>=0,b=direction*(q.y-y)>=0;
  if(a)out.push(p);
  if(a!==b)out.push(p.clone().lerp(q,(y-p.y)/(q.y-p.y)));
 }
 return out;
}
function clearance({x,z}){
 let inside=false,best=Infinity;
 for(const [i,[u,v]] of window.entries()){
  const [a,b]=window[(i+1)%window.length];
  if((v>z)!==(b>z)&&x<u+(a-u)*(z-v)/(b-v))inside=!inside;
  const dx=a-u,dz=b-v;
  const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz)));
  best=Math.min(best,Math.hypot(x-u-t*dx,z-v-t*dz));
 }
 return inside?best:-best;
}
function check(setup){
 const car=buildModel(id,'violet',false,null,false,setup);
 car.updateMatrixWorld(true);
 const inv=car.getObjectByName('chassis').matrixWorld.clone().invert();
 const motor=car.getObjectByName('motor-assembly');
 let best=Infinity,part='',point;
 motor.traverse(o=>{
  if(!o.geometry)return;
  const geo=o.geometry,pos=geo.attributes.position;
  const mat=inv.clone().multiply(o.matrixWorld);
  const pts=Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i).applyMatrix4(mat));
  if(!pts.some(p=>p.y<base+gauge))return;
  const at=i=>pts[geo.index?geo.index.getX(i):i];
  for(let i=0;i<(geo.index?.count??pos.count);i+=3){
   const ps=[at(i),at(i+1),at(i+2)];
   if(ps.every(p=>p.y>base+gauge))continue;
   const poly=clip(clip(ps,base+.001,1),base+gauge-.001,-1);
   for(const p of poly){
    const gap=clearance(p);
    if(gap<best){best=gap;part=o.name;point=p}
   }
  }
 });
 return {best,part,point};
}
let errors=0;
console.log('motor,module,angle,pinion,spur,nearest,x,z,gap_mm');
for(const can of ['ps16','d16']){
 const spec={frame,can,drive:'dc'};
 for(const module of gearChoices(id,spec).module[1]){
  const opts=gearChoices(id,{...spec,module});
  for(const cut of opts.cut?.[1]??[0]){
   const {pinion:[,pinions],spur:[,spurs]}=gearChoices(id,{...spec,module,cut});
   for(const pinion of pinions)for(const spur of spurs){
    const car=tunedProfile(id,null,{...spec,module,cut,pinion,spur});
    if(car.kit.issues.length)continue;
    const {best,part,point}=check(car.setup);
    assert.ok(Number.isFinite(best));
    console.log([can,module,cut,pinion,spur,part,point.x.toFixed(2),point.z.toFixed(2),best.toFixed(3)].join(','));
    if(best<.075)errors++;
   }
  }
 }
}
assert.equal(errors,0);
