import {dt,travelTime} from './simulation.js';
import {csvRows,safeName} from './results.js';
import {lapSetup} from './lap-setup.js';

// Keep samples out of savegames, race packets and the permanent lap log.
// A lane change keeps the log, but discards the incomplete pass.
export const intervals=384;
const pending=new WeakMap(),finished=new WeakMap(),history=new WeakMap();
const keep=24;

function begin(s){
 const points=intervals+1;
 const trace={
  length:s.track.length,setup:lapSetup(s.car).key,lifts:[],
  time:new Float64Array(points),speed:new Float32Array(points),gas:new Uint8Array(points)
 };
 const state={trace,next:0};
 pending.set(s,state);
 return state;
}
function save(laps,lap,trace){
 let log=history.get(laps);
 if(!log){log={recent:[],best:null};history.set(laps,log)}
 finished.set(lap,trace);
 const old=log.best;
 if(!old||lap.time<old.time){
  if(old&&!log.recent.includes(old))finished.delete(old);
  log.best=lap;
 }
 log.recent.push(lap);
 if(log.recent.length>keep){
  const first=log.recent.shift();
  if(first!==log.best)finished.delete(first);
 }
}
export const traceFor=lap=>finished.get(lap);

// Equal distance rather than equal time lets the two cars reach each
// sample at different instants. Use the same trapezoid as the lap timer.
// A stop adds elapsed time to the next sample without fabricating travel.
function sample(state,s,gas,from,v,advance,origin,last){
 const {trace}=state;
 const spacing=trace.length/intervals;
 while(state.next<=last){
  const i=state.next,distance=i*spacing;
  if(distance>from+advance+1e-10)return;
  const f=Math.max(0,Math.min(1,(distance-from)/advance));
  trace.time[i]=i?s.clock-dt-origin+travelTime(v,s.v,f):0;
  trace.speed[i]=3.6*Math.sqrt((1-f)*v*v+f*s.v*s.v);
  trace.gas[i]=Math.round(100*gas);
  state.next++;
 }
}
// Record the actual edge of the trigger, before the integration step.
// Count one deceleration when the pilot feathers the trigger several times
// on entry. End it on acceleration or after 60 ms continuously on power.
// A marshal, contact, or a gap for service must not create a braking point.
function watchRelease(state,s,from,v,origin,gas,brake){
 const continuous=s.clock-state.at<dt*1.5&&!s.out&&s.impacts===state.impacts;
 if(!continuous||v===0||gas>0&&(s.v>v||s.clock-state.closed>.06)){
  state.release=null;
 }else if(!gas&&state.gas>0&&!state.release){
  state.release={distance:from,time:s.clock-dt-origin,speed:3.6*v,brake:Math.round(brake*100)};
 }
 const {lifts}=state.trace,p=state.release;
 if(p&&p!==lifts.at(-1)&&p.speed-3.6*s.v>=3)lifts.push(p);
 if(!gas)state.closed=s.clock;
 state.at=s.clock;state.impacts=s.impacts;state.gas=s.out?0:gas;
}

// The ordinary 384-point graph can miss a whole throttle pulse between
// samples. For solo comparisons store each moving step in a separate
// index with the same lifetime as the retained lap trace.
const passages=new WeakMap();
function markPassage(state,d,speed,gas,wheel){
 const pass=state.pass??={metres:[],speed:[],gas:[],wheel:[]};
 const n=pass.metres.length;
 // A stationary or crawling car must not grow the log indefinitely.
 // Keep the outgoing command if several steps start in the same mm.
 if(n&&d-pass.metres[n-1]<.001){
  pass.gas[n-1]=gas;
  return;
 }
 pass.metres.push(d);pass.speed.push(speed);pass.gas.push(gas);pass.wheel.push(wheel);
}
function savePassage({pass,trace},wheel){
 if(!pass||pass.metres[0]!==0)return;
 // The last partial interval ends exactly at the timing line.
 pass.metres.push(trace.length);pass.speed.push(trace.speed[intervals]);pass.wheel.push(wheel);
 passages.set(trace,{metres:new Float64Array(pass.metres),
  speed:new Float32Array(pass.speed),gas:new Float32Array(pass.gas),wheel:new Float32Array(pass.wheel)});
}
export const hasPassage=trace=>passages.has(trace);
export function passageAt(trace,d){
 const p=passages.get(trace);
 if(!p||d<0||d>trace.length)return null;
 let lo=0,hi=p.gas.length;
 while(hi-lo>1){
  const mid=(lo+hi)>>1;
  if(p.metres[mid]<=d)lo=mid;else hi=mid;
 }
 // Velocity squared is linear in distance during the simulation step.
 // Hold the trigger constant until the next edge, never blend commands.
 const f=(d-p.metres[lo])/(p.metres[hi]-p.metres[lo]);
 // Tyre speed is linear in elapsed time, not in distance. Keep wheel
 // speed in m/s, as in the log of the actual exit and the 3D replay.
 const t=travelTime(p.speed[lo],p.speed[hi],f)/dt;
 return {speed:Math.sqrt((1-f)*p.speed[lo]**2+f*p.speed[hi]**2),gas:p.gas[lo]*100,
  wheel:p.wheel[lo]+t*(p.wheel[hi]-p.wheel[lo])};
}

export function traceTick(s,from,v,started,origin,gas,lap,brake=.55,solo=false,wheel){
 if(!s.started)return;
 const prior=started&&pending.get(s);
 if(prior)watchRelease(prior,s,from,v,origin,gas,brake);
 const length=s.track.length,advance=s.s-from+(lap?length:0);
 if(advance<=0){
  if(!started&&s.s===0){
   const current=begin(s);
   current.trace.gas[0]=Math.round(100*gas);
   current.trace.speed[0]=3.6*s.v;
   current.next=1;
  }
  return;
 }
 if(solo&&prior&&!s.lapOffs&&!lap?.offs)markPassage(prior,from,3.6*v,gas,wheel);
 // Interpolate once at the gate and reuse on both sides of the lap.
 const gate=solo&&(lap||!started)?wheel+(s.wheelSpeed-wheel)*travelTime(v,s.v,(advance-s.s)/advance)/dt:0;
 if(lap){
  const state=prior;
  if(state&&!lap.mixed){
   sample(state,s,gas,from,v,advance,origin,intervals);
   if(state.next===intervals+1){
    state.trace.time[intervals]=lap.time;
    if(solo&&!lap.offs)savePassage(state,gate);
    save(s.laps,lap,state.trace);
   }
  }
  from-=length;
 }
 const current=lap||!started?begin(s):prior;
 if(current){
  if(current!==prior)watchRelease(current,s,from,v,s.lapStart,gas,brake);
  sample(current,s,gas,from,v,advance,s.lapStart,intervals-1);
  if(solo&&current!==prior&&s.s>0)markPassage(current,0,current.trace.speed[0],gas,gate);
 }
}

export function referenceLap(rows,lap){
 let best;
 for(const other of rows){
  if(other===lap||!other.trace||other.lane!==lap.lane||other.trace.setup!==lap.trace.setup)continue;
  if(!best||other.time<best.time||other.time===best.time&&other.index<best.index)best=other;
 }
 return best;
}
export function releaseCSV(lap){
 const rows=[['Дорожка','Круг','Сброс','От старта, м','Время, с','Скорость, км/ч','Тормоз, %']];
 const num=(x,n=3)=>x.toFixed(n).replace('.',',');
 for(const [i,p] of lap.trace.lifts.entries())
  rows.push([lap.lane,lap.index,i+1,num(p.distance),num(p.time),num(p.speed,1),p.brake]);
 return csvRows(rows);
}

export function traceCSV(lap,ref){
 const header=['Дорожка','Круг','От старта, м','Время, с','Скорость, км/ч','Газ, %'];
 if(ref)header.push('Сравнение с кругом','Время сравнения, с','Скорость сравнения, км/ч','Газ сравнения, %','Разница, с');
 if(ref?.pilot)header.push('Пилот сравнения','Дорожка сравнения','От старта соперника, м','Сборка соперника');
 const rows=[header];
 const num=(x,n=3)=>x.toFixed(n).replace('.',',');
 const data=(t,i)=>[num(t.time[i]),num(t.speed[i],1),t.gas[i]];
 for(let i=0;i<=intervals;i++){
  const t=lap.trace;
  const row=[lap.lane,lap.index,num(i*t.length/intervals),...data(t,i)];
  if(ref)row.push(ref.index,...data(ref.trace,i),num((Math.round(t.time[i]*1000)-Math.round(ref.trace.time[i]*1000))/1000));
  if(ref?.pilot)row.push(safeName(ref.pilot),ref.lane,num(ref.trace.metres?.[i]??i*t.length/intervals),ref.trace.setup===t.setup?'Та же':'Другая');
  rows.push(row);
 }
 return csvRows(rows);
}
