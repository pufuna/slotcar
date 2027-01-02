// node exit-limit-sweep.mjs — reference sessions are driven from the
// grid. Keep an independent seed at each checkpoint and a separate list
// of command positions for a direct, absolute-distance physics run.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {venues,circuit,laneNumber} from './track.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {practiceTick} from './practice.js';
import {lastExit,exitCSV} from './exit-trace.js';
import {pressSnapshot} from './exit-trial.js';
import {limitPlan,limitMarks} from './exit-limit.js';

const counts={reports:0,extended:0,trials:0,reached:0,off:0,stopped:0,timeout:0,ticks:0};
for(const venue of venues){
 const c=circuit(venue.id);
 for(let i=0;i<c.lanes;i++)for(const {id} of classes)for(const lift of [false,true]){
  const s=new Session(i,tunedProfile(id),c),lane=laneNumber(i,c);
  const label=[venue.id,id,lane,lift].join('/');
  s.tyres.advance(2550,2550,.21);s.motorTemp=56;
  s.contact.lane.film.fill(.58);s.contact.lane.warmth.fill(.32);
  const commands=[],seeds=new Map();
  for(let n=0;n<12/dt&&!s.out;n++){
   const gas=lift&&n<2/dt&&n%100>=82&&n%100<90?0:1;
   const brake=.38+.03*(n%9),choke=n%13===1?n%7:0;
   if(n%60===0)seeds.set(n,pressSnapshot(s));
   commands.push({at:s.rollTravel,v:s.v,gas,brake,choke});
   practiceTick(s,gas,brake,choke,false);
  }
  const r=lastExit(s.laps);
  assert.ok(r,label);
  const stamp=()=>JSON.stringify([s.previous,s.loose,s.clock,s.s,s.driveTravel,s.motorTemp,s.damage,
   s.tyres,s.mechanics,s.contact.lane,s.laps,exitCSV(r,lane)]);
  const before=stamp(),plan=limitPlan(r);
  assert.ok(plan,label);
  const first=Math.max(0,Math.ceil((commands.length-481)/60)*60);
  const inputs=commands.slice(first);
  assert.equal(plan.reference.steps.length,inputs.length,label);
  counts.reports++;
  if(first>0)counts.extended++;
  const seed=seeds.get(first);
  for(const percent of [50,80,93,100]){
   const trial=plan.compare(percent),car=pressSnapshot(seed);
   for(const p of trial.steps){
    const j=inputs.findLastIndex(x=>x.at<=car.rollTravel+1e-8);
    const {gas,brake,choke}=inputs[j];
    assert.equal(p.source,j,label);
    assert.ok(Math.abs(car.v*3.6-p.speed)<1e-7,label);
    assert.ok(Math.abs(car.s-p.s)<1e-7,label);
    assert.equal(p.gas,Math.min(percent,gas*100));
    assert.ok(Math.abs(p.brake-brake*100)<1e-8);
    assert.equal(p.choke,choke);
    assert.ok(!car.out,label);
    car.tick(Math.min(gas,percent/100),brake,choke);
    counts.ticks++;
   }
   if(car.out)assert.equal(trial.status,'off',label);
   else if(trial.status==='reached')assert.equal(trial.steps.at(-1).source,inputs.length-1);
   else if(trial.status==='stopped')assert.equal(car.v,0);
   else assert.equal(trial.steps.length,6/dt);
   for(const {actual,other} of limitMarks(plan,trial)){
    if(other)assert.ok(other.at>=actual.at-1e-8);
    else assert.ok(trial.steps.at(-1).at<actual.at);
   }
   counts.trials++;
   counts[trial.status]++;
  }
  assert.equal(stamp(),before,label);
 }
 console.log(venue.id,JSON.stringify(counts));
}
assert.ok(counts.extended&&counts.off&&counts.reached);
