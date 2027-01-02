// node exit-sweep.mjs [PATH_TO_HISTORICAL_TRAINER] [--detail]
// Use the same present-day slots for every physics version. Isolate the
// first 20 ticks from the approach, track changes and the next corner.
// --speed=3.5 changes the entry speed in m/s, --ticks=30 extends to 125 ms.
// --travel compares immediate, 0 to 100% in 100 ms and 55 to 100% in 75 ms.
// --limit=93 applies the same end stop to the straight and all exits.
// --approach compares Production-24 on lane 3 of Anaconda with
// braking and reopening at fixed marks, including the preceding straight.
// --all includes every class in the supplied build, --worn uses 30-minute tyres.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {venues,circuit,lane,laneNumber,laneIndex} from './track.js';
import {StagedThrottle} from './stages.js';
const source=process.argv.slice(2).find(a=>!a.startsWith('--'))??'.';
const moduleAt=name=>import(pathToFileURL(resolve(source,name+'.js')));
const {Session,dt}=await moduleAt('simulation');
const {classes}=await moduleAt('classes');
const stock=existsSync(resolve(source,'setup.js'))?(await moduleAt('setup')).tunedProfile:
 id=>classes.find(p=>p.id===id);
const course=(await moduleAt('track')).circuit('ufa');
assert.equal(dt,1/240);
const speed=Number(process.argv.find(arg=>arg.startsWith('--speed='))?.slice(8)??2.2);
const ticks=Number(process.argv.find(arg=>arg.startsWith('--ticks='))?.slice(8)??20);
assert.ok(Number.isInteger(ticks)&&ticks>0&&ticks<=240&&speed>0&&speed<50);
const limit=Number(process.argv.find(arg=>arg.startsWith('--limit='))?.slice(8)??100);
assert.ok(Number.isInteger(limit)&&limit>=50&&limit<=100);
if(limit!==100)console.log('Maximum throttle',limit+'%');
if(process.argv.includes('--approach')){
 const c=circuit('anaconda'),index=laneIndex(3,c);
 const original=stock('prod24','black');
 // Keep the entire drive model and adjust only the high-trigger
 // coefficient in the control run to isolate the 0.5.21 motor setting.
 const profiles=[original];
 if(original.topEnd?.power>45)profiles.push({...original,topEnd:{...original.topEnd,power:45}});
 for(const car of profiles)for(const resume of [10.2,10.5,10.8]){
  const s=new Session(index,car,course);
  s.track=lane(index,c);
  if(s.contact)s.contact.track=s.track;
  let lift,press;
  for(let n=0;n<800&&!s.out&&s.s<12.65;n++){
   if(s.s>8.8)lift??=s.v*3.6;
   if(s.s>resume)press??=s.v*3.6;
   const target=s.s>resume?1:s.s>8.8?0:n<30?.55:1;
   s.tick(Math.min(limit/100,target),.55,0);
  }
  assert.ok(s.out||s.s>=12.65);
  console.log('prod24',car.topEnd?.power,limit,resume,lift?.toFixed(2),press?.toFixed(2),
   s.out?'off':'clear',s.s.toFixed(2));
 }
}else{
const cases=[];
for(const {id} of venues){
 const c=circuit(id);
 for(let i=0;i<c.lanes;i++){
  const t=lane(i,c);
  let peak=0,at=0;
  // On each lane pick the tightest measured point followed by a
  // reduction of curvature by at least 20% within the next 25 cm.
  for(let j=0;j<t.length*100;j++){
   const s=j/100,k=Math.abs(t.pose(s).k);
   if(k>peak&&Math.abs(t.pose(s+.25).k)<.8*k){peak=k;at=s}
  }
  assert.ok(peak>0);
  cases.push({id,lane:laneNumber(i,id),track:t,at});
 }
}
const modes=process.argv.includes('--travel')?['100%','100ms','55+75ms']:['55%','80%','100%','100ms'];
const clone=o=>Object.assign(Object.create(Object.getPrototypeOf(o)),o);
const all=process.argv.includes('--all'),worn=process.argv.includes('--worn');
for(const id of all?classes.map(car=>car.id):['es24','prod24','es32','prod32']){
 const car=stock(id,'black'),base=new Session(3,car,course);
 // Independent straight-line check. Pin curvature and slope to zero,
 // interpolate across the final tick, and keep the original stock drive.
 const straight=new Session(3,car,course);
 straight.track.pose=()=>({k:0,slope:0,yaw:0,p:[0,0,0]});
 straight.s=0;straight.started=true;straight.v=straight.wheelSpeed=4;
 let before,v;
 while(straight.s<5&&straight.clock<5){
  before=straight.s;v=straight.v;
  straight.tick(limit/100,.55);
 }
 assert.ok(straight.s>=5);
 const end=Math.sqrt(v*v+(straight.v**2-v*v)*(5-before)/(straight.s-before));
 console.log(id,'5 m, km/h',(3.6*end).toFixed(2));
 const totals=Object.fromEntries(modes.map(name=>[name,0]));
 for(const test of cases){
  const k=test.track.pose(test.at).k,counts=[];
  for(const name of modes){
   const s=clone(base);
   for(const prop of ['previous','damage','tyres','mechanics','contact'])if(base[prop])s[prop]=clone(base[prop]);
   s.track=test.track;s.laps=[];
   if(worn)s.tyres.advance(1800);
   if(s.contact){s.contact.track=s.track;s.contact.lane.clear()}
   s.s=test.at;s.v=s.wheelSpeed=speed;
   s.slide=s.turn=s.v*s.v*k/car.grip;
   const keys=new StagedThrottle({});
   keys.select(test.id,test.lane);keys.selectClass(id);keys.setMaximum(limit);
   if(name==='100ms')keys.setRise(100);
   if(name==='55+75ms')keys.setRise(75,55);
   const target=name.endsWith('ms')?1:parseInt(name)/100;
   for(let j=0;j<ticks&&!s.offs;j++){
    s.tick(keys.sample(target,dt),.55,0);
    if(s.dynamicLift){
     assert.ok(Number.isFinite(s.guideRise+s.guideVelocity)&&s.guideRise>=0);
     if(!s.guideRise)assert.equal(s.guideVelocity,0);
    }
   }
   assert.ok(Number.isFinite(s.v+s.slide+s.offs));
   counts.push(s.offs?'off@'+Math.round(s.clock/dt):s.v.toFixed(2));
   totals[name]+=s.offs;
  }
  if(process.argv.includes('--detail'))console.log(id,test.id,test.lane,test.at,Math.round(1000/Math.abs(k)),...counts);
 }
 console.log(id,cases.length,totals);
}
}
