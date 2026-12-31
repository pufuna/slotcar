import {TyreSet} from './wear.js';
import {diameters,measureAt} from './bench-measure.js';
import {seriesClearance} from './technical.js';

// The three sources correspond to the entry, a live stint and an archived
// decision. Never apply the entry limit again to a used pair mid-series.
export function controlCard(car,{session,pilot,record}={}){
 const t=new TyreSet(car.id,car.setup);
 let single=false;
 if(session){
  const pair=session.tyres;
  for(const name of ['leftLoss','rightLoss','clearance','diameter','exposure'])t[name]=pair[name];
 }else if(record){
  const {leftLoss,rightLoss,clearance,diameter,exposure}=record;
  single=![leftLoss,rightLoss].every(Number.isFinite);
  // Before 0.133 reports only recorded the mean. Show one anonymous
  // specimen, never guess which shoulder had more wear.
  const mean=Math.max(0,t.freshRadius-diameter/2);
  Object.assign(t,{clearance,diameter,exposure:exposure??0,
   leftLoss:single?mean:leftLoss,rightLoss:single?mean:rightLoss});
 }else if(pilot?.wear>0){
  t.split=pilot.split??0;
  t.advance(pilot.wear,pilot.exposure);
 }
 const sides=diameters(t);
 const entry=!session&&!record&&!pilot;
 const blade=measureAt(t,'frame',seriesClearance*1000,true);
 return {pair:t,single,entry,blade,sides,ok:record?!record.dsq:!car.kit.issues.length,
  used:!!(session||record||pilot?.wear),damage:session?.damage??pilot?.damage};
}

// The opening is intentionally wider than the largest tyre. Only a
// seated micrometer can report a contact reading.
export function toolReading(data,mode,seated){
 if(mode==='deck')return null;
 if(mode==='frame')return {...data.blade,insert:seated};
 if(mode!=='left'&&mode!=='right'||data.single&&mode==='right')return null;
 return measureAt(data.pair,mode,seated?undefined:data.sides[mode]+3000);
}
