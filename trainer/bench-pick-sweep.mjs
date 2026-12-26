// Run node bench-pick-sweep.mjs to compare the picker with an independent
// ray cast into the complete stationary desk, including noninteractive trim.
// --report also prints counts for earlier builds without failing on mismatches.
import * as T from 'three';
import {bench} from './pit-bench.js';
import {targets} from './bench-targets.js';
import {presets,checkDesk} from './pit-parts.js';
const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

const ray=new T.Raycaster(),hits=[],point=new T.Vector3(),tmp=new T.Vector3();
const views=[[-.22,.35],[.22,.35],[0,.54],[-.44,.2],[.44,.2]];
const sample=[-.36,-.18,0,.18,.36];
const report=process.argv.includes('--report');
console.log('box,rack,yaw,elevation,hits,wrongAction,wrongObject');
for(const data of presets)for(let rack=0;rack<4;rack++){
 const o={...checkDesk(data),rack},table=bench(o,'Пилот',2,'blue',true);
 table.updateMatrixWorld(true);
 const list=targets({bench:table,main:new T.Group(),spare:new T.Group()},null,o);
 const tools=list.items.filter(a=>a.mesh.userData.tool);
 const volumes=list.items.filter(a=>!a.mesh.userData.tool);
 const tall=o.box===3;
 for(const [yaw,elevation] of views){
  const origin=new T.Vector3().setFromSphericalCoords(Math.max(tall?1090:1000,300+1070/1.5)*.91,
   Math.PI/2-elevation,yaw).add(new T.Vector3(0,tall?251:203,0));
  let total=0,bad=0,other=0;
  for(const a of tools){
   // Derive test points from the mesh alone so anchors and hit-box changes
   // cannot skew the sample across versions.
   const bounds=new T.Box3().setFromObject(a.mesh),size=bounds.getSize(new T.Vector3());
   for(const u of sample)for(const v of sample){
    bounds.getCenter(point);point.x+=u*size.x;point.y+=v*size.y;
    ray.set(origin,point.sub(origin).normalize());
    hits.length=0;ray.intersectObject(table,true,hits);
    const surface=hits[0],object=surface?.object.parent,tool=object?.userData.tool;
    if(!tool)continue;
    // Chassis and removable bodies are loaded independently of the furniture.
    if(volumes.some(a=>ray.ray.intersectBox(a.bounds,tmp)&&tmp.distanceTo(origin)<surface.distance))continue;
    const picked=list.pick(ray.ray);
    total++;
    if(picked?.action!==tool.action)bad++;
    if(picked?.mesh!==object)other++;
   }
  }
  console.log([o.box,rack,yaw,elevation,total,bad,other].join(','));
  if(!total||(!report&&other))process.exitCode=1;
 }
}
