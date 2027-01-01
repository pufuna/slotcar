import {Session} from './simulation.js';
import {TyreSet} from './wear.js';
import {tunedProfile} from './setup.js';

// The last pair stays on the mat. Earlier ones go into the same car's drawer.
// A number follows the physical pair, never the position of a sorted well.
export const pairNumber=s=>s.pairNumber??1;
export const storedPairs=s=>s.sparePair?[s.sparePair,...(s.olderPairs??[])]:[];
export const pageSize=6;
export function sortedPairs(s,key='recent',reverse=false){
 const pairs=storedPairs(s);
 const hardness={soft:0,stock:1,hard:2};
 const by={diameter:p=>p.diameter,compound:p=>hardness[p.wheels.compound],wear:p=>p.wear}[key];
 if(by)pairs.sort((a,b)=>(reverse?-1:1)*(by(a)-by(b)));
 else if(reverse)pairs.reverse();
 return pairs;
}

// A later trial fit must use the current axle, final drive and body.
function removedPair(s){
 const {id,tyres,setup:{frame,rim,compound,treatment,clearance}}=s.car;
 const {seconds,exposure,split,surfaceAge}=s.tyres;
 const {freshRadius,leftLoss,rightLoss,clearance:remaining,initial}=s.tyres;
 return {number:pairNumber(s),diameter:2*(freshRadius-Math.max(leftLoss,rightLoss)),wear:1-remaining/initial,
  id,frame,tyres,wheels:{rim,compound,treatment,clearance},seconds,exposure,split,surfaceAge,wheelTravel:s.wheelTravel};
}
export function spareFit(s,pair=s.sparePair){
 const {id,setup,shell}=s.car;
 if(!pair||id!==pair.id||setup.frame!==pair.frame||
    pair!==s.sparePair&&!s.olderPairs?.includes(pair))return null;
 const profile=tunedProfile(id,pair.tyres,{...setup,...pair.wheels},shell);
 const tyres=new TyreSet(id,profile.setup);
 tyres.split=pair.split;
 tyres.advance(pair.seconds,pair.exposure);
 tyres.surfaceAge=pair.surfaceAge;
 tyres.advance(0);
 return {profile,tyres,pair,wheelTravel:pair.wheelTravel};
}

// Swapping even two identical sets is a physical replacement, not a cut
// or a new treatment on the pair already installed.
export function changePair(s,spare=false){
 if(s.out||s.loose)return null;
 const fit=spare?spareFit(s,spare===true?s.sparePair:spare):{profile:s.car,tyres:new TyreSet(s.car.id,s.car.setup)};
 return fit?refitPractice(s,fit.profile,{installed:fit}):null;
}

// Decisions shared by the preview and the actual solo bench. The existing
// wear model has a single index for the gear pair and for the two motor
// bearings. Treat these as matched sets. See SERVICE.md for assumptions.
export function refitPlan(current,profile,renew=false){
 const a=current.car.setup,b=profile.setup;
 const changed=(...keys)=>keys.some(k=>a[k]!==b[k]);
 const fresh=new TyreSet(profile.id,b);
 if(current.car.id!==profile.id||changed('frame'))return {restart:true,tyres:fresh};
 const t=current.tyres;
 const diameter=changed('clearance');
 // A lathe cannot add rubber. Both sides must still reach the new radius.
 const replace=current.car.tyres!==profile.tyres||changed('rim','compound')||
  diameter&&fresh.freshRadius>t.freshRadius-Math.max(t.leftLoss,t.rightLoss)+1e-9;
 const cut=diameter&&!replace,treat=changed('treatment');
 // Only an already treated, used pair can be refreshed. Switching sets,
 // applying a different treatment or fitting new wheels has its own age.
 renew=renew&&!replace&&!treat&&a.treatment==='sticky'&&t.surfaceAge>0;
 if(!replace){
  fresh.split=cut?0:t.split;
  fresh.advance(t.seconds,cut?0:t.exposure);
  fresh.surfaceAge=treat||renew?0:t.surfaceAge;
  fresh.advance(0);
 }
 const motor=changed('drive','unit','can')||
  !!current.car.kit?.armature?.zhb!==!!profile.kit?.armature?.zhb;
 const rotor=!motor&&changed('rotor','arm12','arm','motor','shaft');
 const bearings=!motor&&changed('driveSeat','coverSeat','shaft');
 const carbon=!motor&&changed('carbon');
 const gears=changed('pinion','spur','cut','module');
 return {tyres:fresh,replace,cut,treat,renew,motor,rotor,bearings,carbon,gears};
}

// Rebuild profile-dependent loads, contact patches and inertia. Put the
// car down at rest on its original mark. Keep the actual lap arrays, which
// also own the progress cursor in the pilot's log.
export function refitPractice(current,profile,{installed=null,renew=false}={}){
 const p=refitPlan(current,profile,renew);
 if(p.restart)return null;
 const s=new Session(current.index,profile,current.course,current.contact.lane);
 for(const key of ['clock','started','s','laps','lapStart','lapOffs','offs','impacts',
   'otherLanes','otherLaps','rollTravel','driveTravel','wheelTravel','axleScrub','preciseGate','splitBed','dynamicLift','roundShoulder']){
  if(key in current)s[key]=current[key];
 }
 s.damage={...current.damage};
 s.tyres=installed?.tyres??p.tyres;
 if(installed||p.replace){
  const stored=storedPairs(current);
  const pair=installed?.pair;
  if(pair&&!stored.includes(pair))return null;
  s.pairNumber=pair?.number??stored.length+2;
  s.olderPairs=stored.filter(other=>other!==pair);
  s.wheelTravel=installed?.wheelTravel??0;
  s.sparePair=removedPair(current);
 }else if(current.sparePair){
  s.sparePair=current.sparePair;
  s.olderPairs=current.olderPairs;
  s.pairNumber=pairNumber(current);
 }
 const m=s.mechanics={...current.mechanics};
 if(p.motor)m.bearing=m.collector=m.carbon=m.motorTurns=0;
 else{
  s.motorTemp=current.motorTemp;
  if(p.rotor)m.collector=m.motorTurns=0;
  if(p.carbon)m.carbon=0;
  if(p.bearings)m.bearing=0;
 }
 if(p.gears)m.gear=0;
 if(p.gears||p.motor)m.motorSeat=0;
 return s;
}
