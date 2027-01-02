import {solder,flipSupport} from './joint-finish.js';
import {hawkClass} from './frame-family.js';
import * as T from 'three';
import {productionAxle} from './wheel-kit.js';
import {axleBush,flangeSeat} from './axle-view.js';
import {standBrace} from './production-kit.js';
import {barStock,jFrames,panThickness} from './torsion.js';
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
 c26:[-32,29],c26t:[-32,29],c95:[-32,29],champion:[-22,18],flexi2:[-25,21]
};
export const productionMounts=(id,frame)=>({
 xs:mounts[frame]??mounts[hawkClass(id)?'c1':'c26'],edge:40.4,y:hawkClass(id)?3.54:3.08
});

const clubBase=.8/production32Scale+.075,clubStock=.74;
// Club 1/32 conversions. X/Z and solder areas are in frame coordinates,
// but the bend and toe radius are in mm. Keep the rear joint clear of
// the folded axle cheek at x=-42. Parma has a much narrower motor window.
export function clubRail(design){
 const parma=design==='parma',z=parma?12.26:14.34;
 return {compact:true,top:clubBase+clubStock+.075,lands:[[-40.42,z],[-34.02,z]],
  toe:parma?.71:.59,wetX:.91,wetZ:parma?.85:.64};
}

export function productionCuts(id,design){
 const plans=[],small=hawkClass(id),base=small?clubBase:.8+.075;
 const plate=(outline,holes=[],material='steel',y=base,depth=small?clubStock:.82)=>plans.push({outline,holes,material,y,depth});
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
 if(design==='flexi2'){
  // Parma 595-B. The short oval is in front of the long one. The two
  // tines are cut on three sides and curl up over the pan's cross strap.
  const slot=(a,b,z,r)=>{
   const end=(x,phase)=>Array.from({length:13},(_,i)=>{
    const t=Math.PI*(phase+i/12);
    return [x+r*Math.cos(t),z+r*Math.sin(t)];
   });
   return [...end(b,-.5),...end(a,.5)];
  };
  const tine=[[-8,6],[-7.4,5.5],[32,5.5],[32.75,5.8],[33,6.45],[32.75,7.1],[32,7.4],
   [9.5,7.4],[9.5,11.4],[32,11.4],[32.75,11.7],[33,12.35],[32.75,13],[32,13.3],
   [-6,13.3],[-7.6,12.8],[-8.45,11.2],[-8.45,7.3]];
  plate(both([[-56,15.55],[-34,15.55],[-16,19.5],[30,19.5],[33,21.6],[54,21.6],
    [56,21],[57.5,19.5],[58,17.5],[58,9],[56,7],[54.8,4.2],[54.1,1.8]]),
   [slot(36,43,0,3.2),slot(5.5,26,0,3.22),tine,mirror(tine),
    rect(-50.35,-14.35,-18,14.35),circle(-20.1,-16.3,1.05),slot(-13,-12,0,1.7),
    slot(-7.3,-4.1,0,1.93),...[-1,1].map(s=>slot(2,6.1,0,1.26).map(([z,x])=>[x-52.9,s*z]))]);
  // Recess the motor bed below the bottom of the D-can. Preserve the
  // floor datum and leave the skewed aperture visible from underneath.
  plate(rect(-50.35,-14.35,-18,14.35),[
   [[-42,-4.7],[-40,-6.2],[-32,-4.1],[-30.5,-2.3],[-32,4.7],[-34,6.2],[-41.5,4.2],[-43,2.4]]
  ],'steel',base,.12);
  pair([[-3.4,7.85],[9.52,7.85],[9.52,10.95],[-3.4,10.95],[-3.8,10.55],[-3.8,8.25]]);
  for(const p of plans.slice(-2))p.bend={tine:true,start:3.7,end:9.3};
  // Outer rails, cross strap and the ears underneath the front axle
  // are a single pressing. The mid-strap opening lies over the centre.
  const pan=[[3,1],[3,23.2],[3.5,25.9],[5,27.7],[7,28.75],[9.5,29.1],
   [24,29.1],[26.5,28.6],[28.5,27.2],[29.6,25.1],[30,22.3],[52,22.3],
   [53.5,22.85],[54.2,24.3],[54.2,30.9],[53.7,32.4],[52.4,33.2],[32.5,33.2],
   [32.5,39.3],[-36,39.3],[-37.6,38.65],[-38.3,37.3],[-38.3,35.9],
   [-35.15,23.1],[-34.4,21.75],[-33,21.25],[-14,21.25],[-12.7,20.8],
   [-11.6,19.5],[-11.3,17.4],[-11.3,5],[-16.7,5],[-17.9,4.4],[-18.4,3.1]];
  const oval=slot(-26,-11,31.2,3.17);
  plate(both(pan),[oval,mirror(oval),slot(-7.3,-4.1,0,1.88)]);
  plans.at(-1).bend={start:19.2,end:22.3,front:false};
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
  'steel',base,bl?.58:small?clubStock:.82);
 // The one-piece pans are a single stamping including the raised
 // bridge. Trace the entire positive half from one root to the other.
 if(aeolos){
  const pan=[[5.25,10.2],[5.16,10.67],[4.8,11.02],[-6,17.6],[-9.5,22.4],[-14,25.9],
   [-15,25],[-12,21],[-10.3,17],[-10.6,15.6],[-12.5,15.6],[-19.5,21],[-38,21],
   [-38,39.2],[-35,39.2],[-34,38.8],[-29.5,38.8],[-28,39.2],[24,39.2],[31,38.8],
   [37,39.1],[54.5,39.1],[54.2,36.4],[48,35],[34,33],[1.3,33],[1.3,31.9],
   [45.9,19.1],[41.3,9.3],[-9,30.1],[-9,28],[7.12,14.18],[7.89,13.43],
   [8.36,12.59],[8.55,11.58]];
  // The bevel adds 0.075 mm to each face. Retain the floor datum
  // when swapping the one-piece side pan for the thicker C26PT.
  plate(both(pan),[],'titanium',base,panThickness(design)-.15);
  plans.at(-1).bend={start:8.45,end:12.95,front:false};
 }else{
  // C1 has independent pans. C5 and X25 have the narrow swept yoke
  // passing behind the upright keeper on the central stamping.
  const root=x25?12.75:11.62;
  const wing=[[32.5,18.3],[32.5,16.3],[34.12,12.58],[34.5,10.05],
   [34.5,7.84],[34.18,7.55],[33.69,7.73],[31.67,10.67],[30.91,12.75],
   [30.74,14.4],[30.3,14.7],[29.92,14.48],[29.92,root+.45],[29.45,root],
   ...(x25?[]:[[5,11.68]]),[-11,13],[-11,20],[-14,20],
   [-14,18],[-17,18],[-20,21],[-38,21],[-38,39],[-32,39],[-31,38],[-27,38],[-26,39],
   [-20,39],[-19,37],[-14,37],[-13,39],[33,39],[34,36],[46,36],[46,38.8],[54,38.8],
   [52.7,34.8],[35.8,24.3],[35.5,23.4]];
  const slots=x25?[[[-11,27.7],[29,26],[32,30],[30,32],[-11,28.7]]]:[];
  if(design==='c1'){
   pair([...wing,[35.5,19],[35.2,18.3],[34.7,18.02],[33.9,18.02]],slots,'titanium');
   for(const p of plans.slice(-2))p.bend={start:11.2,end:15.9,front:true};
  }else{
   const arc=[[37.85,7.8],[37.73,9.41],[37.35,10.95],[36.62,12.51],[32.77,17.59],
    ...wing,[35.64,22.32],[36.31,20.78],[39.97,14.48],[40.83,12.45],[41.3,10.44],[41.5,8]];
   plate(both(arc),[...slots,...slots.map(mirror)],'titanium');
   plans.at(-1).bend={start:11.2,end:15.9,front:true};
  }
 }
 return plans;
}

export function productionFrame(id,design,{sheet,stamping,add,box,rod,steel,brass,titanium,spring,rear,xs,edge,y,brace,brushless,torsion=barStock.torsion,frontBar=barStock.frontBar,rearBar=barStock.rearBar}){
 const small=hawkClass(id),parma=design==='parma',champion=design==='champion',flexi=design==='flexi2';
 const aeolos=jFrames.includes(design),bl=design==='c95';
 const stock=parma?brass:steel,pan=parma?brass:champion||flexi?steel:titanium;
 const metals={steel,brass,titanium};
 for(const p of productionCuts(id,design)){
  sheet(metals[p.material],p.outline,p.holes,p.y,p.depth,p.bend&&((g)=>formBridge(g,p.bend)));
 }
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
 function jWire(x,side,z,diameter){
  // Both ends of the wire are cut flat. A line through the actual
  // punched eyes keeps even the largest wire clear of the brackets.
  const at=(dx,dz)=>new T.Vector3(x+dx,3.01,side*(z+dz));
  const run=new T.CurvePath();
  let point=at(0,-2*z-4.8);
  const line=(u,v)=>{
   const end=at(u,v);run.add(new T.LineCurve3(point,end));point=end;
  };
  const bend=(u,v,a,b)=>{
   const end=at(a,b);run.add(new T.QuadraticBezierCurve3(point,at(u,v),end));point=end;
  };
  line(0,1.36);bend(0,2.95,-1.7,2.6);
  line(-9.45,.82);bend(-11.8,.4,-11.8,2.42);bend(-11.8,3.9,-9.6,4.52);
  line(.25,7.16);bend(4.64,8.05,4.64,3.38);
  line(4.64,-.25);bend(4.64,-2.36,2.74,-2.36);line(1.48,-2.36);
  const r=diameter/2;
  add(spring,new T.TubeGeometry(run,180,r,16),0,0,0);
  for(const t of [0,1]){
   const p=run.getPoint(t),axis=run.getTangent(t).multiplyScalar(t?1:-1);
   const end=new T.CircleGeometry(r,16).applyQuaternion(new T.Quaternion()
    .setFromUnitVectors(new T.Vector3(0,0,1),axis));
   add(spring,end,p.x,p.y,p.z);
  }
 }
 const support=standBrace(id,design,brace);
 if(support){
  // Fig. 2, rear elevation. Keep the crosspiece low on the back rail.
  // Extrude the same section through two tangent 90 degree bends.
  const {scale,base,half,height,bend,offset}=support;
  const r=brace/(2*scale),x=rear.x-offset/scale;
  const run=new T.CurvePath();
  const at=(z,h)=>new T.Vector3(x,h/scale,z/scale);
  let p=at(-half,height);
  const to=(z,h)=>{
   const q=at(z,h);run.add(new T.LineCurve3(p,q));p=q;
  };
  const arc=(z,h,side)=>{
   const q=at(z,h),l=.55228475*bend/scale;
   const a=p.clone(),b=q.clone();
   if(side<0){a.y-=l;b.z-=l}else{a.z+=l;b.y-=l}
   run.add(new T.CubicBezierCurve3(p,a,b,q));p=q;
  };
  to(-half,base+bend);arc(-half+bend,base,-1);
  to(half-bend,base);arc(half,base+bend,1);to(half,height);
  const wire=new T.TubeGeometry(run,128,r,16);
  wire.name='upright-brace';
  add(spring,wire,0,0,0);
  for(const s of [-1,1]){
   add(spring,new T.CircleGeometry(r,16).rotateX(-Math.PI/2),x,rear.y,s*half/scale);
   // Solder at the sides of each leg, not across the bearing or axle.
   const span=(height-base-bend)/scale;
   const bead=new T.SphereGeometry(1,20,12).scale(r*1.1,span*.48,r*.83);
   add(steel,solder(bead),x+.22,rear.y-span*.55,s*(half/scale+.68*r));
  }
 }
 if(!parma&&!champion&&!flexi){
  // The slot belongs to the guide-side upstand, not the flat yoke.
  const keeper=stamping([[-4.5,1.4],[-4.5,4.2],[-4.2,4.92],[-3.61,5.34],[-2.8,5.5],
   [2.8,5.5],[3.61,5.34],[4.2,4.92],[4.5,4.2],[4.5,1.4]],
   [[[-3,2.35],[-2.7,2.05],[2.7,2.05],[3,2.35],[3,3.92],[2.7,4.22],[-2.7,4.22],[-3,3.92]]],.67,.05);
  add(steel,keeper.rotateX(-Math.PI/2).rotateY(-Math.PI/2),aeolos?41.12:42.48,0,0);
  add(steel,rod(.43,9),aeolos?41.62:42.98,1.69,0);
 }
 // C95 overhead reference. Hooks occupy opposite sides of the pan.
 if(aeolos){
  jWire(43,1,20.8,frontBar);
  jWire(-21,-1,22,rearBar);
 }else if(champion){
  box(steel,-14.2,2.1,0,3.8,.66,6);
  add(brass,new T.CylinderGeometry(.76,.76,3.24,16),-14.2,2.46,0);
 }else if(parma){
  add(steel,rod(.74,71),37.5,4.24,0);
  // Curled tongue at the centre and the punched face on the motor side.
  const latch=new T.CylinderGeometry(3,3,7.6,24,1,true,-Math.PI/2,Math.PI)
   .rotateX(-Math.PI/2);
  add(brass,latch,-.6,2.1,0);
  // The club fork replaces the stock punched face on the conversion.
  if(!brushless)upright(brass,-38.9,13.23,[[-7.4,1.37],[7.4,1.37],[7.4,13.2],[5.6,15.2],[-5.6,15.2],[-7.4,13.2]],
   [rect(-5.4,4.4,5.4,6.1),[[-5,9.3],[-3.9,7.8],[3.9,7.8],[5.1,9.3],[5.1,11.8],[4,13.45],[-4,13.45],[-5,11.8]]]);
 }else if(!flexi){
  const radius=torsion/(2*(small?production32Scale:1));
  const loop=Math.max(1.04,radius+.34);
  add(spring,rod(radius,small?76:77.2),-19,3.13,0);
  if(small)for(const s of [-1,1]){
   const turns=Array.from({length:43},(_,i)=>{
    const a=6*Math.PI*i/42;
    return new T.Vector3(-19+loop*Math.sin(a),3.13+loop*Math.cos(a),s*(17.5+i*.071));
   });
   add(spring,new T.TubeGeometry(new T.CatmullRomCurve3(turns),60,.29,8),0,0,0);
  }
 }
 const {bush}=productionAxle(id),unit=small?production32Scale:1;
 for(const s of [-1,1]){
  const h=rear.y,z=s*15;
  const relief=bl&&s>0;
  const driveEar=flexi&&s>0;
  const cheek=driveEar?
   [[-4,1.24],[16,1.24],[16,12.85],[15,14.44],[6.1,14.44],[4.4,12.44],[3.4,h+1.6]]:
   relief?
   [[-4,1.12],[19,1.12],[19,4.55],[17.6,6.1],[15.1,6.4],[13.2,5.24],
    [11.4,4.88],[9.3,6.25],[6.4,6.1],[4.4,4.95],[3.3,h+1.2]]:
   [[-4,1.24],[parma?16:champion?12:9,1.24],[8,3.27],[5.3,4.72],[3.31,h+1.2]];
  // Leave a narrow wall at the crown of the smaller Cheetah stands.
  const holes=[circle(0,h,bush.od/(2*unit)+.065,48)];
  if(driveEar){
   // Elongated towards the axle (§4.4.5). The two screw slots flank
   // the opening for the boss, independently of the rear axle bore.
   holes.push([[5.3,h-1],[6.84,h-3.1],[12.35,h-3.1],[14.5,h-1.6],
    [14.5,h+1.6],[12.35,h+3.1],[6.84,h+3.1],[5.3,h+1]],
    rect(6.6,2.66,13.85,4.21),rect(7.7,12.58,13.85,13.56));
  }
  if(relief)holes.push(circle(8.35,3.67,1.41),circle(16.1,3.76,1.46));
  if(small)cheek[cheek.length-1]=[3.56,h+1.38];
  const rise=small?.4:0;
  cheek.push([2.57,h+2.67+rise],[1.3,h+3.46+rise],[-1.42,h+3.46+rise],[-3.2,h+2.45+rise],[-4,h+.54]);
  upright(stock,rear.x,z,cheek,holes,.92);
  const bronze=axleBush(bush).scale(1/unit,1/unit,1/unit);
  if(s<0)flipSupport(bronze);
  add(brass,bronze,rear.x,h,z+s*flangeSeat);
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
  }else if(flexi){
   // First hole corresponds to the four-inch wheelbase of P4331.
   const axis=rear.x+4*25.4;
   upright(steel,0,21.9*s,[[29,1.45],[53.6,1.45],[53.6,6.9],[53,8.3],[51.8,8.9],
    [45,8.9],[43.5,8.5],[29,2.3]],[axis,axis-3.18,axis-6.36].map(x=>circle(x,6.35,1.02)));
   add(steel,rod(.48,24.6).rotateY(Math.PI/2),41.3,1.64,21.92*s);
   upright(steel,0,38.55*s,[[-35,1.52],[-27.6,2.42],[-27.6,1.52]],[]);
   upright(steel,0,38.55*s,[[-22.4,1.52],[-22.4,2.42],[18.4,2.42],[18.4,1.52]]);
   upright(steel,0,38.55*s,[[23.6,1.52],[23.6,2.42],[30.4,1.52]]);
  }else if(champion){
   box(steel,-3,1.64,38.6*s,70,.79,.76);
   tab(steel,43,15*s,8.7,3.01,.92);
   box(steel,-16,2,19*s,6,.64,10);
  }else{
   // Stepped returns where the swept tips retain the side rails.
   box(steel,54.8,2,37.23*s,3.33,.75,3.21);
   add(steel,rod(.57,3.3),53.54,2.47,37.23*s);
   if(aeolos){
    for(const [x,a] of [[43,8],[43,15],[43,20.8],[-21,16],[-21,22]])tab(a===8||a===16?steel:pan,x,a*s,4.6,3.01,.86);
   }else{
    tab(pan,42,35.6*s,9.2,6.7,1.34);
    if(design==='c25')tab(pan,-19,37.25*s,5.6,3.13,.91);
    for(const a of [15.8,22.4])tab(a<17?steel:pan,-19,a*s,4.52,3.13,.91);

    if(small)add(steel,rod(.77,14).rotateY(Math.PI/2),-6,2.16,s*7.9);
   }
  }
 }
}

// Bend the same sheet at both shoulders. Split the bevels and faces at
// identical stations so even a long cap triangle follows the curved fold.
// In each bend zone the cuts in the pan isolate the tongue from the rails.
function formBridge(g,{start,end,front,tine}){
 const {position:p,normal:n,uv:t}=g.attributes;
 const pos=[],norm=[],uv=[];
 const stations=Array.from({length:7},(_,i)=>start+(end-start)*i/6);
 const cuts=tine?stations:[...stations.map(z=>-z).reverse(),...stations];
 const coord=tine?0:2;
 function write([x,y,z,a,b,c,u,v]){
  const h=Math.min(1,Math.max(0,(end-(tine?x:Math.abs(z)))/(end-start)));
  if(tine){
   y+=2.45*h*h*(3-2*h);
   a+=b*2.45*6*h*(1-h)/(end-start);
  }else if(front?x>30.57:x<12){
   y+=1.36*h*h*(3-2*h);
   c+=b*Math.sign(z)*1.36*6*h*(1-h)/(end-start);
  }
  pos.push(x,y,z);norm.push(a,b,c);uv.push(u,v);
 }
 function split(poly,j){
  for(;j<cuts.length;j++){
   const k=cuts[j];
   if(!poly.some(v=>v[coord]<k)||!poly.some(v=>v[coord]>k))continue;
   const lo=[],hi=[];
   for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length];
    if(a[coord]<=k)lo.push(a);
    if(a[coord]>=k)hi.push(a);
    if((a[coord]-k)*(b[coord]-k)<0){
     const f=(k-a[coord])/(b[coord]-a[coord]);
     const mid=a.map((v,q)=>v+f*(b[q]-v));
     lo.push(mid);hi.push(mid);
    }
   }
   split(lo,cuts.length);
   poly=hi;
  }
  for(let i=1;i<poly.length-1;i++){write(poly[0]);write(poly[i]);write(poly[i+1])}
 }
 for(let i=0;i<p.count;i+=3){
  split([i,i+1,i+2].map(j=>[p.getX(j),p.getY(j),p.getZ(j),n.getX(j),n.getY(j),n.getZ(j),t.getX(j),t.getY(j)]),0);
 }
 const mesh=new T.BufferGeometry();
 mesh.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 mesh.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
 mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 mesh.normalizeNormals();return mesh;
}
