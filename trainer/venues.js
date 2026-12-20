// Provisional tracing from oblique event photos. Coordinates describe tangent
// intersections [x,z,radius] in a plan seen from the driver's side (+Z).
// Distances, directions and bridge heights need field measurements.
// Exact tangent arcs replace the polygonal joins on the two broad returns.
// The trace runs opposite to the racing direction on these layouts.
function arc(x,z,r,a,b){
 const n=Math.ceil(Math.abs(b-a)*r/.007);
 return Array.from({length:n+1},(_,i)=>{
  const t=a+(b-a)*i/n;
  return [x+r*Math.cos(t),z+r*Math.sin(t)];
 });
}
function orskReturn(){
 // Tight left end of the pilot straight, followed by a reverse arc.
 const radius=.68,exit=.66,offset=.83;
 const turn=Math.acos(1-offset/(radius+exit));
 const x=-6.79-exit,z=2.4-radius;
 return [...arc(x,z-(radius+exit)*Math.sin(turn),exit,0,turn),
  ...arc(-6.79-offset+radius,z,radius,Math.PI+turn,Math.PI/2).slice(1)];
}
// Read in reverse when driving. Two tangent arcs meet where the diagonal
// from the bridge tightens into the pilot straight (no intervening flat).
function orskBridgeExit(){
 const x=2.84,z=1.20,r=.65,straight=2.4;
 const dx=x-1.48,dz=z+.54;
 const turn=Math.atan2(dx,dz);
 const approach=(straight-r-z)/Math.tan(turn/2);
 return [[x,straight,r],[x,z,approach],[1.48,-.54,.88]];
}
// The right bulb is one circle tangent to the lower straight. Place the
// reverse bend on the upper approach so the two circles touch directly.
function orskBulb(){
 const r=1.10,cx=6.48-r,exit=Math.atan2(.24,1.78);
 const cz=.54+(cx-3.07)*Math.tan(exit)-r/Math.cos(exit);
 const bend=.74,heading=Math.atan2(.33,.81),tx=Math.cos(heading),tz=Math.sin(heading);
 const x=4.3,z=-1.09-bend/tx;
 const dx=cx-x,dz=cz-z;
 const t=dx*tx+dz*tz-Math.sqrt((r+bend)**2-(dx*tz-dz*tx)**2);
 const bx=x+t*tx,bz=z+t*tz;
 const join=Math.atan2(cz-bz,cx-bx);
 return [...arc(bx,bz,bend,Math.PI/2+heading,join),
  ...arc(cx,cz,r,join-Math.PI,Math.PI/2+exit).slice(1)];
}
// Keep the right hairpin and its exit fixed. Extend the circle past the
// top until it touches the reverse bend of the preceding S.
function umeletsHairpin(){
 const cx=5.62,top=-2.08;
 const slope=(-.6+.49)/(6.36-5.07);
 const r=(-.49+slope*(cx-5.07)-top)/(1+Math.hypot(1,slope));
 // The centre of the reverse bend lies one radius from the incoming
 // diagonal, and one sum of radii from the hairpin centre.
 const bend=1.10,lead=[2.57,-2.36,.77];
 const heading=Math.atan2(-1.16-lead[1],3.87-lead[0]);
 const tx=Math.cos(heading),tz=Math.sin(heading);
 const x=lead[0]+bend*tz,z=lead[1]-bend*tx;
 const dx=cx-x,dz=top+r-z;
 const d=dx*tx+dz*tz-Math.sqrt((bend+r)**2-(dx*tz-dz*tx)**2);
 const sx=x+d*tx,sz=z+d*tz;
 const turn=Math.atan2(top+r-sz,cx-sx);
 // Connect the hairpin to the pilot straight with two tangent arcs.
 // Their centres are one sum of radii apart, with no vertical link.
 const entry=1.76,exit=1.30,angle=Math.PI/2+Math.atan(slope);
 const bx=cx+(r+entry)*Math.cos(angle),bz=top+r+(r+entry)*Math.sin(angle);
 const az=2.32-exit,ax=bx-Math.sqrt((entry+exit)**2-(bz-az)**2);
 const join=Math.atan2(bz-az,bx-ax);
 return [...arc(ax,az,exit,Math.PI/2,join),
  ...arc(bx,bz,entry,join-Math.PI,angle-Math.PI).slice(1),
  ...arc(cx,top+r,r,angle,turn-Math.PI).slice(1),
  ...arc(sx,sz,bend,turn,heading+Math.PI/2).slice(1),lead];
}
// One continuous turn after the underpass. Both semicircles share
// their upper tangent and the same X coordinate at the join.
function umeletsSpiral(){
 const x=-1.525,top=-2.46,outer=(.63-top)/2,inner=(-.69-top)/2;
 const q=Math.PI/2;
 return [...arc(x,top+outer,outer,q,3*q),
  ...arc(x,top+inner,inner,3*q,5*q).slice(1)];
}
function umeletsLoop(){
 // Straight timing section tangent to the wide return before the underpass.
 const mid=-6.32,dx=-2.95-mid,dz=-.69-.42,q=Math.PI/2;
 const turn=Math.atan2(dz,dx)+Math.asin(1.5/Math.hypot(dx,dz));
 // Carry the hairpin tangent through a rounded S to the pilot straight.
 // Solve the exit angle from the lateral offset so both arcs meet directly.
 const a=.435,bend=.90;
 const b=Math.acos(1-(2.32-1.92+(1.5+bend)*(1-Math.cos(a)))/(2*bend));
 const x=mid+(1.5+bend)*Math.sin(a),z=.42+(1.5+bend)*Math.cos(a);
 const end=x+2*bend*Math.sin(b);
 return [[-2.95,-.69,3],
  ...arc(mid,.42,1.5,-q+turn,-3*q-a),
  ...arc(x,z,bend,-q-a,-q+b).slice(1),
  ...arc(end,2.32-bend,bend,q+b,q).slice(1)];
}
export const venues=[
 {id:'ufa',city:'Уфа',name:'Станция юных техников',length:36.5,address:'Бакалинская, 64',
  wall:0x809dc5,railColor:0x171b22,surface:'#b8b8b9',floor:'#c2beb6',sign:'СТАНЦИЯ ЮНЫХ ТЕХНИКОВ'},
 {id:'orsk',reverse:true,city:'Орск',name:'Дворец пионеров',length:49.9,address:'Кубок России · 2012',
  // Estimated from the club and Cup pictures. Share the clearance
  // between the upper run and the shallow dip underneath it.
  spans:[[4.85,10.55,13.4,19.1,.125],[20.1,24.65,27.5,32.45,-.085]],
  railColor:0x115fc4,surface:'#bbb8af',wall:0x547e69,floor:'#69381d',sign:'КУБОК РОССИИ',
  // 2012 Cup. The return under the bridge leaves the outer bulb on
  // a shallow diagonal. The opposite end flares out by the windows.
  // The start/finish is near the hairpin, independently of the driver bank.
  stationX:-1.35,points:[[-5.75,2.4],...orskBridgeExit(),
   [1.48,-1.89,.69],[3.49,-1.42,3.8],...orskBulb(),
   [3.07,.54,1.6],[-1.52,.54,.99],
   // Eight-slot Cup layout (2012 and 2017 photos, pilot's red trace).
   // In race order, tighten the first U, bring the middle turn towards
   // the pilots and open the exit. Keep all four legs parallel.
   ...arc(-2.48,-1.055,.96,0,-Math.PI),
   ...arc(-4.335,-.3554,.895,0,Math.PI),
   ...arc(-6.01,-1.10,.78,0,-Math.PI),...orskReturn()]},
 {id:'anaconda',reverse:true,city:'Санкт-Петербург',name:'Анаконда',length:57,address:'Китеж плюс',
  railColor:0x243b62,surface:'#a7a5a1',wall:0x28588b,floor:'#144e93',sign:'АНАКОНДА',
  // View from the gym entrance: the pilot straight is on the right.
  // Two lobes near the entrance, diagonal bend at the far end, then
  // the transverse S on the bridge over the inner return.
  underpass:[9,20,23,34.8],stationX:1.55,points:[[3.9,3.06],[8.42,3.06,1.15],[8.42,1.25,.86],
   [7.05,.26,.81],[7.05,-.72,.79],[8.21,-1.36,.74],[8.21,-3.12,.93],
   [6.32,-3.12,1.5],[3.55,1.12,.93],[2.06,1.12,.76],[2.06,-.53,1.04],
   [-.64,-1.18,1.55],[-3.63,-1.48,1.7],[-4.87,-1.06,1.32],[-7.73,-1.06,1.04],
   [-7.73,-3.19,1.06],[-5.58,-3.19,1.21],[-4.36,-2.78,1.25],[-.47,-2.78,.79],
   [-.47,-1.62,.92],[-1.64,-.14,1.28],[-1.64,1.4,.86],
   [-5.46,1.4,1.03],[-7.74,1.13,.85],[-7.74,3.06,.94],
   [-6.25,3.06,.85],[-5.36,2.75,.95],[-4.19,3.06,1.26]]},
 {id:'kuznetsk',reverse:true,city:'Кузнецк',name:'Центр детского творчества',length:42.5,address:'Белинского, 11',
  railColor:0x64b22d,surface:'#9f9e9d',wall:0xe9ded0,floor:'#ac8250',sign:'ЦЕНТР ДЕТСКОГО ТВОРЧЕСТВА',
  // The straight along the windows ends in an S into the large hairpin.
  // The lower run from the columns stays straight all the way under
  // the bridge. The upper span bends towards the pilot straight.
  underpass:[10,20.8,26,32.4],stationX:.32,points:[[-1.85,2.21],[3.12,2.21,.88],[4.1,1.37,.91],
   [5.06,1.91,1.01],[6.39,1.91,.96],[6.39,-.23,.94],
   [1.64,.77,1.05],[1.64,-2.38,.88],[-.12,-2.38,.69],
   [-.12,-.86,.74],[-6.92,-.86,.92],[-6.92,-2.7,.92],
   [-3.61,-2.7,1.08],[-2.8,-1.01,1.07],[-3.72,.59,.95],
   [-5.76,.59,.81],[-5.76,2.21,.81]]},
 {id:'umelets',reverse:true,city:'Уфа',name:'Умелец',length:42.49,address:'Тухвата Янаби, 53',
  railColor:0xb8a684,surface:'#ede3c1',wall:0xa37e60,floor:'#854d32',sign:'ЦДТ «УМЕЛЕЦ»',
  // Trace metres from the pilot straight, before the clock is moved.
  // Driving in reverse, climb from the far side of the underpass.
  spans:[[17.45,22,23.98,29.3,.207]],
  stationX:-.9,timingPoint:[-5.20,-.96],points:[[-2.15,2.32],...umeletsHairpin(),
   [1.71,-2.25,.88],[.46,.63,.94],...umeletsSpiral(),...umeletsLoop()]}
];

// Circular fillets have a common tangent with the connecting straights.
export function rounded(points){
 const path=[];
 for(let i=0;i<points.length;i++){
  const [x,z,r]=points[i];
  if(!r){path.push([x,z]);continue}
  const [ax,az]=points[i-1],[bx,bz]=points[(i+1)%points.length];
  const a=Math.atan2(z-az,x-ax),b=Math.atan2(bz-z,bx-x);
  const turn=Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const d=r*Math.tan(Math.abs(turn)/2),sr=r*Math.sign(turn);
  const cx=x-d*Math.cos(a)-sr*Math.sin(a),cz=z-d*Math.sin(a)+sr*Math.cos(a);
  if(Math.abs(turn)<1e-10){path.push([x,z]);continue}
  const steps=Math.ceil(Math.abs(turn)*r/.007);
  for(let j=0;j<=steps;j++){
   const angle=a+turn*j/steps;
   path.push([cx+sr*Math.sin(angle),cz-sr*Math.cos(angle)]);
  }
 }
 return path;
}
