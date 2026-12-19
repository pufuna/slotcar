// node wing-sweep.mjs > laps.csv. Compare G-7 trim on fresh tyres, no traffic.
import assert from 'node:assert/strict';
import {Session} from './simulation.js';
import {driver} from './racing.js';
import {frameList} from './equipment.js';
import {tunedProfile} from './setup.js';
import {packCar,readCar} from './grid.js';
import {circuit,venues,laneNumber} from './track.js';

const tracks=venues.map(v=>circuit(v.id));
const parts=[{segments:20},{segments:24,rotor:'g330',timing:40},{drive:'bldc',unit:'d6h'},{drive:'bldc',unit:'d12'}];
const opts={model:'g7',format:'ru',limit:'any'};
console.log('frame,drive,segments,rotor,timing,unit,wing,lip_mm,track,lane,lap2_s,peak_mps,deslots');
for(const [frame] of frameList('g7'))for(const motor of parts){
 for(const [wing,spoiler] of [['normal',10],['low',8],['high',12.7]]){
  const p=tunedProfile('g7',null,{frame,...motor,wing,spoiler});
  assert.deepEqual(p.kit.issues,[]);
  const {profile}=readCar(opts,packCar(p,'sky'));
  assert.deepEqual(profile,p);
  for(const course of tracks)for(let i=0;i<course.lanes;i++){
   const s=new Session(i,profile,course),go=driver(s,2,()=>.999);
   let peak=0;
   for(let t=0;t<14400&&s.laps.length<2;t++){
    s.tick(go(t),.55);
    peak=Math.max(peak,s.v);
    assert.ok(s.leftLoad>=0&&s.rightLoad>=0&&s.guideLoad>=0);
   }
   assert.equal(s.laps.length,2);
   const lap=s.laps[1].time;
   assert.ok(lap>0&&Number.isFinite(peak)&&peak>0);
   const {drive,segments,rotor,timing,unit}=profile.setup;
   console.log([frame,drive,segments,rotor,timing,unit,wing,spoiler,course.id,laneNumber(i,course.id),lap.toFixed(5),peak.toFixed(4),s.offs].join(','));
  }
 }
}
