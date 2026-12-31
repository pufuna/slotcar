import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {finishVertices,toolFinish} from './bench-finish.js';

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

export {stock,barrel,block,label,specimen};
