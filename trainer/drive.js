import {wingPivot,wingLength,wingWidth,wingNose,lips} from './wing-spec.js';
// Nominal club setups, not measured gearing from a specific race.
// Radius is in millimetres before the model transform.
function setup(radius,scale,pinion,spur){
 const ratio=spur/pinion;
 return {radius,scale,pinion,spur,ratio,hzPerMetre:ratio/(2*Math.PI*radius*scale)};
}
// Production shares the same nominal 1:24 envelope. Rescale the body
// uniformly. Allow 8.6 mm from the crown of the 2.36 mm axle to
// the chassis floor plus 0.8 mm static clearance (§4.3.2).
export const production32Scale=24/32;
const prod32Unit=.001*production32Scale;
// Gear plane and D-can boss in chassis coordinates. Rim land is
// measured inward from the inboard edge of the wheel.
export const sideGear=Object.freeze({plane:17.95,offset:.37,width:2.96});
export const hubInset=.05;
export const drives={
 g7:setup(9.652,.001,8,35),es24:setup(8.65,.001,7,36),es32:setup(9.4,.00089,7,38),
 junior24:setup(8.65,.001,8,35),prod24:setup(8.65,.001,9,35),prod32:setup(.00825/prod32Unit,prod32Unit,8,32),
 junior32:setup(.00825/prod32Unit,prod32Unit,8,33),
 f132:setup(8.3,.001,6,27)
};
export const pivotMM=(id,frame)=>id==='g7'?wingPivot(frame):id==='f132'?51:64;
export const guideArm=(id,frame)=>pivotMM(id,frame)*(id==='es32'?.00081:drives[id].scale);

// Half length and half width in metres, rounded out to the shell/tyre envelope.
// F1 has open wheels and a narrower nose, so its box is an approximation.
// The transparent front lip extends further from the chassis origin
// than the rear brake. The third value offsets the box along the body.
const wingBoxes=new Map(lips.map(lip=>[lip,[
 wingLength(lip)/2000,wingWidth/2000,(wingNose+lip-wingLength(lip)/2)/1000
]]));
export const footprint={
 g7:wingBoxes.get(lips[0]),es24:[.0825,.0411],junior24:[.0825,.0411],prod24:[.0851,.0411],es32:[.069,.0317],
 junior32:[.0639,.0309],prod32:[.0639,.0309],f132:[.075,.0332]
};
export function bodyBox(car){
 return car.id==='g7'?wingBoxes.get(car.setup?.spoiler)??footprint.g7:footprint[car.id];
}
