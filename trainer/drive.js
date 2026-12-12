// Nominal club setups, not measured gearing from a specific race.
// Radius is in millimetres before the model transform.
function setup(radius,scale,pinion,spur){
 const ratio=spur/pinion;
 return {radius,scale,pinion,spur,ratio,hzPerMetre:ratio/(2*Math.PI*radius*scale)};
}
export const drives={
 es24:setup(8.65,.001,7,36),es32:setup(9.4,.00089,7,38),
 prod24:setup(8.65,.001,9,35),prod32:setup(8.65,.00089,8,32),
 f132:setup(8.3,.001,6,27)
};
