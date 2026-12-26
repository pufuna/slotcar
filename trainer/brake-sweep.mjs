// node brake-sweep.mjs [--release] > report.csv
import assert from 'node:assert/strict';
import {stopBench} from './bench.js';
import {Session,dt} from './simulation.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {circuit,venues,laneNumber} from './track.js';
import {guided} from './motion.js';

const releases=process.argv.includes('--release');
const row=(...values)=>console.log(values.map(x=>typeof x==='number'?+x.toFixed(7):x).join(','));
console.log('model,frame,drive,board,auto_brake,'+(releases?
 'track,lane,trials,rail_contacts,mean_path_m,max_path_m,mean_time_s,max_return_step_m':
 'entry_mps,brake_pct,free_m,brake_m,brake_s,release_m,release_s'));

function slide(p,c,i){
 const s=new Session(i,p,c);
 let impacts=0,travel=0,peak=0,time=0,returnStep=0;
 const n=20;
 for(let j=0;j<n;j++){
  const start=s.s=s.track.length*j/n;
  const pose=s.track.pose(start);
  s.slide=(Math.sign(pose.k)||1)*(j%2?1:-1);
  s.drift=.2*s.slide;s.v=s.wheelSpeed=[2,6,10,14,18][(j+i)%5];
  s.deslot(pose);
  const b=s.loose;
  let rest=false,dist=0;
  while(s.out){
   const {x,y,z,yaw,roll,pitch,vx,vz}=b;
   const v=Math.hypot(vx,vz);
   s.tick(j%2,(j+i)%2);
   const shift=Math.hypot(x-b.x,z-b.z,y-b.y);
   assert.ok(Number.isFinite(shift)&&Number.isFinite(s.motorTemp));
   assert.ok(Math.abs(yaw-b.yaw)<.08&&Math.abs(roll-b.roll)<.05&&Math.abs(pitch-b.pitch)<.05);
   if(!b.rest||s.out>=b.rest.duration){
    assert.ok(shift<=v*dt+.002);
    if(v){dist+=Math.hypot(x-b.x,z-b.z);time+=dt}
    else{
     assert.ok(!shift&&roll===b.roll&&pitch===b.pitch&&yaw===b.yaw);
     rest=true;
    }
   }else{
    returnStep=Math.max(returnStep,shift);
    assert.ok(shift<.035);
   }
  }
  const end=guided(pose,0,p,0,s.track,start);
  assert.ok(rest&&!s.loose&&s.s===start&&s.wheelSpeed===0);
  assert.ok(Math.hypot(end.x-b.x,end.y-b.y,end.z-b.z)<.001);
  travel+=dist;peak=Math.max(peak,dist);impacts+=Number(b.hits>0);
 }
 return [c.id,laneNumber(i,c.id),n,impacts,travel/n,peak,time/n,returnStep];
}
for(const {id} of classes){
 for(const [drive,board,escAuto] of [['dc'],['bldc','ec15'],['bldc','plus','off'],['bldc','plus','on']]){
  const p=tunedProfile(id,null,{drive,board,escAuto});
  assert.equal(p.setup.drive,drive);
  assert.equal(p.setup.board,board);
  assert.equal(!!p.kit.board?.autoBrake,escAuto==='on');
  const label=[id,p.setup.frame,drive,board??'none',Number(!!p.kit.board?.autoBrake)];
  if(releases){
   for(const v of venues){
    const c=circuit(v.id);
    for(let i=0;i<c.lanes;i++)row(...label,...slide(p,c,i));
   }
  }else for(const speed of [4,6,8,10,12,16]){
   let previous=Infinity,release;
   for(const brake of [0,.25,.5,.75,1]){
    const b=stopBench(p,circuit(),false,speed,brake);
    assert.ok(b.braking<previous&&b.braking>0&&b.detached>0);
    if(release!==undefined)assert.equal(release,b.detached);
    previous=b.braking;release=b.detached;
    row(...label,speed,brake*100,b.coasting,b.braking,b.brakeTime,b.detached,b.looseTime);
   }
  }
 }
}
