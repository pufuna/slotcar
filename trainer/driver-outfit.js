import {normalizeLook,originalLook,localStyle} from './driver-style.js';

// Stable catalogue order. Index 0 on the wire is reserved for old games
// and keeps the original lane-specific portrait for an unidentified pilot.
const keys=['tone','tint','cut','kit','print','glasses','beard'];
const radix=[8,10,6,12,6,2,2];
const total=radix.reduce((n,x)=>n*x,1);
export function packOutfit(look){
 const data=normalizeLook(look);
 return 1+keys.reduce((n,k,i)=>n*radix[i]+data[k],0);
}
export function unpackOutfit(code){
 if(!Number.isInteger(code)||code<1||code>total)return null;
 const look={};
 let n=code-1;
 for(let i=keys.length-1;i>=0;i--){
  look[keys[i]]=n%radix[i];n=Math.floor(n/radix[i]);
 }
 return look;
}
export function pilotOutfit(code){
 const look=unpackOutfit(code);
 return look&&localStyle(look);
}
const storageKey='slotcar-pilot-outfit-v1';
export function readOutfit(storage){
 try{return unpackOutfit(JSON.parse((storage??localStorage).getItem(storageKey)))??originalLook}
 catch{return originalLook}
}
export function saveOutfit(value,storage){
 try{(storage??localStorage).setItem(storageKey,String(packOutfit(value)));return true}
 catch{return false}
}
export function validOutfit(code){
 return Number.isInteger(code)&&code>0&&code<=total?code:0;
}
export function gridOutfits(seats,codes){
 if(!Array.isArray(codes)||codes.length!==seats.length)return new Map();
 return new Map(seats.map((lane,i)=>[lane,validOutfit(codes[i])]));
}
