// node bot-gear-sweep.mjs > gear-contact.csv
// Inspect every supplied module, spur cut, tooth count and rear diameter
// on the stock frames. Exercise every fresh pair touching the track.
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {gearChoices} from './gearing.js';
import {tunedProfile} from './setup.js';
import {TyreSet} from './wear.js';
import {Session,dt} from './simulation.js';
import {BotHeat} from './racing.js';
import {GroupPractice} from './group-practice.js';
import {freshLanes} from './competition.js';
import {cuts} from './wheel-kit.js';
import {circuit,venues} from './track.js';

const tracks=venues.map(v=>circuit(v.id));
let count=0,touch=0,games=0;
console.log('model,module,cut,teeth,clearance_mm,fresh_gap_mm,track,rivals,race_laps,practice_laps,stops');
function run(car,track,i,practice){
 const bank=freshLanes(),j=(i+1)%track.lanes;
 const bot=new Session(i,car,track,bank[i]),me=new Session(j,car,track,bank[j]);
 const heat=practice?new GroupPractice(me,[bot],15,2,bank,()=>.999):new BotHeat(me,[bot],5,2,()=>.999);
 for(let tick=0;tick<90/dt&&bot.finish==null;tick++)heat.step(0,.55,0);
 const label=[car.id,car.setup.spur,track.id,i,practice].join(' ');
 assert.ok(bot.finish!=null&&bot.laps.length>=(practice?1:5),label);
 assert.equal(bot.jobs.length,0,label);
 assert.ok(bot.rollTravel>track.length&&bot.tyres.rub>0&&bot.tyres.drag>0,label);
 games++;
 return bot;
}
function inspect(id,module,cut,spur,clearance){
 const car=tunedProfile(id,'black',{clearance,module,cut,spur});
 const t=new TyreSet(id,car.setup);
 count++;
 if(t.gearGap===null||t.gearGap>1e-9){
  assert.ok(t.clearsGearWhenNew);
  return;
 }
 assert.equal(t.clearsGearWhenNew,false);
 touch++;
 for(const track of tracks){
  let race=0,practice=0,stops=0;
  for(let i=0;i<track.lanes;i++){
   const a=run(car,track,i,false),b=run(car,track,i,true);
   race+=a.laps.length;practice+=b.laps.length;
   stops+=a.jobs.length+b.jobs.length;
  }
  console.log([id,module,cut,spur,clearance,+t.gearGap.toFixed(5),track.id,track.lanes,race,practice,stops].join(','));
 }
}
for(const {id} of classes){
 for(const module of gearChoices(id).module?.[1]??[null]){
  for(const cut of gearChoices(id,{module}).cut?.[1]??[null]){
   for(const spur of gearChoices(id,{module,cut}).spur[1]){
    for(const clearance of cuts)inspect(id,module,cut,spur,clearance);
   }
  }
 }
}
console.error({count,touch,games});
