// node bot-grip-sweep.mjs > laps.csv
// Keep the cars separate, with random trigger mistakes disabled. The
// zero-clearance and damaged cases deliberately bypass automatic service.
import assert from 'node:assert/strict';
import {driver} from './racing.js';
import {Session} from './simulation.js';
import {classes} from './classes.js';
import {laneNumber,venues,circuit} from './track.js';
import {tunedProfile} from './setup.js';

const modes=['normal','sticky','dry','used','worn','thin','end','film','hot','bent','rub','pickup','contact','combined'];
const exposure={used:600,worn:2700,thin:3300,rub:3600,end:2750};
function run(mode,course,id,index){
 const treatment=['dry','sticky'].includes(mode)?mode:'normal';
 const car=tunedProfile(id,'black',{treatment});
 const s=new Session(index,car,course);
 if(mode==='bent'||mode==='end'){s.damage.axle=.33;s.damage.body=.25}
 if(mode==='hot'||mode==='end')s.motorTemp=86;
 if(mode==='pickup'||mode==='combined')s.damage.brush=.35;
 if(mode==='contact'||mode==='combined'){
  s.motorTemp=45;
  Object.assign(s.mechanics,{carbon:.74,collector:.67,gear:.7});
 }
 if(mode==='film'){
  s.contact.lane.film.fill(1);
  s.contact.lane.warmth.fill(.88);
 }
 s.tyres.advance(exposure[mode]??0);
 const {clearance,grip}=s.tyres;
 const control=driver(s,2,()=>.999);
 let peak=0,slide=0;
 for(let tick=0;tick<11000&&s.laps.length<2;tick++){
  const gas=control(tick);
  assert.ok(gas>=0&&gas<=1);
  s.tick(gas,.55);
  peak=Math.max(peak,s.v);
  slide=Math.max(slide,Math.abs(s.slide));
 }
 const lane=laneNumber(index,course);
 assert.equal(s.laps.length,2,[mode,course.id,id,lane].join(' '));
 const record=[clearance,grip,...s.laps.map(l=>l.time),peak,slide];
 assert.ok(record.every(Number.isFinite));
 console.log([mode,course.id,id,lane,s.offs,...record.map(v=>v.toFixed(6))].join(','));
}
console.log('condition,track,class,lane,offs,clearance_mm,tyre_grip,lap1_s,lap2_s,peak_mps,max_slide');
for(const mode of modes)for(const {id:track} of venues){
 const course=circuit(track);
 for(const {id} of classes)for(let i=0;i<course.lanes;i++)run(mode,course,id,i);
}
