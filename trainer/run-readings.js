import {serviceMs} from './pit-service.js';

// Measurements only. Never feed these rounded values back into the physics.
const milli=x=>Math.round(x*1000);
// A mixed-version stock room can have a default ambient value but no
// thermal simulation. Leave it unavailable in both the HUD and exports.
export const motorTenths=s=>s.car.kit||s.stockMotor?Math.round(s.motorTemp*10):null;
// µm for chassis / spur gaps and both diameters, tenths for °C and %.
export function measurements(s){
 const t=s.tyres,d=s.damage;
 return {clearance:milli(t.clearance),gear:t.gearGap==null?null:milli(t.gearGap),
  left:milli(2*(t.freshRadius-t.leftLoss)),right:milli(2*(t.freshRadius-t.rightLoss)),
  temp:motorTenths(s),brush:milli(d.brush),axle:milli(d.axle),body:milli(d.body)};
}

// Quick races and shared practice use one service clock per car, even
// across a manual lane change. A job isn't applied until its final tick.
// Derive the paid milliseconds from its unspent balance on every visit.
export function fieldService(s){
 const left=s.servicing?serviceMs(Math.max(0,s.pitTime-s.clock)):0;
 const total=(s.serviced??0)+(s.servicing?s.workSeconds:0);
 return {left,paid:serviceMs(total)-left};
}

export function startRun(s){
 s.runStart={values:measurements(s),paid:fieldService(s).paid,jobs:s.jobs?.length??0,
  continued:s.servicing||null,lap:s.laps.length};
}

export function runCondition(s){
 const before=s.runStart,{paid,left}=fieldService(s);
 const c={start:before.values,end:measurements(s),paid:paid-before.paid,
  jobs:s.jobs?.slice(before.jobs)??[],model:s.car.id};
 if(before.continued)c.continued=before.continued;
 if(left){c.left=left;c.pending=s.servicing}
 return c;
}

// A lane can be revisited. Keep ranges into its existing lap list instead
// of retaining retired Session instances or copying the telemetry.
export function visit(s){
 return {index:s.index,first:s.runStart.lap,last:s.laps.length,condition:runCondition(s)};
}
