// node reaction-sweep.mjs [--laps | --deslots] > run.csv
import assert from 'node:assert/strict';
import {drives} from './drive.js';
import {frameList,frameDrive} from './equipment.js';
import {tunedProfile} from './setup.js';
import {packCar,readCar} from './grid.js';
import {Session,dt} from './simulation.js';
import {driver} from './racing.js';
import {loadBench} from './bench.js';
import {driveMoments} from './reaction.js';
import {circuit,venues,laneNumber} from './track.js';

const laps=process.argv.includes('--laps'),crash=process.argv.includes('--deslots');
const line=fields=>console.log(fields.map(n=>typeof n==='number'?+n.toFixed(7):n).join(','));
console.log('model,frame,drive,rake_deg,rotor_gmm2,'+(crash?
 'track,lane,time_s,displacement_m,rail_contacts,recovery_s,roll_gf_at_rest,guide_delta_gf_at_rest':laps?
 'track,lane,lap2_s,peak_mps,deslots,min_left_gf,min_right_gf,min_guide_gf':
 'time_ms,kmh,guide_gf,left_gf,right_gf,rotating_guide_gf,rotating_L_minus_R_gf'));
for(const id in drives)for(const [frame] of frameList(id)){
 const fixed=frameDrive(id,frame);
 for(const drive of fixed?[fixed]:['dc','bldc']){
  const p=tunedProfile(id,null,{frame,drive});
  assert.equal(p.setup.frame,frame);
  assert.equal(p.setup.drive,drive);
  assert.deepEqual(readCar({model:id,format:'club',limit:'any'},packCar(p,'mint')).profile,p);
  const {rake,rotor}=driveMoments(p);
  const row=[id,frame,drive,rake*180/Math.PI,rotor];
  if(!laps&&!crash){
   const {points,pulse}=loadBench(p,circuit());
   for(const i of [0,6,pulse,pulse+3,2*pulse]){
    const {guide,left,right,speed,pitch,roll}=points[i];
    line([...row,300*i/pulse,speed,guide,left,right,pitch,roll]);
   }
   continue;
  }
  for(const venue of venues){
   const c=circuit(venue.id);
   for(let i=0;i<c.lanes;i++){
    const s=new Session(i,p,c),go=driver(s,2,()=>.999);
    if(crash){
     for(let j=0;j<10/dt&&!s.out;j++)s.tick(1);
     assert.ok(s.loose,[...row,c.id,i].join(','));
     const {x,z}=s.loose,at=s.clock,drop=s.loose;
     let steps=0,settled=0;
     while(s.out&&steps++<2/dt){
      s.tick(0,1);
      assert.ok(s.pitchDelta===0&&s.rollDelta===0);
      assert.ok(Math.abs(s.leftLoad*p.weight-p.balance.left)<1e-8);
      assert.ok(Math.abs(s.rightLoad*p.weight-p.balance.right)<1e-8);
      assert.ok(Number.isFinite(drop.x+drop.z+drop.vx+drop.vz));
      if(drop.rest&&s.out>=drop.rest.duration){
       settled++;
       for(const key of ['x','y','z','yaw','roll','pitch'])assert.equal(drop[key],drop.rest[key]);
      }
     }
     assert.ok(!s.out&&!s.loose&&s.wheelSpeed===0&&s.v===0&&settled>0);
     line([...row,c.id,laneNumber(i,c.id),at,Math.hypot(drop.rest.x-x,drop.rest.z-z),drop.hits,steps*dt,s.rollDelta*p.weight,s.pitchDelta*p.weight]);
     s.tick(1);
     assert.ok(s.v>0&&s.rollDelta<0);
     continue;
    }
    let peak=0,l=1,r=1,g=1;
    for(let j=0;j<14400&&s.laps.length<2;j++){
     s.tick(go(j),.55);
     assert.ok(Math.abs(s.leftLoad+s.rightLoad+s.guideLoad-1)<1e-10);
     assert.ok(Math.min(s.leftLoad,s.rightLoad,s.guideLoad)>=0);
     peak=Math.max(peak,s.v);
     l=Math.min(l,s.leftLoad);r=Math.min(r,s.rightLoad);g=Math.min(g,s.guideLoad);
    }
    assert.equal(s.laps.length,2,[...row,c.id,i].join(','));
    assert.ok(peak>0&&Number.isFinite(peak));
    line([...row,c.id,laneNumber(i,c.id),s.laps[1].time,peak,s.offs,l*p.weight,r*p.weight,g*p.weight]);
   }
  }
 }
}
