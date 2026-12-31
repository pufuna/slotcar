import {racePaint} from './paint.js';
import {entryNumber} from './ru-race.js';
import {youthEvent} from './youth.js';
import {technicalChecks} from './technical.js';
import {tunedProfile} from './setup.js';

// A mixed field registers children by participant number, never by lane,
// qualifying seed or the name of an opponent. Youth seasons run separately.
export function childEntry(config,id){
 return config.russian&&config.model==='prod32'&&
  (youthEvent(config.career?.category)||!!config.juniors?.includes(entryNumber(config,id)));
}

// §2.3.13. Select from the provisional classification across ALL groups.
// A model in both top eights is inspected once. A subsequent exclusion
// changes official places but cannot change who was called to the desk.
export function postRace(series,sessions,ranked){
 const {config,pilots}=series;
 if(!series.done||config.model!=='prod32'||!config.russian||series.inspection)return;
 let children=0;
 const records=[];
 for(const [i,{id,name}] of ranked.entries()){
  const child=childEntry(config,id)?++children:null;
  if(i>=8&&!(child&&child<=8))continue;
  const s=sessions[id],spec=config.opponents?.[id]??config;
  const car=s.car.kit?s.car:tunedProfile(config.model,spec.tyres,spec.setup,spec.shell);
  const {kit,setup,wheels,wind,tyres,shell}=car;
  const checks=technicalChecks(config.model,setup,kit,wheels,wind,true);
  const dsq=checks.some(c=>c.issue);
  if(dsq)pilots[id].dsq=true;
  records.push({id,name,entry:entryNumber(config,id),overall:i+1,child,dsq,checks,
   clearance:s.tyres.clearance,diameter:s.tyres.diameter,lane:pilots[id].history.at(-1).lane,
   leftLoss:s.tyres.leftLoss,rightLoss:s.tyres.rightLoss,exposure:s.tyres.exposure,
   setup:{...setup},tyres,shell,paint:s.raceColour??racePaint(series,id)});
 }
 series.inspection={course:config.course,children,records};
}
