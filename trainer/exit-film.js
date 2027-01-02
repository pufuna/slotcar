import {dt} from './simulation.js';
import {guided,unseated} from './motion.js';

// No pose data on the car, the time sheet or the wire. The weak key is
// the same report that owns the graph, even across a lane or car change.
const films=new WeakMap(),sliding=new WeakMap();
export const filmFor=report=>films.get(report);
export const releaseFrame=report=>report.speed.length-1;
export const endFrame=report=>releaseFrame(report)+Math.max(0,filmFor(report).tail.length-1);

export function startFilm(s,report){
 const film={index:s.index,car:s.car,wheelbase:s.wheelbase,damage:{...s.damage},mechanics:{...s.mechanics},
  wear:{leftLoss:s.tyres.leftLoss,rightLoss:s.tyres.rightLoss,exposure:s.tyres.exposure},tail:[]};
 films.set(report,film);
 sliding.set(s,{film,at:s.clock});
}

// The observer in Session.tick sees the forces immediately before release.
// Take the body pose just after that same tick, then follow the actual skid.
// Never simulate the future to fill a recording opened while it is in flight.
export function slideFrame(s,paint){
 const active=sliding.get(s),b=s.loose;
 if(!active)return;
 if(!b||b.rest||Math.abs(s.clock-active.at)>dt*.25){
  sliding.delete(s);return;
 }
 const {film}=active;
 if(!film.tail.length)film.paint=paint;
 const {x,y,z,roll,pitch,yaw,lift,vx,vz,hits}=b;
 film.tail.push({x,y,z,roll,pitch,yaw,lift,vx,vz,hits,wheel:s.wheelSpeed,speed:Math.hypot(vx,vz)*3.6,
  drive:s.driveTravel,rollTravel:s.rollTravel,damage:{...s.damage}});
 active.at=s.clock+dt;
 if(!vx&&!vz||film.tail.length>=1.5/dt)sliding.delete(s);
}

export function filmPose(report,track,frame){
 const {car,tail,damage}=filmFor(report),exit=releaseFrame(report);
 const cursor=Math.max(0,Math.min(frame,endFrame(report)));
 const i=Math.floor(cursor),t=cursor-i;
 const at=(a,b)=>a+(b-a)*t;
 if(i>=exit&&tail.length){
  const k=i-exit,a=tail[k],b=tail[k+1]??a;
  const loose={};
  for(const key of ['x','y','z','yaw','pitch','roll','lift'])loose[key]=at(a[key],b[key]);
  return {body:unseated(loose,car),distance:report.distance[exit],loose:true,
   drive:at(a.drive,b.drive),roll:at(a.rollTravel,b.rollTravel),damage:a.damage,
   speed:at(a.speed,b.speed),wheel:at(a.wheel,b.wheel),gas:k===0&&t===0?report.gas[exit]:null};
 }
 return guidedFrame(report,track,car,damage,i,t,exit);
}

function guidedFrame(report,track,car,damage,i,t,exit){
 const at=(a,b)=>a+(b-a)*t;
 const j=Math.min(i+1,exit),a=report.distance[i],b=report.distance[j];
 // Interpolate on the groove. A chord between Cartesian points could cut
 // across an inner rail, and the lap clock can reset anywhere in the clip.
 const s=at(a>b?a-track.length:a,b);
 const value=field=>at(report[field][i],report[field][j]);
 const body=guided(track.pose(s),value('slide'),car,value('drift'),track,s,
  value('load')*(car.releaseLimit??.006)/100,value('lift')/1000);
 return {body,distance:s,loose:false,damage,drive:value('drive'),roll:value('rolling'),
  speed:value('speed'),wheel:value('wheel'),gas:report.gas[i]};
}

// The two drives share a clock only from the press up to the first
// release. Outside this interval don't extrapolate or park a second car.
export function trialPose(report,trial,track,frame){
 const last=trial.off??releaseFrame(report);
 if(frame<trial.press||frame>last)return null;
 const {car,damage}=filmFor(report),i=Math.floor(frame),t=frame-i;
 const v=guidedFrame(trial,track,car,damage,i,t,last);
 if(trial.wear)v.wear=trial.wear[i];
 if(frame===trial.off){v.body=trial.releasedBody;v.loose=true}
 const a=trial.gap[i],b=trial.gap[Math.min(i+1,last)];
 v.gap=a+(b-a)*t;
 return v;
}

// The exit sample still contains the last forces on the blade. Once
// airborne the simulation tracks the chassis, not an angle in the slot.
// Ease the unrestrained flag back to centre for display only.
export function filmPickup(report,track,frame,view){
 const exit=releaseFrame(report);
 const cursor=Math.min(Math.max(0,frame),exit),i=Math.floor(cursor),j=Math.min(i+1,exit);
 const sample=a=>a[i]+(a[j]-a[i])*(cursor-i);
 const {car,damage}=filmFor(report);
 const b=view.loose?guidedFrame(report,track,car,damage,exit,0,exit).body:view.body;
 const yaw=b.heading-b.yaw;
 const angle=Math.atan2(Math.sin(yaw),Math.cos(yaw));
 const t=Math.max(0,Math.min(1,(frame-exit)*dt/.08));
 return {turn:angle*(1-t)*(1-t)*(1+2*t),reading:frame>exit?null:{
  degrees:angle*180/Math.PI,lift:sample(report.lift),load:sample(report.load)
 }};
}
