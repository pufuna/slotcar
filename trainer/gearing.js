import {hawkClass,canDriveClass,salon12} from './frame-family.js';
import {drives} from './drive.js';
import {bellSpec} from './equipment.js';

// Slot Racing Shop categories call 80/72/64 DP 0.30/0.35/0.40.
// Keep the nominal 0.4 mm used by the Russian Production 32 rule
// and existing models. For the other series use the actual inch pitch.
const series=[
 {module:.3,dp:80,pitch:25.4/80,colour:0xb45229,width:1.28},
 {module:.35,dp:72,pitch:25.4/72,colour:0x9a2862,width:1.42},
 {module:.4,dp:64,pitch:.4,colour:0xde4264,width:1.56}
];
// Outside diameters on the wide side of 3/32-inch angle gears,
// from the S&K, JK, BSV, Cahoza and ARP 72 and 64 pitch listings.
const tapered={
 72:{16:{41:14.90,42:15.50,43:15.78,44:15.8},15:{42:15.38,43:15.74,44:16},6:{42:15},2:{43:15.75}},
 64:{16:{32:13.5,33:13.9,36:15.1,37:15.49,38:15.71,39:16.25},15:{36:14.95}}
};
export const standardModule=id=>(id.startsWith('es')||id==='g7')?.35:.4;
export const formatModule=m=>m.toFixed(2).replace('.',',');
export function gearLabel(s){
 return (s.module?'М'+formatModule(s.module)+(s.cut?' / '+s.cut+'°':'')+' · ':'')+s.pinion+'/'+s.spur;
}
function seriesFor(id,s){
 return series.find(a=>a.module===Number(s?.module))??series.find(a=>a.module===standardModule(id));
}
function bore(id,s){
 if(s?.drive==='bldc')return bellSpec(s.unit??(id==='prod24'||id==='junior24'?'ru9':hawkClass(id)?'adapter':'d6')).shaft;
 return canDriveClass(id)||salon12(id,s?.frame)?2:Number(s?.shaft)===2?2:1.5;
}
export function gearChoices(id,s){
 const {pinion:p,spur:g}=drives[id];
 if(id==='f132')return {pinion:['Трибка',[p,p-1,p+1]],spur:['Коронная шестерня',[g,g-2,g-1,g+1,g+2]]};
 const european=(id.startsWith('es')||id==='g7'),large=bore(id,s)===2;
 const sorted=european?[series[1],series[0],series[2]]:[...series].reverse();
 const {module:m,dp}=seriesFor(id,s);
 const table=!european&&tapered[dp];
 const cuts=table?[0,...Object.keys(table).map(Number).reverse()]:[];
 const cut=table&&table[Number(s?.cut)];
 // Each list starts with the preferred pair. Preserve legacy club gears
 // on stock cars. The through-bore needs material below the tooth root.
 let pinions,spurs;
 if(m===.3){
  pinions=large?[8]:[7,6,8];
  spurs=european?[44,45]:[44,43,45];
 }else if(m===.35){
  pinions=id==='g7'?[8,7,9,10]:european?(large?[7,8,9]:[7,6,8,9]):[p,7,8,9,10];
  spurs=id==='g7'?[g,33,34,36,37,38,39,40]:european?[g,34,35,36,37,38,39,40]:[id==='prod24'?39:38,37,38,39,40,41,42];
 }else{
  pinions=european?[7,8,9]:[p,p-1,p+1];
  spurs=european?[35,37]:hawkClass(id)?[g,30,31,32,33,34,35,36]:[35,33,34,36,37];
 }
 if(cut){
  spurs=Object.keys(cut).map(Number).filter(n=>!hawkClass(id)||cut[n]<16.1);
  // Start with the spur closest to the stock diameter for this class.
  spurs.sort((a,b)=>Math.abs(a-g)-Math.abs(b-g));
 }
 return {module:['Модуль пары',sorted.map(a=>a.module),sorted.map(a=>formatModule(a.module)+' мм · '+a.dp+' Pitch')],
  ...(table?{cut:['Венец ведомой',cuts,cuts.map(a=>a?'Скошенный · '+a+'°':'Прямой')]}:{}),
  pinion:['Трибка',[...new Set(pinions)]],spur:['Ведомая шестерня',[...new Set(spurs)]]};
}

export function gearDimensions(id,s){
 if(id==='f132')return null;
 const series=seriesFor(id,s),{pitch}=series;
 const p=s?.pinion??drives[id].pinion,g=s?.spur??drives[id].spur;
 const outside=canDriveClass(id)&&tapered[series.dp]?.[s?.cut]?.[g];
 const slope=outside?Math.tan(s.cut*Math.PI/180):0;
 const radius=outside?outside/2:(g+2)*pitch/2;
 // Reference the mesh at mid-face. Tyre wear uses the largest radius.
 const gear=radius-pitch-.5*series.width*slope,pinion=p*pitch/2;
 const center=gear+pinion;
 // Offset from the factory mesh at the plane of the gear, in mm.
 const stock=seriesFor(id).pitch*(drives[id].spur+drives[id].pinion)/2;
 return {...series,gear,pinion,center,shift:center-stock,radius,slope,
  colour:outside?(s.cut===16?0xf08c26:s.cut===15?0x46484e:0xa54478):series.colour};
}
