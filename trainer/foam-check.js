import * as T from 'three';
import {fitWheels,fitWear} from './wheels.js';
import {profiles} from './graphics.js';
import {TyreSet} from './wear.js';
import {detailLevel} from './light.js';
import {drives} from './drive.js';
const w=648,h=184,renderer=new T.WebGLRenderer({preserveDrawingBuffer:true,antialias:false});
renderer.setSize(w,h);
const gl=renderer.getContext();
function sample(scene,camera){
 renderer.render(scene,camera);
 const data=new Uint8Array(4*w*h);
 gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
 return data;
}
function diff(a,b){
 // Fixed patch inside the load band for all three fitted widths.
 let n=0,s=0,peak=0;
 for(let y=64;y<120;y++)for(let x=64;x<166;x++){
  const k=4*(y*w+x);let d=0;
  for(let j=0;j<3;j++)d+=Math.abs(a[k+j]-b[k+j])/3;
  n++;s+=d;peak=Math.max(d,peak);
 }
 return {mean:+(s/n).toFixed(3),peak};
}
window.results=[];
for(const model of ['g7','es32','prod32']){
 const scene=new T.Scene(),carrier=new T.Group();
 carrier.scale.setScalar(drives[model].scale);
 if(model==='es32')carrier.scale.set(.00081,.00089,.00077);
 const kit=new TyreSet(model);
 carrier.guide=new T.Group();carrier.guide.position.x=59;
 fitWheels(carrier,model,model==='prod32'?'colour':'black');fitWear(carrier);scene.add(carrier);
 const rotor=carrier.getObjectByName('rear-wheels');
 const center=rotor.getWorldPosition(new T.Vector3());
 const span=kit.wheels.edge*.0011;
 const camera=new T.OrthographicCamera(-span,span,span*h/w,-span*h/w,.001,4);
 camera.position.copy(center);camera.position.x-=.4;camera.lookAt(center);camera.updateProjectionMatrix();
 const key=new T.DirectionalLight(0xfffaf5,2.25);key.position.set(-5,9,2);
 scene.add(new T.HemisphereLight(0xfafcff,0xe5ddd7,1.48),key);
 for(const {level,id} of profiles){
  detailLevel.value=level;
  const capture=fraction=>{
   carrier.setWheelTravel(fraction*Math.PI*2*rotor.userData.radius);
   return sample(scene,camera);
  };
  kit.replace();carrier.setWear(kit);
  const a=capture(0),pause=capture(0),quarter=capture(.25),full=capture(1);
  kit.advance(1200,1200,.6);carrier.setWear(kit);
  const worn=capture(0);
  kit.replace();carrier.setWear(kit);
  const back=capture(0);
  const {calls,triangles}=renderer.info.render;
  window.results.push({model,id,calls,triangles,pause:diff(a,pause),quarter:diff(a,quarter),full:diff(a,full),worn:diff(a,worn),back:diff(a,back)});
 }
}
