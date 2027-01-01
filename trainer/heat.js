// Same 240 Hz model on each machine. Only batches of driver inputs are sent.
// Live heats process complete ticks through HeatQueue.
import {classes} from './classes.js';
import {slots,centreOut} from './lanes.js';
import {venues} from './track.js';
export const lengths=[0,5,10,20];
export function validHeat(o){
 const venue=venues.find(v=>v.id===o?.course),n=slots(venue);
 return !!venue&&classes.some(c=>c.id===o.model)
  &&(o.model==='prod32'?['black','colour'].includes(o.tyres):o.tyres===undefined)
  &&lengths.includes(o.laps)&&Array.isArray(o.lanes)&&o.lanes.length>=2&&o.lanes.length<=n
  &&new Set(o.lanes).size===o.lanes.length&&o.lanes.every(i=>Number.isInteger(i)&&i>=0&&i<n);
}
export function nextLane(used,n=8){
 return centreOut(n).map(k=>n-k).find(i=>!used.includes(i));
}
const validGas=v=>Number.isFinite(v)&&v>=0&&v<=1;
export function validInput(data,steps=false){
 if(!Array.isArray(data)||data.length!==4)return false;
 const [n,gas,brake,choke]=data;
 if(!Number.isInteger(n)||n<1||n>60||!validGas(brake)||
    !Number.isInteger(choke)||choke<0||choke>6)return false;
 if(!Array.isArray(gas))return validGas(gas);
 if(steps!==true||n<2||n>4||gas.length!==n)return false;
 for(let i=0;i<n;i++)if(!validGas(gas[i]))return false;
 return true;
}
export function applyInput(car,data,limit,elapsed){
 if(!car||!validInput(data)||car.clock>elapsed+1||car.finish!=null)return false;
 const [n,gas,brake,choke]=data;
 for(let i=0;i<n;i++){
  car.tick(gas,brake,choke);
  if(limit&&car.laps.length>=limit){
   // Elapsed from the green light, including the reaction and any deslots.
   car.finish=car.lapStart;break;
  }
 }
 return true;
}
export function standings(cars){
 return [...cars].sort((a,b)=>{
  if(a.finish!=null||b.finish!=null)return (a.finish??Infinity)-(b.finish??Infinity);
  return b.laps.length-a.laps.length||b.s/b.track.length-a.s/a.track.length;
 });
}

// A nickname is a display label. Lane numbers remain the unique identity.
export function nickname(value){
 if(typeof value!=='string')return '';
 return Array.from(value.normalize('NFKC').replace(/[^\p{L}\p{N}_. -]/gu,'').trim().replace(/ +/g,' ')).slice(0,16).join('').trim();
}
export function roster(lanes,names){
 if(!Array.isArray(names)||names.length!==lanes.length||names.some(s=>s!==nickname(s)))throw Error('names');
 return new Map(lanes.map((lane,i)=>[lane,names[i]]));
}
