import {Vector3} from 'three';

// One hand-driven motor revolution. Use the same effective diameter as
// the chassis setup page, including a cut or unevenly worn rear pair.
// Position and angles always come from the absolute slider value.
export function rollReading(profile,wear,degrees){
 const {pinion,spur}=profile.setup;
 const turn=Math.min(360,Math.max(0,degrees))/360;
 const diameter=wear.diameter;
 const travel=Math.PI*diameter*pinion/spur;
 return {diameter,travel,mm:turn*travel,axle:turn*2*Math.PI*pinion/spur};
}
export function placeRoll(model,reading){
 const rotor=model.getObjectByName('rear-wheels');
 if(reading.gauge){
  model.position.x=0;
  model.setMotorSeat(reading.gauge.seat);
  model.setWheelTravel(reading.gauge.axle*rotor.userData.radius,0,reading.gauge);
  return;
 }
 // Keep the flag in the slot even on the short Production-32. Wheel
 // travel uses the original rolling radius in metres. Only the free
 // front axle on Formula follows the real translation.
 model.position.x=reading.mm-Math.min(5,reading.travel/2);
 model.setWheelTravel(reading.axle*rotor.userData.radius,reading.mm*.001);
}

// In the pilot's frame the left rear is at negative Z. Read the
// remaining sponge, not the initial cut or the mean of both sides.
export function wheelReading(wear,side){
 const loss=side<0?wear.leftLoss:wear.rightLoss;
 const radius=wear.freshRadius-loss;
 return {diameter:2*radius,wall:radius-wear.wheels.rim.diameter/2,
  bed:side<0?wear.bedLeft:wear.bedRight};
}

// Step from the current crank angle by exactly one pitch, including
// the 7-tooth case where whole degrees accumulate a visible error.
export function toothStep(degrees,count,direction){
 const next=degrees+direction*360/count;
 return next<1e-8?0:next>360-1e-8?360:next;
}

// Keep the real drive transforms, eccentricity and wheel travel. Only
// mask the other branches during this draw, including the contact shadow.
export function withRunningPair(model,draw){
 const keep=new Set(),hidden=[];
 for(const name of ['driven-gear','drive-pinion']){
  for(let o=model.getObjectByName(name);o!==model;o=o.parent)keep.add(o);
 }
 function isolate(node){
  for(const child of node.children){
   if(!child.visible)continue;
   if(!keep.has(child)){
    child.visible=false;hidden.push(child);
   }else if(child.name!=='driven-gear'&&child.name!=='drive-pinion')isolate(child);
  }
 }
 try{isolate(model);return draw()}
 finally{for(const child of hidden)child.visible=true}
}

// Look into the toothed face of the inline crown from the motor side.
// On the chassis, sight down past the motor. Once isolated, orbit freely.
export function gearViewPose(id,isolated){
 if(isolated)return id==='f132'?{yaw:-2.13,angle:.39,zoom:.78}:{yaw:-1.32,angle:.39,zoom:1};
 return {yaw:id==='f132'?-1.26:1.26,angle:1.13,zoom:1};
}

// Find the fitted gear, including the reflected anglewinder and the
// inline crown, in the bench's millimetres. Follow the wear pivot too.
const centre=new Vector3(),pinion=new Vector3();
export function rollCamera(camera,model,row,zoom,yaw,pitch,mesh,side=0,pairOnly=false){
 const part=model.getObjectByName(mesh?'driven-gear':'rear-axle');
 part.getWorldPosition(centre);
 // Aim between the two axes so the tooth contact stays in view on zoom.
 if(mesh)centre.lerp(model.getObjectByName('drive-pinion').getWorldPosition(pinion),pairOnly?.23:.62);
 camera.fov=32;
 const wide=model.scale.z>.9&&!model.getObjectByName('front-axle');
 const span=mesh?.054:wide?.136:.111;
 const gap=mesh?.010:.036;
 let distance=gap+Math.max(span/camera.aspect,span*.48)*zoom/(2*Math.tan(Math.PI*camera.fov/360));
 if(pairOnly){
  distance=.006+Math.max(.038/camera.aspect,.023)*zoom/(2*Math.tan(Math.PI*camera.fov/360));
 }else if(side){
  // The carrier follows the car as it rolls and leans on unequal tyres.
  // Target a point inside the outer shoulder, independent of wheel spin.
  const {kit}=part.getObjectByName('rear-wheels').userData;
  centre.set(0,0,side*(kit.edge-.35*kit.rim.width)/model.scale.z).applyMatrix4(part.matrixWorld);
  distance=.013+Math.max(.052/camera.aspect,.038)*zoom/(2*Math.tan(Math.PI*camera.fov/360));
 }else if(!mesh)centre.y+=.003;
 camera.position.setFromSphericalCoords(distance,Math.PI/2-pitch,row.rotation.y-Math.PI/2+yaw).add(centre);
 camera.lookAt(centre);camera.near=.002;camera.clearViewOffset();
 camera.updateMatrixWorld();
 return distance;
}
