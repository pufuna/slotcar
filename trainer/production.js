import * as T from 'three';

// Front crossmember and the floating side pans are different stampings.
// x increases towards the guide. Dimensions in the existing 1/24 envelope.
// The entire 1/32 assembly, including its folds, is scaled by the model.
export function productionFrame(id,design,{sheet,stamping,add,box,rod,steel,brass,titanium,spring}){
 const small=id==='prod32',x25=design==='c25',parma=design==='parma';
 const cheetah=small||x25;
 const holes=(x,y,r)=>Array.from({length:20},(_,i)=>{
  const a=i*Math.PI/10;
  return [x+r*Math.cos(a),y+r*Math.sin(a)];
 });
 // Fold up a tab from flat stock. The hole is punched through the metal.
 function tab(m,x,z,width,centre,r,offset=0){
  const half=width/2,neck=r+.93;
  const outline=[[-half,.94],[-half,1.92],[-neck,centre]];
  for(let i=1;i<=12;i++){
   const a=Math.PI*(1-i/12);
   outline.push([neck*Math.cos(a),centre+neck*Math.sin(a)]);
  }
  outline.push([half,1.92],[half,.94]);
  const g=stamping(outline,[holes(0,centre,r)],.76,.045);
  add(m,g.rotateX(-Math.PI/2),x,0,z+.38);
  // A small radius along the foot of the bend.
  add(m,rod(.45,width).rotateY(Math.PI/2),x,1.41,z+offset);
 }
 function wire(points,r){
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,3.01,z)));
  add(spring,new T.TubeGeometry(curve,points.length*4,r,8),0,0,0);
 }
 if(design==='champion'){
  // Champion 420: the long central opening has one round end. Leave air
  // between the tongue, shoulders and the two punched side pans.
  const slot=[];
  for(let i=0;i<=16;i++){
   const a=Math.PI*(i/16-.5);
   slot.push([26+5.9*Math.cos(a),5.9*Math.sin(a)]);
  }
  sheet(steel,[[-14,-15],[43,-15],[49,-35],[50,-39],[53,-39],[54,-36],
   [56,-10],[52,-6],[51,0],[52,6],[56,10],[54,36],[53,39],[50,39],[49,35],
   [43,15],[-14,15]],[[[-12,-5.9],...slot,[-12,5.9]]]);
  const vents=[-5,0,5].map(z=>[[-30,z-1.08],[-23,z-1.08],[-23,z+1.08],[-30,z+1.08]]);
  sheet(steel,[[-33,-12],[-19,-12],[-15,-15],[-14.28,-15],[-14.28,15],[-15,15],[-19,12],[-33,12]],vents);
  box(steel,-13.7,2.1,0,3.8,.66,6);
  add(brass,new T.CylinderGeometry(.76,.76,3.24,16),-13.8,2.4,0);
  for(const s of [-1,1]){
   const mirror=path=>path.map(([x,z])=>[x,z*s]);
   sheet(steel,mirror([[-38,22],[-17,22],[-13,15.4],[-5,15.4],[2,27],[29,27],
    [40,15.4],[46,15.4],[46,30],[32,30],[32,39],[-38,39]]),
    [-29.8,-19.8].map(x=>holes(x,s*30.4,3.55)));
   box(steel,-3,2.29,38.6*s,70,2.62,.76);
   for(const x of [-21,18])tab(steel,x,38.6*s,5.5,4.35,.96);
   tab(steel,43,15*s,8.7,3.01,.92);
   box(steel,43,1.66,15*s,5.2,.65,3.5);
   box(steel,-16,1.98,19*s,6,.64,10);
  }
  return;
 }
 if(parma){
  sheet(brass,[[-28,-16],[39,-16],[46,-20],[54,-13],[57,-4],[57,4],[54,13],[46,20],[39,16],[-28,16]],
   [[[-14,-.38],[23,-.38],[23,.38],[-14,.38]]]);
  add(steel,rod(.74,71),43,2.77,0);
 }else{
  // Continuous pressed nose with swept tips. Leave air between each tip
  // and its side pan. The center slot broadens towards the front hinge.
  const key=small?7:x25?11:8,half=small?11:x25?10:7;
  const beam=[[-27,-16],[-20,-16],[-8,-half],[46,-half],[55,-33],[55,-39],
   [58.1,-39.4],[59,-34],[58.5,-31],[51,-9],[52,-6],[55,0]];
  sheet(steel,[...beam,...beam.slice(0,-1).reverse().map(([x,z])=>[x,-z])],
   [[[key,-.48],[43,small?-6:-3.6],[43,small?6:3.6],[key,.48]]]);
  if(design==='c95'){
   sheet(titanium,[[-29,-11],[-12,-11],[-9,-7],[-9,7],[-12,11],[-29,11]],
    [-1,1].map(s=>[[-25,3*s],[-13,3*s],[-13,6*s],[-25,6*s]]),1.96,.68);
  }
 }
 for(const s of [-1,1]){
  const mirror=path=>path.map(([x,z])=>[x,s*z]);
  const pan=(outline,slots=[])=>sheet(parma?brass:titanium,mirror(outline),slots.map(mirror));
  if(parma){
   pan([[-38,19],[-31,19],[-25,16.9],[40,16.9],[49,22],[49,35],[46,36],
    [37,36],[37,39],[-14,39],[-16,36],[-23,36],[-25,39],[-38,39]]);
   // International 32 has a raised return flange and a row of axle holes.
   const lip=stamping([[34,1],[49,1],[49,5.3],[47,6.6],[36,6.6],[34,5.3]],
    [37.5,41.5,45.5].map(x=>holes(x,4.24,1.06)),.76,.05);
   add(brass,lip.rotateX(-Math.PI/2),0,0,35.6*s+.38);
   for(const x of [-30,-6,32])tab(brass,x,38.5*s,5,3.4,.84);
   box(brass,-23,2.1,18*s,3,.54,9);
   continue;
  }
  if(cheetah){
   // C1P split pans have a short inward hook. X25 carries an additional
   // slit extending nearly to the rear cross pin.
   const inner=small?12:11;
   pan([[-38,21],[-20,21],[-20,16],[-25,16],[-25,13],[-17,13],[-14,17],
    [-13,20],[19,inner],[38,inner],[39,15],[34,16],[34,24],[53,34.8],
    [54.5,38.8],[43,38.8],[43,36],[33,36],[32,39],[-13,39],[-14,37],
    [-19,37],[-20,39],[-28,39],[-29,37.5],[-33,37.5],[-34,39],[-38,39]],
    x25?[[[-15,25],[30,25],[32,27],[-15,29]]]:[]);
   tab(titanium,42,35.6*s,9.2,6.7,1.34,.27*s);
   tab(steel,45,10*s,4.6,3.3,.96);
   if(x25||design==='c5')box(steel,-20,2.15,s*16,2.4,.7,32);
   else{
    box(steel,-20,2.15,s*16,2.4,.7,9);
    wire([[-20,12*s],[-20,16*s],[-21,18*s],[-23,18*s],[-24,16*s]],.47);
   }
   box(steel,35,2.09,12*s,4,.65,6);
  }else{
   // Aeolos C26P and C95: two tapering prongs on each side, joined
   // behind the motor, with a large V opening between them.
   pan([[-38,22],[-13,22],[-6,16],[-6,20],[-13,28],[-12,29],
    [43,11],[47,19],[1,32],[1,33],[33,33],[51.8,36],[54.5,39],
    [-29,39],[-30,38],[-33,38],[-34,39],[-38,39]]);
   sheet(titanium,mirror([[-13,29],[9,9],[9,0],[12,0],[12,10],[-8,30]]),[],1.86,.68);
   for(const [x,z] of [[43,8], [43,15],[-21,16],[-21,22]])tab(steel,x,z*s,4.6,3.01,.82);
  }
  for(const x of [-31,31])tab(titanium,x,37.8*s,4.5,3.54,.91,.32*s);
 }
 if(!cheetah&&!parma){
  for(const [x,s] of [[43,1],[-21,-1]]){
   const bend=x>0?-1:1;
   wire([[x,-28*s],[x,-8*s],[x,19*s],[x,26*s],[x+2*bend,28*s],
    [x+9*bend,25*s],[x+11*bend,23*s],[x+10*bend,22*s],[x+5*bend,22*s]],
    design==='c95'&&x<0?.6:.5);
  }
 }
}
