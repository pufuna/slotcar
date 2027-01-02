import {Session,dt} from './simulation.js';
import {unseated} from './motion.js';
import {conditions,titles,applyCondition,conditionLabels} from './corner-condition.js';
import {StagedThrottle} from './stages.js';

// Only solo practice calls this, before applying the next input. Share fixed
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
export function attachStarts(report,approach,at,state,press){
 const item={};
 if(at>=0&&at<report.gas.length)item.approach={state:approach,at};
 if(press>0&&state)item.press={state,at:press};
 trials.set(report,item);
}

// Verify each candidate only once. The seed itself is never handed out.
// A new attempt gets its own tyres, drive, damage and rubber on the lane.
function checked(r,source){
 if(!source)return false;
 return source.valid??=!!run(r,source.state,source.at,0);
}
export function cornerStarts(r){
 const item=trials.get(r);
 if(!item)return [];
 const starts=[];
 for(const id of ['press','approach']){
  const source=item[id];
  if(!checked(r,source)||starts.some(s=>s.at<=source.at))continue;
  const {at,state}=source;
  starts.push({id,at,distance:r.rolling.at(-1)-state.rollTravel,create:()=>pressSnapshot(state)});
 }
 return starts;
}

// The observer runs at the same instant as recordExit, before advancing
// distance or clearing the force sample. Compare by time, even across a
// lap line. Never continue through an earlier release or invent later gas.
function run(r,state,press,ms,condition){
 const s=applyCondition(pressSnapshot(state),condition);
 const keys=ms?new StagedThrottle({}):null;
 if(keys)keys.rise=ms;
 const control=!ms&&!condition;
 const n=r.gas.length,blank=()=>Array(n).fill(null);
 const out={ms,press,off:null,speed:blank(),wheel:blank(),gas:blank(),power:blank(),request:blank(),
  lift:blank(),load:blank(),gap:blank(),distance:blank(),slide:blank(),drift:blank(),drive:blank(),rolling:blank()};
 if(condition){
  out.condition=condition;
  out.title=titles[condition];
  out.initial=conditionLabels(state)[condition];
  if(condition==='tyres')out.wear=blank();
 }
 let i=press,changed=false;
 function observe(t,clear,lateral,request){
  // Sample the position before the step advances the guide, just as
  // recordExit does. A speed integral alone would lose the rear yaw.
  out.distance[i]=t.s;out.slide[i]=t.slide;out.drift[i]=t.drift;
  out.drive[i]=t.driveTravel;out.rolling[i]=t.rollTravel;
  out.speed[i]=t.v*3.6;
  out.wheel[i]=t.wheelSpeed;
  out.power[i]=t.throttle;out.request[i]=request;
  out.gas[i]=t.triggerInput*100;
  out.lift[i]=clear?r.depth:t.guideRise*1000;
  out.load[i]=t.overload*100/(t.car.releaseLimit??.006);
  if(out.wear)out.wear[i]={leftLoss:t.tyres.leftLoss,rightLoss:t.tyres.rightLoss,exposure:t.tyres.exposure};
  out.gap[i]=(t.rollTravel-r.rolling[i])*100;
  if(clear||lateral){out.off=i;out.clear=clear;out.lateral=lateral}
 }
 for(;i<n&&out.off===null;i++){
  const target=r.gas[i]/100,gas=keys?keys.sample(target,dt):target;
  if(gas<target)changed=true;
  s.tick(gas,r.brake[i]/100,r.choke[i],observe);
  if(control){
   // Replay the unmodified input as a control. If any intervening
   // intervention is missing from this recording, suppress the estimate.
   const close=(a,b)=>a!=null&&Math.abs(a-b)<1e-8;
   if(!close(out.speed[i],r.speed[i])||!close(out.wheel[i],r.wheel[i])||!close(out.gap[i],0)||
    !close(out.power[i],r.power[i])||!close(out.request[i],r.request[i])||
    !close(s.previous.s,r.distance[i])||!close(out.load[i],r.load[i])||!close(out.lift[i],r.lift[i]))return null;
  }
 }
 if(!control&&s.loose)out.releasedBody=unseated(s.loose,s.car);
 if(control)return out.off===n-1&&out.clear===r.clear&&out.lateral===r.lateral;
 return condition||changed?out:null;
}

// Compute on first inspection, outside the drive loop. All copies are
// private to the report. Nothing is sent to a peer or saved on a lap.
export function exitTrials(r){
 const item=trials.get(r);
 if(!checked(r,item?.press))return [];
 const {state,at}=item.press;
 return item.results??=[100,200].map(ms=>run(r,state,at,ms)).filter(Boolean);
}

// Replay the longest verified input history. A continuously held trigger
// may have no recent press. Don't extrapolate the gas beyond the recording.
export function exitConditions(r){
 const item=trials.get(r);
 if(!item)return [];
 if(item.conditions)return item.conditions;
 const source=cornerStarts(r).at(-1);
 if(!source)return [];
 return item.conditions=conditions.slice(1).map(id=>run(r,item[source.id].state,source.at,0,id));
}

export const isExitTrial=ref=>!!(ref?.ms||ref?.condition);
export const trialId=t=>t.condition?'condition-'+t.condition:'rise-'+t.ms;
