import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Both faces share one solid. In bench coordinates +X is the guide end,
// the rear axle sits near X = -50. Dimensions in mm, estimated from the
// QBICK and Dubick #2051 photographs. Leave room for the shorter 1:32 flag.
const halfX=105,halfZ=55;
const slotEnds=[38,100];

function stock(){
 const s=new T.Shape();
 s.moveTo(-halfX,-halfZ);s.lineTo(halfX,-halfZ);
 s.lineTo(halfX,halfZ);s.lineTo(-halfX,halfZ);s.closePath();
 const slot=new T.Path();
 slot.absarc(slotEnds[0]+2,0,2,Math.PI/2,Math.PI*1.5,false);
 slot.absarc(slotEnds[1]-2,0,2,-Math.PI/2,Math.PI/2,false);
 slot.closePath();s.holes.push(slot);
 return s;
}

function pockets(){
 const s=new T.Shape();
 // Stepped clearance under the rear uprights, mirrored about the spine.
 const outline=[[-105,55],[-82,55],[-82,22],[-82,19,-79,19],[-58,19],
  [-56,19,-56,16],[-56,12,-52,12],[-36,12],[-32,12,-32,16],[-32,55],[105,55],[105,12],[48,12]];
 s.moveTo(...outline[0]);
 for(const p of outline.slice(1))p.length===2?s.lineTo(...p):s.quadraticCurveTo(...p);
 s.absarc(48,0,12,Math.PI/2,-Math.PI/2,false);
 for(let i=outline.length-2;i>=0;i--){
  const [x,y]=outline[i].slice(-2),arc=outline[i+1];
  if(arc.length===4)s.quadraticCurveTo(arc[0],-arc[1],x,-y);
  else s.lineTo(x,-y);
 }
 s.closePath();
 return s;
}

function blank(shape,low,high){
 const bevel=.18;
 const g=new T.ExtrudeGeometry(shape,{depth:high-low-2*bevel,curveSegments:6,
  bevelSegments:1,bevelSize:bevel,bevelThickness:bevel});
 g.rotateX(-Math.PI/2).translate(0,low+bevel,0);
 const {position:p,uv,normal}=g.attributes;
 for(let i=0;i<p.count;i++){
  // Keep the mill marks continuous across triangulated faces. Edges use
  // a separate projection so the scratch texture doesn't stretch.
  const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
  if(Math.abs(normal.getY(i))>.55)uv.setXY(i,.5+x/212,.5+z/112);
  else uv.setXY(i,.5+(Math.abs(normal.getX(i))>.55?z:x)/212,.5+y/112);
 }
 return g;
}

function brushed(c,w,h,laminate){
 c.fillStyle=laminate?'#be832d':'#d0d0ca';c.fillRect(0,0,w,h);
 // A deterministic texture keeps the two sides stable when reopening a seat.
 let seed=2117;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 if(laminate){
  c.fillStyle='#65390225';
  for(let i=0;i<w;i+=4)c.fillRect(i,0,1,h);
  for(let i=0;i<h;i+=4)c.fillRect(0,i,w,1);
 }else{
  for(let x=-80;x<w;x+=105){
   const g=c.createLinearGradient(x,0,x+105,0);
   g.addColorStop(0,'#323f5621');g.addColorStop(.24,'#30385204');
   g.addColorStop(.93,'#fffef635');g.addColorStop(1,'#ffffff0d');
   c.fillStyle=g;c.fillRect(x,0,105,h);
  }
  for(let i=0;i<3200;i++){
   c.fillStyle=i%2?'#ffffff29':'#2026340f';
   c.fillRect(random()*w,random()*h,random()<.94?.65:1.6,random()*182);
  }
 }
 for(let i=0;i<510;i++){
  const x=random()*w,y=random()*h,a=random()*Math.PI,l=random()**3*65+2;
  c.lineWidth=.25+random()*.85;
  c.strokeStyle=i%2?'#22223335':'#ffffff8a';
  c.beginPath();c.moveTo(x,y);c.lineTo(x+l*Math.cos(a),y+l*Math.sin(a));c.stroke();
 }
}

export function setupBlock(kind,print){
 const laminate=kind===1;
 const map=print(1024,512,(c,w,h)=>brushed(c,w,h,laminate));
 const material=new T.MeshStandardMaterial({map,color:kind===2?0xf9bd68:laminate?0xffffff:0xc9d0db,
  roughness:laminate?.48:.51,metalness:laminate?.04:.64});
 const solid=blank(stock(),-3,7),cut=blank(pockets(),-7,-3);
 // Within the bore the indirect light falls off towards the mat.
 for(const g of [solid,cut]){
  const p=g.attributes.position,n=g.attributes.normal;
  const colors=new Uint8Array(3*p.count);
  for(let i=0;i<p.count;i++){
   const hole=p.getX(i)>37&&p.getX(i)<101&&Math.abs(p.getZ(i))<=2.25;
   const dark=hole&&Math.abs(n.getY(i))<.55?40:g===solid&&n.getY(i)<-.9?176:255;
   colors.fill(dark,3*i,3*i+3);
  }
  g.setAttribute('color',new T.BufferAttribute(colors,3,true));
 }
 material.vertexColors=true;
 const block=new T.Mesh(mergeGeometries([solid,cut]),material);
 block.name='setup-block';block.position.set(0,11,121);
 block.receiveShadow=block.castShadow=true;
 return block;
}

// Project the actual stampings once per chassis. The full assembly's
// baked contact patches include wheels and the motor, absent for soldering.
export function restFrame(model){
 const shape=document.createElement('canvas'),shade=document.createElement('canvas');
 shape.width=shade.width=800;shape.height=shade.height=440;
 const c=shape.getContext('2d'),chassis=model.getObjectByName('chassis');
 c.translate(400,220);c.scale(4,4);
 const p=new T.Vector3(),m=new T.Matrix4();
 let floor=Infinity;
 chassis.updateMatrix();
 for(const mesh of chassis.children){
  if(!mesh.userData.frameCount)continue;
  const g=mesh.geometry;
  mesh.updateMatrix();m.multiplyMatrices(chassis.matrix,mesh.matrix);
  // One clockwise winding for both sides prevents holes in the silhouette.
  const v=Array.from({length:3},()=>new T.Vector3());
  c.beginPath();
  for(let i=0;i<mesh.userData.frameCount;i+=3){
   for(let j=0;j<3;j++){
    p.fromBufferAttribute(g.attributes.position,g.index?g.index.getX(i+j):i+j);
    v[j].copy(p).applyMatrix4(m).multiply(model.scale);
    floor=Math.min(floor,v[j].y);
   }
   const [a,b,d]=v;
   if((b.x-a.x)*(d.z-a.z)-(b.z-a.z)*(d.x-a.x)<=0)continue;
   c.moveTo(a.x,a.z);c.lineTo(b.x,b.z);c.lineTo(d.x,d.z);c.closePath();
  }
  c.fill();
 }
 const pen=shade.getContext('2d');
 pen.filter='blur(4px)';pen.drawImage(shape,2,3);
 const shadow=new T.Mesh(new T.PlaneGeometry(200,110),new T.MeshBasicMaterial({
  transparent:true,depthWrite:false,opacity:.57,map:new T.CanvasTexture(shade)
 }));
 shadow.name='bare-frame-contact';
 shadow.rotation.x=-Math.PI/2;
 shadow.userData.floor=Number.isFinite(floor)?floor:0;
 return shadow;
}
