// node mount-sweep.mjs > mounts.csv
// Measure the assembled JK frames and fasteners, not the catalogue values.
// All coordinates below in chassis mm. Inspect every selectable gear pair.
import assert from 'node:assert/strict';
import {Vector3,Raycaster} from 'three';
import {withBareFrame} from './inspection.js';
import {buildModel} from './model.js';
import {gearChoices} from './gearing.js';
import {tunedProfile} from './setup.js';
import {bldc} from './equipment.js';
const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

function verify(p){
 const car=buildModel(p.id,'mint',false,null,false,p.setup);
 car.showChassis(true);car.updateMatrixWorld(true);
 const get=name=>car.getObjectByName(name);
 const frame=get('chassis'),shaft=get('motor-assembly'),bracket=get('outrunner-bracket');
 const rear=get('rear-axle').position;
 const at=new Vector3(),inv=frame.matrixWorld.clone().invert();
 let arm=Infinity,axle=Infinity,post=Infinity,brace=Infinity,bell=Infinity;
 for(const key of ['outrunner-bracket','stator-screw','rotor-bell']){
  const part=get(key),points=part.geometry.attributes.position;
  const toFrame=inv.clone().multiply(part.matrixWorld);
  for(let i=0;i<points.count;i++){
   at.fromBufferAttribute(points,i);
   if(key==='outrunner-bracket')arm=Math.min(arm,Math.hypot(at.x,at.y)-2.77);
   at.applyMatrix4(toFrame).sub(rear);
   if(key==='rotor-bell'){
    bell=Math.min(bell,Math.hypot(at.x,at.y)-1.18);continue;
   }
   axle=Math.min(axle,Math.hypot(at.x,at.y)-1.18);
   post=Math.min(post,14.495-at.z);
   brace=Math.min(brace,at.x+p.kit.brace.offset-p.kit.brace.diameter/2);
  }
 }
 const gap=[arm,axle,post,brace,bell];
 assert.ok(gap.every(v=>Number.isFinite(v)&&v>.01),JSON.stringify([p.setup,gap]));
 // Probe both faces of the extrusion. A visible outline alone isn't a hole.
 const ray=(x,y)=>{
  const origin=shaft.localToWorld(new Vector3(x,y,10));
  const direction=shaft.localToWorld(new Vector3(x,y,0)).sub(origin).normalize();
  return new Raycaster(origin,direction).intersectObject(bracket).length;
 };
 for(const x of [-3.64,3.64])for(const y of [-3.58,3.58])assert.equal(ray(x,y),0);
 assert.equal(ray(0,0),0);assert.equal(ray(bracket.userData.eye,0),0);
 assert.ok(ray(-5.9,0)>0);
 if(p.setup.frame!=='c95'){
  const weld=get('mount-solder');
  withBareFrame(car,()=>{
   car.updateMatrixWorld(true);
   const plates=frame.children.filter(o=>o.userData.frameCount);
   const probe=(x,z,meshes)=>{
    const origin=frame.localToWorld(new Vector3(x,3,z));
    const direction=frame.localToWorld(new Vector3(x,0,z)).sub(origin).normalize();
    return new Raycaster(origin,direction).intersectObjects(meshes,false).map(hit=>frame.worldToLocal(hit.point).y);
   };
   for(const at of [weld.userData.rear,weld.userData.rail]){
    const [top]=probe(...at,plates);
    assert.ok(Math.abs(top-1.77)<.01,'contact outside stamping '+[p.setup.frame,at,top]);
    assert.ok(probe(...at,[weld]).some(y=>y>top&&y<3),'missing solder');
   }
   assert.ok(!probe(-39,6,plates).some(y=>y>.79&&y<1.78),'stray C95 rib');
  });
 }
 return gap;
}
const id='prod24';
console.log('frame,motor,module_mm,angle_deg,pinion,spur,hub_mm,axle_mm,post_mm,brace_mm,bell_to_axle_mm');
for(const frame of ['c26','c26t','c95'])for(const [unit] of bldc[id]){
 const options=s=>gearChoices(id,{drive:'bldc',unit,...s});
 for(const module of options().module[1])for(const cut of options({module}).cut?.[1]??[0]){
  const gears=options({module,cut});
  for(const pinion of gears.pinion[1])for(const spur of gears.spur[1]){
   const p=tunedProfile(id,null,{frame,drive:'bldc',brace:1.6,unit,module,cut,pinion,spur});
   assert.equal(p.setup.frame,frame);
   const values=verify(p);
   console.log([frame,unit,module,cut,pinion,spur,...values.map(v=>v.toFixed(4))].join(','));
  }
 }
}
