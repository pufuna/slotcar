import {factoryRadius} from './wheel-kit.js';

// Club estimate, shared by the audible joint and the vertical shell
// response. Use the same road section across lanes and close the loop
// with an integer number of panels, including on reversed courses.
export function panelAt(car,distance){
 const u=car.track.roadUV(distance-car.wheelbase);
 const n=Math.max(1,Math.round(car.course.length/1.82));
 return n*((car.track.direction<0?1-u:u)%1);
}

// Small, visual movement within the body mounts in physical mm. All phase
// comes from the interpolated car, never wall time or the render counter.
// No camera, tyre, drivetrain, contact geometry or timing adjustments.
export function shellMotion(car,view,previewTravel){
 const preview=previewTravel!==undefined;
 const speed=preview?.12:view.v;
 if(!(speed>0)||!preview&&(view.loose||car.out||car.finish!=null||car.clock<car.pitTime))return 0;
 const {tyres,damage:d}=car;
 const mark=panelAt(car,preview?previewTravel:view.s);
 const progress=mark-Math.floor(mark);
 // A damped pulse at the rear axle. The window reaches zero at the next
 // panel, even at full speed. More pin play lets the shell move further.
 const time=progress*1.82/speed;
 const tap=time>.25?0:Math.sin(2*Math.PI*10*time)*Math.exp(-18*time)*(1-progress)**2;
 const play=Math.min(1,d.body+.5*((d.tearL??0)+(d.tearR??0)));
 const flutter=tap*(.10+.12*play)*Math.min(1,speed/4);
 // At inspection speed resolve the actual rear wheel witness mark. Above
 // 12 revolutions per second suppress runout instead of aliasing at 30 Hz.
 const travel=preview?previewTravel*tyres.ratio:view.driveTravel;
 const hz=1000*(preview?speed:car.wheelSpeed)/(Math.PI*tyres.diameter);
 const fade=Math.max(0,Math.min(1,(12-hz)/5));
 const wobble=fade?Math.sin(1000*travel/factoryRadius(car.car.id))*
  (.012+.083*d.axle)*Math.min(1,hz/2)*fade*fade*(3-2*fade):0;
 return Math.min(.16,Math.max(-Math.min(.11,tyres.clearance),flutter+wobble));
}
