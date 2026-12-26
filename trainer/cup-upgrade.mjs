// Run with node cup-upgrade.mjs path/to/previous/trainer. Both versions
// need their JS dependencies. This fixture uses no player files or storage.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {savedCupJournal,journalCSV} from './lap-journal.js';
import {assignedLane,protocol,TimedHeat} from './competition.js';
import {loadCup} from './tour-ui.js';
import {circuit} from './track.js';
import {tunedProfile} from './setup.js';
import {countedPart} from './pit-service.js';

assert.ok(process.argv[2],'Supply the trainer directory from the previous release');
const previous=file=>import(pathToFileURL(resolve(process.argv[2],file)).href);
const old=await previous('competition.js');
const {saveCup}=await previous('tour-ui.js');
const {classes}=await previous('classes.js');
const tracks=await previous('track.js');
const models=await previous('setup.js');

console.log('track,class,rules,minutes,checkpoints,compressed,driver_books');
const random=()=>.5;
for(const long of [false,true])for(const [i,{id:model}] of classes.entries()){
 if(long&&!['es24','prod32','g7'].includes(model))continue;
 const course=tracks.venues[i%tracks.venues.length].id;
 const track=tracks.circuit(course),car=models.tunedProfile(model);
 const russian=i%2===0||model==='g7',duration=long?1200:60;
 const original=old.createSeries({model,course,russian,entry:5,lane:3,count:16,duration,
  qual:60,name:'Тест',level:2},random);
 let banks=[old.freshLanes()],runs=0,packed=0,books=0;
 const storage={setItem(k,data){this.value=data},getItem(){return this.value}};
 while(!original.done){
  const heat=new old.TimedHeat(original,track,car,banks,random);
  for(const s of heat.sessions)if(s){
   s.laps=Array.from({length:long&&!heat.qual?217:10},
    (_,n)=>({time:4.304+n*(long?.0027:.013)+s.pilotId*.017}));
   s.started=true;s.clock=heat.qual?60:duration;s.lapStart=s.clock-2;s.s=s.track.length*.375;
  }
  heat.complete();
  if(!original.done&&(heat.qual||heat.round===track.lanes-1))banks=original.groups.map(old.freshLanes);
  assert.ok(saveCup(original,banks,storage));
  if(JSON.parse(storage.value).series.pilots.data)packed++;
  const {series,banks:fresh}=loadCup(storage);
  assert.deepEqual(series,JSON.parse(JSON.stringify(original)));
  assert.equal(assignedLane(series,0),old.assignedLane(original,0));
  for(const p of original.pilots){
   const book=savedCupJournal(series,p.id);
   assert.equal(book.saved.phase,p.history.at(-1).phase);
   const times=p.history.filter(h=>h.phase===book.saved.phase).flatMap(h=>h.times);
   assert.deepEqual(book.entries.flatMap(e=>e.rows.map(r=>r.time)),times.map(t=>Math.round(t*1000)));
   assert.equal(journalCSV(book).split('\r\n').length,1+times.length);
   books++;
  }
  if(original.done)assert.equal(protocol(series),old.protocol(original));
  else{
   const next=new TimedHeat(series,circuit(course),tunedProfile(model),fresh,random);
   for(const s of next.sessions)if(s){
    const p=original.pilots[s.pilotId];
    assert.equal(s.carried.laps,p.score.laps);
    if(!next.qual){
     assert.equal(s.lapTime,p.score.seconds);
     assert.ok(Math.abs(countedPart(s)-p.score.part)<1e-8);
    }
   }
  }
  assert.ok(++runs<=40);
 }
 if(long)assert.ok(packed>0);
 console.log([course,model,russian?'ru':'club',duration/60,runs,packed,books].join(','));
}
