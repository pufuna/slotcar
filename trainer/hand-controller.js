import {MeshStandardMaterial,MathUtils} from 'three';
import {wristMaterial} from './driver-arm.js';
import {expressionState,expressionShader} from './driver-expression.js';
import {driverSurface} from './driver-surface.js';
import {kitMaterial} from './race-shirt.js';
import {sculptHand} from './trigger-hand.js';

// Soft contact on the moulding. All dimensions below are in the same
// frame as the case, grip and lever lofts. The brass moves with the pad.
// The three negative surface codes become positive tags in vFinish.w
// so the standard finish and reflection calculations remain unchanged.
const gripShade=`
 float contactLine(vec2 p,vec2 a,vec2 b,float radius){
  vec2 ab=b-a;
  vec2 q=(p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.,1.))/radius;
  return exp(-dot(q,q));
 }
 float gripShadow(vec3 p,float part){
  if(part<20.5){
   float side=smoothstep(12.,17.,p.x);
   if(side==0.)return 1.;
   vec2 q=p.zy;
   float tips=contactLine(q,vec2(40.,89.),vec2(70.,88.),9.);
   tips=max(tips,contactLine(q,vec2(37.,70.),vec2(67.,70.),9.4));
   tips=max(tips,contactLine(q,vec2(34.,52.),vec2(64.,51.),9.));
   tips=max(tips,contactLine(q,vec2(32.,33.),vec2(58.,36.),7.8));
   float thumb=contactLine(q,vec2(-26.,66.),vec2(-14.,94.),10.2);
   float palm=contactLine(q,vec2(0.,54.),vec2(27.,62.),27.);
   return 1.-side*min(.79,.73*tips+.61*thumb+.37*palm);
  }
  if(part<21.5){
   float front=smoothstep(-14.,11.,p.z-.2*p.y);
   float fingers=exp(-pow2((p.y+10.)/10.))+exp(-pow2((p.y+29.)/10.))
               +exp(-pow2((p.y+45.)/8.9));
   float thumb=exp(-pow2((p.y-17.)/10.))*smoothstep(-2.,14.,p.x);
   return 1.-.72*min(1.,fingers*(.22+.78*front)+thumb);
  }
  return 1.-.72*exp(-pow2((p.y+36.)/9.))*smoothstep(-8.,-2.,p.z);
 }
`;

// Dimensions of the project controller in mm. The panel is seen from
// the driver's right. The handpiece uses track leads in place of USB.
const graphite=0x202530,polymer=0x343b46,trim=0xc4c9cd,black=0x0b1017,brass=0xc18a40,ivory=0xf5ebcf;
const knobs=['trimKnob','speedKnob','brakeKnob'];
const dialY=92;
const dialZ=i=>20+36*(i-1);
const lampZ=step=>20+9*(step-3);
const angle=v=>4.5*MathUtils.clamp(v,0,1)-2.25;

export function panelPose(j,grip,s,local){
 for(let i=0;i<3;i++){
  const joint=j[knobs[i]];
  joint.position.set(0,dialY/1000,dialZ(i)/1000).applyQuaternion(grip.rotation).add(grip.position);
  const fraction=i===0?local?.trim??0:i===1?local?.speed??.5:local?.brake??s.pilotBrake;
  joint.quaternion.copy(grip.rotation);joint.rotateX(angle(fraction));
 }
 const lamp=j.stepLight;
 lamp.position.set(0,.069,lampZ(local?.step??s.pilotStep)/1000).applyQuaternion(grip.rotation).add(grip.position);
 lamp.quaternion.copy(grip.rotation);
}

// Cross-sections perpendicular to the plate normal. Preserve the flat
// mounting face, rounded edge, split line and countersinks under highlights.
function facePlate(tools,accent){
 const {loft,finish,patch,attach}=tools;
 const axial=(colour,y,z,rings,n=16,fit)=>{
  loft(colour,rings.map(([x,r,ao=1])=>[x,r,r,0,0,ao]),n,(p,a,k)=>{
   const {x,y:h,z:d}=p;
   p.set(-h,y+x,z+d);
   if(fit)fit(p,a,k);
  });
 };
 function shell(col,halfY,halfZ,r,from,to,b){
  const sections=[[from,b,.64],[from+b,0,.9],[from+b*1.12,0,1],[to-b*1.12,0,1],[to-b,0,1],[to,b,.85]];
  loft(col,sections.map(([h,,ao])=>[h,1,1,0,0,ao]),24,(p,a,i)=>{
   const corner=Math.floor(a*12/Math.PI+.001);
   const phi=(Math.floor(corner/6)+corner%6/5)*Math.PI/2;
   const radius=r-sections[i][1];
   const sy=corner<12?1:-1,sz=corner<6||corner>=18?1:-1;
   p.set(-p.y,70+sy*(halfY-r)+Math.sin(phi)*radius,20+sz*(halfZ-r)+Math.cos(phi)*radius);
  });
 }
 // Index strokes on the side plate, using a local screen-space rectangle.
 function stroke(col,depth,y,z,width,height,phi=0){
  const c=Math.cos(phi),s=Math.sin(phi);
  const b=tools.count();
  for(const a of [-1,1])for(const t of [-1,1]){
   const u=t*width/2,v=a*height/2;
   tools.vertex(-depth,y+c*v-s*u,z+s*v+c*u,col,1);
  }
  tools.triangles.push(b,b+1,b+2,b+2,b+1,b+3);
  if(depth>30)tools.reduced.push(b,b+1,b+2,b+2,b+1,b+3);
 }
 finish(.48,0,-20);
 shell(polymer,40,60,8,-18,14,1.9);
 finish(.48);
 shell(black,39.65,59.65,7.7,13.2,15,.55);
 finish(.34,.28);
 shell(accent,39.8,59.8,7.8,14.7,17.4,.74);
 finish(.46,.19);
 shell(graphite,38.2,58.1,6.6,17.28,18.3,.28);
 for(const sign of [-1,1]){
  const z=20+sign*54;
  for(const y of [36,104]){
   finish(.65);
   axial(black,y,z,[[18.21,3.8],[18.54,3.55]],10);
   finish(.29,.64);
   axial(trim,y,z,[[18.43,2.96],[18.9,2.95],[19.4,2.32]],12);
   stroke(black,19.5,y,z,3.6,.72,sign*.59);stroke(black,19.5,y,z,.72,3.6,sign*.59);
  }
  // Step buttons sit outside the row of seven recessed lenses.
  finish(.35,.52);axial(trim,69,20+44*sign,[[18.23,5.2],[19.7,5.1],[20,4.35]]);
  finish(.42);axial(black,69,20+44*sign,[[19.9,3.95],[23.3,3.95],[24,3.3]]);
  stroke(ivory,24.1,69,20+44*sign,4.7,.86);
  if(sign>0)stroke(ivory,24.11,69,20+44*sign,.86,4.7);
 }
 for(let i=0;i<7;i++){
  finish(.61);axial(black,69,lampZ(i),[[18.15,3.18],[18.82,2.8]],10);
  finish(.25);axial(0x456255,69,lampZ(i),[[18.7,2.05],[19.45,1.94],[19.98,1.65]],10);
 }
 // Short Cyrillic legends are etched strokes, readable without a texture
 // atlas. The path coordinates are in the plane of the cover.
 const glyphs={
  Ч:[[0,0,0,2],[0,2,3,2],[3,0,3,4]],О:[[0,0,3,0],[3,0,3,4],[3,4,0,4],[0,4,0,0]],
  К:[[0,0,0,4],[0,2,3,0],[0,2,3,4]],Г:[[0,4,0,0],[0,0,3,0]],
  А:[[0,4,1.5,0],[1.5,0,3,4],[.6,2.6,2.4,2.6]],З:[[0,0,3,0],[3,0,3,4],[3,2,.8,2],[3,4,0,4]],
  Т:[[0,0,3,0],[1.5,0,1.5,4]],Р:[[0,4,0,0],[0,0,3,0],[3,0,3,2],[3,2,0,2]],
  М:[[0,4,0,0],[0,0,1.5,2.2],[1.5,2.2,3,0],[3,0,3,4]]
 };
 for(const [dial,text] of ['ЧОК','ГАЗ','ТОРМ'].entries()){
  const start=dialZ(dial)-(text.length-1)*2.65-1.5;
  for(let n=0;n<text.length;n++)for(const [x,y,a,b] of glyphs[text[n]]){
   stroke(ivory,18.48,78.4-(y+b)/2,start+n*5.3+(x+a)/2,Math.hypot(a-x,b-y)+.52,.83,Math.atan2(b-y,a-x));
  }
 }
 for(let i=0;i<3;i++){
  finish(.64);axial(black,dialY,dialZ(i),[[18.24,12.7],[18.56,12.3]],24);
  for(let k=0;k<=10;k++){
   const tick=angle(k/10),radius=14.1;
   stroke(k===5?accent:ivory,18.54,dialY+radius*Math.cos(tick),dialZ(i)+radius*Math.sin(tick),
    k%5?.7:1.55,k%5?2.45:3.72,tick);
  }
 }
 for(const z of [-26,-11]){
  finish(.3,.72);axial(trim,48,z,[[18.25,5.5],[20.7,5.4],[21.4,4.5]],6);
  finish(.43);axial(black,48,z,[[21.3,3.85],[23,3.54]]);
  finish(.26,.65);axial(trim,48,z,[[22.5,1.7],[31,2.3],[32,1.8]],10,
   p=>{p.y+=.36*(-p.x-22)});
 }
 // Bypass and profile switches, raised rim and a ribbed ventilation slot.
 for(let i=0;i<4;i++){
  const y=42+(i%2)*12,z=i<2?49:62;
  finish(.3,.46);axial(trim,y,z,[[18.3,4.74],[20,4.7],[20.6,4.14]]);
  finish(.41);axial(i===1?0xd33019:black,y,z,[[20.3,3.8],[23.5,3.8],[24.3,3.2]]);
 }
 for(let i=0;i<6;i++){
  stroke(0x555d6a,18.36,48.4,3+6*i,3,14,.18);
  stroke(black,18.42,49.1,3+6*i,3,13.2,.18);
 }
 finish(.31,.28);
 for(let i=-1;i<=1;i++)patch(trim,[i*8,68,80.14],5,13,2);
 patch(accent,[0,50,80.15],29,3.3);
 // One movable light avoids per-frame vertex-colour uploads.
 attach('stepLight');finish(.18,0,1);
 axial(0x5dffc6,0,0,[[19.98,1.92],[20.55,1.94],[20.93,1.54]],12);
 for(const key of knobs){
  attach(key);
  finish(.3,.53);
  axial(trim,0,0,[[18.45,10.8],[20.8,10.8],[21.3,9.95]],18);
  finish(.53);
  axial(black,0,0,[[21,9.75],[22,10.55],[30,10.55],[31,9.15]],36,(p,a,i)=>{
   if(i===1||i===2){
    const f=1-.054*(1+Math.cos(18*a));
    p.y*=f;p.z*=f;
   }
  });
  finish(.36,.31);
  axial(key==='brakeKnob'?0x992d21:key==='trimKnob'?0x1d5260:polymer,0,0,[[30.88,8.96],[31.68,8.71],[32.15,7.93]],20);
  finish(.49);
  stroke(ivory,32.28,4.98,0,1.84,5.8);
 }
}

export function controller(tools,side,face,accent,forearm){
 const {loft,finish,attach}=tools;
 sculptHand(tools,side,face,forearm);
 if(side===1)return;
 attach('handle');
 finish(.47,0,-21);
 loft(graphite,[[-96,11,16,-21],[-94,16,20,-21],[-89,18,22,-19],[-52,18,21,-12],
  [-21,18,20,-4],[20,17,20],[30,17,22],[36,17,25,1]]);
 finish(.72);
 loft(black,[[-110,6,6,-21],[-95,10,10,-21],[-88,10,10,-19]],12);
 for(let i=0;i<3;i++)loft(polymer,[[-109+4*i,7+i,7+i,-21],[-107+4*i,7+i,7+i,-21]],12);
 facePlate(tools,accent);
 attach('lever');finish(.31,.5,-22);
 loft(brass,[[-48,8,6,-1],[-45,11,5.6,-2],[-38,11,4,-5.45],[-35,11,4,-6],
  [-32,11,4,-5.45],[-19,10,5,-4],[0,9,7]],16);
 finish();
}

export function driverMaterial(style,firstHead,id){
 // Metal, skin and fabric remain one indexed draw. Broad reflections
 // approximate the two ceiling strip lights, without a second room pass.
 const m=new MeshStandardMaterial({vertexColors:true});
 const clock=m.userData.chronograph={value:0};
 const expression=m.userData.expression=expressionState(firstHead);
 m.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec3 finish; varying vec4 vFinish;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\n /* driver finish */');
  shader.fragmentShader='varying vec4 vFinish;\n'+shader.fragmentShader
   .replace('void main() {',gripShade+'void main() {')
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=abs(surface+9.)<.5?mix(.62,.478,nailGloss):abs(surface+3.)<.5?max(.79,vFinish.x):vFinish.x;')
   .replace('#include <metalnessmap_fragment>','float metalnessFactor=abs(surface+9.)<.5?0.:vFinish.y;')
   .replace('#include <opaque_fragment>',`
    vec3 bounced=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    float strip=1.0-smoothstep(.03,.13+.35*roughnessFactor,abs(abs(bounced.x)-.36));
    float spec=metalnessFactor*.76+pow(saturate(1.0-roughnessFactor),3.0)*.26;
    if(vFinish.z>=0.||metalnessFactor>0.)outgoingLight+=spec*(.17+.77*strip*smoothstep(.08,.51,bounced.y))*mix(vec3(1.),diffuseColor.rgb,.47);
    outgoingLight+=max(vFinish.z,0.)*diffuseColor.rgb*1.6;
    if(vFinish.z==0.&&vFinish.w>19.5)outgoingLight*=gripShadow(vPanel,vFinish.w);
    #include <opaque_fragment>`);
  kitMaterial(shader,style);
  driverSurface(shader,style,id);
  expressionShader(shader,expression);
  wristMaterial(shader,clock);
 };
 m.customProgramCacheKey=()=> 'driver-finishes-22';
 return m;
}
