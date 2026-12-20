import * as T from 'three';

// Layouts reconstructed from the top and bottom catalogue views. Coordinates
// are in the local shell grid, before the ES-32 scale. The guide and rear
// axle are the two fixed registration points, shared with the drivetrain.
const circle=(x,z,r,n=24)=>Array.from({length:n},(_,i)=>{
 const a=2*Math.PI*i/n;
 return [x+r*Math.cos(a),z+r*Math.sin(a)];
});
const mirror=path=>path.map(([x,z])=>[x,-z]);
const both=path=>[...path,...mirror(path).reverse()];
const rect=(x,z,u,v)=>[[x,z],[u,z],[u,v],[x,v]];
const slot=(x,z,u,v,width=.48)=>{
 const h=width/2/Math.hypot(u-x,v-z),dx=(z-v)*h,dz=(u-x)*h;
 return [[x+dx,z+dz],[u+dx,v+dz],[u-dx,v-dz],[x-dx,z-dz]];
};

export function euroCuts(id,design){
 const plans=[];
 const plate=(outline,holes=[],material='steel',y=.92,depth=.82)=>plans.push({outline,holes,material,y,depth});
 function pair(outline,holes,material,y,depth){
  plate(outline,holes,material,y,depth);
  plate(mirror(outline),holes?.map(mirror),material,y,depth);
 }
 const small=id==='es32',dubick=design==='dubick',mack=design==='genesis';
 // At the front, the two handles either side of the eye act as braid
 // stops. The scallops around the Horky and Mack pivot are through cuts.
 const eye=circle(64,0,4.35,dubick?36:20);
 if(!dubick)for(let i=1;i<20;i+=2){
  eye[i][0]+=(eye[i][0]-64)*.27;eye[i][1]*=1.27;
 }
 plate(eye,[circle(64,0,2.1)],'steel',2.06,.68);
 plate(both([[42,3.7],[47,3.7],[54,2],[60,1.94],[60,.85]]),
  [slot(45,0,57,0,1.04)],'steel',2.08,.61);
 if(!mack)pair([[55,1.7],[61.3,1.7],[61.3,3.4],[56.5,6.6],[58,3.6]],[],'steel',2.12,.59);
 if(small&&design==='salon'){
  // Mack Salon-12. Register both views at the guide and the axle.
  // Leave the outside of each floating pan intact around the pin tube.
  plate(both([[-12.4,8.52],[12,8.8],[45,7.7],[51,0.86]]),
   [rect(-11.45,-1.26,1.9,1.26),rect(35,-.65,38,.65)]);
  pair([[44.8,8.5],[49.1,3.8],[50.8,3.4],[48.7,14],[48.7,35.9],[50,37.25],
   [56.8,37.25],[59.7,33.2],[60.8,33.9],[57.5,39.6],[44.8,39.6]]);
  pair([[-39,18.3],[-13.3,17.1],[21,16.4],[28.6,17.9],[30,20.2],[38.3,25.9],
   [44,25.9],[44,39.6],[-37.5,39.6]],[
    [[5,32.4],[29.5,29.4],[35,34.3],[34.6,34.73],[29.35,30.18],[5,33.05]],
    slot(-31.5,35.2,3,31.8,.47),slot(-29.5,34,2,30.91,.45),
    rect(-24.6,38.04,18.2,38.59),rect(39.35,27.7,43.7,28.22)
   ]);
  pair([[-16.3,13.4],[-14.2,10.05],[43.9,8.53],[43.9,15.2],[36,15.2],
    [35.3,16.9],[25,15.38],[-16.3,16.44]],
   [slot(-13,11.4,42,10.5,.51),slot(-13,13.13,42,12.23,.42)]);
  pair([[29.6,18.54],[35.8,19.65],[36.55,17.76],[44,17.76],[44,25.28],[38.5,25.28]],
    [rect(38.85,20.05,42.6,21.07)]);
  // Motor-side skew, bridge and narrow feet run around the C-can.
  plate([[-22.4,15.9],[-17.3,15.9],[-16.8,9.5],[-11.8,8.4],[-11.8,-8.4],
   [-13.4,-9.6],[-13.4,-16.2],[-16.9,-16.2],[-18.15,-7],[-21.45,8.7]]);
  pair([[-53.8,13.83],[-39,13.83],[-35,15.52],[-15.3,15.1],[-15.3,16.65],
   [-35.2,17.12],[-39.5,15.92],[-53.8,15.92]],[],'steel',.97,.78);
  return plans;
 }
 if(small){
  if(mack){
   // Mack Genesis. Solid tapered centre, paired tapered cuts, square
   // motor opening and a stepped pair of hinges across the front.
   plate(both([[-21.35,14.7],[-19.8,14.7],[-19.8,24.5],[46,12],[51,10]]),
    [slot(-16,22.2,44,10.8,.72),slot(-16,-22.2,44,-10.8,.72)]);
   pair([[-39,15.2],[-20.4,15.2],[-20.4,25.25],[44.7,12.9],[44.7,39.6],[-29,39.6],[-31,38.2],[-39,38.2]],
    [slot(-17,26.5,40,15.7,.58),rect(37,18,37.64,36.8)],'titanium');
   pair([[45.3,12.7],[51.8,10.6],[52.7,9],[54,9],[54,34],[56,36],[61,36],[59,39.6],[45.3,39.6]]);
  }else if(dubick){
   // Dubick 2026. A round relief behind the guide, a central T stop,
   // two long tapered shoulders, narrow split strips and outer bridges.
   plate(both([[-27,8.5],[-21,8.5],[-17,10],[29,7.9],[43,8.6],[48,6.2]]),
    [circle(35,0,1.99),rect(-22.5,-.88,1.6,.88),slot(38,0,46,0,.49)]);
   pair([[-39,16.9],[-27,15.4],[-23,13.2],[-22,11],[-17,10.55],[30,8.4],[43,9.1],
    [43,15.5],[39,16.9],[21,13.8],[-22,15.7],[-39,18.3]],
    [slot(-17,12,35,10.3,.46)]);
   pair([[-39,19.1],[-22,16.3],[21,14.35],[38,17.4],[42.4,17.4],[42.4,27.4],
    [-39,24.7]], [slot(-27,18.86,35,20.75,.48)],'titanium');
   pair([[-39,25.2],[42.4,28],[46,30],[46,39.7],[-39,39.7]],[
    [[-21,31.9],[34,29.3],[38,30.7],[41,34.8],[34,34.8]],
    slot(-34,33.2,-4,33.2,.46),rect(40,36.2,43.5,38.5)]);
  }else{
   // Horky 2016. Paired parallel torsion strips, slotted inner blade,
   // transverse slits in both floating pans and hooks at the front.
   plate(both([[-27,8.35],[-19,8.35],[-17,9.4],[40,9.4],[43,6.5],[48,6.5]]),
    [rect(-21,-.85,-6,.85),circle(36,0,1.92),slot(39,0,46,0,.62)]);
   for(const z of [10.35,12.13])pair(rect(-24,z-.44,43,z+.44));
   pair([[-39,17.4],[-29,17.4],[-23,13.45],[43.55,13.45],[43.55,33.8],[48,33.8],[48,39.5],[-39,39.5]],[
    slot(-19,15.6,37,15.6,.52),slot(-22,36.9,2,36.9,.55),slot(5,36.9,22,36.9,.55),
    [[4,37.4],[4,24],[3,24],[3,37.4]],slot(24,36,24,28,.54),
    [[39,17],[42,17],[42,30],[35,24],[39,24]]],'titanium');
  }
  if(!mack){
   const notch=dubick?46.7:48.6;
   pair([[44,8.65],[48.5,6.8],[52.6,4.4],[54,5.2],[54,11.4],[51.6,19.3],
    [54,30],[54,34],[56.4,37.5],[63,37.5],[65,35.9],[65,39.7],[notch,39.7],
    [notch,34.4],[49,34.4],[49,22.8],[46,19],[44,17.2]],
    [slot(46,11.3,51,10,.56)]);
  }
 }else{
  const early=design==='h16';
  // ES-24 uses an open fan and a pair of peripheral blades rather
  // than the nearly solid plates of the smaller format.
  const neck=dubick?1.88:early?1.11:1.55;
  plate(both([[-24,neck],[27,neck],[37,2],[43,4],[49,4]]),
   [slot(-21,0,45,0,early?.57:1)]);
  if(dubick){
   pair([[-39,18],[-28,17.7],[-23,15.8],[38,14.8],[51,12],[51,14.1],
    [39,16.8],[-20,18.6],[-27,20.7],[-39,21.6]]);
   pair([[-39,22.4],[-25,21],[-19,19.2],[17,17.9],[-13,26.8],[-32,30.9],[-38,35],
    [-17,37.5],[35,37.5],[46,34.7],[49.1,34.7],[49.1,39.6],[-39,39.6]],
    [slot(-31,23,-14,21.7,.57),[[-35,25],[-31,25],[-32,28],[-35,29]]],'titanium');
  }else{
   const hinge=early?17:19.5;
   pair([[-39,18],[-28,17],[-23,hinge-1],[48,13],[50.8,12.6],[50.8,14.7],
    [-22,hinge+1],[-27,20],[-39,21.5]]);
   pair([[-39,22.1],[-27,20.6],[-22,hinge+1.6],[early?26:6,early?16.8:19.3],[-32,35.7],[-15,38],
    [23,38],[30,37],[38,38],[45,37],[49.1,35.5],[49.1,39.6],[-39,39.6]],
    [slot(-35,24,-29,23,.68)],'titanium');
  }
  const span=dubick?23:early?18:24;
  pair([[span,neck+.55],[48,5.2],[51.5,3.3],[54,3.3],[55,5],[54,10],[54,36.7],
   [56,38],[60,38],[61,35.7],[62,36.6],[61,39.6],[50,39.6],[50,15.5],[52,14],[52,11.55],[48,11.55],[span,neck+2.42]],
   [slot(span+3,neck+1.8,48,8.5,.57)]);
 }
 // Rear feet of the folds. Keep the centre under the motor open. The
 // different radii and canted sides leave the gears visible from below.
 const root=mack?-20.5:small?-25.6:dubick?-23.4:-24;
 const half=small?9.5:4.7;
 const end=mack?-24.5:small?-30.4:dubick?-38:-35;
 pair([[-55,13.7],[-46,13.7],[end,small?11.25:9.1],[root,half-2.8],[root+2,half-2.8],
  [root+2,half],[-30,15.9],[-46,15.94],[-55,15.94]],[],'steel',.97,.78);
 if(!small){
  pair([[root+1,2.4],[-28,14.5],[-29,19.5],[-31,18.3],[-30,13.6],[root-1,2.4]],[],'steel',1.85,.49);
  if(dubick)plate(both([[-54.6,.4],[-27,1.3],[-22,1.27]]),[],'steel',.96,.68);
 }
 return plans;
}

export function euroFrame(id,design,{sheet,stamping,add,box,rod,steel,brass,titanium,ink,spring,rear}){
 const small=id==='es32',dubick=design==='dubick',mack=design==='genesis';
 const metals={steel,titanium};
 for(const p of euroCuts(id,design))sheet(metals[p.material],p.outline,p.holes,p.y,p.depth);

 // Small brazed lands join the raised tongue to the lower centre sheet.
 for(const s of [-1,1])box(steel,45.4,1.94,1.94*s,5.2,.64,1.82);

 // Centre spring, limits and short brazed stops over the cuts.
 const pin=(x,z,r=.68,h=1.27)=>{
  add(steel,new T.CylinderGeometry(r,r+.21,h,14),x,1.72+h/2,z);
  box(spring,x,1.76+h,z,2.65,.32,.6);
 };
 const salon=small&&design==='salon';
 if(salon){
  box(spring,-6,1.89,0,20,.62,.81);
  for(const x of [-11.9,-.85])add(steel,rod(.54,7.6),x,2.38,0);
  box(steel,-16,2.21,0,1.62,.65,36);
  box(spring,-18.48,2.04,0,1.06,.64,28);
  add(brass,rod(.87,7.17),31,2.55,0);
 }else if(small&&!mack){
  box(spring,-13.7,1.61,0,dubick?20:14,.7,.75);
  for(const x of [-21,dubick?.2:-6.9]){
   add(steel,rod(.54,5.6),x,2.14,0);
   for(const s of [-1,1])pin(x,2.2*s,.55,.72);
  }
  add(brass,rod(1.48,6.7),39,3.13,0);
 }else if(!small){
  box(spring,-6,2.11,0,dubick?32:25,.55,.78);
  const tie=design==='h16'?6:0;
  for(const s of [-1,1]){
   box(steel,tie,1.95,s,1.6,.59,.78);
   box(steel,-23,1.9,1.55*s,1.8,.73,3.06);
  }
  add(brass,rod(1.19,6.6),44,2.98,0);
  add(steel,rod(.61,6.8),tie,2.56,0);
 }

 for(const s of [-1,1]){
  const outer=small?(mack?37:36):38.5;
  const inner=small?(mack?16:12):design==='h16'?18:20.8;
  const catches=salon?[[40.42,19.6,29.4],[-18.44,15.4,37.7]]:mack?[[39,18,37],[-32,15.7,22]]:
   small?[[dubick?44:42,inner,18],[-23,8.4,outer]]:[[49,14,outer],[-23,inner,outer]];
  for(const [x,a,b] of catches){
   add(steel,rod(.68,b-a+2),x,2.47,s*(a+b)/2);
   for(const z of [a,b]){
    box(titanium,x,2.06,s*z,4.2,.65,2.63);
    pin(x,s*z);
    box(spring,x,3.15,s*z,1.04,.42,3.28);
   }
  }
  if(salon){
   box(spring,13,2.02,s*11.87,55,.52,.62);
   for(const x of [-10.65,34.7])box(steel,x,2.38,s*10.83,1.2,.51,7.92);
   for(const z of [8.6,22.7])pin(-16,s*z,.53,.9);
   box(steel,40.5,2.17,s*22.2,6.6,.65,1.3);
   box(steel,40.5,2.17,s*36,9.7,.76,1.3);
  }else if(mack){
   // Leave a slot for the front tube across the outer spring.
   box(spring,-4,2.06,s*38,43,.64,.78);
   box(spring,27.5,2.06,s*38,16,.64,.78);
   box(steel,45,2.16,s*26.5,2.9,.74,23);
   for(const x of [-32,32])pin(x,s*36,.69,.83);
  }else if(small){
   box(steel,46.6,2.23,s*17.6,8.7,.58,1.14);
   add(steel,rod(.64,8.6),46.3,2.64,s*34.8);
   pin(46.3,s*34.8);
   if(!dubick){
    box(spring,4.8,2.1,s*11.3,75,.63,.61);
    add(brass,rod(.63,6.7),-23,2.83,s*14.5);
   }
  }else{
   // A narrow strip over the rear hinge and the folded keeper.
   box(steel,-23,2.09,s*(inner+outer)/2,1.1,.5,outer-inner);
   box(spring,-26,2.31,s*inner,7.88,.5,.75);
  }

  const {outline,bore,base}=euroPost(id,design,rear.y);
  const cheek=stamping(outline,[bore],.76,.04).rotateX(-Math.PI/2);
  // The bore and flange run on the same physical circle even on the
  // compressed ES-32 shell. Put the outer face 0.42 mm from the centre.
  if(small)cheek.scale(1/.81,1/.89,1/.77);
  add(steel,cheek,rear.x,rear.y,14.7*s+.38/(small?.77:1));
  box(steel,rear.x+.6*base,1.7,s*14.7,base*1.36,.47,1.52);
  if(dubick&&!small){
   // Keyhole reliefs in the triangular tab ahead of the left eye.
   if(s<0){
    const lug=stamping([[0,0],[7,0],[7,2.8],[5.6,4.3],[4.7,4.3],[1.6,3.1],[0,2.1]],
     [circle(2,1.58,.9),circle(4.95,2.1,1.24)],.54,.04);
    add(steel,lug.rotateX(-Math.PI/2),rear.x+3.51,1.38,s*14.7+.27);
   }
  }
 }
 // The lower rear tie runs across the foot of each eye. Mack has a
 // straight back edge, Dubick 1/32 adds a raised transverse stay.
 const rearTie=mack||salon?-.95:-3.5;
 box(steel,rear.x+rearTie,1.37,0,mack||salon?1.05:1.3,.79,30.35);
 if(dubick&&small)add(steel,rod(.49,29.8),rear.x-3.02,rear.y-.12,0);
 if(!small&&!dubick){
  box(steel,rear.x-2.33,1.43,0,2.43,.75,1.28);
 }
}

// Photo outlines use the rear axle as origin. Shape coordinates are
// physical millimetres, independent of the plan scale used in euroCuts.
export function euroPost(id,design,y){
 const small=id==='es32',d=design==='dubick',m=design==='genesis'||design==='salon';
 const base=d?small?6.15:4.6:m?5.65:design==='h16'?4.5:5.1;
 const floor=-(y-1.22)*(small?.89:1);
 const radius=m?3.27:d?3.16:3.07;
 const outline=[[-2.75,floor],[base,floor],[base,floor+.9],
  [d?3.17:2.26,-3.31]];
 for(let i=0;i<=40;i++){
  const a=(-54+288*i/40)*Math.PI/180;
  outline.push([radius*Math.cos(a),radius*Math.sin(a)]);
 }
 outline.push([m?-2.63:-1.59,-3.45],[-2.75,floor+.71]);
 return {outline,bore:circle(0,0,2.56,48),base};
}
