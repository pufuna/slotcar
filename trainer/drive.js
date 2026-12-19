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
export const drives={
 es24:setup(8.65,.001,7,36),es32:setup(9.4,.00089,7,38),
 prod24:setup(8.65,.001,9,35),prod32:setup(.00825/prod32Unit,prod32Unit,8,32),
 f132:setup(8.3,.001,6,27)
};
export const pivotMM=id=>id==='f132'?51:64;
export const guideArm=id=>pivotMM(id)*(id==='es32'?.00081:drives[id].scale);

// Half length and half width in metres, rounded out to the shell/tyre envelope.
// F1 has open wheels and a narrower nose, so its box is an approximation.
export const footprint={
 es24:[.0825,.0411],prod24:[.0851,.0411],es32:[.069,.0317],
 prod32:[.0639,.0309],f132:[.075,.0332]
};

// §4.3.9 uses the nominal 0.4 mm module for Production 1/32.
// Pitch radius excludes the tip of the tooth.
export const prod32Module=.4;
export const spurRadiusMM=teeth=>prod32Module*teeth/2;
