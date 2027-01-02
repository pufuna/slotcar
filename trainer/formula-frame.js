import {solder} from './joint-finish.js';
import * as T from 'three';
import {stayFoot,frontAxle,formulaParts,axleStand,formulaFace} from './formula-spec.js';

// Inline F1. X points to the flag. Keep the centre open beneath the gear,
// with the axle carried by two folded tabs independent of the side pans.
export function formulaFrame(design,{sheet,stamping,add,box,rod,steel,brass,titanium,ink,spring,xs,edge,y,rear}){
 const {tail,tip}=formulaParts(design),mack=design==='mack',dubick=design==='dubick';
 const arc=(x,z,r,n=22)=>Array.from({length:n},(_,i)=>{
  const a=Math.PI*2*i/n;
  return [x+r*Math.cos(a),z+r*Math.sin(a)];
 });
 const fillet=(x,h,z,l=1.5)=>add(steel,solder(new T.SphereGeometry(1,12,8)).scale(l,.94,.98),x,h,z);
 const v=frontAxle,front=v.x,sideEnd=axleStand-.1;
 // Blade at the flag. Horky and Mack have a star-shaped rim, Dubick
 // uses an eye with triangular openings on either side of the neck.
 const ring=arc(51,0,dubick?4.68:4.27,32);
 for(let i=1;i<32;i+=2){
  const tooth=dubick?.07:.23;
  ring[i][0]+=(ring[i][0]-51)*tooth;ring[i][1]*=1+tooth;
 }
 sheet(steel,ring,[arc(51,0,2.1)],2.04,.68);
 sheet(steel,[[33,-3],[40,-4],[48,-1.7],[48,1.7],[40,4],[33,3]],
  [[[35,-.73],[44,-.73],[46,0],[44,.73],[35,.73]]],1.9,.68);
 const stop=mack?-11:dubick?-16:-15;
 if(mack||dubick){
  // Central tongue ends in a long trapped T spring on the Mack.
  const w=mack?8.3:6.25;
  sheet(steel,[[stop,-w],[32,-w+.9],[37,-4],[40,-4],[40,4],[37,4],[32,w-.9],[stop,w]],
   [[[stop+2,-.68],[4,-.68],[4,.68],[stop+2,.68]]]);
  box(spring,(stop+4)/2,1.62,0,6-stop,.76,.76);
  for(const x of [3,stop+3]){
   add(steel,rod(.56,5.3),x,2.31,0);
   for(const z of [-2,2])fillet(x,1.96,z,.68);
  }
 }else{
  sheet(steel,[[-14,-8],[31,-6.8],[37,-4],[40,-4],[40,4],[37,4],[31,6.8],[-14,8]],
   [[[-12,-.75],[32,-.75],[34,0],[32,.75],[-12,.75]]]);
  box(spring,22,2.14,0,22,.64,.76);
  for(const x of [12,32])add(steel,rod(.62,4.8),x,2.25,0);
 }
 // Tabs bent upwards to receive the rear bearings. The hole is cut
 // through the stock, so it remains visible from the back and below.
 if(dubick){
  // F12026 underside. One continuous bridge between the motor
  // window and the crown slot. The two front corners are chamfered.
  const edge=[[-16.35,6.14],[-29,6.43],[-32,8.6],[-36,9.3],
   [-36,sideEnd],[rear.x-4,sideEnd],[rear.x-4,4.14],[rear.x+6,4.14]];
  const window=[[formulaFace,4.34],[-25.56,4.34],[-23.94,2.77]];
  const slot=[[-46.6,12.88],[-39.34,12.88],[-39.34,13.65],[-46.6,13.65]];
  const flip=path=>path.map(([x,z])=>[x,-z]).reverse();
  sheet(steel,[...edge,...flip(edge)],[[...window,...flip(window)],slot,flip(slot)]);
 }
 const cheek=stamping([[-4,.96],[10,.96],[8,3.54],[4,rear.y-1],[3,rear.y+2.35],
  [1,rear.y+3.46],[-1.85,rear.y+3.28],[-4,rear.y+1]],[arc(0,rear.y,2.46,48)],.88,.045).rotateX(-Math.PI/2);
 for(const s of [-1,1]){
  const side=(m,outline,holes=[],base,h)=>{
   const mirror=path=>path.map(([x,z])=>[x,z*s]);
   sheet(m,mirror(outline),holes.map(mirror),base,h);
  };
  if(dubick){
   // Long slender springs interlock with a second, inboard brass leaf.
   side(steel,[[-35,6.9],[31,5.72],[36,4.1],[39,4.1],[39,6.1],[32,6.8],[-34,8.7]]);
   side(brass,[[tail,9.4],[-22,8.6],[27,7.36],[36,12],[30,14.7],[tail,15.46]],
    [[[-3,9.54],[27,8.58],[-2,10.43],[-1,11.44],[-5,10.23]],
     [[-29,11.75],[-19,11.75],[-17,12.76],[-29,12.76]]]);
   side(brass,[[tail,16.15],[1,16.15],[2,17.4],[tip,17.4],[tip,edge],[tail,edge]]);
   box(steel,16,1.34,s*16.09,36,.82,1.04);
   side(steel,[[-21,0],[-19.36,0],[-19.36,8.2],[-25,22],[-25,edge],[-26.8,edge],[-26.8,22],[-21,8.2]],[],2.95,.58);
   box(titanium,-20,2.34,s*7,3,1.3,1.4);
   for(const x of [29,-22.68]){
    add(steel,rod(.52,6),x,2.26,14.7*s);
    for(const z of [12.62,16.44])add(steel,new T.SphereGeometry(.73,12,8).scale(1.22,1,1),x,2,s*z);
   }
  }else if(mack){
   // Large rectangular motor bay and full brass wings with a step at the front.
   side(steel,[[-38,8.7],[31,7.95],[36,5.2],[37,6.8],[32,9.38],[-9,9.98],[-15,12.46],[-38,12.46]]);
   side(brass,[[tail,13.3],[-15,13.3],[-8,10.62],[tip,10.04],[tip,16],[22,16],[22,23],
    [20,edge],[tail+2,edge],[tail,24]]);
   side(steel,[[-37,9.4],[-17,9.4],[-9,6.53],[-9,8.26],[-16,11.27],[-37,11.27]],[],2.03,.59);
   box(steel,-23,2.02,s*13.8,1.05,.48,6.5);
   side(titanium,[[25,12.3],[36,12.3],[36,13.71],[26,15.2]],[],2.1,.42);
   box(spring,13,2.13,s*9.61,42,.49,.61);
  }else{
   // Twin steel outriggers inside the gold-coloured stepped pans.
   for(const z of [8.82,10.48]){
    side(steel,[[-21,z],[31,z-1.08],[36,z-2.8],[35,z-1.55],[31,z-.26],[-21,z+.87]]);
   }
   side(brass,[[tail,15.2],[-15,15.2],[-10,11.98],[27,11.08],[tip,12.67],
    [tip,17.23],[22,18.86],[22,edge],[tail,edge]],
    [[[22,14.1],[20,15.35],[13,15.42],[12,16.23],[19,16.23],[23.36,14.71]],
     [[-26,17.4],[-20,17.4],[-16,15.6],[-20,18.25],[-26,18.25]]]);
   side(titanium,[[-35,12.5],[-18,9.05],[-12,9.05],[-18,11.4],[-34,14.4]],[],1.95,.56);
   add(steel,rod(.65,12),-14,2.26,s*8);
   box(spring,31,2.18,s*12,6,.63,1.31);
   fillet(-14,2.29,s*10);
  }
  // The Dubick has a closed rear plate with a slot for the crown.
  // Leave the large rectangular opening and the V on the Mack.
  if(mack){
   side(steel,[[rear.x-4,13],[rear.x+6,.2],[rear.x+9,.2],[rear.x+9,9.6],
    [-34,9.6],[-34,sideEnd],[rear.x-4,sideEnd]],
    [[[-44.9,12.96],[-37,3.48],[-37,12.96]]]);
  }else if(!dubick){
   side(steel,[[rear.x-4,12.2],[-39.4,8.27],[-37,8.27],[-37,11.3],
    [-21,9.77],[-19.42,11.27],[-34.34,14.4],[-40,sideEnd],[rear.x-4,sideEnd]]);
   side(titanium,[[-33.79,.16],[-31.4,.16],[-31.4,9.6],[-33.79,9.6]]);
  }
  add(steel,cheek.clone(),rear.x,0,14.12*s+.44);
  if(dubick||mack){
   const brace=mack?-25:-20;
   for(const z of [8.28,12.78])fillet(brace,2.52,s*z,1.22);
   if(mack)side(steel,[[-26.25,10],[-24.87,10],[-22.12,edge],[-23.2,edge]],[],2.46,.52);
  }
  // Soldered pin tubes line up with the removable shell fasteners.
  for(const x of xs){
   add(brass,rod(.83,7.46),x,y,s*(edge-4.39));
   add(ink,rod(.42,.21),x,y,s*(edge-.66));
   for(const a of [2.4,7.44])fillet(x,y-.51,s*(edge-a));
  }
  // Front stampings scaled from the three separate shop views.
  // The inner shoulders locate the folded ears, the outer tips carry
  // the diagonal wire stays. The central tongue is above the stamping.
  if(dubick){
   side(steel,[[32.8,6.4],[36.6,4.4],[38.3,0],[44.4,0],[44.8,7.2],[48.3,15.56],
    [48.3,17.86],[40.2,14.57],[39.2,8.6],[36.3,8.6],[36.3,11.65],[34.8,11.65],[34.8,7.9]],
    [[[40,2.36],[42.96,2.36],[43.2,6.99],[41.5,6.99]]]);
  }else if(mack){
   side(steel,[[33.7,6.9],[38.5,5.73],[39.1,0],[43.97,0],[43.97,10.1],[47.6,14.64],
    [47.6,16.39],[33.9,16.39],[33.9,15.18],[39,14.12],[39,8.38],[33.7,8.38]]);
  }else{
   side(steel,[[30,7.58],[36,5],[38,0],[43.6,0],[43.6,9.64],[46.76,14.6],[46.76,16.38],
    [41.1,16.38],[40,8.6],[34,9.6],[34,14.6],[30,14.6]],
    [[[39.4,2],[42.1,2],[42.1,8.61],[40.5,7.33]]]);
  }
  // Pressed sleeve passes through a real hole. Its two shoulders and
  // the wire stay stop inboard of the rotating boss.
  const post=stamping([[v.back,v.foot],[v.tip,v.foot],[45.05,v.radius+.53],[44.14,v.radius+1.9],
   [41.92,v.radius+1.9],[40.94,v.radius+.48]],[arc(front,v.radius,1.31,40)],.87,v.bevel).rotateX(-Math.PI/2);
  add(steel,post,0,0,s*v.post+.435);
  const profile=[[.8,-1.47],[1.21,-1.47],[1.25,-1.43],[1.25,.53],[1.62,.53],
   [1.69,.60],[1.69,1.04],[1.61,1.13],[1.17,1.13],[1.17,1.44],[.8,1.44],[.8,-1.47]];
  const bush=new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),40);
  add(brass,bush.rotateX(s*Math.PI/2),front,v.radius,s*v.post);
  const {x,z}=stayFoot(design);
  fillet(x,1.79,s*z,.75);
  if(!mack){
   side(titanium,[[32,9.6],[38,10.37],[39.7,11.19],[32,10.73]],[],2,.7);
   for(const x of [32.7,35.8])add(steel,rod(.43,4.47),x,2.62,s*8.8);
  }
 }
}
