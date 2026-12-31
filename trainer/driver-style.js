import {pilotNames} from './pilot-style.js';

// The same indices as pilot-scene: local, permanent roster and the eight
// fallback posts for online participants. No dependence on heat or lane draw.
const kits=[
 [0x193869,0xf5bd32,0xfbfbf0],[0xac2634,0xf8f4e3,0x202534],
 [0xe8edee,0x1354a1,0x23aac3],[0x142236,0xf05a23,0xffeee0],
 [0x075554,0xe6f6ed,0x62d3a9],[0x383947,0x8dd51c,0xebf1e4],
 [0x2a559c,0xe13227,0xdbeaff],[0x56265b,0xf29a63,0xfdebe3],
 [0x66112a,0xffc7a6,0xe34533],[0xeee9e0,0x192638,0xc53337],
 [0x163146,0x06c1ae,0xf0f6f7],[0xe97324,0x101b2c,0xfff3cf]
];
const shades=[0xc99477,0xb27b61,0xe4b397,0xd59d79,0xc08669,0xb37f65,0xe0aa8a,0xdca384];
const tints=[0x302321,0x241d19,0x654431,0x643a28,0x211c1c,0x695a4c,0x3f281d,0x492c21,0x8e643a,0x3b312f];
// Short, swept, cropped, tied back, cap and bun.
const haircuts=['swept','cap','tied','crop','short','short','cap','bun',
 'swept','tied','short','crop','cap','swept','bun','short',
 'tied','cap','swept','crop','short','swept','bun','cap',
 'short','tied','crop','swept','short','cap','crop','bun',
 'short','tied','cap','swept','crop','tied','short','cap'];
const beards=new Set([1,4,8,11,15,19,23,26,30,34,36,39,42,45]);
const glasses=new Set([0,5,8,10,14,17,20,24,28,33,38,43,47]);

function look(id){
 const team=id%12;
 const [jersey,accent,detail]=kits[team];
 return Object.freeze({
  jersey,accent,detail,design:(team+Math.floor(id/12)*2)%6,
  face:shades[(id+3*Math.floor(id/8))%shades.length],
  hair:tints[(id+Math.floor(id/10))%tints.length],
  cut:haircuts[id]??haircuts[id-40],glasses:glasses.has(id),beard:beards.has(id)
 });
}
const profiles=Array.from({length:48},(_,index)=>look(index));
export const driverStyle=id=>profiles[id];

// In spectator mode the watched bot still has its own identity. Online
// names, including names identical to bots, must never pick a roster ID.
export const rosterFace=name=>pilotNames.indexOf(name)+1;
export function driverId(s,local){
 return rosterFace(s.pilotStyle?.name)||(local?0:40+s.index);
}

// Older career saves predate the numeric identity. Only these entries
// need a name lookup. A saved local nickname can match a roster name.
export function podiumFace({appearance,name}){
 if(Number.isInteger(appearance)&&profiles[appearance])return appearance;
 return rosterFace(name);
}

export const options=Object.freeze({
 tone:shades,
 tint:tints,
 cut:['swept','short','crop','tied','bun','cap'],
 kit:kits,
 print:['Восходящая полоса','Шеврон','Нисходящая полоса','Боковые линии','Угол','Тонкая полоса'],
 glasses:[false,true], beard:[false,true]
});
export const originalLook=Object.freeze({tone:0,tint:0,cut:0,kit:0,print:0,glasses:1,beard:0});
export function normalizeLook(source){
 const data={};
 for(const [key,items] of Object.entries(options)){
  const id=source?.[key];
  data[key]=Number.isInteger(id)&&id>=0&&id<items.length?id:originalLook[key];
 }
 return data;
}
export function localStyle(source){
 const data=normalizeLook(source);
 const [jersey,accent,detail]=kits[data.kit];
 return Object.freeze({jersey,accent,detail,design:data.print,
  face:shades[data.tone],hair:tints[data.tint],
  cut:options.cut[data.cut],glasses:!!data.glasses,beard:!!data.beard});
}
