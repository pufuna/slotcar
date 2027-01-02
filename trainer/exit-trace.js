import {dt} from './simulation.js';
import {pressSnapshot,attachStarts,isExitTrial} from './exit-trial.js';
import {rememberApproach} from './exit-limit.js';
import {startFilm} from './exit-film.js';
import {bladeTravel} from './motion.js';
import {lapSetup} from './lap-setup.js';
import {csvRows} from './results.js';
import {hasPassage,passageAt} from './practice-trace.js';

// The moving window belongs to a physical run. Only the last completed
// incident follows the lane's lap array across a transfer or a refit.
// Never attach samples to a Session, a network message or a saved lap.
const windows=new WeakMap(),reports=new WeakMap();
const size=1+Math.round(2/dt),short=1+Math.round(.5/dt);
const fields=['distance','lap','speed','gas','lift','load','brake','choke','slide','drift','drive','rolling','wheel','power','request','ratio','gap','rub'];
export const lastExit=laps=>reports.get(laps);
export const breakExitTrace=s=>windows.delete(s);

function windowFor(s){
 let r=windows.get(s);
 if(!r){
  r={next:0,count:0,starts:[]};
  for(const name of fields)r[name]=new Float64Array(size);
  windows.set(s,r);
 }
 return r;
}

// One pre-tick checkpoint per quarter second, plus the latest press.
// The two most recent checkpoints still serve the half-second film.
export function prepareExitTick(s,gas){
 const r=windowFor(s);
 if(r.count&&s.clock!==r.at)r.count=r.next=0;
 // Anchor the cadence to the launch, not to the time spent waiting
 // for the first press. Keep the zero sample for the press comparison.
 if(!r.count||s.v===0&&gas>0&&s.triggerInput===0){
  r.recent=r.earlier=r.seed=null;
  r.starts.length=0;
 }
 if(!r.recent||s.clock-r.recent.clock>=.25-dt/2){
  r.earlier=r.recent;r.recent=pressSnapshot(s);
  r.starts.push(r.recent);
  if(r.starts.length>9)r.starts.shift();
 }
 if(r.count&&gas>0&&s.triggerInput===0&&r.gas[(r.next+size-1)%size]===0)
  r.seed=r.recent.clock===s.clock?r.recent:pressSnapshot(s);
}

export function recordExit(s,clear,lateral,request){
 const r=windowFor(s);
 if(s.clock-r.at>1.5*dt||s.clock<=r.at)r.next=r.count=0;
 if(r.seed&&(!r.count||!s.triggerInput||s.clock-r.seed.clock>(short-.5)*dt))r.seed=null;
 const i=r.next;
 r.at=s.clock;
 r.next=(i+1)%size;
 r.count=Math.min(size,r.count+1);
 r.distance[i]=s.s;
 r.lap[i]=s.started?s.laps.length+1:0;
 r.speed[i]=s.v*3.6;
 r.gas[i]=100*s.triggerInput;
 // climbGuide tests the apex inside the step. On release the last
 // stored height still belongs to the previous tick. Mark the threshold.
 r.lift[i]=1000*(clear?bladeTravel(s.car):s.guideRise);
 r.load[i]=100*s.overload/(s.car.releaseLimit??.006);
 r.brake[i]=100*s.pilotBrake;
 r.choke[i]=s.pilotStep;
 r.slide[i]=s.slide;r.drift[i]=s.drift;
 r.drive[i]=s.driveTravel;r.rolling[i]=s.rollTravel;
 // Wheel travel alone averages two ticks. Keep the actual shaft speed,
 // pickup command and tyre state at the instant of the force sample.
 r.wheel[i]=s.wheelSpeed;r.power[i]=s.throttle;r.request[i]=request;
 r.ratio[i]=s.tyres.ratio;r.gap[i]=s.tyres.clearance;r.rub[i]=s.tyres.rub;
 if(!clear&&!lateral)return;
 const report={clear,lateral,depth:1000*bladeTravel(s.car),setup:lapSetup(s.car).key,
  temperature:s.motorTemp,clearance:s.tyres.clearance};
 const count=Math.min(short,r.count);
 for(const name of fields){
  const values=report[name]=new Float64Array(count);
  for(let j=0;j<count;j++)values[j]=r[name][(r.next+size-count+j)%size];
 }
 const approach=r.earlier??r.recent;
 if(approach)attachStarts(report,approach,count-Math.round((s.clock-approach.clock)/dt),r.seed,lastPress(report));
 rememberApproach(report,r);
 r.starts.length=0;
 r.earlier=r.recent=r.seed=null;
 startFilm(s,report);
 reports.set(s.laps,report);
 r.count=r.next=0;
}

export const exitReason=r=>r.clear?(r.lateral?'Подъём флажка и боковая перегрузка':'Подъём флажка от тяги'):'Боковая перегрузка';
export const beforeExit=(r,i)=>(r.gas.length-1-i)*dt*1000;
// Read the journal's retained traces only when the pilot opens a report.
// The two clocks need not agree. Use the same slot coordinate, including
// the two sides of the timing line, and never project a lap onto the grid.
export function exitReferences({lane,exit,rows}){
 if(!exit||!exit.lap.at(-1))return [];
 return rows.filter(row=>row.lane===lane&&!row.mixed&&hasPassage(row.trace)&&
  row.trace.setup===exit.setup&&row.index!==exit.lap.at(-1))
  .sort((a,b)=>a.time-b.time||a.index-b.index);
}
export function alignExit(r,row){
 const {trace,index}=row;
 const speed=[],gas=[],wheel=[];
 for(const [i,d] of r.distance.entries()){
  const p=r.lap[i]?passageAt(trace,d):null;
  speed.push(p?.speed??null);gas.push(p?.gas??null);wheel.push(p?.wheel??null);
 }
 return {index,speed,gas,wheel};
}
// Require both sides of the actual transition. A recording that starts
// with the trigger down cannot tell us when the pilot pressed it.
export const lastPress=r=>r.gas.findLastIndex((v,i)=>v>0&&i>0&&r.gas[i-1]===0);

// Both speeds refer to the contact patch before the guide releases.
// Wheel speed is already linear. The worn radius belongs only in the
// conversion to motor rpm, and must not be applied again here.
export const wheelExcess=(speed,wheel)=>Math.max(0,3.6*wheel-speed);
export function wheelspin(trace){
 const values=Array.from(trace.speed,(v,i)=>{
  const w=trace.wheel[i];
  return w==null||v==null?null:wheelExcess(v,w);
 });
 // Locate the strongest recorded episode, including a peak that begins
 // before the capture window. Ignore differences below 0.1 km/h.
 let peak=-1;
 for(const [i,n] of values.entries())if(n>=.1&&(peak<0||n>values[peak]))peak=i;
 let start=peak;
 while(start>0&&values[start-1]>=.1)start--;
 return {values,peak,start};
}

export function exitCSV(r,lane,ref){
 const trial=isExitTrial(ref);
 const rows=[['Дорожка','Круг','До вылета, мс','От старта, м','Скорость, км/ч','Газ, %',
  'Подъём от тяги, мм','Ход флажка, мм','Накопленная боковая перегрузка, % порога','Тормоз, %','Чок','Причина']];
 const num=(v,n=3)=>v.toFixed(n).replace('.',',');
 if(trial)rows[0].push(ref.condition?'Условие на входе в расчёт':'Расчёт полного хода, мс','Расчёт скорости, км/ч','Расчёт газа, %',
  'Расчёт подъёма, мм','Расчёт перегрузки, % порога','Опережение записи, см','Состояние в расчёте');
 else if(ref)rows[0].push('Чистый круг','Скорость сравнения, км/ч','Газ сравнения, %','Разница скорости, км/ч','Разница газа, п. п.');
 // Preserve the column positions in all three earlier CSV layouts.
 rows[0].push('Задние шины, км/ч','Пробуксовка, км/ч');
 if(ref)rows[0].push(...(trial?['Расчёт шин, км/ч','Расчёт пробуксовки, км/ч']:
  ['Шины сравнения, км/ч','Пробуксовка сравнения, км/ч']));
 rows[0].push('Команда мотора, %','Запрос тяги, % от предела зацепа');
 if(trial)rows[0].push('Расчёт команды мотора, %','Расчёт запроса тяги, % от предела зацепа');
 function demand(row,trace,i){
  if(trace.power[i]==null)row.push('','');
  else row.push(num(100*trace.power[i]),num(100*trace.request[i]));
 }
 function tyres(row,trace,i){
  const wheel=trace.wheel[i],speed=trace.speed[i];
  if(wheel==null||speed==null)row.push('','');
  else row.push(num(3.6*wheel),num(wheelExcess(speed,wheel)));
 }
 for(let i=0;i<r.speed.length;i++){
  const row=[lane,r.lap[i]||'',num(beforeExit(r,i)),num(r.distance[i]),num(r.speed[i]),
   num(r.gas[i],2),num(r.lift[i]),num(r.depth),num(r.load[i],2),num(r.brake[i],2),r.choke[i],
   i===r.speed.length-1?exitReason(r):''];
  if(trial){
   if(ref.speed[i]==null)row.push('','','','','','','');
   else row.push(ref.condition?ref.title+' · '+ref.initial:ref.ms,num(ref.speed[i]),num(ref.gas[i],2),num(ref.lift[i]),num(ref.load[i],2),
    num(ref.gap[i],2),i===ref.off?'Вылет · '+exitReason(ref):'В пазу');
  }else if(ref){
   if(ref.speed[i]==null)row.push('','','','','');
   else row.push(ref.index,num(ref.speed[i]),num(ref.gas[i],2),num(r.speed[i]-ref.speed[i]),num(r.gas[i]-ref.gas[i],2));
  }
  tyres(row,r,i);
  if(ref)tyres(row,ref,i);
  demand(row,r,i);
  if(trial)demand(row,ref,i);
  rows.push(row);
 }
 return csvRows(rows);
}
