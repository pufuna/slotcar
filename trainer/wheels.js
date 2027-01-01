import {frontAxle,formulaRearX} from './formula-spec.js';
import {formulaFront} from './formula-front.js';
import {wheelKit, freshClearance} from './wheel-kit.js';
import {bedFraction,referenceSpeed} from './wear.js';
import {drives,hubInset} from './drive.js';
import {grainFinish,unwrapFoam} from './materials.js';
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
function rearWheels(car,x,stock,width,edge,kit){
 const scale=car.scale.y*1000,r=kit.radius/scale;
 const carrier=new T.Group(),rotor=new T.Group();
 carrier.name='rear-axle';
 carrier.position.set(x,stock,0);
 // The ES-32 shell has different longitudinal and vertical scale factors.
 // Cancel that stretch before rotating the wheel, keeping its section round.
 carrier.scale.x=car.scale.y/car.scale.x;
 rotor.name='rear-wheels';
 rotor.userData.radius=r*car.scale.y;
 carrier.add(rotor);car.add(carrier);
 const rubber=[],alloy=[],dark=[],marks=[];
 const bore=kit.rim.diameter/(2*scale);
 const metallic=['magnesium','dural'].includes(kit.rim.material);
 const shaft=kit.axle/(2*scale);
 const band=Math.min(1,(r-bore)/2.4);
 for(const sign of [-1,1]){
  const face=edge*sign;
  // Turn a radial profile about the axle. Positive depth recedes into the rim.
  function lathe(parts,profile){
   const path=profile.map(([radius,depth])=>new T.Vector2(radius,-depth));
   const shell=new T.LatheGeometry(path,64);
   if(parts===rubber)unwrapFoam(shell,scale,car.scale.z*1000,sign);
   parts.push(shell.rotateX(sign*Math.PI/2).translate(0,0,face));
  }
  function ring(parts,radius,tube,depth){
   parts.push(new T.TorusGeometry(radius,tube,8,64).translate(0,0,face-sign*depth));
  }
  function cylinder(parts,radius,len,depth,n=48){
   parts.push(new T.CylinderGeometry(radius,radius,len,n).rotateX(Math.PI/2).translate(0,0,face-sign*depth));
  }
  // A trued cylinder with a light break on the inside and a larger
  // rounded outer shoulder. Cut the edge into the sponge itself. Angles
  // are in real mm even where the shell stretches the axial dimension.
  const radial=band/scale,axial=band/(car.scale.z*1000);
  const arc=(radius,inside)=>Array.from({length:6},(_,i)=>{
   const a=(inside?i:5-i)*Math.PI/10;
   const d=radius*(1-Math.cos(a))*axial;
   return [r-radius*(1-Math.sin(a))*radial,inside?width-d:d];
  });
  lathe(rubber,[[bore,width],[bore+.18*radial,width],...arc(.55,true),
   ...arc(.94,false),[bore+.28*radial,0],[bore+.12*radial,.04*axial],
   [bore,.21*axial],[bore,width]]);
  // Open barrel and continuous conical web, viewed from the outside.
  // Leave the bore open to the steel spindle on equipped cars.
  const depth=width*(kit.rim.offset?.48:.28),hub=shaft+.98/scale;
  lathe(dark,[[bore+.03,width],[bore+.03,.28],[bore-.06,.1],[bore-.28,.1],
   [bore-.42,.28],[bore-.5,1.5],[bore-.7,depth-.85],[bore-.79,depth-.57],
   [hub+.08,depth+.44],[hub,width-.27],[hub+.14,width-.08],[bore,width]]);
  lathe(alloy,[[bore-.67,depth-.81],[bore-.84,depth-.72],[hub+.22,depth+.18],
   [hub,depth+.12],[hub-.1,depth-.6],[hub-.28,depth-.68],[shaft+.13,depth-.68],
   [shaft+.01,depth-.5],[shaft+.01,width-hubInset],[hub,width-hubInset]]);
  // A plastic barrel has a dark moulded lip around its metal insert.
  const lip=metallic?alloy:dark;
  ring(lip,bore-.29,.069,.17);
  ring(dark,shaft+.32,.063,depth-.68);
  if(!kit.spindle)cylinder(dark,shaft,.21,depth-.15);
  // Turned lip. A recessed screw and socket mark the clamping hub.
  ring(lip,bore-.38,.044,.16);
  if(!kit.spindle){
   cylinder(alloy,shaft*.94,.25,depth-.29);
   const recess=sign*(edge-depth+.46);
   dark.push(new T.CylinderGeometry(.28,.28,.13,6).rotateX(Math.PI/2).translate(0,0,recess));
  }
  // A short paint witness mark makes rotation visible at inspection speed.
  marks.push(new T.TorusGeometry(r-1.6*band,.19*band,6,9,.29).scale(1,1,.085).translate(0,0,face-sign*.01*band));
 }
 function mesh(parts,options,name){
  const geometry=mergeGeometries(parts);
  const part=new T.Mesh(geometry,new T.MeshStandardMaterial(options));
  if(name!=='witness-marks'){
   const material=kit.rim.material;
   // Local lathe coordinates before the carrier cancels shell stretch.
   const polish=metallic?1:material==='carbon'?.42:name==='rims'?.64:0;
   const section=new T.Vector4(edge,width,bore,polish);
   grainFinish(part.material,name==='tyres'?'foam':'rim',detailLevel,car.tyreUse,car.tyreBed,section);
  }
  part.name=name;rotor.add(part);
 }
 mesh(rubber,{color:0x292a2d,roughness:.81},'tyres');
 const finish=kit?.rim.material;
 mesh(alloy,{color:finish==='carbon'?0x58616b:finish==='magnesium'?0xa0a6a6:0xe2e4e6,metalness:metallic?.69:.36,roughness:metallic?.23:.3},'rims');
 mesh(dark,{color:metallic?0x848786:0x13151b,metalness:metallic?.65:.12,roughness:metallic?.3:.48},'hubs');
 mesh(marks,{color:0xf6c868,roughness:.72},'witness-marks');
 return rotor;
}

export function fitWheels(car,id,tyres,setup){
 car.tyreUse={value:0};
 car.tyreBed={value:new T.Vector2()};
 const kit=wheelKit(id,setup),width=kit.rim.width/(1000*car.scale.z),edge=kit.edge/(1000*car.scale.z);
 const wheels=[rearWheels(car,id==='f132'?formulaRearX:rearX,rearRadius(id),width,edge,kit)];
 wheels[0].userData.kit=kit;
 if(id==='f132')wheels.push(formulaFront(car,setup?.frame));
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
 const bead=axle.userData.kit.rim.diameter/(2000*car.scale.y);
 const cut=(rear.position.y-radius)*car.scale.y*1000;
 const unit=1000*car.scale.y;
 const parts=['tyres','witness-marks'].map(name=>{
  const pos=axle.getObjectByName(name).geometry.attributes.position;
  const fresh=pos.array.slice(),shrink=new Float32Array(pos.count);
  for(let i=0;i<pos.count;i++){
   const r=Math.hypot(pos.getX(i),pos.getY(i));
   shrink[i]=Math.min(1,Math.max(0,(r-bead)/(radius-bead)))/r;
  }
  return {pos,fresh,shrink};
 });
 // Tip the complete Formula assembly at the front contact so the two
 // fixed shafts, uprights and wheel bores remain coaxial as tyres wear.
 const pivot=new T.Group(),assembly=new T.Group();
 pivot.name='rear-ride-height';
 const front=car.getObjectByName('front-axle');
 const origin=front?.position.x??car.guide.position.x+5;
 // Establish a uniform space at the front support. Otherwise a tilt
 // inside the stretched ES-32 shell shears the shaft and bearings even
 // when the rolling elements themselves rotate in millimetres.
 assembly.scale.set(car.scale.x/car.scale.y,1,car.scale.z/car.scale.y);
 pivot.position.x=origin*assembly.scale.x;
 assembly.position.x=-pivot.position.x;
 for(const part of [...car.children]){
  if(!['guide-pickup','frame-contact','shadow'].includes(part.name))assembly.add(part);
 }
 pivot.add(assembly);
 if(assembly.scale.x!==1||assembly.scale.z!==1){
  const level=new T.Group();
  level.scale.divide(assembly.scale);
  level.add(pivot);car.add(level);
 }else car.add(pivot);
 const base=(origin-rear.position.x)*assembly.scale.x;
 car.userData.wear=null;
 const gauge=2*axle.userData.kit.offset;
 car.setWear=wear=>{
  // Match the finish to the mounted sponge in the race, after lane
  // changes, at the workbench and in a reversible forecast. A cut
  // exposes a fresh surface even if the pair retains its mileage.
  car.tyreUse.value=tyreUse((wear.exposure??0)*referenceSpeed);
  car.tyreBed.value.set(bedFraction(wear.leftLoss??wear),bedFraction(wear.rightLoss??wear));
  // A scalar is still useful for a lathe preview with two identical cuts.
  const left=Math.round((wear.leftLoss??wear)*1000),right=Math.round((wear.rightLoss??wear)*1000);
  const key=left*10000+right;
  if(car.userData.wear===key)return;
  car.userData.wear=key;
  car.userData.leftLoss=left/1000;car.userData.rightLoss=right/1000;
  const roll=Math.asin((right-left)/(1000*gauge));
  // With unequal rear tyres and a rigid front crossmember the car can
  // rest on only three wheels. Raise the low shoulder to road level and
  // compensate the rake so the rear axle retains its measured height.
  if(front)pivot.position.y=(frontAxle.edge-.32)*Math.abs(Math.sin(roll));
  const pitch=Math.asin(((cut+(left+right)/2000)/unit+pivot.position.y)/base);
  pivot.rotation.set(roll,0,pitch,'ZXY');
  const dl=left/(1000*unit),dr=right/(1000*unit);
  for(const {pos,fresh,shrink} of parts){
   for(let i=0;i<pos.count;i++){
    const scale=1-(fresh[3*i+2]<0?dl:dr)*shrink[i];
    pos.setXY(i,fresh[3*i]*scale,fresh[3*i+1]*scale);
   }
   pos.needsUpdate=true;
  }
 };
 car.setWear(0);
}
