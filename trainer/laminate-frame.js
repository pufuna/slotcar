import {solder} from './joint-finish.js';
import * as T from 'three';
import {laminate,boardPlans,circle,juniorRail,juniorPost,juniorSpindle,juniorEdge} from './fr4.js';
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

// Widen the lower chamfer just at the two new holes. The flared
// ends of the eyelets must stay flush with the underside at 0.8 mm.
function recess(g,pins){
 const p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  if(p.getY(i)>-.074)continue;
  for(const [x,z] of pins){
   const dx=p.getX(i)-x,dz=p.getZ(i)-z;
   if(Math.abs(Math.hypot(dx,dz)-.68)<.001)p.setXYZ(i,x+dx*.96/.68,p.getY(i),z+dz*.96/.68);
  }
 }
 g.computeVertexNormals();
 return g;
}

export function laminateFrame(key,{sheet,stamping,add,box,rod,steel,brass,titanium,ink,rear,xs,edge,y,brushless}){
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
  const holes=p.holes.concat(p.bores??[]);
  // File the gear side of the centre blank only, including its foil.
  // At the inboard stop the teeth reach 16.328 mm from the centre.
  // Allow for the .075 mm bevel of the stock. Leave the opposite edge,
  // motor aperture, bearing seats and nominal blank mass unchanged.
  const outline=p.name==='centre'?p.outline.map(([x,z])=>[x,x<=-40?Math.min(z,juniorEdge-.075):z]):p.outline;
  const pins=brushless&&!foil&&p.name==='centre'?juniorRail(key).lands:null;
  if(pins)for(const [x,z] of pins)holes.push(circle(x,z,.68));
  sheet(stock,outline,holes,p.base+.075,gauge-.15-skin,pins?g=>recess(g,pins):null,skin);
  if(foil)add(copper,stamping(outline,holes,skin-.01,.005),0,p.base+gauge-skin+.005,0);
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
 function screw(x,z,h,post=false){
  if(riveted)return rivet(x,z,h,steel);
  add(steel,new T.CylinderGeometry(1.46,1.58,.51,20),x,h+.245,z);
  add(ink,new T.CylinderGeometry(.82,.82,.075,6),x,h+.52,z);
  if(post){
   // A cut slot in the head avoids drawing a line and two overlapping
   // faces in the same plane as the bottom of the board.
   const slot=[[-1.11,-.18],[1.11,-.18],[1.11,.18],[-1.11,.18]];
   const cap=stamping(circle(0,0,1.40),[slot],.15,.023);
   add(steel,cap,x,.823,z);
   box(ink,x,.969,z,2.25,.04,.39);
   return;
  }
  add(steel,new T.CylinderGeometry(1.18,1.79,.15,18),x,.875,z);
  box(ink,x,.81,z,2,.02,.28);
 }
 // Folded cheeks carry flanged U70s. The same outer face locates
 // the external lip in fitRearBearings. The mill clears the cylindrical
 // body even at the flats of the polygon after the edge bevel.
 const {seat,stock:thick,bevel}=juniorPost;
 const bore=juniorSpindle.bearing.od/2/Math.cos(Math.PI/40)+bevel+.006;
 const linked=key==='split',t=linked?.68:.8;
 const r=riveted?3.12:linked?3.20:3.55;
 const bend=top+t;
 if(linked){
  // Transverse web and asymmetric feet around the D-can opening.
  const web=[[-55.25,8.31],[-55.25,-8.31],[-51.7,-8.31],[-52.25,-4.1],[-52.25,4.1],[-51.7,8.31]];
  add(steel,stamping(web,[],t-.06,.03),0,top+.03,0);
 }
 for(const s of [-1,1]){
  // The kit has two broad feet. The folded versions narrow to a tab
  // below the eye. Keep the foot flat against the laminate at all gauges.
  const left=riveted?4.36:linked?4.85:4.6,right=riveted?1.35:linked?1.55:1.7;
  const sweep=parts===2?.18:riveted?.71:.87;
  const outline=[[-left,bend+.035],[-left+.35,bend+.8]];
  for(let i=0;i<=36;i++){
   const a=-sweep+i*(Math.PI+2*sweep)/36;
   outline.push([-r*Math.cos(a),rear.y+r*Math.sin(a)]);
  }
  outline.push([right,bend+.68],[right,bend+.035]);
  const lug=stamping(outline,[circle(0,rear.y,bore)],thick,bevel).rotateX(-Math.PI/2);
  add(linked?steel:titanium,lug,rear.x,0,s*(seat-bevel-thick/2)+thick/2);
  const toe=linked?(s>0?2.9:4.2):right;
  const foot=[[-left,seat-.03],[toe,seat-.03],...(linked?[[toe,14.18],[right,13.60]]:[]),
   [right,9.1],[right-.78,8.34],[-left+.55,8.34],[-left,9.06]];
  const plate=stamping(foot,[circle(-2.6,10.4,1.48)],t-.06,.03);
  if(s<0)plate.rotateX(Math.PI).translate(0,t-.06,0);
  add(linked?steel:titanium,plate,rear.x,top+.03,0);
  // Foot screws and clinched rivets pass through the board and the
  // bracket. Their recessed heads share the board's underside datum.
  if(!riveted){
   add(steel,new T.CylinderGeometry(1.26,1.26,bend-.99,24),rear.x-2.6,(bend+.99)/2,s*10.4);
  }
  screw(rear.x-2.6,s*10.4,bend,true);
  if(linked||riveted){
   const fillet=new T.SphereGeometry(1,22,10).scale(2.43,.42,.59);
   add(steel,solder(fillet),rear.x-1.15,bend+.05,s*(seat-thick-.22));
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
    add(steel,solder(bead),x+a*.83,top+.62,centre);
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
