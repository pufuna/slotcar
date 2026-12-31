import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {finishVertices,toolFinish} from './bench-finish.js';

const graphite=0x202831,red=0xb72219,steel=0xc4cbd0,nickel=0x878f98;
const block=(w,h,d,b=.4)=>new RoundedBoxGeometry(w,h,d,2,b);
const barrel=(r,len)=>new T.CylinderGeometry(r,r,len,48).rotateZ(-Math.PI/2);
function stock(){
 const parts=[];
 function add(g,x,y,z,color,metalness=.1,roughness=.38,pattern){
  finishVertices(g,{color:new T.Color(color),roughness,metalness,pattern});
  parts.push(g.translate(x,y,z));
 }
 function finish(parent,name){
  const mesh=new T.Mesh(mergeGeometries(parts),toolFinish());
  mesh.name=name;mesh.receiveShadow=mesh.castShadow=true;
  parent.add(mesh);return mesh;
 }
 return {add,finish};
}
function label(group,x,y,z,w,h,bg,ink,angle=0){
 const canvas=document.createElement('canvas');
 canvas.width=512;canvas.height=Math.round(512*h/w);
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
 texture.anisotropy=4;
 const material=new T.MeshBasicMaterial({map:texture});
 const face=new T.Mesh(new T.PlaneGeometry(w,h).rotateX(-Math.PI/2),material);
 face.position.set(x,y,z);face.rotation.y=angle;face.name='instrument-print';group.add(face);
 let last;
 return text=>{
  if(last===text)return;
  ctx.fillStyle=bg;ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.font='bold '+Math.floor(canvas.height*.81)+'px monospace';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ink;
  ctx.fillText(text,256,canvas.height*.54,476);texture.needsUpdate=true;last=text;
 };
}

// Copy just the measured end of the installed assembly. Preserve the turned
// rim, worn vertices and coloured compound. Do not retain or release a
// reference to a mesh or material owned by the live model.
function specimen(model,side){
 const source=model.getObjectByName('rear-wheels');
 const {edge,rim}=source.userData.kit;
 const wheel=stock();
 for(const name of ['tyres','rims','hubs','witness-marks']){
  const part=source.getObjectByName(name),g=part.geometry.clone();
  const attr=g.attributes.position,indices=[];
  for(const i of g.index.array)if(attr.getZ(i)*side>0)indices.push(i);
  g.setIndex(indices);
  // Longitudinal stretch is cancelled inside the original axle carrier.
  g.scale(model.scale.y,model.scale.y,model.scale.z);
  g.translate(0,0,-side*(edge-rim.width)).rotateX(-side*Math.PI/2);
  const m=part.material;
  wheel.add(g,0,0,0,m.color,m.metalness,m.roughness,name==='tyres'?'sponge':undefined);
 }
 return wheel;
}
const anvil=-24;
// Contact patch on the supporting surface. The outline includes the
// hollow frame, narrow shafts, insulated grip and the removable tyre.
function patch(group,r,blade=false){
 const canvas=document.createElement('canvas');
 canvas.width=512;canvas.height=256;
 const c=canvas.getContext('2d',{willReadFrequently:true});
 const w=blade?34:126,d=blade?20:63;
 const x=blade?-30:12,z=blade?0:12;
 c.setTransform(512/w,0,0,256/d,256-x*512/w,128-z*256/d);
 c.fillStyle=c.strokeStyle='#121014';c.lineCap='round';
 if(blade){
  c.filter='blur(4px)';c.fillRect(-41,-5.7,22,11.4);
 }else{
  c.filter='blur(12px)';
  c.fillRect(-39,-5,13,11);c.fillRect(2,-10,27,21);
  c.fillRect(25,-5,29,10);
  c.lineWidth=12;
  c.beginPath();c.moveTo(-33,0);c.bezierCurveTo(-33,40,8,40,8,0);c.stroke();
  c.filter='blur(5px)';
  if(r.diameter){
   c.beginPath();c.arc(anvil+r.diameter/2000,0,r.diameter/1900,0,2*Math.PI);c.fill();
  }
  c.fillRect(-21,27,16,7);
 }
 const mesh=new T.Mesh(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),new T.MeshBasicMaterial({
  transparent:true,map:new T.CanvasTexture(canvas),depthWrite:false,opacity:blade?.45:.49
 }));
 mesh.position.set(x,.004,z);mesh.raycast=()=>{};group.add(mesh);
}
function micrometer(model,r){
 const frame=stock(),group=new T.Group();
 const s=new T.Shape();
 s.moveTo(-38,0);s.lineTo(-38,10);s.bezierCurveTo(-38,33,-29,36,-13,36);
 s.bezierCurveTo(5,36,12,30,12,8);s.lineTo(12,0);s.lineTo(3,0);
 s.bezierCurveTo(3,22,-1,25,-13,25);s.bezierCurveTo(-25,25,-29,22,-29,0);s.closePath();
 const arch=new T.ExtrudeGeometry(s,{depth:9,bevelSegments:3,bevelThickness:1,bevelSize:.8});
 frame.add(arch.rotateX(Math.PI/2),0,15,0,0x354658,.48);
 for(const x of [-33.5,7.5])frame.add(barrel(6.7,12),x,10.5,0,0x354658,.45);
 frame.add(barrel(3.2,5.25),anvil-3.125,10.5,0,steel,.74,.24);
 frame.add(barrel(3.15,.5),anvil-.25,10.5,0,0x5b5757,.62);
 frame.add(block(25,2.1,10,1),-13,16.3,30.4,graphite);
 for(const x of [-23,-3])frame.add(new T.CylinderGeometry(.76,.5,.5,6),x,17.4,30.4,nickel,.72);
 label(group,-13,17.39,30.4,15,3.8,'#202831','#e7e8e5')('0–25 мм');
 // Enamelled feet hold the bore parallel to the measuring plate.
 for(const x of [-32,10])frame.add(block(8,5.6,8),x,2.8,0,graphite);
 frame.add(block(14,6,6),-13,3,30,graphite);
 frame.add(barrel(5.2,20),30,10.5,0,steel,.73,.28);
 frame.add(barrel(4.5,2.5),2,10.5,0,nickel,.6);
 for(let i=0;i<19;i++)frame.add(block(.09,.1,i%5?2.3:4,.04),26+i*.7,15.7,0,graphite);
 frame.add(block(24,18,22,2.2),15.5,10,0,graphite);
 frame.add(block(23.3,1.4,21.2,.65),15.5,18.75,0,red);
 frame.add(block(21.3,.9,10.3),15.5,19.5,-2.5,graphite);
 for(const x of [9,15.5,22])frame.add(block(5,1.1,3.5,.55),x,19.56,6.1,x===9?0xf1ba30:graphite);
 const lcd=label(group,15.5,20.05,-2.5,19.7,8.7,'#c7d2b0','#162124');
 label(group,9,20.15,6.1,3.8,1.58,'#f1ba30','#161614')('ВКЛ');
 label(group,15.5,20.15,6.1,3.7,1.58,'#202831','#fff')('НУЛЬ');
 label(group,22,20.15,6.1,3.6,1.58,'#202831','#fff')('ММ');
 frame.finish(group,'micrometer-frame');
 const grip=stock();
 grip.add(barrel(3.15,.5),.25,0,0,0x5c595a,.62);
 grip.add(barrel(3.2,40),20.5,0,0,steel,.82,.22);
 grip.add(barrel(7,19),49,0,0,graphite,.35,.27,'knurl');
 for(const x of [39.5,42,55,58.4])grip.add(barrel(7.06,x===39.5?1.15:.5),x,0,0,steel,.73,.29);
 grip.add(barrel(5.2,8),62.5,0,0,nickel,.72,.28,'knurl');
 grip.add(barrel(4.92,1),66.9,0,0,graphite);
 grip.add(block(1,.32,1),56.6,7,0,0xffd079);
 const screw=grip.finish(group,'micrometer-spindle');
 if(model){
  const sample=specimen(model,r.side).finish(group,'measured-wheel');
  sample.position.set(anvil+r.diameter/2000,.03,0);
 }
 patch(group,r);
 function move(m){
  screw.position.set(anvil+m.value/1000,10.5,0);
  screw.rotation.x=(m.value%500)/500*2*Math.PI;
  lcd((m.value/1000).toFixed(3).replace('.',','));
 }
 move(r);
 group.name='tyre-micrometer';group.position.set(-10,18.02,114);
 group.move=move;return group;
}


// In bench space the guide is at +X. Insert the narrow ground end from
// behind the rear axle, between the tyres. The handle stays on the block.
function feeler(model,r){
 const group=new T.Group(),body=stock(),leaves=stock();
 model.updateWorldMatrix(true,true);
 function at(name){
  const pos=model.getObjectByName(name).getWorldPosition(new T.Vector3());
  return model.parent.worldToLocal(pos);
 }
 const axle=at('rear-axle'),gear=r.station==='gear',offset=at('driven-gear').z;
 const z=gear?offset:axle.z+r.side*13.25*model.scale.z;
 const width=gear?2.45:3.6;
 const tip=new T.Shape();
 tip.moveTo(0,-width/2);tip.lineTo(-15,-width/2);tip.lineTo(-23,-4.5);
 tip.lineTo(-30,-4.5);tip.lineTo(-30,4.5);tip.lineTo(-23,4.5);
 tip.lineTo(-15,width/2);tip.lineTo(0,width/2);
 tip.quadraticCurveTo(1,width/2,1,0);tip.quadraticCurveTo(1,-width/2,0,-width/2);
 const blade=new T.ExtrudeGeometry(tip,{depth:1,bevelEnabled:false}).rotateX(Math.PI/2);
 leaves.add(blade,0,1,0,steel,.74,.27);
 const leaf=leaves.finish(group,'feeler-leaf');
 body.add(block(17,5.6,11,1.3),-32.5,2.8,0,0x263645);
 body.add(block(16.7,1.2,10.6,.6),-32.5,5.52,0,red);
 body.add(new T.CylinderGeometry(1.7,1.7,.74,24),-38.4,6.12,0,steel,.64);
 body.add(block(2.4,.15,.37,.05),-38.4,6.53,0,graphite);
 for(let i=0;i<5;i++)body.add(block(.42,.34,9,.15),-22.9+i*.76,5.82,0,nickel,.63);
 body.add(block(4.4,5.8,9,.44),-21.92,2.91,0,nickel,.75);
 body.finish(group,'feeler-handle');
 patch(group,r,true);
 const print=label(group,-30.8,6.19,0,8.5,4.4,'#b72219','#fffcf4',-Math.PI/2);
 function move(m){
  leaf.scale.y=m.value/1000;
  print((m.value/1000).toFixed(2).replace('.',','));
  group.position.set(axle.x+(m.insert?(m.pass?1.8:-10):-18),18.012,z);
 }
 move(r);group.move=move;group.name='clearance-feeler';
 return group;
}
export function storedMicrometer(){
 const tool=micrometer(null,{value:16500});
 tool.position.set(44,3.82,191);
 return tool;
}
export function instruments(model,reading){
 return reading.diameter?micrometer(model,reading):feeler(model,reading);
}
export function instrumentCamera(camera,tool,row,zoom,yaw,pitch){
 const micro=tool.name==='tyre-micrometer';
 const aim=new T.Vector3();
 if(micro)aim.set(2,30,125);
 else{
  // Stay centred on the measurement, independent of insertion travel.
  const axle=tool.parent.main.getObjectByName('rear-axle');
  tool.parent.worldToLocal(axle.getWorldPosition(aim));
  aim.x-=11;aim.y=21.5;aim.z=tool.position.z*.72+121*.28;
 }
 tool.parent.localToWorld(aim);
 camera.fov=micro?27:23;
 const height=micro?Math.max(.077,.125/camera.aspect):Math.max(.044,.094/camera.aspect);
 const distance=.012+height*.5*zoom/Math.tan(camera.fov*Math.PI/360);
 camera.position.setFromSphericalCoords(distance,Math.PI/2-pitch,row.rotation.y+(micro?0:-Math.PI/2)+yaw).add(aim);
 camera.near=.002;camera.clearViewOffset();camera.lookAt(aim);
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
 return distance;
}
