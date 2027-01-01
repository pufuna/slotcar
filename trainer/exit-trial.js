import {Session,dt} from './simulation.js';
import {StagedThrottle} from './stages.js';

// Only solo practice calls this, on a zero-to-positive edge. Share fixed
// track geometry and hardware specifications. Copy everything that tick()
// can write, without retaining lap history, previous cars or the workshop.
const copy=o=>Object.assign(Object.create(Object.getPrototypeOf(o)),o);
export function pressSnapshot(s){
 const t=Object.create(Session.prototype);
 for(const key of Object.keys(s)){
  if(typeof s[key]==='number'||typeof s[key]==='boolean')t[key]=s[key];
 }
 for(const key of ['car','course','track','moments','stockMotor'])t[key]=s[key];
 t.previous={};t.laps=[];t.loose=null;
 t.damage={...s.damage};t.mechanics={...s.mechanics};t.tyres=copy(s.tyres);
 t.contact=copy(s.contact);
 t.contact.weights=new Float32Array(s.contact.weights.length);
 const lane=t.contact.lane=copy(s.contact.lane);
 for(const key of ['film','warmth','lastPass'])lane[key]=lane[key].slice();
 return t;
}

const trials=new WeakMap();
export function attachPress(report,state,press){
 if(press>0&&state)trials.set(report,{state,press});
}

// The observer runs at the same instant as recordExit, before advancing
// distance or clearing the force sample. Compare by time, even across a
// lap line. Never continue through an earlier release or invent later gas.
function run(r,state,press,ms){
 const s=pressSnapshot(state),keys=new StagedThrottle({});
 keys.rise=ms;
 const n=r.gas.length,blank=()=>Array(n).fill(null);
 const out={ms,press,off:null,speed:blank(),gas:blank(),lift:blank(),load:blank(),gap:blank()};
 let i=press,changed=false;
 function observe(t,clear,lateral){
  out.speed[i]=t.v*3.6;
  out.gas[i]=t.triggerInput*100;
  out.lift[i]=clear?r.depth:t.guideRise*1000;
  out.load[i]=t.overload*100/(t.car.releaseLimit??.006);
  out.gap[i]=(t.rollTravel-r.rolling[i])*100;
  if(clear||lateral){out.off=i;out.clear=clear;out.lateral=lateral}
 }
 for(;i<n&&out.off===null;i++){
  const target=r.gas[i]/100,gas=keys.sample(target,dt);
  if(gas<target)changed=true;
  s.tick(gas,r.brake[i]/100,r.choke[i],observe);
  if(!ms){
   // Replay the unmodified input as a control. If any intervening
   // intervention is missing from this recording, suppress the estimate.
   const close=(a,b)=>a!=null&&Math.abs(a-b)<1e-8;
   if(!close(out.speed[i],r.speed[i])||!close(out.gap[i],0)||
    !close(s.previous.s,r.distance[i])||!close(out.load[i],r.load[i])||!close(out.lift[i],r.lift[i]))return null;
  }
 }
 if(!ms)return out.off===n-1&&out.clear===r.clear&&out.lateral===r.lateral;
 return changed?out:null;
}

// Compute on first inspection, outside the drive loop. Discard the lane
// copy after that. No object here is sent to a peer or saved on a lap.
export function exitTrials(r){
 const item=trials.get(r);
 if(!item)return [];
 if(item.results)return item.results;
 const {state,press}=item;
 const results=run(r,state,press,0)?[100,200].map(ms=>run(r,state,press,ms)).filter(Boolean):[];
 trials.set(r,{results});
 return results;
}
