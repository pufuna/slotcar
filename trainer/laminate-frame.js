import * as T from 'three';
import {laminate,boardPlans,circle} from './fr4.js';
export {boardPlans} from './fr4.js';

// Small weave only under magnification. Fade it out beyond pixel
// resolution so exposed glass cannot shimmer in the driving camera.
function milledGlass(material){
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vLaminate;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nvLaminate=position;');
  shader.fragmentShader='varying vec3 vLaminate;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 strand=vLaminate.xz*1.95;
   float view=1.-smoothstep(.15,.55,length(fwidth(strand)));
   float linen=cos(6.283185*strand.x)*cos(6.283185*strand.y);
   float resin=sin(.5*strand.x+.28*strand.y)*sin(.42*strand.y-.11*strand.x);
   float wall=1.-abs(normalize(cross(dFdx(vLaminate),dFdy(vLaminate))).y);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.76,.67,.5),wall)*(1.+.037*resin+.075*linen*view);
  `);
 };
}

export function laminateFrame(key,{sheet,stamping,add,box,rod,steel,brass,titanium,ink,rear,xs,edge,y}){
 const {gauge,foil,bridges,parts}=laminate(key);
 const riveted=key==='kolhoza';
 const stock=new T.MeshStandardMaterial({color:riveted?0xc6b468:foil?0xb5b76d:0x9ca570,roughness:.55,metalness:.04});
 const copper=new T.MeshStandardMaterial({color:0xb67743,roughness:.41,metalness:.68});
 if(riveted)milledGlass(stock);
 const top=.8+gauge;
 for(const p of boardPlans(key)){
  const skin=foil?.035:0;
  // sheet() adds .075 bevel on both faces. Keep the end faces at
  // exactly the specified clearance and total laminate thickness.
  sheet(stock,p.outline,p.holes.concat(p.bores??[]),p.base+.075,gauge-.15-skin);
  if(foil)add(copper,stamping(p.outline,p.holes,skin-.01,.005),0,p.base+gauge-skin+.005,0);
 }
 function rivet(x,z,h,metal=brass){
  // Head exposed on top. A flush countersink stops at the reference
  // underside even in the bottom camera, leaving full race clearance.
  add(metal,new T.CylinderGeometry(1.48,1.8,.46,24),x,h+.218,z);
  add(metal,new T.CylinderGeometry(1.10,1.49,.18,24),x,h+.53,z);
  add(ink,new T.CylinderGeometry(.56,.69,.08,16),x,h+.59,z);
  const countersink=stamping(circle(0,0,1.49),[circle(0,0,.60)],.18,.02);
  add(metal,countersink,x,.82,z);
  add(metal,new T.CylinderGeometry(1.30,1.30,h-1.01,20),x,(h+1.01)/2,z);
  add(ink,new T.CylinderGeometry(.61,.61,.09,18),x,.965,z);
 }
 function screw(x,z,h){
  if(riveted)return rivet(x,z,h,steel);
  add(steel,new T.CylinderGeometry(1.46,1.58,.51,20),x,h+.245,z);
  add(ink,new T.CylinderGeometry(.82,.82,.075,6),x,h+.52,z);
  add(steel,new T.CylinderGeometry(1.18,1.79,.15,18),x,.875,z);
  box(ink,x,.81,z,2,.02,.28);
 }
 for(const s of [-1,1]){
  // Angle bracket, bearing shell, visible races and a dark dust shield.
  const z=s*14.79;
  const outline=[[-4.7,top],[-4.7,4.55],[-3.97,rear.y]];
  for(let i=1;i<=24;i++)outline.push([-3.97*Math.cos(i*Math.PI/24),rear.y+3.97*Math.sin(i*Math.PI/24)]);
  outline.push([4.7,4.55],[4.7,top]);
  const lug=stamping(outline,[circle(0,rear.y,3.02)],.94,.035).rotateX(-Math.PI/2);
  add(titanium,lug,rear.x,0,z+.47);
  box(titanium,rear.x,top+.4,z-s*2.85,9.4,.8,6.65);
  screw(rear.x-2.6,s*10.4,top+.8);
  for(const [a,b,d,m] of [[2.98,2.54,2.06,steel],[2.53,1.62,1.94,ink],[1.61,1.2,2.18,steel]]){
   const ring=stamping(circle(0,0,a),[circle(0,0,b)],d,.016).rotateX(-Math.PI/2);
   add(m,ring,rear.x,rear.y,z+d/2);
  }
  if(parts===3)for(const {x} of bridges){
   if(riveted){
    // Two pairs of clinched fasteners on each bridge. Their upper
    // faces retain the bars but do not stiffen the centre plate.
    for(const z of x<0?[16,23.5]:[14.8,22.9]){
     add(steel,new T.CylinderGeometry(1.95,1.95,.12,20),x,top+.06,s*z);
     rivet(x,s*z,top+gauge+.12);
    }
   }else{
    box(brass,x,top+.06,s*23.75,4.84,.12,7.35);
    screw(x,s*24,top+gauge+.12);
   }
  }
  // Body tubes on flat solder pads and two short retaining straps.
  for(const x of xs){
   const centre=s*(edge-6.2);
   box(brass,x,top+.1,centre,4.2,.2,9.9);
   add(brass,rod(.84,10.8),x,y,centre);
   add(ink,rod(.53,.19),x,y,s*(edge-.75));
   for(const a of [-1,1]){
    const bead=new T.SphereGeometry(1,14,8).scale(.76,.6,3.65);
    add(steel,bead,x+a*.83,top+.62,centre);
   }
  }
  if(riveted){
   // Paired upper stops, a transverse guide plate and a short rear
   // bracket. No lightening window in the middle of the rail.
   const plate=stamping([[47.6,20.2],[48.7,19],[54.1,19],[55.2,20.2],
    [55.2,28],[54.1,29],[48.7,29],[47.6,28]].map(([x,z])=>[x,z*s]),[],.53,.036);
   add(titanium,plate,0,top+.036,0);
   for(const z of [21.5,26.5])rivet(51.5,s*z,top+.60);
   for(const x of [18.5,-2.5]){
    box(titanium,x,top+.36,s*11.6,4.5,.58,9.5);
    rivet(x,s*14.5,top+.65);
   }
   continue;
  }
  // Limiting tabs allow the centre to float relative to the pans.
  for(const x of [-5,37]){
   const u=x<0?17.1:12;
   box(brass,x,top+.43,s*(u+1),4.8,.52,9.5);
   screw(x,s*(u+3.95),top+.69);
  }
 }
}
