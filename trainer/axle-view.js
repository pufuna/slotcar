import * as T from 'three';
import {bronzeTag,supportFinish} from './joint-finish.js';
import {metal} from './model-finish.js';

// Profiles in real mm. Positive Z faces the wheel. Only the catalogue
// diameters and length are specified. Shoulders, chamfers, running gap
// and the depth of the external groove follow the product photograph.
const turn=(points,n)=>new T.LatheGeometry(points.map(([r,z])=>new T.Vector2(r,z)),n).rotateX(Math.PI/2);
const lip=.54;
export const flangeSeat=.505; // .92 stock and .045 bevel in shell units
export function axleBush({bore,od,length},n=48){
 const a=bore/2+.012,r=od/2,f=r+.54,t=lip-length;
 const start=[a+.095,t];
 const g=turn([start,[r-.13,t],[r-.04,t+.08],[r-.04,t+.32],[r-.115,t+.39],
  [r-.39,t+.45],[r-.41,t+.51],[r-.41,t+.67],[r-.36,t+.72],
  [r-.055,t+.78],[r,t+.84],[r,0],[f-.04,0],[f,.055],[f,lip-.09],
  [f-.082,lip],[r+.16,lip],[r+.10,lip-.029],[r+.045,lip],
  [a+.15,lip],[a+.055,lip-.055],[a,lip-.14],[a,t+.09],start],n);
 // Bake the shadow of the bore and groove into just the two turned parts.
 // Store as metadata until the brass geometry batch has been assembled.
 const p=g.attributes.position,shade=[];
 for(let i=0;i<p.count;i++){
  const radius=Math.hypot(p.getX(i),p.getY(i));
  const k=radius<a+.06?.48:radius<r-.30&&radius>a+.18?.67:1;
  shade.push(.75*k,.57*k,.77*k);
 }
 g.userData.bronze=shade;
 return supportFinish(g,bronzeTag,bore/2);
}
export function rearSpindle({spindle,axle},n=40){
 const h=spindle.length/2,r=axle/2;
 if(!spindle.flats)return turn([[0,-h],[r-.095,-h],[r,-h+.095],[r,h-.095],[r-.095,h],[0,h]],n);
 // Continuous outer wall with a short bevel at either end of each flat.
 // The internal cylinder returns in the opposite direction for a real bore.
 const bore=(spindle.channel??0)/2;
 const profile=[[bore?bore+.045:0,-h],[r-.065,-h],[r,-h+.065]];
 const cuts=new Set();
 for(const [z,w] of spindle.flats){
  const a=z-w/2,b=z+w/2;
  profile.push([r,a-.14],[r,a],[r,b],[r,b+.14]);
  cuts.add(a);cuts.add(b);
 }
 profile.push([r,h-.065],[r-.065,h],[bore?bore+.045:0,h]);
 if(bore)profile.push([bore,h-.045],[bore,-h+.045],profile[0]);
 const g=turn(profile,n),{position:p,normal}=g.attributes;
 for(let i=0;i<p.count;i++){
  const z=profile[i%profile.length][1];
  if(cuts.has(z)&&p.getY(i)>r-spindle.depth){
   p.setY(i,r-spindle.depth);
   normal.setXYZ(i,0,1,0);
  }
 }
 return g;
}

// Two loose bushes on the setup block, turned over to show both faces.
// Use the same turned section as the installed parts, without shell scale.
export function bushDisplay({spindle:{bush}}){
 const group=new T.Group();
 const bronze=metal(0xd3a258,.56,.31);
 bronze.vertexColors=true;
 const geometry=axleBush(bush,112);
 geometry.setAttribute('color',new T.Float32BufferAttribute(geometry.userData.bronze,3));
 const patch=new T.RingGeometry(0,4.2,64,20).rotateX(-Math.PI/2);
 const tint=[],pos=patch.attributes.position;
 for(let i=0;i<pos.count;i++){
  const r=Math.hypot(pos.getX(i),pos.getZ(i));
  tint.push(0,0,0,.53*(1-T.MathUtils.smoothstep(r,2.16,4.18)));
 }
 patch.setAttribute('color',new T.Float32BufferAttribute(tint,4));
 const shade=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false});
 for(const side of [-1,1]){
  const mesh=new T.Mesh(geometry,bronze);
  mesh.position.set(side*3.65,side<0?bush.length-lip:lip,0);
  mesh.rotation.x=side*Math.PI/2;
  mesh.castShadow=true;
  const shadow=new T.Mesh(patch,shade);
  shadow.position.set(mesh.position.x+.08,.008,.07);
  group.add(mesh,shadow);
 }
 return {group,floor:0,dispose(){geometry.dispose();bronze.dispose();patch.dispose();shade.dispose()}};
}

// Axle on a pair of 90° Vs. Local +X is the direction of the ruler.
// Keep the origin of the scale under the left end of every shaft.
export function spindleDisplay(kit,end=false){
 const group=new T.Group(),owned=new Set();
 const half=kit.spindle.length/2,r=kit.axle/2,centre=5.2;
 const material=(color,metalness,roughness)=>{
  const m=new T.MeshStandardMaterial({color,metalness,roughness});owned.add(m);return m;
 };
 const steel=material(0xc4ccd3,.75,.21);
 const brass=material(0xb48548,.57,.32);
 const dark=material(0x243340,.38,.45);
 const paint=material(0xbac5cb,.44,.36);
 function add(name,geometry,mat,x,y,z){
  const m=new T.Mesh(geometry,mat);m.name=name;
  m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;
  group.add(m);owned.add(geometry);
  return m;
 }
 // The unpolished flats and drilled bore reflect less light than the OD.
 const shaft=rearSpindle(kit,112).rotateY(Math.PI/2);
 const vertices=shaft.attributes.position,colors=[];
 for(let i=0;i<vertices.count;i++){
  const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
  const flat=kit.spindle.flats?.some(([offset,w])=>Math.abs(x-offset)<=w/2+.001);
  const inner=kit.spindle.channel&&Math.hypot(y,z)<r-.20;
  const tone=inner?.21:flat&&Math.abs(y-r+kit.spindle.depth)<1e-5?.18:1;
  colors.push(tone,tone,tone);
 }
 shaft.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const polished=steel.clone();polished.vertexColors=true;owned.add(polished);
 if(!end){
  // A narrow specular line from the ceiling must not obscure the flats.
  polished.roughness=.37;
  polished.envMapIntensity=.7;
 }
 add('rear-spindle',shaft,polished,0,centre,0);
 const cut=centre-r*Math.SQRT2,top=centre+.39;
 const outline=[[-4,.66],[4,.66],[4,top-.45],[3.55,top],[top-cut,top],
   [0,cut],[-(top-cut),top],[-3.55,top],[-4,top-.45]];
 const section=new T.Shape(outline.map(([z,y])=>new T.Vector2(z,y)));
 const vee=new T.ExtrudeGeometry(section,{depth:2.08,bevelSize:.025,bevelThickness:.025,bevelSegments:2})
  .translate(0,-.035,-1.04).rotateY(Math.PI/2);
 const foot=new T.BoxGeometry(6.8,.7,8.5),bolt=new T.CylinderGeometry(.53,.53,.21,24);
 const socket=new T.CylinderGeometry(.255,.255,.04,6);
 for(const x of [-12.5,12.5]){
  add('vee',vee,brass,x,0,0);
  add('foot',foot,dark,x,.35,0);
  for(const sign of [-1,1]){
   add('bolt',bolt,steel,x+sign*2.14,.78,sign*2.55);
   add('socket',socket,dark,x+sign*2.14,.88,sign*2.55);
  }
 }
 const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=192;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#e6eaeb';ctx.fillRect(0,0,2048,192);
 ctx.font='bold 55px sans-serif';ctx.textAlign='center';
 for(let mm=0;mm<=60;mm++){
  const pos=(mm+2)*32;
  ctx.fillStyle=mm%10===0?'#9c2c19':'#172129';
  ctx.fillRect(pos-1.5,0,mm%5?3:4,mm%10===0?88:mm%5===0?68:42);
  if(mm%10===0)ctx.fillText(String(mm),pos,158);
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;owned.add(map);
 const dial=material(0xffffff,.14,.57);dial.map=map;
 add('ruler',new T.BoxGeometry(64,.63,6),paint,30-half,.315,8);
 add('scale',new T.PlaneGeometry(64,6).rotateX(-Math.PI/2),dial,30-half,.641,8);
 return {group,floor:0,detailX:end?half-1.5:30-half,focus:end?centre:3.4,
  dispose(){for(const resource of owned)resource.dispose()}};
}
