import {drives} from './drive.js';
import {grainFinish} from './materials.js';
import {detailLevel} from './light.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const tau=2*Math.PI;
// Visual run-in only. One kilometre is a tuning scale, not a measured
// service interval. Preview wheel rotation does not add race distance.
export const tyreUse=distance=>1-Math.exp(-Math.max(0,distance)/1000);
export const rearX=-51;
export const rearRadius=id=>drives[id].radius;

// Screen-printed front wheels on the developed side panels of the closed shells.
// The jacket reaches the sill here, so no axle or opening is needed.
export function printFrontWheels(ctx,stretch,size=1){
 for(const side of [-1,1]){
  ctx.save();
  ctx.translate(49,side*49.1);ctx.scale(stretch*size,side*size);
  function circle(r,color,x=0,y=0){
   ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
  }
  circle(7.85,'#d7dcdf');circle(7.65,'#131518');circle(5.58,'#414450');
  circle(5.4,'#0e1119');circle(5.07,'#e1e3e1');circle(4.55,'#25272a');
  for(let i=0;i<8;i++){
   ctx.rotate(tau/8);
   ctx.fillStyle='#bec2c5';
   ctx.beginPath();ctx.moveTo(-.59,1.1);ctx.lineTo(-.32,4.7);
   ctx.lineTo(.46,4.7);ctx.lineTo(.65,1.1);ctx.fill();
  }
  circle(1.81,'#e1e3e1');circle(1.31,'#45495a');circle(.66,'#101318');
  circle(.39,'#fed15c',-6.5,0);
  ctx.strokeStyle='#d3d4d7';ctx.lineWidth=.25;
  ctx.beginPath();ctx.arc(0,0,6.51,.3,1.02);ctx.stroke();
  ctx.restore();
 }
}

// Build the two sides of an axle in the same local XY plane. Only the
// moving parts are batched together. All dimensions below are millimetres.
function axle(car,x,r,width,edge,front){
 const carrier=new T.Group(),rotor=new T.Group();
 carrier.name=front?'front-axle':'rear-axle';
 carrier.position.set(x,r,0);
 // The ES-32 shell has different longitudinal and vertical scale factors.
 // Cancel that stretch before rotating the wheel, keeping its section round.
 carrier.scale.x=car.scale.y/car.scale.x;
 rotor.name=front?'front-wheels':'rear-wheels';
 rotor.userData.radius=r*car.scale.y;
 carrier.add(rotor);car.add(carrier);
 const rubber=[],alloy=[],dark=[],marks=[];
 const bore=r*.61;
 for(const sign of [-1,1]){
  const face=edge*sign;
  // Turn a radial profile about the axle. Positive depth recedes into the rim.
  function lathe(parts,profile){
   const path=profile.map(([radius,depth])=>new T.Vector2(radius,-depth));
   parts.push(new T.LatheGeometry(path,64).rotateX(sign*Math.PI/2).translate(0,0,face));
  }
  function ring(parts,radius,tube,depth){
   parts.push(new T.TorusGeometry(radius,tube,8,64).translate(0,0,face-sign*depth));
  }
  function cylinder(parts,radius,len,depth,n=48){
   parts.push(new T.CylinderGeometry(radius,radius,len,n).rotateX(Math.PI/2).translate(0,0,face-sign*depth));
  }
  // Square-cut sponge tyre with lightly trued shoulders and a recessed bead.
  lathe(rubber,[[bore,width],[r-.5,width],[r-.1,width-.17],[r,width-.57],
   [r,.74],[r-.09,.36],[r-.36,.09],[r-.78,0],[bore+.23,0],[bore,.24],[bore,width]]);
  ring(rubber,bore+.5,.09,0);
  ring(rubber,r-.99,.075,0);
  if(front){
   // Exposed Formula front wheel.
   lathe(alloy,[[bore+.04,2.1],[bore+.04,.29],[bore-.08,.12],[bore-.46,.14],
    [bore-.7,.45],[bore-.79,1.86]]);
   cylinder(dark,bore,.55,2.05);
   for(let j=0;j<7;j++){
    alloy.push(new T.BoxGeometry(bore*.69,.82,.59)
     .rotateY(.18*sign).translate(bore*.51,0,face-sign*1.17).rotateZ(j*tau/7));
   }
   cylinder(alloy,1.95,1.4,1.02);
   cylinder(dark,1.28,.6,.36,6);
   cylinder(alloy,.65,.31,.06);
  }else{
   // Open barrel and continuous conical web, viewed from the outside.
   // Terminate the axle bore inside the moving hub on the inboard side.
   const depth=width*.28,hub=1.98;
   lathe(dark,[[bore+.03,width],[bore+.03,.28],[bore-.06,.1],[bore-.28,.1],
    [bore-.42,.28],[bore-.5,1.5],[bore-.7,depth-.85],[bore-.79,depth-.57],
    [hub+.08,depth+.44],[hub,width-.27],[hub+.14,width-.08],[bore,width]]);
   lathe(alloy,[[bore-.67,depth-.81],[bore-.84,depth-.72],[hub+.22,depth+.18],
    [hub,depth+.12],[hub-.1,depth-.6],[hub-.28,depth-.68],[1.16,depth-.68],
    [1.04,depth-.5],[1.04,width-.05],[hub,width-.05]]);
   ring(alloy,bore-.29,.069,.17);
   ring(dark,1.36,.063,depth-.68);
   cylinder(dark,1.06,.21,depth-.15);
  }
  // A short paint witness mark makes rotation visible at inspection speed.
  marks.push(new T.TorusGeometry(r-1.6,.19,6,9,.29).translate(0,0,face));
 }
 function mesh(parts,options,name){
  const geometry=mergeGeometries(parts);
  const part=new T.Mesh(geometry,new T.MeshStandardMaterial(options));
  if(name==='tyres'||name==='rims')grainFinish(part.material,name==='tyres'?'foam':'rim',detailLevel,front?undefined:car.tyreUse);
  part.name=name;rotor.add(part);
 }
 mesh(rubber,{color:0x292a2d,roughness:.81},'tyres');
 mesh(alloy,{color:0xe2e4e6,metalness:.36,roughness:.27},'rims');
 mesh(dark,{color:0x13151b,roughness:.48},'hubs');
 mesh(marks,{color:0xf6c868,roughness:.72},'witness-marks');
 return rotor;
}

export function fitWheels(car,id,tyres){
 car.tyreUse={value:0};
 const wheels=id==='f132'?
  [axle(car,-44,rearRadius(id),15.8,33,false),axle(car,43,7.6,5.5,33,true)]:
  [axle(car,rearX,rearRadius(id),19.8,39.7,false)];
 if(id==='prod32'&&tyres==='colour')wheels[0].getObjectByName('tyres').material.color.setHex(0xe36936);
 car.setWheelTravel=(driven,rolling=driven)=>{
  for(const wheel of wheels){
   const distance=wheel===wheels[0]?driven:rolling;
   wheel.rotation.z=-(distance/wheel.userData.radius)%tau;
  }
 };
}

// Wear only the tread, keeping the bead seated on the unchanged metal rim.
// Cache fresh vertices so changing sets never compounds rounding or scaling.
export function fitWear(car){
 const rear=car.getObjectByName('rear-axle');
 const axle=rear.getObjectByName('rear-wheels');
 const radius=axle.userData.radius/car.scale.y;
 const parts=['tyres','witness-marks'].map(name=>{
  const pos=axle.getObjectByName(name).geometry.attributes.position;
  const fresh=pos.array.slice(),shrink=new Float32Array(pos.count);
  for(let i=0;i<pos.count;i++){
   const r=Math.hypot(pos.getX(i),pos.getY(i));
   shrink[i]=Math.max(0,(r-radius*.65)/(radius*.35))/r;
  }
  return {pos,fresh,shrink};
 });
 // Rotate the rigid drive and shell together around the front contact.
 // Keep the guide, F1 front wheels and floor shadows on the road.
 const pivot=new T.Group(),assembly=new T.Group();
 pivot.name='rear-ride-height';
 pivot.position.x=car.guide.position.x+5;
 assembly.position.x=-pivot.position.x;
 for(const part of [...car.children]){
  if(!['guide-pickup','front-axle','frame-contact','shadow'].includes(part.name))assembly.add(part);
 }
 pivot.add(assembly);car.add(pivot);
 const base=pivot.position.x-rear.position.x;
 car.userData.wear=0;
 car.setWear=loss=>{
  const mm=Math.round(loss*1000)/1000;
  if(car.userData.wear===mm)return;
  car.userData.wear=mm;
  const delta=mm/(1000*car.scale.y);
  pivot.rotation.z=Math.asin(delta/base);
  for(const {pos,fresh,shrink} of parts){
   for(let i=0;i<pos.count;i++){
    const scale=1-delta*shrink[i];
    pos.setXY(i,fresh[3*i]*scale,fresh[3*i+1]*scale);
   }
   pos.needsUpdate=true;
  }
 };
}
