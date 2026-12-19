import {raceProfile} from './classes.js';
import {drives} from './drive.js';

// Provisional club equipment and masses (g), independent of class regulations.
const mass={es24:67,es32:54,prod24:92,prod32:68,f132:57};
export function choices(id){
 const {pinion:p,spur:s}=drives[id];
 return {
  pinion:['Пиньон',[p,p-1,p+1]],spur:['Ведомая шестерня',[s,s-2,s-1,s+1,s+2]],
  motor:['Мотор',['stock','torque','rpm'],['Стандарт','Тяговый','Оборотистый']],
  flex:['Жёсткость шасси',['stock','soft','hard'],['Средняя','Гибкое','Жёсткое']],
  compound:['Состав шин',['stock','soft','hard'],['Средний','Мягкий','Жёсткий']],
  clearance:['Клиренс, мм',[.8,.6,.7,.9,1]],
  ballast:['Балласт, г',[0,2,4,6]],position:['Расположение',['middle','front','rear'],['По центру','К токосъёмнику','К задней оси']]
 };
}
export function tunedProfile(id,tyres,values={}){
 const base=raceProfile(id,tyres);
 if(!base)return;
 const setup={},suffix=[];
 for(const [key,[,options]] of Object.entries(choices(id))){
  const value=options.find(v=>String(v)===String(values?.[key]))??options[0];
  setup[key]=value;
  if(value!==options[0]&&(key!=='position'||setup.ballast))suffix.push(key+'-'+value);
 }
 const {pinion,spur,motor,compound,flex,clearance,ballast,position}=setup;
 const d=drives[id],ratio=spur/pinion,q=ratio/d.ratio;
 const weight=mass[id]+ballast,light=mass[id]/weight;
 const torque=motor==='torque'?1.09:motor==='rpm'?.93:1;
 const rpm=motor==='torque'?.94:motor==='rpm'?1.09:1;
 const rubber=compound==='soft'?1.045:compound==='hard'?.962:1;
 const bend=flex==='soft'?1.018:flex==='hard'?.986:1;
 const forward=position==='front'?.78:position==='rear'?.1:.43;
 const a=q*torque*light,b=a*q/rpm;
 const out={...base,setup,damageEnabled:true,setupKey:suffix.length?'-t1-'+suffix.join('-'):'',
  weight,ratio,rollout:2*Math.PI*d.radius*d.scale*1000/ratio,
  power:base.power*a,emf:base.emf*b,braking:base.braking*b,
  grip:base.grip*rubber*bend*(1+(.8-clearance)*.06),
  aero:base.aero*rubber*light*(1+(.8-clearance)*.28),
  guideShare:.43+(forward-.43)*ballast/weight,
  releaseLimit:(base.releaseLimit??.006)*(flex==='soft'?.90:flex==='hard'?1.12:1)};
 if(base.topEnd)out.topEnd={...base.topEnd,power:base.topEnd.power*a,emf:base.topEnd.emf*b};
 return out;
}
