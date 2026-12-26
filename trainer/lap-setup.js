// Practice reuses the same lap arrays when the driver changes a part,
// puts the car away or revisits a lane. Keep a small immutable setup
// snapshot per profile, separate from saved results and network packets.
const profiles=new WeakMap(),crossings=new WeakMap(),bests=new WeakMap();

const anonymous={};
let sequence=0;
export function lapSetup(car=anonymous){
 let spec=profiles.get(car);
 if(!spec){
  const {id,tyres,setupKey,setup,kit,shell}=car;
  spec={key:JSON.stringify([id,tyres,setupKey]),id,tyres,shell,frame:kit?.frame,
   motor:kit?.name,parts:setup&&{...setup}};
  profiles.set(car,spec);
 }
 return spec;
}
export function recordSetup(lap,car){crossings.set(lap,{spec:lapSetup(car),order:++sequence})}
export const setupAtLine=(lap,car)=>crossings.get(lap)?.spec??lapSetup(car);
export const crossingOrder=lap=>crossings.get(lap)?.order??0;

// Each new crossing is examined once, even when the wall display and
// timing panel are both visible. Races without setup tags have one field.
export function setupBest(laps,car){
 let data=bests.get(laps);
 if(!data||data.count>laps.length){
  data={count:0,times:new Map()};bests.set(laps,data);
 }
 while(data.count<laps.length){
  const lap=laps[data.count++];
  if(lap.mixed)continue;
  const key=crossings.get(lap)?.spec.key;
  data.times.set(key,Math.min(data.times.get(key)??Infinity,lap.time));
 }
 return Math.min(data.times.get(undefined)??Infinity,data.times.get(car&&lapSetup(car).key)??Infinity);
}
