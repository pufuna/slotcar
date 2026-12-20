import {armatureLabel} from './equipment.js';
import {choices,tunedProfile} from './setup.js';

// An experiment changes one catalogue choice. Related fields may appear or
// disappear on a different motor, but never silently retune the ESC or car.
const fields=['segments','timing','unit','wire9','arm','can','motor','airGap','rotor','arm12','spring'];
const linked={
 unit:['measuredKv','wire9'],arm12:['motor','timing'],
 can:['arm12','motor','timing'],rotor:['segments']
};
const text=v=>String(v).replace('.',',');
function label(key,value,option,car){
 const name=option[2]?.[option[1].indexOf(value)]??text(value);
 switch(key){
  case 'segments':return 'Сегменты · '+value;
  case 'timing':return 'Опережение · '+name;
  case 'airGap':return 'Зазор · '+name;
  case 'rotor':return 'Якорь · '+armatureLabel(car.kit.armature);
  case 'spring':return 'Пружина · '+name.split(' · ')[0];
  case 'wire9':return '9T · '+name;
  case 'motor':return name.replace(' · база','');
  default:return name;
 }
}

function candidates(player,russian){
 const {id,tyres,setup,shell}=player;
 const options=choices(id,setup),seen=new Set([player.setupKey]);
 const groups=[];
 for(const field of fields){
  const option=options[field];
  if(!option||field==='motor'&&!player.kit.coil)continue;
  const list=[];
  for(const value of option[1]){
   if(value===setup[field])continue;
   const values={...setup,[field]:value};
   if(field==='unit')delete values.measuredKv; // A measurement belongs to a specific motor.
   const car=tunedProfile(id,tyres,values,shell);
   if(car.setup[field]!==value||seen.has(car.setupKey)||russian&&car.kit.issues.length)continue;
   const keys=new Set([...Object.keys(setup),...Object.keys(car.setup)]);
   if([...keys].some(k=>k!==field&&car.setup[k]!==setup[k]&&!linked[field]?.includes(k)))continue;
   seen.add(car.setupKey);
   const name=field==='unit'?car.kit.name:label(field,value,option,car);
   list.push({code:field+'='+value,field,car,name,original:field==='unit'?player.kit.name:label(field,setup[field],option,player)});
  }
  if(list.length)groups.push(list);
 }
 // Interleave the axes so the first few grid places show different changes.
 const out=[];
 for(let i=0;groups.some(g=>g[i]);i++)for(const g of groups)if(g[i])out.push(g[i]);
 return out;
}

const cache=new WeakMap();
export function motorTrials(player,russian=false){
 let sets=cache.get(player);
 if(!sets){sets=new Map();cache.set(player,sets)}
 const ru=!!russian;
 if(!sets.has(ru))sets.set(ru,candidates(player,ru));
 return sets.get(ru);
}
export function motorTrial(player,index,russian,code){
 const list=motorTrials(player,russian);
 return list.length?list.find(item=>item.code===code)??list[index%list.length]:null;
}
