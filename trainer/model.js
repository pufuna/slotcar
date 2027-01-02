import {prepareShell} from './shell-detail.js';
import {salon12} from './frame-family.js';
import {wingBody,paintWing} from './wing-shell.js';
import {localWing,tailHeight} from './aero.js';
import {trimmedX} from './mould-profile.js';
import {markModel} from './technical-mark.js';
import {bindLaneLight,castSun} from './car-light.js';
import {fitLaneSticker} from './lane-sticker.js';
import {raceNumber} from './stencils.js';
import {makeFormula,paintNose} from './formula.js';
import {driver,euroPaint,euroShell,paintEuro} from './eurosport.js';
import {drives} from './drive.js';
import {fitMounts} from './chassis.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {clubShell,tailColour,paintTouring} from './bodies.js';
import {fitWheels,fitWear} from './wheels.js';
import {cutLexan,lacquer} from './model-finish.js';
import {rearCut} from './lexan.js';
import {liveryFor} from './paint.js';
export {liveryFor,liveries} from './paint.js';

// Only reshape the moulded upper shell. Leave wheels, gear clearances,
// mounting pins, tray and rear aperture at their class dimensions.
export function mould(geo,id,shape){
 if(!shape||typeof shape==='string')return;
 const pos=geo.attributes.position;
 const fall=t=>1-T.MathUtils.smoothstep(Math.abs(t),.34,1);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
  if(id==='f132'){
   const f=fall((x-48)/34)*fall(z/14)*T.MathUtils.smoothstep(y,2,5);
   pos.setZ(i,z*(1+(shape===1?-.22:.26)*f));
  }else if(id==='junior24'){
   const nose=fall((x-47)/19)*fall(z/22)*T.MathUtils.smoothstep(y,4,10);
   pos.setY(i,y+nose*(shape===1?.8:-1.35));
   if(shape===1)pos.setX(i,x+2.35*nose);
   if(shape===2)pos.setZ(i,z*(1-.18*nose));
  }else if(id.startsWith('prod')){
   const roof=fall((x+10)/56)*fall(z/34)*T.MathUtils.smoothstep(y,19,30);
   pos.setX(i,x+(shape===1?-8:5)*roof);
   pos.setY(i,y-(id==='prod24'?(shape===1?.14:.32):(shape===1?1.3:2.9))*roof);
   pos.setZ(i,z*(1-(shape===1?.04:.15)*roof));
  }else{
   const span=fall((x-18)/64)*T.MathUtils.smoothstep(y,5,12);
   if(shape===1)pos.setX(i,x+8*span*fall(z/25));
   else pos.setZ(i,z*(1-.23*span*fall(z/37)));
  }
 }
 geo.computeVertexNormals();
}
// Adjust the rear lip, its small closing strip and the integral side
// plates together. The cut below the motor and the axle stay put.
function trimRear(geo,id,wing){
 const pos=geo.attributes.position;
 const height=tailHeight(id,wing);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i);
  if(x<-60&&y>14)pos.setY(i,height(x,y));
 }
 geo.computeVertexNormals();
}
// The deeper X-12 needs a raised rear deck over the two channels.
 // Work after the mould offsets. Keep the cockpit, rear opening, wheel
 // arches and four pin lands at the positions of the original shell.
function salonDeck(geo){
 const pos=geo.attributes.position,step=T.MathUtils.smoothstep;
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=Math.abs(pos.getZ(i)),y=pos.getY(i);
  const blend=step(x,-54,-43)*(1-step(x,-12,-4))*(1-step(z,23,36));
  if(!blend)continue;
  const deck=18.94-.0017*z*z+.3*Math.exp(-((x+28)**2)/132);
  // Smooth maximum avoids a hard crease along the untouched shoulders.
  const lift=.5*(deck-y+Math.hypot(deck-y,.56));
  pos.setY(i,y+blend*lift);
 }
 geo.computeVertexNormals();
}

export function buildModel(id,choice,macro=false,tyres,rival=false,setup,lane,entry=lane?.entry){
 const formula=id==='f132',small=id.endsWith('32');
 const original=liveryFor(id,choice);
 // Never stamp the shared palette or the pilot's saved stencil artwork.
 const scheme=entry?{...original,entry}:original,paint=scheme.base;
 const car=new T.Group();
 car.userData.livery=scheme.id;
 const euro=id==='es24',short=euro||id==='junior24';
 car.userData.macro=macro;
 if(id==='es32')car.scale.set(.00081,drives[id].scale,.00077);
 else car.scale.setScalar(drives[id].scale);
 const red=lacquer({color:paint});red.name='base-coat';

 const black=new T.MeshStandardMaterial({color:0x10141b,roughness:.44});

 const batches=new Map();
 function add(material,geometry,x=0,y=0,z=0){
  if(!batches.has(material))batches.set(material,[]);
  batches.get(material).push(geometry.translate(x,y,z));
 }
 function oval(material,x,y,z,l,h,w){
  add(material,new T.SphereGeometry(1,rival?12:48,rival?8:20).scale(l,h,w),x,y,z);
 }
 function slab(material,x,y,z,l,h,w){
  add(material,new T.BoxGeometry(l,h,w),x,y,z);
 }
 const liner=cutLexan();
 if(formula)makeFormula({add,slab,oval,red,black,liner,scheme,macro,lacquer,rival,wing:setup?.wing});
 else if(id==='g7'){
  wingBody({add,black,liner,macro,rival,scheme,setup,lacquer,red});
 }else {
 const stretch=car.scale.y/car.scale.x;
 if(euro){
  const skin=lacquer({map:euroPaint(scheme,macro),roughness:.19,metalness:.065},true);
  skin.name='es24-lexan';
  add(skin,euroShell(add,liner,macro,rival,scheme.shape));
  driver({add,black,lacquer,scheme,rival});
 }else clubShell({id,add,liner,black,lacquer,scheme,stretch,macro,rival});
 // The back is trimmed away below the spoiler. Its lower edge and the
 // two narrow corner tabs frame the actual tyres, motor, gear and axle.
 const tail=scheme.stock===false?paint:tailColour(id,paint);
 const spoiler=id.startsWith('prod')?lacquer({color:tail}):red;
 if(spoiler!==red)spoiler.name='rear-coat';
 const rim=lacquer({color:scheme.accent});rim.name='trim-coat';
 rearCut(add,spoiler,rim,liner,rival);
 for(const side of [-1,1]){
  slab(liner,-71,1.69,side*40,24,.57,.45);
  slab(spoiler,-77,28,side*40.81,15.8,11,.29);
 }
 slab(red,83.8,1.43,0,.26,.61,80.8);
 slab(liner,83.68,1.12,0,.42,.125,80.8);
 }
 fitWheels(car,id,tyres,setup);
 for(const [material,list] of batches){
  const geo=mergeGeometries(list);
  if(id!=='g7')mould(geo,id,scheme.shape);
  if(salon12(id,setup?.frame)&&material.name==='es32-lexan')salonDeck(geo);
  if(!formula&&id!=='g7')trimRear(geo,id,setup?.wing);
  // Trim the ES-24 overhangs to the 165 mm gauge (§4.7.2). Preserve
  // wheel arches, motor cutout, guide location and lamp registration.
  if(short){
   const p=geo.attributes.position;
   for(let i=0;i<p.count;i++){
    const x=p.getX(i);
    p.setX(i,trimmedX(x));
   }
   geo.computeVertexNormals();
  }
  const mesh=new T.Mesh(geo,material);mesh.name=material.name;car.add(mesh);
  // Rival body panels already use the coarse loft. Their helmet visors
  // still have full inspection geometry and can share the distance pass.
  if(!macro&&geo.index?.count>1800&&(!rival||!list.some(g=>g.userData.loft)))prepareShell(mesh,list);
 }
 const number=document.createElement('canvas');number.width=192;number.height=128;
 sideNumber(number,id,scheme);
 const decal=new T.CanvasTexture(number);decal.colorSpace=T.SRGBColorSpace;
 const sticker=lacquer({map:decal,side:T.FrontSide,metalness:.065,roughness:.27});
 for(const s of [-1,1]){
  const panel=new T.Mesh(new T.PlaneGeometry(15,10),sticker);if(formula)panel.position.set(-55.5,localWing(id,setup?.wing)-7,17*s);
  else if(id==='g7')panel.position.set(-72,localWing(id,setup?.wing)-10,41.28*s);
  else {
   if(short)panel.scale.x=.835;
   panel.position.set(short?-75.97:-77.35,localWing(id,setup?.wing)-6.9,41.1*s);
  }
  panel.name='number-plate';
  if(s<0)panel.rotation.y=Math.PI;
  car.add(panel);
 }
 const shade=document.createElement('canvas');shade.width=256;shade.height=128;
 const ctx=shade.getContext('2d');
 // Lift the receiver just above the 0.3–0.45 mm timing marks. The soft
 // skirt and wheel shadows must not disappear on the start stripe.
 ctx.shadowColor='#100c0b';ctx.shadowBlur=18;ctx.fillStyle='#000b';ctx.shadowOffsetX=4;ctx.shadowOffsetY=-2;
 if(formula){
  ctx.fillRect(43,23,125,82);ctx.fillRect(166,46,74,36);
  for(const y of [16,90])ctx.fillRect(186,y,27,22);
 }else{
  // Closed side skirts, diffuse occlusion under the rear opening.
  // A continuous penumbra under the axle. Do not double the mask
  // where the solid floor meets the open tail.
  const floor=ctx.createLinearGradient(20,0,69,0);
  floor.addColorStop(0,'#0000');floor.addColorStop(.58,'#0006');floor.addColorStop(1,'#000b');
  ctx.fillStyle=floor;ctx.fillRect(20,14,210,100);
  // Taper the two narrow skirt shadows inside the cut edge. The old
  // opaque rectangles projected several mm behind the ES-24 tabs.
  const end=128+(short?trimmedX(-85):-85)*256/209;
  const skirt=ctx.createLinearGradient(end-1,0,end+19,0);
  skirt.addColorStop(0,'#0000');skirt.addColorStop(.36,'#0006');skirt.addColorStop(1,'#0008');
  ctx.fillStyle=skirt;ctx.shadowBlur=5;ctx.shadowOffsetX=ctx.shadowOffsetY=0;
  for(const y of [13,112])ctx.fillRect(end-1,y,74-end,3);
 }
 // A short soft lobe beneath the open tail keeps the axle grounded
 // even on the start stripe, where the deck is bright white.
 ctx.shadowColor='transparent';
 const axleShade=ctx.createLinearGradient(0,39,0,89);
 axleShade.addColorStop(0,'#120d0800');axleShade.addColorStop(.28,'#120d084e');
 axleShade.addColorStop(.72,'#120d084e');axleShade.addColorStop(1,'#120d0800');
 ctx.fillStyle=axleShade;ctx.fillRect(49,39,33,50);
 // Local contact shadows beneath the real tyres, including exposed F1 fronts.
 for(const side of [-1,1]){
  const patch=(x,y,w,h)=>{
   ctx.save();ctx.translate(x,64+side*y);ctx.scale(w,h);
   const blur=ctx.createRadialGradient(0,0,0,0,0,1);
   blur.addColorStop(0,'#000');blur.addColorStop(.58,'#000d');blur.addColorStop(1,'#0000');
   ctx.fillStyle=blur;ctx.shadowColor='transparent';ctx.fillRect(-1,-1,2,2);
   ctx.restore();
  };
  patch(formula?64:66,formula?39:37,17,21);
  if(formula)patch(191,46,13,9);
 }
 const contact=new T.Mesh(new T.PlaneGeometry(209*1.76,103*2.52),new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,depthWrite:false,opacity:.93}));
 castSun(contact.material);
 if(formula)contact.scale.set(.84,.80,1);
 contact.name='shadow';contact.rotation.x=-Math.PI/2;contact.position.y=.72;car.add(contact);
 if(lane)fitLaneSticker(car,id,lane,true);
 fitMounts(car,id,setup);fitWear(car);
 if(lane?.entry)markModel(car,id,setup?.frame,lane.entry);
 bindLaneLight(car);
 return car;
}

function sideNumber(canvas,id,scheme){
 const pen=canvas.getContext('2d'),paint=scheme.base;
 pen.fillStyle=paint;pen.fillRect(0,0,192,128);
 const {r,g,b}=new T.Color(paint);
 const num=raceNumber(scheme,id==='g7'?'7':id==='f132'?'07':id.endsWith('32')?'32':'24');
 pen.fillStyle=.2126*r+.7152*g+.0722*b>.29?'#111526':'white';
 pen.font='italic 1000 135px Arial';pen.textAlign='center';pen.fillText(String(num),96,112,175);
}

// Edit the existing workbench texture in place. Glass uses its alpha
// channel too. Do not rebuild a transmission for every pointer sample.
export function previewCoat(car,id,scheme){
 const map=car.getObjectByName(id+'-lexan').material.map;
 if(id==='f132')paintNose(map.image,scheme);
 else if(id==='g7')paintWing(map.image,scheme);
 else if(id==='es24')paintEuro(map.image,scheme);
 else paintTouring(map.image,id,scheme,car.scale.y/car.scale.x);
 map.needsUpdate=true;
 car.getObjectByName('base-coat')?.material.color.set(scheme.base);
 car.getObjectByName('trim-coat')?.material.color.set(scheme.accent);
 car.getObjectByName('rear-coat')?.material.color.set(scheme.stock===false?scheme.base:tailColour(id,scheme.base));
 const plate=car.getObjectByName('number-plate').material.map;
 sideNumber(plate.image,id,scheme);plate.needsUpdate=true;
 return map.image;
}
