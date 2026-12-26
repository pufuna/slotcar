import {Session} from './simulation.js';
import {TyreSet} from './wear.js';

// Decisions shared by the preview and the actual solo bench. The existing
// wear model has a single index for the gear pair and for the two motor
// bearings. Treat these as matched sets. See SERVICE.md for assumptions.
export function refitPlan(current,profile){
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
 if(!replace){
  fresh.split=cut?0:t.split;
  fresh.advance(t.seconds,cut?0:t.exposure);
  fresh.surfaceAge=treat?0:t.surfaceAge;
  fresh.advance(0);
 }
 const motor=changed('drive','unit','can')||
  !!current.car.kit?.armature?.zhb!==!!profile.kit?.armature?.zhb;
 const rotor=!motor&&changed('rotor','arm12','arm','motor','shaft');
 const bearings=!motor&&changed('driveSeat','coverSeat','shaft');
 const carbon=!motor&&changed('carbon');
 const gears=changed('pinion','spur','cut','module');
 return {tyres:fresh,replace,cut,treat,motor,rotor,bearings,carbon,gears};
}

// Rebuild profile-dependent loads, contact patches and inertia. Put the
// car down at rest on its original mark. Keep the actual lap arrays, which
// also own the progress cursor in the pilot's log.
export function refitPractice(current,profile){
 const p=refitPlan(current,profile);
 if(p.restart)return null;
 const s=new Session(current.index,profile,current.course,current.contact.lane);
 for(const key of ['clock','started','s','laps','lapStart','lapOffs','offs','impacts',
   'otherLanes','otherLaps','rollTravel','driveTravel','wheelTravel','axleScrub','preciseGate']){
  if(key in current)s[key]=current[key];
 }
 s.damage={...current.damage};
 s.tyres=p.tyres;
 if(p.replace)s.wheelTravel=0;
 const m=s.mechanics={...current.mechanics};
 if(p.motor)m.bearing=m.collector=m.carbon=m.motorTurns=0;
 else{
  s.motorTemp=current.motorTemp;
  if(p.rotor)m.collector=m.motorTurns=0;
  if(p.carbon)m.carbon=0;
  if(p.bearings)m.bearing=0;
 }
 if(p.gears)m.gear=0;
 return s;
}
