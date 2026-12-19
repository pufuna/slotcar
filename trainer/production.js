import * as T from 'three';
import {pivotMM,production32Scale} from './drive.js';

// Slot Racing Shop: JK C26C / C26P, C95C, C25C / C25P, C1C / C1P,
// Champion 420 and Parma 575. The stampings live in the 1/24 shell grid
// and shrink with the 1/32 assembly. X points to the guide, +Z to the spur.
const circle=(x,z,r,n=28)=>Array.from({length:n},(_,i)=>{
 const a=2*Math.PI*i/n;
 return [x+r*Math.cos(a),z+r*Math.sin(a)];
});
const rect=(x,z,u,v)=>[[x,z],[u,z],[u,v],[x,v]];
const mirror=path=>path.map(([x,z])=>[x,-z]);
const both=path=>[...path,...mirror(path).reverse()];
const mounts={
 c1:[-29,26],c5:[-29,26],parma:[-30,-6,26],c25:[-31,29],
 c26:[-32,29],c95:[-32,29],champion:[-22,18]
};
export const productionMounts=(id,frame)=>({
 xs:mounts[frame]??mounts[id==='prod32'?'c1':'c26'],edge:40.4,y:id==='prod32'?3.54:3.08
});

export function productionCuts(id,design){
 const plans=[],small=id==='prod32',base=.8/(small?production32Scale:1)+.075;
 const plate=(outline,holes=[],material='steel',y=base,depth=small?.74:.82)=>plans.push({outline,holes,material,y,depth});
 function pair(outline,holes=[],...args){
  plate(outline,holes,...args);
  plate(mirror(outline),holes.map(mirror),...args);
 }
 const pivot=pivotMM(id),x25=design==='c25',bl=design==='c95';
 // Raised eye with a rolled edge under the guide nut. Cheetah 11 has
 // a toothed outside rim, visible when the guide assembly is taken off.
 const rim=[];
 for(let i=0;i<=36;i++){
  const a=Math.PI*(i/24-.75);
  const r=small&&design!=='parma'&&(i%4===1||i%4===2)?6.25:5.22;
  rim.push([pivot+r*Math.cos(a),r*Math.sin(a)]);
 }
 plate([[49,-3.3],[51,-6.8],[56,-7.7],...rim,[56,7.7],[51,6.8],[49,3.3]],
  [circle(pivot,0,2.52)],design==='parma'?'brass':'steel',small?2.13:1.93,small?.54:.73);
 if(design==='parma'){
  // International 32: brass centre pan, keyed cross-slide, long return
  // flanges and a narrow bridge behind the longitudinal motor opening.
  plate(both([[-56,15.7],[-34,15.7],[-23,13.3],[-13,17],[30,17],[34,21],[50,21],[55,17],[58,8]]),
   [[[-44,-7.2],[-41.5,-8.7],[-31,-8.7],[-28,-7.2],[-27,-5],[-27,-3],
      [-30,6.6],[-32,8.7],[-43,8.7],[-45,6.5],[-45,5]],
    rect(-9,-4,7,4),rect(-11,-15,-9,-7),rect(-11,7,-9,15),
    ...[-1,1].map(s=>circle(-52,12.6*s,1.15))],'brass');
  pair([[-38,18],[-22,18],[-14,17.4],[29.7,17.4],[33.6,21.5],[49.8,21.5],[50,22],[50,35.8],[30,35.8],
   [30,39],[-38,39]],[[[-34,20],[-16,22],[-13,24],[-32,30]]],'brass');
  plate([[-10,-16],[10,-16],[10,-4],[7,-3],[7,3],[10,4],[10,16],[-10,16]],
   [rect(-6,-4,5,4)],'brass',2.24,.74);
  return plans;
 }
 if(design==='champion'){
  const slot=[];
  for(let i=0;i<=16;i++){
   const a=Math.PI*(i/16-.5);
   slot.push([26+5.9*Math.cos(a),5.9*Math.sin(a)]);
  }
  plate(both([[-14,15],[43,15],[49,35],[50,39],[53,39],[54,36],[56,10],[52,6],[51,2]]),
   [[[-12,-5.9],...slot,[-12,5.9]]]);
  // One folded motor support on the gear side. The three slots lie
  // ahead of the motor opening, separated from the hinge by solid stock.
  plate(both([[-55,15.6],[-25,15.6],[-20,18],[-14.45,15]]),
   [rect(-52,-13.7,-26,13.7),...[-5,0,5].map(z=>rect(-23.6,z-1.08,-18.4,z+1.08))]);
  pair([[-38,22],[-17,22],[-13,15.4],[-5,15.4],[2,27],[29,27],
   [40,15.4],[42.5,15.4],[46,30],[32,30],[32,39],[-38,39]],
   [-30.3,-19.8].map(x=>circle(x,30.4,3.55)));
  return plans;
 }
 const aeolos=!small&&!x25;
 // The rear saddle is part of the central stamping. In the C95 a narrow
 // strip runs out to the rear crosspiece on the gear side of the window.
 const motor=bl?
  [[[-51,-12.6],[-29,-12.6],[-27,-10],[-27,3],[-51,5]],
   [[-51,8],[-27,6],[-27,10.8],[-29,12.6],[-51,12.6]]]:
  [[[-53.1,-13.2],[-24,-13.2],[-23,-11.2],[-26.5,13.2],[-53.1,13.2]]];
 const spine=aeolos?
  [[-56,15.5],[-31,15.5],[-25,16.9],[-17.5,16.9],[-6,8.2],[42,8.2],[54.8,34],
   [55.6,39],[58.6,39.3],[59.1,38],[58.5,33.2],[47.6,9],[49,6],[53,2.9]]:
  [[-56,15.5],[-30,15.5],[-24,16.9],[-17,16.9],[-16,14.7],[-12,14.7],[-12,12.4],
   [4,11],[43.5,10.9],[54.6,34],[55,39],[58.4,39],[58.8,37],[57.5,32],[48,9],[49,5],[53,2.8]];
 const key=small?9:x25?-9:-7,gap=small?6.6:x25?5:4.7;
 plate(both(spine),[...motor,[[key,-.38],[42,-gap],[42,gap],[key,.38]]],
  'steel',base,bl?.58:small?.74:.82);
 if(aeolos){
  // The diagonal forks are cut out of the side pan. The joggled bridge
  // crosses OVER the centre rails. It must not close their tapered slot.
  pair([[-38,21],[-19.5,21],[-12.5,15.6],[-10.6,15.6],[-10.3,17],[-12,21],[-15,25],
   [-14,25.9],[-9,22.4],[-6,18.3],[7,11.1],[7,14.6],[-9,28],[-9,30.1],
   [41.3,9.3],[45.9,19.1],[1.3,31.9],[1.3,33],[34,33],[48,35],[54.2,36.4],
   [54.5,39.1],[37,39.1],[31,38.8],[24,39.2],[-28,39.2],[-29.5,38.8],
   [-34,38.8],[-35,39.2],[-38,39.2]],[],'titanium');
  plate(rect(6.6,-14,10.6,14),[],'titanium',2.15,.62);
 }else{
  // C1 has two independent pans. C5 and X25 have the formed front
  // link joining the left and right hooks under the nose of the centre.
  const inside=x25?[[28,12.8],[37,12.6]]:[[5,11.68],[37,11.6]];
  pair([[-38,21],[-20,21],[-17,18],[-14,18],[-14,20],[-11,20],[-11,13],...inside,
   [37,15],[33,16],[33,21],[35,24],[52.7,34.8],[54,38.8],[46,38.8],[46,36],[34,36],
   [33,39],[-13,39],[-14,37],[-19,37],[-20,39],[-26,39],[-27,38],[-31,38],[-32,39],[-38,39]],
   x25?[[[-11,27.7],[29,26],[32,30],[30,32],[-11,28.7]]]:[],'titanium');
  if(design!=='c1')plate(both([[32,23],[34.6,23],[42,11],[42,3],[44,1.7]]),
   [rect(34,-3,39,3)],'titanium',2.12,.62);
 }
 return plans;
}

export function productionFrame(id,design,{sheet,stamping,add,box,rod,steel,brass,titanium,spring,rear,xs,edge,y}){
 const small=id==='prod32',parma=design==='parma',champion=design==='champion';
 const aeolos=design==='c26'||design==='c95',bl=design==='c95';
 const stock=parma?brass:steel,pan=parma?brass:champion?steel:titanium;
 const metals={steel,brass,titanium};
 for(const p of productionCuts(id,design))sheet(metals[p.material],p.outline,p.holes,p.y,p.depth);
 // Stamp in XY and fold about X. Depth is centred on the bending line.
 function upright(m,x,z,outline,holes=[],w=.76){
  add(m,stamping(outline,holes,w,.045).rotateX(-Math.PI/2),x,0,z+w/2);
 }
 function tab(m,x,z,width,centre,r){
  const half=width/2,neck=r+.93;
  const outline=[[-half,1.3],[-half,2],[-neck,centre]];
  for(let i=1;i<=12;i++){
   const a=Math.PI*(1-i/12);
   outline.push([neck*Math.cos(a),centre+neck*Math.sin(a)]);
  }
  outline.push([half,2],[half,1.3]);
  upright(m,x,z,outline,[circle(0,centre,r)]);
  add(m,rod(.45,width).rotateY(Math.PI/2),x,1.77,z);
 }
 function wire(path,r,h=3.01){
  const points=path.map(([x,z])=>new T.Vector3(x,h,z));
  const curve=new T.CatmullRomCurve3(points);
  add(spring,new T.TubeGeometry(curve,path.length*6,r,10),0,0,0);
 }
 // Front and rear J torsion bars on C95 are 1 and 1.2 mm respectively.
 // Leave a straight section through each pair of punched brackets.
 if(aeolos){
  wire([[43,-27],[43,22],[43,25],[42.2,26.8],[40,27.5],[32,24.8],[31,23],
   [32.1,21.6],[38.8,20.6],[40.6,21.7],[40.8,23.2]],.5);
  wire([[-21,27],[-21,-22],[-21,-24],[-22.4,-26.2],[-24.7,-26.4],[-33,-24.4],
   [-33.7,-22.6],[-32,-21.5],[-25,-21.3],[-24,-22.5]],bl?.6:.5);
  for(const s of [-1,1])box(pan,7.36,2.1,s*13,1.6,1.18,2.8);
 }else if(champion){
  box(steel,-14.2,2.1,0,3.8,.66,6);
  add(brass,new T.CylinderGeometry(.76,.76,3.24,16),-14.2,2.46,0);
 }else if(parma){
  add(steel,rod(.74,71),37.5,4.24,0);
  // Curled tongue at the centre and the punched face on the motor side.
  const latch=new T.CylinderGeometry(3,3,7.6,24,1,true,-Math.PI/2,Math.PI)
   .rotateX(-Math.PI/2);
  add(brass,latch,-.6,2.1,0);
  upright(brass,-38.9,13.23,[[-7.4,1.37],[7.4,1.37],[7.4,13.2],[5.6,15.2],[-5.6,15.2],[-7.4,13.2]],
   [rect(-5.4,4.4,5.4,6.1),[[-5,9.3],[-3.9,7.8],[3.9,7.8],[5.1,9.3],[5.1,11.8],[4,13.45],[-4,13.45],[-5,11.8]]]);
 }else{
  add(spring,rod(.56,76),-19,3.13,0);
  for(const s of [-1,1]){
   const turns=Array.from({length:43},(_,i)=>{
    const a=6*Math.PI*i/42;
    return new T.Vector3(-19+1.04*Math.sin(a),3.13+1.04*Math.cos(a),s*(17.5+i*.071));
   });
   add(spring,new T.TubeGeometry(new T.CatmullRomCurve3(turns),60,.29,8),0,0,0);
  }
 }
 for(const s of [-1,1]){
  // A real clear bore, rolled bearing lip and sleeve. No disc on the
  // outside of the bush. Keep the flange inside the inner spur face.
  const h=rear.y,z=s*15,axle=1.18/(small?production32Scale:1);
  const relief=bl&&s>0;
  const cheek=relief?
   [[-4,1.12],[19,1.12],[19,4.55],[17.6,6.1],[15.1,6.4],[13.2,5.24],
    [11.4,4.88],[9.3,6.25],[6.4,6.1],[4.4,4.95],[3.3,h+1.2]]:
   [[-4,1.24],[parma?16:champion?12:9,1.24],[8,3.27],[5.3,4.72],[3.31,h+1.2]];
  const holes=[circle(0,h,2.86)];
  if(relief)holes.push(circle(8.35,3.67,1.41),circle(16.1,3.76,1.46));
  cheek.push([2.57,h+2.67],[1.3,h+3.46],[-1.42,h+3.46],[-3.2,h+2.45],[-4,h+.54]);
  upright(stock,rear.x,z,cheek,holes,.92);
  for(const [a,d,r] of [[-.35,2.56,2.68],[1.22,.47,3.12],[-1.63,.32,2.93]]){
   const ring=stamping(circle(0,0,r),[circle(0,0,axle+.16)],d,.035);
   add(brass,ring.rotateX(-Math.PI/2),rear.x,h,z+s*a+d/2);
  }
  add(steel,new T.TorusGeometry(2.48,.13,8,32),rear.x,h,z+s*1.52);
  // Pin locations are shared with the pins in the body skirt. Mount the
  // sleeve on the fold rather than soldering through an empty side window.
  for(const x of xs){
   tab(pan,x,38.39*s,4.62,y,.97);
   const sleeve=stamping(circle(0,0,.81,18),[circle(0,0,.45,18)],5.43,.033);
   add(brass,sleeve.rotateX(-Math.PI/2),x,y,s*(edge-3.59)+2.715);
  }
  if(parma){
   upright(brass,0,35.6*s,[[23,1.66],[49,1.66],[49,5.3],[47,6.6],[36,6.6]],
    [37.5,41.5,45.5].map(x=>circle(x,4.24,1.06)));
   box(brass,-4,2.24,38.5*s,67,1.39,.8);
   box(brass,-10,2.23,16*s,2.55,1.06,5);
  }else if(champion){
   box(steel,-3,1.64,38.6*s,70,.79,.76);
   tab(steel,43,15*s,8.7,3.01,.92);
   box(steel,-16,2,19*s,6,.64,10);
  }else{
   // Stepped returns where the swept tips retain the side rails.
   box(steel,54.8,2,37.23*s,3.33,.75,3.21);
   add(steel,rod(.57,3.3),53.54,2.47,37.23*s);
   if(aeolos){
    for(const [x,a] of [[43,8],[43,15],[-21,16],[-21,22]])tab(a===8||a===16?steel:pan,x,a*s,4.6,3.01,.86);
   }else{
    tab(pan,42,35.6*s,9.2,6.7,1.34);
    tab(steel,45,10*s,4.9,3.57,.96);
    for(const a of [15.8,22.4])tab(a<17?steel:pan,-19,a*s,4.52,3.13,.91);
    box(pan,35,2.12,12*s,4,.65,6);
    if(small)add(steel,rod(.77,14).rotateY(Math.PI/2),-6,2.16,s*7.9);
   }
  }
 }
}
