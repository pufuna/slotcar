// node junior-sweep.mjs > laps.csv
// ES-32U by default. Pass junior24 for ES-24U. Rebuild every entry from a network packet. Use identical input
// logic, a clear slot and fresh tyres. The driver has no random mistakes.
import assert from 'node:assert/strict';
import {tunedProfile} from './setup.js';
import {frameList} from './equipment.js';
import {packCar,readCar} from './grid.js';
import {Session} from './simulation.js';
import {driver} from './racing.js';
import {circuit,venues,laneNumber} from './track.js';

const model=process.argv[2]??'junior32';
assert.ok(['junior32','junior24'].includes(model));
const small=model==='junior32';
const motors=small?[['m3','m3e'],['ps','m3e'],['ps','ps4011'],['hk','m3e'],['hk','ps4011']]:[['ps16','stock'],['d16','stock']];
const gears=small?[[.3,0,8,43],[.35,0,7,37],[.35,16,10,41],[.4,0,8,33],[.4,16,8,32]]:
 [[.3,0,8,43],[.35,0,7,37],[.35,16,10,41],[.4,0,8,35],[.4,16,9,36]];
const opts={model,format:'ru',limit:'dc'};
const tracks=venues.map(v=>circuit(v.id));
console.log('frame,rotor,endbell,module,cut,pinion,spur,track,lane,lap2_s,peak_mps,deslots');
for(const [frame] of frameList(model)){
 for(const [arm,endbell] of motors){
  for(const [module,cut,pinion,spur] of gears){
   const parts={frame,...(small?{arm,endbell}:{can:arm}),module,cut,pinion,spur};
   const p=tunedProfile(model,null,parts);
   assert.deepEqual(p.kit.issues,[]);
   for(const [k,v] of Object.entries(parts))assert.equal(p.setup[k]??0,v,k);
   const {profile}=readCar(opts,packCar(p,small?'lime':'violet'));
   assert.deepEqual(profile.setup,p.setup);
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
    console.log([frame,arm,endbell,module,cut,pinion,spur,course.id,laneNumber(i,course.id),lap.toFixed(5),peak.toFixed(4),s.offs].join(','));
   }
  }
 }
}
