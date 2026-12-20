import {wingBody,paintWing} from './wing-shell.js';
import {localWing,tailHeight} from './aero.js';
import {trimmedX} from './mould-profile.js';
import {markModel} from './technical-mark.js';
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
import {clubImage} from './reflection.js';
import {specular,roomUniforms,modelExposure} from './light.js';

import {liveryFor} from './paint.js';
export {liveryFor,liveries} from './paint.js';

function lacquer(options,backing=false){
 const material=new T.MeshStandardMaterial({roughness:.245,metalness:.14,side:T.DoubleSide,...options});
 material.customProgramCacheKey=()=>backing?'paintedLexan':'gloss';
 material.onBeforeCompile=shader=>{
  roomUniforms(shader);Object.assign(shader.uniforms,{modelExposure,clubImage});
  shader.vertexShader='varying vec3 panelPos;varying vec3 P;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   panelPos=position;P=(modelMatrix*vec4(position,1.)).xyz;`);
  shader.fragmentShader='uniform samplerCube clubImage;uniform float modelExposure;varying vec3 panelPos;varying vec3 P;\n'+specular+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 V=normalize(P-cameraPosition);
   vec3 N=inverseTransformDirection(normal,viewMatrix);
   float rim=pow(1.-clamp(abs(dot(V,N)),0.,1.),4.);
   vec3 R=reflect(V,N);
   ${backing?`
   // White-backed paint inside the shell. Exterior lettering is opaque.
   if(!gl_FrontFacing){
    outgoingLight=vec3(.066,.058,.052)*(.4+.6*smoothstep(60.,85.,-panelPos.x));
   }
   if(gl_FrontFacing){
   `:''}
   float clearcoat=.65+.35*smoothstep(-.12,.32,R.y);
   float coating=detailLevel>1.5?.19:.14;
   outgoingLight+=hallReflection(P,R,.055)*(coating+.53*rim)*clearcoat;
   if(detailLevel>1.5){
    vec3 gleam=hallReflection(P,R,.008);
    vec2 sampleUV=vec2(panelPos.x+.68*panelPos.y,panelPos.z+panelPos.y*.8);
    vec4 flakes=texture2D(grainMap,sampleUV*.018);
    float edge=max(1.-smoothstep(1.6,4.2,panelPos.y),smoothstep(78.,84.,panelPos.x));
    float abrasion=smoothstep(.68,.90,flakes.r)*edge;
    // Slight pigment variation and orange peel under a clear vacuum-formed skin.
    float coatNoise=texture2D(grainMap,sampleUV*.0027).g-.5;
    outgoingLight*=.88+.20*flakes.g+coatNoise*.08;
    vec3 clearN=normalize(N+.013*(flakes.xyz-.5)+.011*coatNoise);
    vec3 clearR=reflect(V,clearN);
    float s=pow(max(0.,dot(clearR,normalize(vec3(-.14,.91,.38)))),26.);
    float strip=pow(max(0.,1.-abs(clearR.z+.27)),105.)*smoothstep(.15,.55,clearR.y);
    outgoingLight+=vec3(.72,.82,1.)*s*.19+vec3(1.,.98,.93)*strip*(.35+.47*rim);
    // Bounce off the board and soft occlusion where the skirt meets it.
    outgoingLight*=mix(.53,1.,smoothstep(.8,7.,panelPos.y));
    outgoingLight+=vec3(.067,.056,.046)*max(0.,-clearR.y)*(.25+.75*rim);
    outgoingLight+=vec3(.36,.34,.31)*abrasion;
    outgoingLight+=vec3(.075,.067,.088)*smoothstep(.80,.98,flakes.b);
    // Fine handling marks along the cut lip and the outside of the wheel arches.
    float flank=smoothstep(39.8,40.5,abs(panelPos.z));
    float abrasionLine=texture2D(grainMap,vec2(.00039*panelPos.x,.018*panelPos.y+.00062*panelPos.x)).r;
    float scuffs=smoothstep(.72,.93,abrasionLine)*smoothstep(.44,.9,flakes.g);
    outgoingLight+=vec3(.25,.23,.21)*scuffs*flank*(.15+edge+rim);
    float cavity=1.-smoothstep(.25,1.15,pow(abs(panelPos.z+7.9)/6.7,4.)+pow(abs(panelPos.x-5.)/13.,4.));
    outgoingLight*=1.-.33*cavity*(1.-smoothstep(13.,19.,panelPos.y));
    if(detailLevel>2.5&&focusDistance>0.){
     vec3 room=textureLod(clubImage,clearR,1.5+flakes.r*.55).rgb;
     outgoingLight=mix(outgoingLight,room,.052+.33*rim);
    }
    // Warm grazes across the curved vacuum-formed shoulders.
    float softbox=pow(max(0.,dot(R,normalize(vec3(-.25,.84,-.63)))),64.);
    outgoingLight+=vec3(1.,.79,.57)*softbox*(.41+rim);
    float paneLight=pow(max(0.,dot(R,normalize(vec3(.4,.25,.92)))),22.);
    outgoingLight+=vec3(.57,.74,1.)*paneLight*.33;
    outgoingLight+=pow(max(vec3(0.),gleam-.48),vec3(2.))*(.15+.22*rim);
   }
   ${backing?'}':''}
   outgoingLight*=modelExposure;
   if(focusDistance>0.)outgoingLight*=localShadow(P);
   // Compress the brightest ceiling reflections on lacquer without
   // clipping individual channels or washing out the printed colours.
   if(detailLevel>1.5){
    float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
    float spec=max(0.,peak-.76);
    outgoingLight*=(peak-spec+spec/(1.+spec*.85))/max(peak,.00001);
   }
   #include <opaque_fragment>`);
 };
 return material;
}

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
 if(formula)makeFormula({add,slab,oval,red,black,scheme,macro,lacquer,rival,wing:setup?.wing});
 else if(id==='g7'){
  const liner=new T.MeshStandardMaterial({color:0x262531,side:T.DoubleSide});
  wingBody({add,black,liner,macro,rival,scheme,setup,lacquer,red});
 }else {
 const liner=new T.MeshStandardMaterial({color:0x352f35,side:T.DoubleSide,roughness:.48});
 liner.name='shell-liner';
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
 slab(spoiler,-84.91,31.7,0,.24,5.25,81.9);
 slab(rim,-84.96,29,0,.26,.56,81.9);
 for(const side of [-1,1]){
  slab(spoiler,-84.84,15.2,side*39.65,.21,27.7,2.45);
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
 }
 const number=document.createElement('canvas');number.width=192;number.height=128;
 sideNumber(number,id,scheme);
 const decal=new T.CanvasTexture(number);decal.colorSpace=T.SRGBColorSpace;
 const sticker=new T.MeshBasicMaterial({map:decal});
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
 ctx.shadowColor='#000';ctx.shadowBlur=15;ctx.fillStyle='#0009';ctx.shadowOffsetX=3;ctx.shadowOffsetY=-3;
 if(formula){
  ctx.fillRect(43,23,125,82);ctx.fillRect(166,46,74,36);
  for(const y of [16,90])ctx.fillRect(186,y,27,22);
 }else{
  // Closed side skirts, diffuse occlusion under the rear opening.
  ctx.fillRect(66,14,164,100);
  ctx.fillRect(22,12,53,4);ctx.fillRect(22,112,53,4);
  const fade=ctx.createLinearGradient(14,0,75,0);
  fade.addColorStop(0,'#0000');fade.addColorStop(1,'#000b');
  ctx.fillStyle=fade;ctx.fillRect(15,15,51,98);
 }
 // Local contact shadows beneath the real tyres, including exposed F1 fronts.
 for(const side of [-1,1]){
  const patch=(x,y,w,h)=>{
   ctx.save();ctx.translate(x,64+side*y);ctx.scale(w,h);
   const blur=ctx.createRadialGradient(0,0,0,0,0,1);
   blur.addColorStop(0,'#000');blur.addColorStop(.58,'#000d');blur.addColorStop(1,'#0000');
   ctx.fillStyle=blur;ctx.shadowColor='transparent';ctx.fillRect(-1,-1,2,2);
   ctx.restore();
  };
  patch(formula?64:66,formula?39:37,14,20);
  if(formula)patch(191,46,13,9);
 }
 const contact=new T.Mesh(new T.PlaneGeometry(209,103),new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,depthWrite:false,opacity:.93}));
 if(formula)contact.scale.set(.84,.80,1);
 contact.name='shadow';contact.rotation.x=-Math.PI/2;contact.position.y=.12;car.add(contact);
 if(lane)fitLaneSticker(car,id,lane);
 fitMounts(car,id,setup);fitWear(car);
 if(lane?.entry)markModel(car,id,setup?.frame,lane.entry);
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
