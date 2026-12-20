import {brushlessInClubOnly} from './frame-family.js';
import {axialLabel} from './axial.js';
import {brushLabel} from './contacts.js';
import {armatureLabel,arm12Label} from './equipment.js';
import {escLabel} from './esc.js';
import {ballastLabel} from './ballast.js';
import {braceLabel} from './production-kit.js';
import {barLabel} from './torsion.js';
import {raceProfile} from './classes.js';
import {validHeat} from './heat.js';
import {liveryFor,liveries} from './paint.js';
import {gearLabel} from './gearing.js';
import {choices,tunedProfile} from './setup.js';

export const formats={stock:'Равные машины',club:'Своя модель',ru:'Своя модель · российские правила'};
export const limits={any:'Любой мотор',dc:'Только коллекторные',bldc:'Только бесколлекторные'};

export function allowedRoom({format,limit,model}){
 return typeof format==='string'&&typeof limit==='string'&&Object.hasOwn(formats,format)&&Object.hasOwn(limits,limit)&&
  (format!=='stock'||limit==='any')&&!(format==='ru'&&brushlessInClubOnly(model)&&limit==='bldc');
}
export function inspection(opts,profile){
 const issues=opts.format==='ru'?[...profile.kit.issues]:[];
 if(opts.limit!=='any'&&opts.limit!==profile.setup.drive)issues.push(limits[opts.limit]+'.');
 return issues;
}

// Peers exchange catalogue indices, paint and a bounded height field.
// Never accept forces, arbitrary settings, asset URLs or triangle meshes.
// Catalogue order is part of wire protocol 54.
// Append-only SC54 indices. Keep the original F1 rotor codes 0–2,
// the frame and the positions of all later parts in old packets.
const formulaAssemblies=[
 ['h235',2],['h240',2],['s235',2],
 ['h240',4],['h240',6],['h240',10],['h240',24],['s235',4],['s235',6],
 ['h470',2],['s455',2],['s456',2],['s465',2]
];
function wireChoices(id,values){
 const options=choices(id,values);
 if(id==='f132')delete options.segments;
 return options;
}
export function packCar(profile,paint){
 const {id,setup,tyres}=profile;
 return [paint,Number(tyres==='colour'),Number(setup.drive==='bldc'),
  ...Object.entries(wireChoices(id,setup)).map(([key,[,list]])=>
   id==='f132'&&key==='rotor'?formulaAssemblies.findIndex(([r,n])=>r===setup.rotor&&n===(setup.segments??2)):list.indexOf(setup[key]))];
}
export function readCar(opts,data){
 if(!Array.isArray(data)||typeof data[0]!=='string'||!data.slice(1).every(Number.isInteger))throw Error('car');
 const [paint,coloured,bl]=data,id=opts.model;
 const scheme=liveryFor(id,paint);
 if(scheme.id!==paint)throw Error('paint');
 let settings=wireChoices(id,{drive:bl?'bldc':'dc'});
 const values={};
 let i=3;
 // A unit can add a calibration after its own catalogue index.
 // Rebuild the remaining key order whenever a parent selection changes.
 let keys=Object.keys(settings);
 for(let at=0;at<keys.length;at++){
  const key=keys[at];
  const code=data[i++],formula=id==='f132'&&key==='rotor';
  const pair=formula?formulaAssemblies[code]:null;
  const value=formula?pair?.[0]:settings[key][1][code];
  if(pair)values.segments=pair[1];
  if(value===undefined)throw Error('part');
  values[key]=value;
  if(['frame','arm','rotor','can','arm12','drive','module','cut','shaft','unit','measuredKv','board','ballast','coverShim'].includes(key)){
   settings=wireChoices(id,values);keys=Object.keys(settings);
  }
 }
 const profile=tunedProfile(id,coloured?'colour':'black',values,scheme.shape);
 const canonical=packCar(profile,paint);
 if(data.length!==canonical.length||canonical.some((v,i)=>data[i]!==v)||inspection(opts,profile).length)
  throw Error('inspection');
 return {profile,paint};
}
export function checkedGrid(opts,lobby=false){
 if(!validHeat(opts)||!allowedRoom(opts)||!Array.isArray(opts.cars)||opts.cars.length!==opts.lanes.length)
  throw Error('grid');
 return opts.lanes.map((lane,i)=>{
  const data=opts.cars[i];
  if(opts.format==='stock'){
   if(data!==null)throw Error('stock');
   return {profile:raceProfile(opts.model,opts.tyres),paint:liveries[lane].id};
  }
  if(lobby&&data===null)return null;
  return readCar(opts,data);
 });
}
export function sameGrid(a,b){
 return ['course','layout','model','tyres','format','limit','laps','lanes','cars'].every(k=>JSON.stringify(a[k])===JSON.stringify(b[k]));
}
export function details({kit,setup:s,tyres,wheels,wind}){
 return [kit.frame,kit.name,arm12Label(kit.can),escLabel(kit),kit.hawk?.bell,brushLabel(kit),axialLabel(kit),barLabel(kit),braceLabel(kit),ballastLabel(kit),armatureLabel(kit.armature),kit.coil&&kit.coil.turns+' вит. AWG '+String(kit.coil.gauge).replace('.',','),kit.field&&(kit.field.code??kit.field.count+' сегм.'),kit.armature&&s.timing+'°',gearLabel(s),wind?.interceptor?'Интерцепторы '+wind.rear.toFixed(1).replace('.',',')+' мм · спойлер '+String(wind.spoiler).replace('.',',')+' мм':wind&&s.wing!=='normal'?'Крыло '+wind.rear.toFixed(1).replace('.',',')+' мм':'',wheels&&wheels.rim.name+' Ø '+(2*wheels.radius).toFixed(2).replace('.',','),tyres==='colour'?'цветная':tyres?'чёрная':''].filter(Boolean).join(' · ');
}
