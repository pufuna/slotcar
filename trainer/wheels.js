import {frontAxle,formulaRearX} from './formula-spec.js';
import {formulaFront} from './formula-front.js';
import {wheelKit, freshClearance} from './wheel-kit.js';
import {bedFraction,referenceSpeed} from './wear.js';
import {drives,hubInset} from './drive.js';
import {rimProfile} from './rim-profile.js';
import {outerShoulder,shoulderBand} from './tyre-section.js';
import {grainFinish,unwrapFoam} from './materials.js';
import {detailLevel} from './light.js';
import * as T from 'three';
import {registerTurns} from './shell-detail.js';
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
 const {b,w,tip,depth,hub,throat,boss}=rimProfile(kit);
 const back=w-hubInset,root=[b-.88,depth+.19];
 const band=shoulderBand(kit.wall,scale);
 for(const sign of [-1,1]){
  const face=edge*sign;
  // Turn a radial profile about the axle. Positive depth recedes into the rim.
  function lathe(parts,profile){
   const path=profile.map(([radius,depth])=>new T.Vector2(radius,-depth));
   const shell=new T.LatheGeometry(path,64);
   if(parts===rubber)unwrapFoam(shell,scale,car.scale.z*1000,sign);
   parts.push(shell.rotateX(sign*Math.PI/2).translate(0,0,face));
  }
  // A trued cylinder with a light break on the inside and a larger
  // rounded outer shoulder. Cut the edge into the sponge itself. Angles
  // are in real mm even where the shell stretches the axial dimension.
  const radial=band/scale,axial=band/(car.scale.z*1000);
  const inside=Array.from({length:6},(_,i)=>{
   const a=i*Math.PI/10;
   return [r-.55*(1-Math.sin(a))*radial,width-.55*(1-Math.cos(a))*axial];
  });
  const outside=outerShoulder.map(([d,h])=>[r-h*radial,d*axial]).reverse();
  lathe(rubber,[[bore,width],[bore+.18*radial,width],...inside,
   ...outside,[bore+.28*radial,0],[bore+.12*radial,.04*axial],
   [bore,.21*axial],[bore,width]]);
  // Turn both faces from a single closed section in physical mm. The
  // rim and barrel meet along two shared circles, without floating trim.
  // Keep the seat against the sponge and the inboard land at the washer.
  const turn=(parts,profile)=>lathe(parts,profile.map(([radius,d])=>[radius/scale,d/(car.scale.z*1000)]));
  // Rounded lip, straight barrel, then the back of the recessed web.
  turn(dark,[root,[b-.64,depth+.21],[b-.53,depth+.44],[b-.53,w-.39],
   [b-.47,w-.19],[b-.31,w-.09],[b-.1,w-.09],[b,w-.21],
   [b,.24],[b-.04,.15],[b-.13,.09],[b-.23,.08],[b-.32,.11],
   [b-.41,.19],[b-.47,.33],[b-.49,.54],[b-.49,depth-1.42],
   [b-.55,depth-1.22],[b-.66,depth-1.07],throat]);
  // One uninterrupted cone, a fillet at the boss and a shallow turned
  // groove on its end. The real shaft shows through the open bore.
  turn(alloy,[throat,boss,[hub+.22,depth+.37],
   [hub+.08,depth+.3],[hub,depth+.14],[hub,depth-.49],
   [hub-.04,depth-.62],[hub-.15,depth-.72],[hub-.3,depth-.75],
   [tip+.48,depth-.75],[tip+.43,depth-.69],[tip+.37,depth-.75],
   [tip+.18,depth-.75],[tip+.07,depth-.69],[tip+.01,depth-.57],
   [tip+.01,back-.11],[tip+.12,back],[hub-.14,back],
   [hub,back-.15],[hub,depth+1.93],[hub+.09,depth+1.66],
   [hub+.33,depth+1.49],root]);
  // A short paint witness mark makes rotation visible at inspection speed.
  marks.push(new T.TorusGeometry(r-1.6*band,.19*band,6,9,.29).scale(1,1,.085).translate(0,0,face-sign*.01*band));
 }
 function mesh(parts,options,name){
  const geometry=registerTurns(mergeGeometries(parts),parts);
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
  car.syncLeads?.();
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
