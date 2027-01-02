import {sideGear,hubInset} from './drive.js';

// ES-24U §4.9.4. Workshop-built laminates. Dimensions in mm. The three
// plates in the split version are linked by two additional straps.
// ES-24U workshop assembly. Only length, ID, OD, shields, flange
// and the number of balls are specified by the catalogue. All other
// assembly dimensions, including the section of the JK U70, are estimates.
export const juniorSpindle=Object.freeze({name:'JK A1',length:55,
 bearing:Object.freeze({name:'JK U70',od:4.76,bore:2.36,length:1.98,
  lip:.30,shield:true,balls:5,knownBalls:true,estimated:true})});
export const juniorPost=Object.freeze({seat:15.298,stock:.94,bevel:.035});
// Finished gear-side edge, including the stock bevel, in chassis mm.
export const juniorEdge=16.175;
export const playViews=['playGear','playRest','playWheel'];

// Positive travel moves towards the opposite wheel (right in the
// rear view). The assembled position is not halfway between the stops.
export function axleTravel(stops,view,mm){
 const shift=Number.isFinite(mm)?mm:view==='playWheel'?stops.drive:view==='playGear'?-stops.wheel:0;
 return Math.min(stops.drive,Math.max(-stops.wheel,shift));
}

// Axial distances in chassis coordinates. Positive z faces the gear.
// Shoulder on the rim is 0.05 mm inside its tyre. Starting at each
// clamping face and walking inwards keeps the gaps independent of tyre OD.
export function axleStops({spindle,edge,rim}){
 const race=juniorPost.seat+spindle.bearing.lip;
 const gear=sideGear.plane+sideGear.offset-sideGear.width/2;
 const hub=edge-rim.width+hubInset;
 const washers=[];
 function stack(face,side,widths){
  for(const width of widths){
   washers.push({width,z:side*(face-width/2)});
   face-=width;
  }
  return face-race;
 }
 const drive=stack(gear,1,[.56,.56]); // JK U54 x2
 const wheel=stack(hub,-1,[4.06,.254]); // Koford M734 + JK U72
 return {washers,drive,wheel,total:drive+wheel};
}

export const laminates={
 one:{name:'Стеклотекстолит · 2 детали',parts:2,gauge:1.6,foil:true,bridges:[{x:73.3,width:5.6}],mounts:[-31,32]},
 kolhoza:{name:'KOLHOZA · 1,5 мм',parts:3,gauge:1.5,foil:false,bridges:[{x:26,width:5.6},{x:-9,width:5.6}],mounts:[-31,31]},
 split:{name:'Стеклотекстолит · 3 детали',parts:3,gauge:2,foil:false,bridges:[{x:47,width:5},{x:-14,width:5}],mounts:[-31,32]}
};
export const laminate=frame=>laminates[frame]??laminates.one;

// Estimated conversion on the narrow, fixed strip beside the gear.
// Only the two-piece frame has a copper face that can be soldered.
export function juniorRail(frame){
 const {gauge,foil}=laminate(frame);
 return {lands:[[-45.7,14.73],[-42.85,14.73]],top:.8+gauge,
  compact:true,toe:foil?.8:1.04,wetX:.78,wetZ:.78,rivet:foil?0:gauge};
}

// The only large through cut in the centre carries the D-can. Side
// plates and rails are solid. The thin copper skin follows the board.
const reflect=path=>path.map(([x,z])=>[x,-z]);
const both=half=>[...half,...reflect(half).reverse()];
const rect=(x,z,dx,dz)=>[[x-dx,z-dz],[x+dx,z-dz],[x+dx,z+dz],[x-dx,z+dz]];
export function circle(x,z,r){
 return Array.from({length:40},(_,i)=>[x+r*Math.cos(i*Math.PI/20),z+r*Math.sin(i*Math.PI/20)]);
}
export function boardPlans(key){
 const {parts,gauge,bridges}=laminate(key);
 const out=[];
 const panel=(name,outline,holes=[],base=.8)=>out.push({name,outline,holes,base,gauge});
 if(key==='kolhoza'){
  // Slot Racing Shop KOLHOZA, solid centre variant. Adapt the silhouette
  // to the simulation's 115 mm axle-to-guide span and actual gear mesh.
  const centre=both([[-59,7.4],[-57.8,8.5],[-56.2,8.5],[-56.2,15.2],[-55.1,16.3],
   [-41,16.3],[-38.8,19.1],[-19.1,19.1],[-12.6,10.4],[32.5,10.4],[32.5,18.3],
   [40.3,18.3],[46,30.5],[55.2,30.5],[56.3,29.3],[57.5,10.5],[54.8,7.2],
   [58.6,5.9],[64,5.9],[66.94,5.09],[69.09,2.94],[69.9,.45]]);
  const opening=[[-49.3,12.35],[-47.7,13.3],[-41.5,13.3],[-39.5,17.4],
   [-30.3,17.4],[-28.3,15.4],[-18.45,-3.3],[-18.45,-14.5],[-21.1,-16.9],
   [-35.8,-16.9],[-39.5,-15.8],[-43.35,-11.8],[-45.7,-6.8],[-49.3,4.2]];
  panel('centre',centre,[circle(64,0,2.38),opening]);
  const pan=[[-39.5,29.1],[-32,28.7],[-25.6,21.1],[-16.2,21.1],[-9.5,12.2],
   [30.5,12.2],[30.5,20.2],[38.3,20.2],[38.3,25.2],[35.8,26.8],[34.6,29],
   [34.6,38.8],[33.5,39.6],[-38.6,39.6],[-39.5,38.7]];
  panel('right',pan);panel('left',reflect(pan));
  for(const {x,width} of bridges){
   const half=width/2;
   const end=Array.from({length:11},(_,i)=>[x+half*Math.cos(i*Math.PI/10),23.5+half*Math.sin(i*Math.PI/10)]);
   panel('strap',both(end),[],.8+gauge+.12);
  }
  // Drill the countersunk fixings in the actual supporting plate.
  // They are occupied by metal, separate from the open motor aperture.
  for(const p of out){
   const holes=[];
   for(const side of [-1,1]){
    const hole=(x,z)=>holes.push(circle(x,side*z,1.52));
    if(p.name==='centre'){
     hole(-53.6,10.4);hole(51.5,21.5);hole(51.5,26.5);
    }
    if(p.name===(side>0?'right':'left')){
     hole(18.5,14.5);hole(-2.5,14.5);
    }
    for(const {x} of bridges)if(p.name===(side>0?'right':'left')||
     p.name==='strap'&&Math.abs(p.outline[0][0]-x)<3){
     for(const z of x<0?[16,23.5]:[14.8,22.9])hole(x,z);
    }
   }
   p.bores=holes;
  }
  return out;
 }
 const split=parts===3;
 const centre=both([[-57.6,13],[-55.6,16.3],[-40.5,16.3],[-39,18.6],[-14,18.6],
  [36,split?13.5:15],[52,split?11.8:13],[61,7.2],[67,6],[69.5,3.8]]);
 const window=both([[-49,11],[-47,13.3],[-41,13.3],[-39.5,16.5],[-19.8,16.5],[-18,14.4]]);
 panel('centre',centre,[circle(64,0,2.38),window]);
 out[0].bores=[-1,1].map(s=>circle(-53.6,s*10.4,1.52));
 const pan=[[-39.2,20.2],[-38.8,37.4],[-36.5,39.6],[48,39.6]];
 if(split){
  const half=[...pan,[54,36],[54,14],[36,14.8],[-14,19.8]];
  panel('right',half);panel('left',reflect(half));
  for(const {x,width} of bridges)panel('strap',rect(x,0,width/2,27.5),[],.8+gauge+.12);
 }else{
  // Continuous U around the guide, a full-width unbroken front bridge.
  const {x,width}=bridges[0];
  const half=[...pan,[65,36],[x+width/2,28],[x+width/2,0],[x-width/2,0],
   [x-width/2,17],[60,14.5],[51,14.5],[36,16.35],[-14,19.8]];
  const outside=half.slice(0,6),inside=half.slice(8);
  panel('wrap',[...outside,...reflect(outside).reverse(),...reflect(inside).reverse(),...inside]);
 }
 return out;
}

// ProSlot motor specifications, D-can, rows PS-2001 and PS-2000.
// The complete motors have 30° advance. Do not mix in the separate
// replacement armature's advance. The magnetic dimensions are estimates.
export const sixteen=[
 ['ps16','ProSlot SpeedFX S16D · 2001',60,28],
 ['d16','ProSlot 16D · 2000',70,30]
];
export function group16(code){
 const [id,name,turns,gauge]=sixteen.find(x=>x[0]===code)??sixteen[0];
 const wireRatio=92**((28-gauge)/39),lengthRatio=turns/60;
 const resistance=lengthRatio/(wireRatio**2);
 const copperRatio=lengthRatio*wireRatio**2;
 return {code:id,name,group:16,turns,gauge,timing:30,diameter:13,stack:10.4,
  magnet:{material:'ferrite',segments:2,length:12.7,height:13.97,thickness:3.81},
  grams:2.8*(copperRatio-1),cooling:.88,turnRatio:lengthRatio,
  resistance,copperShare:.65*resistance/(.35+.65*resistance),
  circuit:.35+.65*resistance,inertiaRatio:1+.14*(copperRatio-1)};
}

// Estimate the difference from the stock two-piece assembly. Copper is
// on one face only. Both axle mounts and the drive are unchanged.
export function boardMass(key){
 const {foil}=laminate(key);
 let grams=0,moment=0;
 for(const {outline,holes,gauge} of boardPlans(key)){
  const copper=foil?.035:0,perMM2=(gauge-copper)*.00185+copper*.00896;
  for(const path of [outline,...holes]){
   let area=0,first=0;
   for(let i=0;i<path.length;i++){
    const [x,z]=path[i],[u,v]=path[(i+1)%path.length];
    const triangle=(x*v-z*u)/2;
    area+=triangle;first+=triangle*(x+u)/3;
   }
   const density=Math.sign(area)*(path===outline?1:-1)*perMM2;
   grams+=area*density;moment+=first*density;
  }
 }
 return {grams,moment};
}
const ref=boardMass('one'),milled=boardMass('kolhoza');
export const plateDelta=milled.grams-ref.grams;
export const plateMoment=milled.moment-ref.moment;
