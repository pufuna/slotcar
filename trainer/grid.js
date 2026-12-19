import {raceProfile} from './classes.js';
import {validHeat} from './heat.js';
import {liveryFor,liveries} from './paint.js';
import {choices,tunedProfile} from './setup.js';

export const formats={stock:'Равные машины',club:'Своя модель',ru:'Своя модель · российские правила'};
export const limits={any:'Любой мотор',dc:'Только коллекторные',bldc:'Только бесколлекторные'};

export function allowedRoom({format,limit,model}){
 return typeof format==='string'&&typeof limit==='string'&&Object.hasOwn(formats,format)&&Object.hasOwn(limits,limit)&&
  (format!=='stock'||limit==='any')&&!(format==='ru'&&model==='prod32'&&limit==='bldc');
}
export function inspection(opts,profile){
 const issues=opts.format==='ru'?[...profile.kit.issues]:[];
 if(opts.limit!=='any'&&opts.limit!==profile.setup.drive)issues.push(limits[opts.limit]+'.');
 return issues;
}

// The packet contains indices in the local parts catalogue. No forces,
// arbitrary settings, asset URLs or geometry are accepted from another peer.
// Catalogue order is part of wire protocol 29.
export function packCar(profile,paint){
 const {id,setup,tyres}=profile;
 return [paint,Number(tyres==='colour'),Number(setup.drive==='bldc'),
  ...Object.entries(choices(id,setup)).map(([key,[,list]])=>list.indexOf(setup[key]))];
}
export function readCar(opts,data){
 if(!Array.isArray(data)||typeof data[0]!=='string'||!data.slice(1).every(Number.isInteger))throw Error('car');
 const [paint,coloured,bl]=data,id=opts.model;
 if(liveryFor(id,paint).id!==paint)throw Error('paint');
 let settings=choices(id,{drive:bl?'bldc':'dc'});
 const values={};
 let i=3;
 for(const key of Object.keys(settings)){
  // A complete sealed S16D has no selectable winding or X-12 timing.
  if(!settings[key])continue;
  const valuesList=settings[key][1];
  const value=valuesList[data[i++]];
  if(value===undefined)throw Error('part');
  values[key]=value;
  if(key==='can')settings=choices(id,values);
 }
 const profile=tunedProfile(id,coloured?'colour':'black',values);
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
export function details({kit,setup:s,tyres,wheels}){
 return [kit.frame,kit.name,s.pinion+'/'+s.spur,wheels&&wheels.rim.name+' Ø '+(2*wheels.radius).toFixed(2).replace('.',','),tyres==='colour'?'цветная':tyres?'чёрная':''].filter(Boolean).join(' · ');
}
