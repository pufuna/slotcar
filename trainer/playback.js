// Display the interval ending at the latest completed physics tick. Interpolate
// distance along the slot, never a chord across a bend or between bridge decks.
export function remember(car){
 const p=car.previous;
 p.guideRise=car.guideRise;p.overload=car.overload;p.s=car.s;p.v=car.v;p.slide=car.slide;p.drift=car.drift;
 p.driveTravel=car.driveTravel;p.rollTravel=car.rollTravel;
 if(car.loose){
  const b=car.loose,a=p.loose??={};
  a.lift=b.lift;a.x=b.x;a.y=b.y;a.z=b.z;
  a.yaw=b.yaw;a.pitch=b.pitch;a.roll=b.roll;
 }else p.loose=null;
}

export function playback(car,fraction){
 const p=car.previous;
 if(p.s===undefined||car.finish!=null||!!car.loose!==!!p.loose)return car;
 const t=Math.max(0,Math.min(1,fraction));
 const mix=(a,b)=>a+(b-a)*t;
 // Distance resets to zero at the timing gate. The track accepts negative
 // offsets, so the few centimetres before the gate still sample the same slot.
 const start=p.s>car.s?p.s-car.track.length:p.s;
 const view={
  guideRise:mix(p.guideRise,car.guideRise),
  overload:mix(p.overload,car.overload),s:mix(start,car.s),v:mix(p.v,car.v),
  slide:mix(p.slide,car.slide),drift:mix(p.drift,car.drift),
  driveTravel:mix(p.driveTravel,car.driveTravel),rollTravel:mix(p.rollTravel,car.rollTravel),
  loose:null
 };
 if(car.loose){
  const a=p.loose,b=car.loose;
  view.loose={lift:mix(a.lift,b.lift),x:mix(a.x,b.x),y:mix(a.y,b.y),z:mix(a.z,b.z),
   yaw:mix(a.yaw,b.yaw),pitch:mix(a.pitch,b.pitch),roll:mix(a.roll,b.roll)};
 }
 return view;
}
