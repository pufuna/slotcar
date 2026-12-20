import {mass,reflected} from './reaction.js';
import {omoDelta} from './wing-plate.js';
import {lips,wingFrame} from './wing-spec.js';
import {flexiDelta} from './production-kit.js';
import {plateDelta,plateMoment} from './fr4.js';
import {productionFrameClass,salon12} from './frame-family.js';
import {airflow,wingChoice,resolveShell} from './aero.js';
import {technicalChecks} from './technical.js';
import {raceProfile} from './classes.js';
import {equipment,hardwareChoices,frameDrive} from './equipment.js';
import {wheelChoices,wheelKit} from './wheel-kit.js';
import {gearChoices} from './gearing.js';
import {ballastPlan,splitOptions,scales} from './ballast.js';
import {drives,guideArm} from './drive.js';
import {setback} from './rubber.js';

export function choices(id,values={}){
 return {
  ...hardwareChoices(id,values),...gearChoices(id,values),
  ...(!productionFrameClass(id)||values?.drive==='bldc'||id==='prod24'&&(values?.can==='ps16'||['hand','ps'].includes(values?.arm12))?{}:{motor:['Характер обмотки',['stock','torque','rpm'],['Стандарт','Тяговый','Оборотистый']]}),
  flex:id==='junior24'?['Жёсткость шасси',['stock'],['По конструкции рамы']]:['Жёсткость шасси',['stock','soft','hard'],['Средняя','Гибкое','Жёсткое']],
  ...wheelChoices(id),wing:wingChoice(id),
  ...(id==='g7'?{spoiler:['Передний спойлер',lips,lips.map(x=>String(x).replace('.',',')+' мм')]}:{}),
  ballast:['Балласт, г',[0,1,2,3,4,5,6]],position:['Расположение',['middle','front','rear'],['По центру','К токосъёмнику','К задней оси']],
  bias:splitOptions(values?.ballast)
 };
}
// Transfer the X-12 shaft torque and back-EMF curves, not the larger
// car's road speed. hzPerMetre is revolutions per metre at the stock
// gearing. The two profiles use different tyre diameters and weights.
function salonBase(base){
 const motor=raceProfile('prod24'),q=drives.es32.hzPerMetre/drives.prod24.hzPerMetre;
 const pull=q*mass.prod24/mass.es32;
 const curve=({power,emf})=>({power:power*pull,emf:emf*pull*q});
 return {...base,...curve(motor),braking:motor.braking*pull*q,
  topEnd:{...motor.topEnd,...curve(motor.topEnd)}};
}

export function tunedProfile(id,tyres,values={},shape=0){
 let base=raceProfile(id,tyres);
 if(!base)return;
 const setup={},suffix=[];
 const family=hardwareChoices(id).frame[1];
 // Preserve the original C95 default for brushless presets without a frame.
 const standard=id==='prod24'&&values?.drive==='bldc'?'c95':family[0];
 const requested=family.includes(values?.frame)?values.frame:standard;
 const drive=values?.drive==null?frameDrive(id,requested)??'dc':values.drive==='bldc'?'bldc':'dc';
 const fits=f=>!frameDrive(id,f)||frameDrive(id,f)===drive;
 const frame=fits(requested)?requested:fits(standard)?standard:family.find(fits);
 values={...values,frame,drive};
 for(const [key,[,options]] of Object.entries(choices(id,values))){
  const value=options.find(v=>String(v)===String(values?.[key]))??options[0];
  setup[key]=value;
  if(value!==options[0]&&(key!=='position'||setup.ballast))suffix.push(key+'-'+value);
 }
 // The historic record keys put the pinion and spur before the motor.
 const order=k=>k.startsWith('pinion-')?0:k.startsWith('spur-')?1:2;
 suffix.sort((a,b)=>order(a)-order(b));
 const {pinion,spur,motor,compound,flex,clearance,ballast}=setup;
 const wheels=wheelKit(id,setup);
 const d=drives[id],ratio=spur/pinion,q=ratio/d.ratio*wheels.ratio;
 const salon=salon12(id,frame);
 if(salon)base=salonBase(base);
 const kit=equipment(id,setup,{...base,hzPerMetre:d.hzPerMetre});
 // A given X-12 armature has the same physical inertia in both cars.
 if(salon)kit.inertiaRatio*=mass.prod24/mass.es32*(d.hzPerMetre/drives.prod24.hzPerMetre)**2;
 kit.lead=ballastPlan(id,setup);
 const weight=mass[id]+ballast+kit.grams+wheels.grams,light=mass[id]/weight;
 const shell=resolveShell(id,shape);
 const wind=airflow(id,setup,shell,weight);
 if(shell)suffix.push('shell-'+shell);
 kit.checks=technicalChecks(id,setup,kit,wheels,wind);
 kit.issues=kit.checks.flatMap(row=>row.issue?[row.issue]:[]);
 const effective=mass[id]/(weight+wheels.inertia);
 const torque=motor==='torque'?1.09:motor==='rpm'?.93:1;
 const rpm=motor==='torque'?.94:motor==='rpm'?1.09:1;
 const rubber=compound==='soft'?1.045:compound==='hard'?.962:1;
 const bend=flex==='soft'?1.018:flex==='hard'?.986:1;
 const forward=kit.lead?.share??.43;
 const board=kit.board;
 const boardShare=board?(setback[id]+board.x/1000)/(setback[id]+guideArm(id,frame)):.43;
 // Difference in the moment of the plates about the rear axle, in
 // grams carried by the guide. The reference already supports 43%.
 // On M531R the guide moves back on the blank while the fixed masses
 // stay at their axle stations. Account for the new support span first.
 const omo=id==='g7'&&frame==='m531r';
 const flexi=id==='prod24'&&frame==='flexi2';
 const plateLoad=omo?
  (.43*mass.g7*(wingFrame('wide').lead-wingFrame(frame).lead)+omoDelta.moment)/wingFrame(frame).lead-.43*omoDelta.grams:
  flexi?(flexiDelta.moment*.001+setback[id]*flexiDelta.grams)/(setback[id]+guideArm(id,frame))-.43*flexiDelta.grams:
  id==='junior24'&&frame==='kolhoza'?
  (plateMoment*.001+setback[id]*plateDelta)/(setback[id]+guideArm(id,frame))-.43*plateDelta:0;
 const height=4*base.scale;
 const frameHeight=omo?omoDelta.vertical-height*omoDelta.grams:
  flexi?flexiDelta.vertical-height*flexiDelta.grams:0;
 const pitchHeight=height+(((kit.lead?.height??height)-height)*ballast+frameHeight)/weight;
 // The reference acceleration already includes the stock armature.
 // Reflect the change in rotary inertia through the square of the gearing.
 const {brushed:dc,brushless:bl}=reflected;
 const inertia=kit.armature||salon?(1+dc)/(1+dc*kit.inertiaRatio*q*q):
  kit.can?.inertiaRatio?(1+dc*q*q)/(1+dc*kit.inertiaRatio*q*q):
  kit.bell?(1+bl)/(1+bl*kit.bell.inertiaRatio*q*q):1;
 // The ESC changes the braking circuit, independently of the gas ramp.
 // Use a lower reference brake on outrunners with a weak Kv dependence;
 // gearbox and tyre effects are already included in q and inertia.
 const regen=kit.brushless ? .76*Math.max(.84,Math.min(1.09,1/Math.sqrt(kit.rpm))):1;
 const a=q*torque*effective*kit.torque*inertia,b=a*q/(rpm*kit.rpm);
 const out={...base,setup,kit,shell,wind,damageEnabled:true,setupKey:suffix.length?'-t1-'+suffix.join('-'):'',
  weight,pitchHeight,ratio,wheels,rollout:2*Math.PI*wheels.radius/ratio,
  power:base.power*a,emf:base.emf*b,braking:base.braking*(kit.brushless?effective*q*q*inertia*regen*kit.brakeScale:b),
  grip:base.grip*kit.stability*rubber*bend*wheels.grip*(1+(.8-clearance)*.06),
  aero:base.aero*rubber*light*(1+(.8-clearance)*.28)*wind.lift,
  guideShare:.43+(plateLoad+(boardShare-.43)*(board?.delta??0)+(forward-.43)*ballast-.43*wheels.grams+(kit.brushless?.95-.28*kit.bell.grams:0)-.28*(kit.can?.grams??0)
   +(kit.brace?(kit.brace.share-.43)*kit.brace.grams:0))/weight,
  releaseLimit:(base.releaseLimit??.006)*(flex==='soft'?.90:flex==='hard'?1.12:1)};
 out.balance=scales(out);
 if(base.topEnd)out.topEnd={...base.topEnd,power:base.topEnd.power*a,emf:base.topEnd.emf*b};
 return out;
}
