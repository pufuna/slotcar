// Run node bench-pick-sweep.mjs to compare the picker with an independent
// ray cast into the complete stationary desk, including noninteractive trim.
// --report also prints counts for earlier builds without failing on mismatches.
// --furniture checks sight lines on all 768 combinations of furnishings.
import * as T from 'three';
import {bench} from './pit-bench.js';
import {targets} from './bench-targets.js';
import {presets,checkDesk} from './pit-parts.js';
const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

const ray=new T.Raycaster(),hits=[],point=new T.Vector3(),tmp=new T.Vector3();
if(process.argv.includes('--furniture'))furniture();
else sweep();

function sweep(){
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
}

// Seated player. Check the centre of every drawer pull, labelled supply
// and dedicated rack target, including furniture that has no interaction.
function furniture(){
 console.log('box,iron,lamp,rack,extras,views,targets,clipped,occluded,wrongObject');
 const aspects=[1,1.25,1.5,16/9,21/9],camera=new T.PerspectiveCamera(55,1,14,10000);
 for(const data of presets)for(let iron=0;iron<4;iron++)for(let lamp=0;lamp<4;lamp++){
  for(let rack=0;rack<4;rack++)for(let extras=0;extras<3;extras++){
   const o={...checkDesk(data),iron,lamp,rack,extras},table=bench(o,'Пилот',2,'blue',true);
   table.updateMatrixWorld(true);
   const list=targets({bench:table,main:new T.Group(),spare:new T.Group()},null,o);
   const tools=list.items.filter(a=>a.lift<0||a.mesh.userData.tool?.label||a.mesh.userData.tool?.anchor);
   const tall=o.box===3,look=new T.Vector3(0,tall?251:203,0);
   let clipped=0,hidden=0,wrong=0;
   for(const aspect of aspects){
    camera.aspect=aspect;
    camera.position.setFromSphericalCoords(Math.max(tall?1090:1000,300+1070/aspect)*.91,
     Math.PI/2-.35,-.22).add(look);
    camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    for(const a of tools){
     point.copy(a.pos).project(camera);
     if(Math.abs(point.x)>.98||Math.abs(point.y)>.96||Math.abs(point.z)>1)clipped++;
     ray.set(camera.position,point.copy(a.pos).sub(camera.position).normalize());
     hits.length=0;ray.intersectObject(table,true,hits);
     if(hits[0]?.object.parent!==a.mesh)hidden++;
     if(list.pick(ray.ray)!==a)wrong++;
    }
   }
   console.log([o.box,iron,lamp,rack,extras,aspects.length,tools.length*aspects.length,clipped,hidden,wrong].join(','));
   if(!tools.length||clipped||hidden||wrong)process.exitCode=1;
  }
 }
}
