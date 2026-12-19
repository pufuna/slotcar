import * as T from 'three';
import {matPalette} from './pit-bench.js';

// Dedicated orthographic lens. No parallax between grid and undertray
// in plan view. Neither the circuit slope nor the preview distance matter.
export function setPlanLens(camera,aspect,id,angle,pitch,zoom){
 const span=id==='f132'?.142:id==='es32'?.17:id==='prod32'?.156:.195;
 const tilt=pitch>=1.55?Math.PI/2:Math.max(.45,pitch);
 const c=Math.cos(angle),s=Math.sin(angle);
 const h=span*Math.max(.37,.63/aspect)/zoom;
 camera.top=h;camera.bottom=-h;camera.left=-h*aspect;camera.right=h*aspect;
 camera.position.set(c*Math.cos(tilt),Math.sin(tilt),s*Math.cos(tilt)).multiplyScalar(.45);
 camera.up.set(-c*Math.sin(tilt),Math.cos(tilt),-s*Math.sin(tilt));
 camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
function grid(){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=1024;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#b9cac8';ctx.fillRect(0,0,1024,1024);
 for(let i=0;i<80;i++){
  const d=i*12.8;
  ctx.lineWidth=i%10===0?2.3:i%5===0?1.7:.9;
  ctx.strokeStyle=i%10===0?'#ffffffb0':i%5===0?'#ffffff6b':'#ffffff41';
  ctx.beginPath();ctx.moveTo(d,0);ctx.lineTo(d,1024);
  ctx.moveTo(0,d);ctx.lineTo(1024,d);ctx.stroke();
 }
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
 map.repeat.set(16,16);map.anisotropy=4;
 return map;
}

export function inspectionStand(){
 const lens=new T.OrthographicCamera(-1,1,1,-1,.015,1);
 const studio=new T.Scene();
 const plate=new T.Mesh(new T.PlaneGeometry(1.28,1.28),new T.MeshBasicMaterial({map:grid()}));
 plate.rotation.x=-Math.PI/2;plate.position.y=-.022;
 const shade=new T.Mesh(new T.PlaneGeometry(.2,.11),new T.MeshBasicMaterial({transparent:true,opacity:.91,depthWrite:false}));
 shade.rotation.x=-Math.PI/2;shade.position.set(-.001,-.0219,.001);
 const lamp=new T.DirectionalLight(0xfff8ef,2.1);
 lamp.position.set(1,3,-2);
 studio.add(plate,shade,lamp,new T.HemisphereLight(0xf6faff,0x939fa5,1.55));
 return {
  mat(index){plate.material.color.set(matPalette[index]??matPalette[0])},
  draw(optics,level,car,aspect,id,angle,pitch,zoom){
   setPlanLens(lens,aspect,id,angle,pitch,zoom);
   const parent=car.parent;
   shade.material.map=car.getObjectByName('frame-contact').material.map;
   shade.scale.set(car.scale.x*1000,car.scale.z*1000,1);
   car.position.set(0,0,0);car.rotation.set(Math.PI,0,0);
   studio.add(car);
   try{optics.draw(studio,lens,level,0)}
   finally{parent.add(car);shade.material.map=null}
  }
 };
}

// A fixed-stock network heat uses a bare class profile with no setup.
export function frameLabel({kit,setup}){
 return kit&&setup?kit.frame+'　·　'+kit.name+'　·　'+setup.pinion+' / '+setup.spur:'';
}
