// node torsion-sweep.mjs > torsion.csv
// All JK torsion options. The driver uses 55% brake and makes no random
// errors. Run on a fresh lane, recording the second lap after a standing start.
import assert from 'node:assert/strict';
import {barResponse,jSizes,jFrames,crossSizes} from './torsion.js';
import {Session} from './simulation.js';
import {tunedProfile} from './setup.js';
import {readCar,packCar} from './grid.js';
import {circuit,venues,laneNumber} from './track.js';
import {driver} from './racing.js';

const settings=jFrames.flatMap(frame=>jSizes.flatMap(frontBar=>jSizes.map(rearBar=>({frame,frontBar,rearBar}))));
settings.push(...crossSizes.map(torsion=>({frame:'c25',torsion})));
const opts={model:'prod24',format:'ru',limit:'any'};
const profiles=settings.map(s=>{
 const p=tunedProfile('prod24',null,s);
 const peer=readCar(opts,packCar(p,'mint')).profile;
 assert.deepEqual(p,peer);
 return p;
});
console.log('track,lane,frame,front_mm,rear_mm,cross_mm,mass_g,guide_pct,t90_ms,lap2_s,peak_mps,deslots');
for(const {id} of venues){
 const track=circuit(id);
 for(let i=0;i<track.lanes;i++)for(const p of profiles){
  const s=new Session(i,p,track),drive=driver(s,2,()=>.999);
  const {frame,frontBar,rearBar,torsion}=p.setup;
  let peak=0;
  for(let n=0;n<14400&&s.laps.length<2;n++){
   s.tick(drive(n),.55);
   peak=Math.max(peak,s.v);
  }
  assert.equal(s.laps.length,2);
  assert.ok(Number.isFinite(peak)&&peak>0);
  assert.ok(Number.isFinite(s.laps[1].time)&&s.laps[1].time>0);
  const t90=1000*Math.log(10)/(25*barResponse(p.kit,p.guideShare));
  const data=[id,laneNumber(i,id),frame,frontBar,rearBar,torsion,p.weight,p.guideShare*100,t90,s.laps[1].time,peak,s.offs];
  console.log(data.map(v=>typeof v==='number'?+v.toFixed(5):v).join(','));
 }
}
