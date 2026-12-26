import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// A removable foam insert, in mm. Each well contains the driver's actual
// chassis for that class, with its fitted motor, gears and tyres.
export const slots=['prod24','prod32','es32','es24','f132','junior32','junior24','g7'];
// Index 5 is the original empty spare slot in local and room desk saves.
export const spareClass=i=>i===5?undefined:slots[i>5?i-1:i];
// Extend the removable insert by one full slot. Keep the 1:24 chassis full size.
const widths=[86,67,68,86,70,67,86,86];
export const insertWidth=widths.reduce((sum,w)=>sum+w,0);
export const offset=i=>widths.slice(0,i).reduce((x,w)=>x+w,-insertWidth/2)+widths[i]/2;
export function tray(profiles,current,make,byFrame=false,rack){
 const box=new T.Group(),width=byFrame?Math.max(444,profiles.length*88+4):insertWidth;
 function part(color,x,y,z,w,h,d){
  const piece=new T.Mesh(new RoundedBoxGeometry(w,h,d,1,1.3),
   new T.MeshStandardMaterial({color,roughness:.65}));
  piece.position.set(x,y,z);piece.receiveShadow=true;box.add(piece);
 }
 part(0x596573,0,-12,0,width+12,14,244);
 part(0x252a32,0,-4,0,width+2,8,232);
 for(const side of [-1,1]){
  part(0x9ca5ae,side*(width/2+4),-2,0,4,28,246);
  part(0x55616f,0,-2,side*121,width+12,28,5);
 }
 part(0x20232b,0,-4,130,86,13,16);
 for(const side of [-1,1]){
  part(0x626e7a,side*184,-19,-129,12,11,166);
  part(0xbfc6d1,side*184,-20,-78,9,7,158);
 }
 for(const [i,profile] of profiles.entries()){
  const width=byFrame?88:widths[i];
  const x=byFrame?(i-(profiles.length-1)/2)*88:offset(i),key=byFrame?'frame-'+profile.setup.frame:profile.id;
  const selected=key===current;
  const model=make(profile),state=rack?.[key];
  if(state){
   if(state.wear)model.setWear(state.wear);
   if(state.damage)model.setDamage(state.damage);
  }
  model.showChassis(true);model.rotation.y=-Math.PI/2;
  model.position.set(x,1,-11);
  model.userData.well=key;model.userData.wellWidth=width;box.add(model);
  part(selected?0xbb3022:0x111823,x,1,94,width-4,3,39);
  for(const s of [-1,1])part(0x363b40,x+s*(width*.5-.8),4,-13,1.6,9,180);
  const c=document.createElement('canvas');c.width=640;c.height=296;
  const pen=c.getContext('2d');pen.textAlign='center';pen.fillStyle='#fff';
  pen.font='bold 72px sans-serif';pen.fillText(byFrame?profile.kit.frame.split(' · ').at(-1):profile.name,320,85,596);
  pen.fillStyle=selected?'white':'#bed7f1';pen.font='bold 51px sans-serif';
  pen.fillText(byFrame?profile.kit.name:profile.kit.frame,320,171,590);
  pen.fillStyle=selected?'#fff5b4':'#72dec8';
  if(state?.note)pen.fillStyle=selected?'#fff5b4':'#ffb272';
  const spec=profile.weight.toFixed(1).replace('.',',')+' г    /    '+profile.setup.pinion+' : '+profile.setup.spur;
  pen.fillText(state?.note||state?.info||spec,320,252,576);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const label=new T.Mesh(new T.PlaneGeometry(width-5,38),new T.MeshBasicMaterial({map,transparent:true}));
  label.rotation.x=-Math.PI/2;label.position.set(x,2.7,94);box.add(label);
 }
 return box;
}
// Cast into a local mm-space ray. Test the drawer as individual wells rather
// than the hundreds of individual meshes of the motor and running gear.
export function pickTool(ray,o,drawer){
 const a=new T.Vector3(),b=new T.Vector3(),hit=new T.Vector3(),bounds=new T.Box3(a,b);
 let result,dist=Infinity;
 function test(tool,x,y,z,w,h,d){
  a.set(x-w/2,y-h/2,z-d/2);b.set(x+w/2,y+h/2,z+d/2);
  if(ray.intersectBox(bounds,hit)){
   const t=hit.distanceTo(ray.origin);
   if(t<dist){dist=t;result=tool}
  }
 }
 if(drawer){
  slots.forEach((id,i)=>test(id,offset(i),138,42,widths[i],36,235));
 }else{
  const h=[322,335,200,442][o.box];
  test('case',0,h/2,-235,[440,475,484,555][o.box],h,198);
  test('body',0,24,121,232,51,133);
  if(spareClass(o.extra))test('spare',-228,19,126,165,42,99);
  if(o.rack!==3)test(o.rack===1?'gear':'tyres',-248,35,-48,163,66,54);
  if(!o.extras)test('service',139,44,-50,134,86,49);
  if(o.iron!==3)test('repair',327,42,163,105,82,211);
 }
 return result;
}
