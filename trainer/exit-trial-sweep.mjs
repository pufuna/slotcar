// node exit-trial-sweep.mjs. Re-run each estimate as a separate drive
// from before the press, without a snapshot or the journal's recorder.
import assert from 'node:assert/strict';
import {OrthographicCamera,Vector3} from 'three';
import {guided,unseated} from './motion.js';
import {trialPose,filmPose} from './exit-film.js';
import {pairLens} from './exit-lens.js';
import {bodyBox} from './drive.js';
import {Session,dt} from './simulation.js';
import {circuit,venues,laneNumber} from './track.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {practiceTick,finishPracticeDeslot} from './practice.js';
import {brakeMap} from './exit-braking.js';
import {exitTrials} from './exit-trial.js';
import {lastExit,lastPress} from './exit-trace.js';

const camera=new OrthographicCamera(),point=new Vector3();
function inFrame(a,b,track,profile){
 const [l,w,c=0]=bodyBox(profile);
 for(const aspect of [4/3,21/9]){
  pairLens(camera,track,aspect,profile.scale,a,b);
  for(const {body:d} of [a,b])for(const x of [c-l,c+l])for(const z of [-w,w]){
   const u=Math.cos(d.yaw),v=Math.sin(d.yaw);
   point.set(d.x+x*u-z*v,d.y+.06*profile.scale,d.z+x*v+z*u).project(camera);
   assert.ok(Math.abs(point.x)<1&&point.y<.69&&point.y>-.27&&point.z>=-1&&point.z<=1,JSON.stringify([profile.id,profile.scale,a.body,b.body,point]));
  }
 }
}
// --brake also checks every release point with a separate Session,
// driving from the original entrance rather than from a copied state.
const brakes=process.argv.includes('--brake');
const counts={clear:0,off:0,stopped:0,timeout:0};
let cases=0,comparisons=0,samples=0,earlier=0,same=0,seated=0;
for(const {id:venue} of venues.filter(v=>!v.plan)){
 const course=circuit(venue);
 for(let i=0;i<course.lanes;i++){
  const path=new Session(i,undefined,course).track;
  let peak=0,bend=0;
  for(let n=0;n<path.length*100;n++){
   const k=Math.abs(path.pose(n/100).k);
   if(k>peak){peak=k;bend=n/100}
  }
  for(const {id} of classes)for(const worn of [false,true]){
   const label=[venue,id,laneNumber(i,course),worn].join('/'),p=tunedProfile(id);
   const v=Math.sqrt(p.grip/peak);
   function setup(factor){
    const s=new Session(i,p,course),lane=s.contact.lane;
    s.started=true;s.motorTemp=worn?57:22;
    if(worn){
     s.tyres.advance(1800,1940,.3);s.mechanics.bearing=.31;s.damage.brush=.19;
     lane.warmth.fill(.71);lane.film.fill(.6);lane.time=47;
    }
    s.s=bend-.08;s.v=s.wheelSpeed=factor*v;
    s.slide=s.turn=s.v*s.v*s.track.pose(s.s).k/p.grip;
    return s;
   }
   const brake=n=>.35+(n%7)*.04,choke=n=>n%4;
   const target=n=>n<4?.91:n<8?.65:1;
   let r,factor;
   for(factor of [.98,1.08,1.17,1.25,1.4,1.6]){
    const s=setup(factor);
    practiceTick(s,0,.62,0,false);
    for(let n=0;n<120&&!s.out;n++)practiceTick(s,target(n),brake(n),choke(n),false);
    if(!s.out)continue;
    r=lastExit(s.laps);
    // Actual damage, time, tyres and surface can all change before J.
    finishPracticeDeslot(s);s.contact.lane.clear();s.replaceTyres();s.mechanics.bearing=0;
    break;
   }
   assert.ok(r,label);assert.equal(lastPress(r),1,label);
   if(brakes){
    const map=await brakeMap(r);
    let latest=-1;
    assert.equal(map.cells[0],null,label);
    for(let j=1;j<r.gas.length;j++){
     const s=setup(factor);
     s.tick(0,.62,0);
     for(let k=1;k<j;k++)s.tick(target(k-1),brake(k-1),choke(k-1));
     const from=s.rollTravel,goal=r.rolling.at(-1)+.10;
     let status='timeout';
     for(let k=j;k<j+480;k++){
      const n=Math.min(r.gas.length-1,k)-1;
      s.tick(0,brake(n),choke(n));
      if(s.out){status='off';break}
      if(s.rollTravel>=goal){status='clear';latest=j;break}
      if(!s.v){status='stopped';break}
     }
     counts[status]++;
     const cell=map.cells[j];
     assert.equal(cell.status,status,label);
     assert.ok(Math.abs((r.rolling.at(-1)-from)-cell.distance)<1e-8,label);
     assert.ok(Math.abs(s.rollTravel-r.rolling.at(-1)-cell.past)<1e-8,label);
    }
    assert.equal(map.latest,latest,label);
   }
   const variants=exitTrials(r);
   assert.deepEqual(variants.map(v=>v.ms),[100,200],label);
   for(const t of variants){
    const s=setup(factor);
    s.tick(0,.62,0);
    let gas=0,off=null;
    assert.equal(trialPose(r,t,path,0),null);
    for(let j=1;j<r.gas.length;j++){
     if(s.out){assert.equal(t.speed[j],null);assert.equal(t.wheel[j],null);assert.equal(t.power[j],null);assert.equal(t.request[j],null);continue}
     const n=j-1;
     gas=Math.min(target(n),gas+1000*dt/t.ms);
     let expected;
     s.tick(gas,brake(n),choke(n),(a,clear,lateral,request)=>{
      expected=guided(path.pose(a.s),a.slide,p,a.drift,path,a.s,a.overload,a.guideRise);
      const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,label);
      close(t.power[j],a.throttle);close(t.request[j],request);
      close(t.gas[j],gas*100);close(t.speed[j],a.v*3.6);close(t.wheel[j],a.wheelSpeed);
      close(t.gap[j],100*(a.rollTravel-r.rolling[j]));
      close(t.lift[j],clear?r.depth:a.guideRise*1000);
      close(t.load[j],100*a.overload/(p.releaseLimit??.006));
      if(clear||lateral){off=j;assert.equal(t.clear,clear);assert.equal(t.lateral,lateral)}
      samples++;
     });
     const v=trialPose(r,t,path,j);
     if(s.loose)expected=unseated(s.loose,p);
     for(const k of ['x','y','z','yaw','pitch'])assert.ok(Math.abs(v.body[k]-expected[k])<1e-8,label+' '+k);
     assert.ok(Math.abs(v.drive-s.driveTravel)<1e-10);
     assert.ok(Math.abs(v.gap-100*(t.rolling[j]-r.rolling[j]))<1e-8);
     inFrame(filmPose(r,path,j),v,path,p);
    }
    assert.equal(trialPose(r,t,path,(off??r.speed.length-1)+.01),null);
    assert.equal(t.off,off,label);
    if(off===null)seated++;else if(off===r.gas.length-1)same++;else earlier++;
    comparisons++;
   }
   cases++;
  }
 }
 console.log(venue,{cases,comparisons,samples,seated,same,earlier});
}
assert.ok(cases&&same&&seated);
if(brakes){
 assert.ok(counts.clear&&counts.off);
 console.log(JSON.stringify({cases,comparisons,samples,counts}));
}
