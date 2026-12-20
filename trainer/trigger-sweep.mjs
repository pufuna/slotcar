// node trigger-sweep.mjs > trigger.csv
// Controlled partial start, not a fastest-lap test. Repeat the same
// calibrated squeeze for every compatible frame and drive on all slots.
import assert from 'node:assert/strict';
import {drives} from './drive.js';
import {frameList,frameDrive} from './equipment.js';
import {tunedProfile} from './setup.js';
import {Session,dt} from './simulation.js';
import {circuit,venues,laneNumber} from './track.js';
import {triggerGas} from './trigger.js';

const points=[12,37,81],dial=.5,brake=.55;
const modes=['square','custom','linear','root'];
const ramp=Math.round(.125/dt),snapshot=Math.round(.325/dt),end=Math.round(1.5/dt);
console.log('model,frame,drive,course,lane,curve,release_ms,command_half,rail_V_at_release,speed_mps_at_release,speed_mps_325ms,offs,off_ms,off_s');
for(const model of Object.keys(drives))for(const [frame] of frameList(model)){
 const type=frameDrive(model,frame);
 for(const drive of type?[type]:['dc','bldc']){
  const car=tunedProfile(model,null,{frame,drive});
  assert.equal(car.setup.frame,frame);
  assert.equal(car.setup.drive,drive);
  for(const v of venues.filter(v=>!v.plan)){
   const course=circuit(v.id);
   for(let i=0;i<course.lanes;i++)for(const mode of modes)for(const release of [225,200]){
    const s=new Session(i,car,course);
    const input=x=>triggerGas(x,mode,dial,points);
    const cut=Math.round(release/1000/dt);
    for(let j=1;j<=cut;j++){
     s.tick(input(.5*Math.min(j/ramp,1)),brake,0);
     assert.equal(s.offs,0);
    }
    const {v:speed,volts}=s;
    assert.equal(volts,12*input(.5));
    let loss,final;
    for(let j=cut;j<end;j++){
     s.tick(input(0),brake,0);
     if(s.out&&!loss)loss=[s.clock*1000,s.s];
     if(j+1===snapshot)final=s.out?Math.hypot(s.loose.vx,s.loose.vz):s.v;
     // A shorter pulse could simply postpone the same deslot.
     if(j+1>=snapshot&&(s.out||s.v===0))break;
    }
    assert.equal(s.volts,0);
    assert.equal(s.throttle,0);
    assert.ok(Number.isFinite(speed+final));
    console.log([model,frame,drive,course.id,laneNumber(i,course),mode,release,
     ...[input(.5),volts,speed,final,s.offs,...(loss??[null,null])].map(x=>x===null?'':+x.toFixed(6))].join(','));
   }
  }
 }
}
