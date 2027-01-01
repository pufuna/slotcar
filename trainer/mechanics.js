import {seatOffset,seating} from './mesh-fit.js';
import {thrust} from './axial.js';
import {drives} from './drive.js';

// Wear indices in [0,1] describe condition, not probability of failure.
// Turn budgets and loss coefficients are estimates for the simulator.
// See SERVICE.md for the reference run and limitations.
export const operations={
 oil:{title:'Смазка задней оси',action:'Смазать опоры',seconds:2,keys:['dry']},
 supports:{title:'Опоры задней оси',action:'Заменить опоры',seconds:10,keys:['support','dry']},
 mesh:{title:'Трибка и ведомая',action:'Заменить пару',seconds:8,keys:['gear','motorSeat']},
 bearings:{title:'Подшипники мотора',action:'Заменить подшипники',seconds:12,keys:['bearing']},
 brushes:{title:'Щётки двигателя',action:'Заменить щётки',seconds:5,keys:['carbon'],dc:true},
 collector:{title:'Коллектор',action:'Обслужить коллектор',seconds:15,keys:['collector'],dc:true}
};
export function applicable(car,job){
 return Object.hasOwn(operations,job)&&!(car.kit?.brushless&&operations[job].dc);
}
export function maintenanceDue(state,car){
 for(const job of ['supports','oil','mesh','bearings','brushes','collector']){
  if(applicable(car,job)&&state[operations[job].keys[0]]>=.8)return job;
 }
}
export function overhaul(state,car,job){
 if(!applicable(car,job))return false;
 for(const key of operations[job].keys)state[key]=0;
 return true;
}
// Use the very same operations for a what-if coast test and service.
// New supports already carry lubricant. Never double-count the oil.
export function runningService(s,jobs){
 if(s.out||s.loose||!Array.isArray(jobs)||!jobs.length)return null;
 const next={...s.mechanics};
 for(const job of jobs){
  if(!['oil','supports','bearings'].includes(job))return null;
  if(s.mechanics[operations[job].keys[0]]<=0)return null;
  overhaul(next,s.car,job);
 }
 return next;
}
export function newMechanics(saved){
 const state={axleTurns:0,motorTurns:0,dry:0,support:0,gear:0,bearing:0,carbon:0,collector:0,dustL:0,dustR:0,motorSeat:0};
 if(saved)for(const key of Object.keys(state)){
  const value=saved[key];
  if(key==='motorSeat'){state[key]=seatOffset(value);continue}
  if(Number.isFinite(value)&&value>=0)state[key]=key.endsWith('Turns')?value:Math.min(1,value);
 }
 return state;
}

// Cosmetic coverage on the car, independent of the fitted tyre pair.
// Road pickup follows metres, tyre spray follows the actual loss of
// radius in mm. Add optical depths so splitting a step changes nothing.
export function collectDust(m,metres,lostL,lostR){
 if(!(metres>0))return;
 const road=metres/14000;
 m.dustL=1-(1-m.dustL)*Math.exp(-road-11*Math.max(0,lostL));
 m.dustR=1-(1-m.dustR)*Math.exp(-road-11*Math.max(0,lostR));
}

// Use a snapshot for the desk, drawer and repair preview. The running
// meshes take both live objects directly, with no allocation per frame.
export function displayCondition({damage,mechanics:m},clean=false){
 return {...damage,carbon:m.carbon,collector:m.collector,motorSeat:m.motorSeat,dustL:clean?0:m.dustL,dustR:clean?0:m.dustR};
}

// Integrate actual sponge rotation including slip and de-slot coast.
// No accumulated distance is re-evaluated at the new tyre radius.
export function runGear(state,profile,tyres,travel,current,temp,bent){
 if(travel<=0)return;
 const axle=travel*1000/(Math.PI*tyres.diameter);
 const motor=axle*(profile.ratio??drives[profile.id].ratio);
 const load=Math.min(1,Math.abs(current));
 const hot=Math.max(0,Math.min(1,(temp-35)/50));
 state.axleTurns+=axle;
 state.motorTurns+=motor;
 const dry=state.dry**2;
 const bind=1+2*bent;
 state.dry=Math.min(1,state.dry+axle*(1+.4*load)/330000);
 state.support=Math.min(1,state.support+axle*(1+4*dry)*bind/5600000);
 state.gear=Math.min(1,state.gear+motor*(.45+1.65*load)*(bind+state.support*2+tyres.rub*4)*(1+1.6*seating(state))/7900000);
 const fit=profile.kit?.axial;
 const pressure=fit?.modified?1+.55*thrust(fit,temp)+.20*fit.slip:1;
 state.bearing=Math.min(1,state.bearing+motor*(1+hot*.5+load*.3)*pressure/24000000);
 if(profile.kit?.brushless)return;
 const b=profile.kit?.brushes;
 state.carbon=Math.min(1,state.carbon+motor*(.68+load)*(1+.5*hot)*(b?.carbonRate??1)/3900000);
 state.collector=Math.min(1,state.collector+motor*(.38+load)*(1+hot+state.carbon**2)*(b?.collectorRate??1)/9600000);
}
// Mechanical drag opposes rotation even at zero current. Electrical
// resistance reduces driving and dynamic braking current in both directions.
// The flexible lead bypasses part of the holder/spring current path.
// Only the estimated holder share of carbon wear loss is bypassed.
// Contact with the copper commutator is still required on both sides.
export const contactResistance=(m,shunted=false)=>(shunted?.12:.14)*m.carbon**2+.09*m.collector**2;
export const meshEfficiency=m=>1-.10*m.gear**2-.035*seating(m);
export const binding=(m,v)=>(.17+.038*v)*(m.dry**2+1.5*m.support**2+1.2*m.bearing**2)+(m.motorSeat<0?(.25+.05*v)*seating(m):0);
