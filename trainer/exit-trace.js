import {dt} from './simulation.js';
import {bladeTravel} from './motion.js';
import {lapSetup} from './lap-setup.js';
import {csvRows} from './results.js';

// The moving window belongs to a physical run. Only the last completed
// incident follows the lane's lap array across a transfer or a refit.
// Never attach samples to a Session, a network message or a saved lap.
const windows=new WeakMap(),reports=new WeakMap();
const size=1+Math.round(.5/dt);
const fields=['distance','lap','speed','gas','lift','load','brake','choke'];
export const lastExit=laps=>reports.get(laps);
export const breakExitTrace=s=>windows.delete(s);

export function recordExit(s,clear,lateral){
 let r=windows.get(s);
 if(!r){
  r={next:0,count:0};
  for(const name of fields)r[name]=new Float64Array(size);
  windows.set(s,r);
 }
 if(s.clock-r.at>1.5*dt||s.clock<=r.at)r.next=r.count=0;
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
 if(!clear&&!lateral)return;
 const report={clear,lateral,depth:1000*bladeTravel(s.car),setup:lapSetup(s.car).key,
  temperature:s.motorTemp,clearance:s.tyres.clearance};
 for(const name of fields){
  const values=report[name]=new Float64Array(r.count);
  for(let j=0;j<r.count;j++)values[j]=r[name][(r.next+size-r.count+j)%size];
 }
 reports.set(s.laps,report);
 r.count=r.next=0;
}

export const exitReason=r=>r.clear?(r.lateral?'Подъём флажка и боковая перегрузка':'Подъём флажка от тяги'):'Боковая перегрузка';
export const beforeExit=(r,i)=>(r.gas.length-1-i)*dt*1000;
export function exitCSV(r,lane){
 const rows=[['Дорожка','Круг','До вылета, мс','От старта, м','Скорость, км/ч','Газ, %',
  'Подъём от тяги, мм','Ход флажка, мм','Накопленная боковая перегрузка, % порога','Тормоз, %','Чок','Причина']];
 const num=(v,n=3)=>v.toFixed(n).replace('.',',');
 for(let i=0;i<r.speed.length;i++)rows.push([lane,r.lap[i]||'',num(beforeExit(r,i)),num(r.distance[i]),num(r.speed[i]),
  num(r.gas[i],2),num(r.lift[i]),num(r.depth),num(r.load[i],2),num(r.brake[i],2),r.choke[i],
  i===r.speed.length-1?exitReason(r):'']);
 return csvRows(rows);
}
