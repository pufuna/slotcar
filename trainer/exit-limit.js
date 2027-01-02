import {dt} from './simulation.js';
import {pressSnapshot} from './exit-trial.js';
import {csvRows} from './results.js';

// The ordinary force plot and movie still use exactly half a second.
// Retain a longer approach only for the last solo exit on each lane.
const approaches=new WeakMap();
const epsilon=1e-8;
export function rememberApproach(report,r){
 const available=s=>Math.round((r.at-s.clock)/dt);
 const seed=r.starts?.find(s=>available(s)<=r.count);
 if(!seed)return;
 const count=available(seed),size=r.gas.length;
 if(count<2)return;
 const copy=name=>Float64Array.from({length:count},(_,i)=>r[name][(r.next+size-count+i)%size]);
 const rolling=copy('rolling'),gas=copy('gas');
 const length=rolling.at(-1)-rolling[0];
 if(length<.01||Math.max(...gas)<=50+epsilon)return;
 // A driver waiting at rest could have changed the trigger several
 // times in one place. A distance replay cannot recover that timing.
 for(let i=1;i<count;i++)if(rolling[i]-rolling[i-1]<=epsilon)return;
 approaches.set(report,{seed,length,rolling,gas,brake:copy('brake'),choke:copy('choke'),
  speed:copy('speed'),distance:copy('distance'),wheel:copy('wheel'),power:copy('power')});
}

// One input per physics step. The first step at or beyond the point
// carries the new command. Use cumulative travel across the timing line,
// not lap distance or the distance spun up on the rear axle.
function replay(a,percent,control){
 const {seed,rolling,gas,brake,choke}=a;
 const car=pressSnapshot(seed),steps=[];
 const last=gas.length-1,origin=rolling[0];
 const close=(x,y)=>Math.abs(x-y)<epsilon;
 let i=0,off=null,changed=false,valid=true;
 function observe(s,clear,lateral){
  if(clear||lateral)off={clear,lateral};
  if(control&&(!close(s.v*3.6,a.speed[i])||!close(s.wheelSpeed,a.wheel[i])||
   !close(s.throttle,a.power[i])||!close(s.s,a.distance[i])||!close(s.rollTravel,rolling[i])))valid=false;
 }
 // A low end stop can strand a car before the next trigger point.
 // Bound the total calculation too, even on a very slow climb.
 for(let tick=0;tick<(control?gas.length:6/dt);tick++){
  if(control)i=tick;
  else while(i<last&&car.rollTravel+epsilon>=rolling[i+1])i++;
  const target=Math.min(gas[i],percent);
  if(target<gas[i])changed=true;
  const point={at:car.rollTravel-origin,s:car.s,speed:car.v*3.6,gas:target,
   time:tick*dt,brake:brake[i],choke:choke[i],source:i};
  steps.push(point);
  car.tick(target/100,brake[i]/100,choke[i],observe);
  if(!valid)return null;
  if(off||i===last)return {steps,off,changed,status:off?'off':'reached'};
  if(!car.v&&!target&&car.rollTravel+epsilon<rolling[i+1])return {steps,changed,status:'stopped'};
 }
 return {steps,changed,status:'timeout'};
}

function prepare(a,report){
 const reference=replay(a,100,true);
 if(!reference?.off||reference.steps.length!==a.gas.length||
    reference.off.clear!==report.clear||reference.off.lateral!==report.lateral)return null;
 const {steps}=reference;
 const end=steps.length-1;
 const marks=[{index:0,label:'Начало'}];
 let lift=-1,press=-1;
 for(let i=1;i<=end;i++){
  if(!steps[i].gas&&steps[i-1].gas){lift=i;press=-1}
  if(steps[i].gas&&!steps[i-1].gas)press=i;
 }
 if(lift>0&&lift<end)marks.push({index:lift,label:'Сброс'});
 if(press>0&&press<end)marks.push({index:press,label:lift>0?'Снова газ':'Подача газа'});
 marks.push({index:end,label:'Место вылета'});
 // A 55% stop can arrive as 55.00000000000001 after conversion
 // from the normalised trigger. Keep the command samples untouched.
 const raw=Math.max(...a.gas);
 const peak=Math.abs(raw-Math.round(raw))<epsilon?Math.round(raw):raw;
 return {reference,marks,length:a.length,peak,compare(percent){
  if(!Number.isInteger(percent)||percent<50||percent>100)throw new RangeError('Throttle limit');
  if(percent>=peak)return reference;
  return replay(a,percent,false);
 }};
}

export function limitPlan(report){
 const a=approaches.get(report);
 if(!a)return null;
 if(a.plan===undefined)a.plan=prepare(a,report);
 return a.plan;
}

// Speeds in both columns refer to the entry into a step. Never fill
// a missing marker with the last known speed after an earlier release.
export function limitMarks(plan,trial){
 return plan.marks.map(({index,label})=>{
  const actual=plan.reference.steps[index],other=trial.steps.find(p=>p.source>=index);
  return {label,actual,other};
 });
}

export function limitCSV(plan,percent,lane){
 const rows=[['Дорожка','Вариант','Предел газа, %','Время, мс','Путь, м','От старта, м',
  'Отметка команды в записи, м','Скорость до команды, км/ч','Газ, %','Тормоз, %','Чок','Итог']];
 const n=(v,k=3)=>v.toFixed(k).replace('.',',');
 const finish={off:'Вылет',reached:'В пазу у отметки',stopped:'Остановка',timeout:'Лимит времени'};
 for(const [name,limit,run] of [['Запись','',plan.reference],['Расчёт',percent,plan.compare(percent)]]){
  for(const p of run.steps)rows.push([lane,name,limit,n(p.time*1000),n(p.at),n(p.s),
   n(plan.reference.steps[p.source].at),n(p.speed),n(p.gas,2),n(p.brake,2),p.choke,
   p===run.steps.at(-1)?finish[run.status]:'']);
 }
 return csvRows(rows);
}
