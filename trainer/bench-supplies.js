import * as T from 'three';

import {pigments,inkAction} from './pigments.js';
export {pigments,inkAction};

// A single padded map per bench. Service supplies above, paint below.
export function supplyPrints({print,finish,add,live},hardware){
 const scale=live?.75:.375;
 hardware.map=print(1536*scale,1024*scale,c=>{
  c.scale(scale,scale);
  for(let i=0;i<3;i++){
   c.save();c.translate(i*512+256,256);
   const accent=['#8a1725','#181413','#331414'][i],paper=['#f9f6ec','#f5a823','#d94730'][i];
   c.fillStyle=paper;c.fillRect(-256,-256,512,512);
   function text(label,size,y,weight=700){
    c.fillStyle=accent;c.textAlign='center';c.font=weight+' '+size+'px sans-serif';
    c.fillText(label,0,y,390);
   }
   function band(y,h){c.fillStyle=accent;c.fillRect(-256,y,512,h)}
   if(i===2){
    for(const r of [224,212,172]){
     c.lineWidth=r===224?12:3;c.strokeStyle=accent;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
    }
    text('ДЛЯ ПАЙКИ',32,-69);
    text('ФЛЮС',96,29,900);text('15 г',46,110);
   }else{
    band(-225,13);band(212,13);
    text(i?'ДЛЯ ТРАССЫ':'ДЛЯ БУКС И ОПОР',38,-140);
    text(i?'НАМАЗКА':'МАСЛО',i?103:120,-11,900);
    band(15,9);band(31,3);
    text(i?'СРЕДНЯЯ':'СМАЗОЧНОЕ',52,101);
    text(i?'ТРАССОВЫЕ МОДЕЛИ':'ИГОЛЬНЫЙ ДОЗАТОР',28,170);
   }
   c.restore();
  }
  for(const [i,[tint,name]] of pigments.entries()){
   c.save();c.translate((i%5+.5)*307.2,640+256*Math.floor(i/5));
   const paper=c.createLinearGradient(-144,0,144,90);
   paper.addColorStop(0,'#a82119');paper.addColorStop(.55,'#e9501f');paper.addColorStop(1,'#ed9c36');
   c.fillStyle=paper;c.fillRect(-154,-128,308,256);
   // The long curve is continuous across the front and back of the wrap.
   const swash=(y,colour)=>{
    c.fillStyle=colour;c.beginPath();c.moveTo(-154,-128);c.lineTo(154,-128);
    c.lineTo(154,y);c.bezierCurveTo(53,y-37,-46,y+37,-154,y);c.fill();
   };
   swash(-11,'#ffb635');swash(-17,'#f8e5be');swash(-22,'#142542');
   c.fillStyle='#ffae2c';c.fillRect(-154,-120,308,4);
   c.textAlign='center';c.fillStyle='#fffef4';c.font='italic 900 68px sans-serif';
   c.fillText('КРАСКА',0,-44,201);
   c.font='bold 14px sans-serif';c.fillStyle='#ffcb58';
   c.fillText('ЦВЕТ № '+String(i+1).padStart(2,'0'),0,-99);
   c.fillStyle='#fffef4';
   c.font='italic bold 27px sans-serif';c.fillText('ДЛЯ ЛЕКСАНА',0,33,186);
   c.fillStyle='#fff5db';c.fillRect(-154,51,308,47);
   c.fillStyle='#172030';c.font='bold 30px sans-serif';c.fillText(name.toUpperCase(),0,85,206);
   c.fillStyle='#'+tint.toString(16).padStart(6,'0');c.fillRect(-154,99,308,30);
   c.fillStyle='#172030';c.fillRect(-154,104,308,24);
   c.font='bold 14px sans-serif';c.fillStyle='#f8eed9';
   c.fillText('ВОДНАЯ ОСНОВА',0,119);
   c.restore();
  }
 });
 const ink=finish(0xffffff,0,.49);ink.pattern='print';
 function decal(g,i,x,y,z){
  const uv=g.attributes.uv;
  const paint=i>=3,id=i-3;
  const left=paint?id%5/5:i/3,top=paint?.5-.25*Math.floor(id/5):1;
  for(let j=0;j<uv.count;j++){
   uv.setXY(j,left+(.02+.96*uv.getX(j))/(paint?5:3),top-(.98-.96*uv.getY(j))/(paint?4:2));
  }
  if(live&&paint){
   const p=g.attributes.position,ao=new Float32Array(p.count);
   for(let j=0;j<p.count;j++){
    const front=p.getZ(j)/g.parameters.radiusTop;
    ao[j]=(.73+.24*front)*(y>80?.79:1);
   }
   g.setAttribute('occlusion',new T.BufferAttribute(ao,1));
  }
  add(ink,g,x,y,z);
 }
 return (i,x,y,z,r,h)=>{
  if(i===2)return decal(new T.CircleGeometry(r,36).rotateX(-Math.PI/2).rotateY(-.33),i,x,y,z);
  const a=-Math.atan2(x+60,740);
  if(i<3)return decal(new T.CylinderGeometry(r,r,h,26,1,true,a-1.42,2.84),i,x,y,z);
  for(const angle of [a,a+Math.PI]){
   decal(new T.CylinderGeometry(r,r,h,live?16:10,1,true,angle-Math.PI/2,Math.PI),i,x,y,z);
  }
 };
}

// Fluted moulded caps. A single scalloped wall avoids dozens of overlapping
// ribs, and the smooth top bevel catches the lamp even from the pilot seat.
function cap(kit,m,x,y,z,r,h){
 if(!kit.live){
  kit.turn(m,x,y,z,[[0,r],[h,r],[h+.9,r-.94],[h+.9,0]]);
  return;
 }
 const n=80;
 const side=new T.CylinderGeometry(r,r,h,n,1,true),p=side.attributes.position;
 for(let i=0;i<p.count;i++){
  const t=i%(n+1)%2?1-.48/r:1;
  p.setXYZ(i,t*p.getX(i),p.getY(i),t*p.getZ(i));
 }
 side.computeVertexNormals();
 // The narrow valleys catch less light. Smooth the top independently so
 // the mould parting line doesn't show as a bright slit against the cap.
 const ao=new Float32Array(p.count);
 for(let i=0;i<ao.length;i++)ao[i]=(i%(n+1)%2?.68:1)*(i>n?.79:1);
 side.setAttribute('occlusion',new T.BufferAttribute(ao,1));
 kit.add(m,side,x,y+h*.5,z);
 kit.turn(m,x,y+h,z,[[-.36,r-.51,.48],[.08,r-.12,.78],[.83,r-.95],[1,r-2.7],[.71,r-3,.6],[.7,0,.5]],32);
}

export function serviceSupplies(kit){
 const {turn,tube,finish,shade,begin,end,silver,black}=kit;
 const label=kit.decal,red=finish(0xb51610,0,.27),milk=finish(0xb5b7b1,0,.36);
 const n=kit.live?32:10;
 // Needle oiler, red oil up to the shoulder. The friction cap protects
 // the fine steel needle and is a different part from the neck collar.
 const x=92,z=-41;
 shade(x,3.98,z,45,46);
 begin();
 const oil=finish(0x8c1c18,.04,.21);
 turn(oil,x,3.8,z,[[0,0,.3],[0,11,.42],[.7,12.4,.58],[2,13,.83],[6,13],[27,13],[28.6,12.85],
  [30.4,12.13],[31.83,10.84],[33,8.48,.84],[33.5,6.88,.5],[34.1,6.88,.35],[34.1,0]],n);
 turn(milk,x,37,z,[[0,6.86,.42],[.4,8.34,.69],[1.96,8.34],[2.28,7.84,.48],[3.25,7.84,.49]],24);
 cap(kit,milk,x,40,z,9,10);
 turn(finish(0xd0aa82,0,.29),x,50.76,z,[[0,5.6,.72],[1.3,4],[4.3,2.8],[5,2.1],[5,0,.5]],20);
 tube(silver,x,68,z,.58,25);
 turn(red,x,76,z,[[0,0,.4],[0,2.08,.64],[1.3,2.08],[1.5,1.83,.56],[12.35,1.48],[13,1.03],[13,0]],16);
 label(0,x,19,z,13.13,22);
 end('service',12,0,'Масло');
 // Wider amber squeeze bottle, white threaded collar, conical dispenser.
 const a=137,b=-55;
 shade(a,3.98,b,56,57);
 begin();
 const honey=finish(0xb36517,.02,.23);
 turn(honey,a,3.8,b,[[0,0,.3],[0,14.4,.42],[.7,16,.6],[2.1,16.75,.83],[7,16.75],
  [36.8,16.75],[37.4,16.63],[37.6,16.55],[37.6,0]],n);
 turn(finish(0xa78870,0,.22),a,41.32,b,[[0,16.63],[3.4,16.6],[5.5,16],[7.6,14.5,.9],
  [9.4,12.2,.72],[10.05,10,.5],[13.2,10,.41],[13.2,0]],n);
 turn(milk,a,52.4,b,[[0,10,.51],[.23,12.3,.83],[2.1,12.3],[2.37,11.8,.49],[3.32,11.8,.55]],28);
 cap(kit,milk,a,55.3,b,13.1,14);
 turn(milk,a,69.9,b,[[0,8.75,.54],[.6,8.55,.81],[.95,6.4],[2,6],[4.75,4.94],[15,3.3,.63],[15,0]],24);
 turn(red,a,83.5,b,[[0,0,.36],[0,4,.78],[.4,4.25],[1.5,4.21],[1.74,3.93,.62],[9.2,3.18],[10,2.76],[10.28,1.8],[10.28,0]],24);
 label(1,a,23.5,b,16.9,29);
 end('wheels',12,0,'Намазка');
 // Open flux tin and the matching printed lid laid beside it.
 const tx=194,tz=-58;
 shade(tx,3.98,tz,67,65);shade(tx+6,3.98,-8,66,63);
 begin();
 turn(silver,tx,3.8,tz,[[0,0,.22],[0,19,.4],[.65,21,.58],[1.2,21.3],[1.85,21.3],[2.18,20.9,.63],
  [11.8,20.9],[12.1,21.24],[12.73,21.24],[13,20.8,.56],[13.75,20.8],[14.5,21.5],[15.4,21.5],
  [16,21.1],[16,19.5],[15.45,19.4],[12,19.4,.34],[10,19.5,.25],[10,0,.12]],n);
 tube(black,tx,15,tz,19.6,1);
 const wax=finish(0x542512,.06,.21);
 turn(wax,tx,15.4,tz,[[1.65,19.48,.36],[1,17.4,.71],[.95,15],[.4,11],[.88,9],[.25,4],[.25,0]],n);
 turn(silver,tx+6,3.8,-8,[[0,0],[0,21.4],[1,21.9],[5,21.9],[6.1,21.2],[6.15,0]],n);
 tube(black,tx+6,5.1,-8,22,.55);
 label(2,tx+6,10.08,-8,20.2);
 end('motor',8,0,'Флюс');
}

// Aluminium driver with a replaceable .050" bit (1.27 mm across flats)
// and the guide nut socket on the opposite end. Bench X is its axis.
export function driver(kit){
 const {add,tube,finish,silver,accent,black,brushed,begin,end,shade}=kit;
 const cy=12.2,cz=241;
 function body(m,profile,n=kit.live?28:12){
  const g=new T.LatheGeometry(profile.map(([x,r])=>new T.Vector2(r,x)),n);
  add(m,g.rotateZ(-Math.PI/2),0,cy,cz);
 }
 shade(109,3.98,cz,115,27);shade(47,3.98,cz,61,7);
 begin();
 const anodised=finish(accent.color,.54,.32);
 const grip=anodised.clone();grip.pattern='knurl';
 body(brushed,[[28,0],[28,1],[57,1],[57,3.6],[59,4.4],[67,4.4],[67,0]]);
 add(silver,new T.CylinderGeometry(.733,.733,10,6).rotateZ(-Math.PI/2),23,cy,cz);
 body(anodised,[[63,0],[63,4.5],[66,7.3],[68,8.35],[78,8.35],[79,8.1],[79,0]]);
 tube(black,71,cy+8.22,cz,1.9,.26);
 add(brushed,new T.CylinderGeometry(.96,.96,.35,6),71,cy+8.29,cz);
 body(grip,[[78,8.12],[79,8.45],[136,8.45],[137,8.12]]);
 body(anodised,[[136,0],[136,8.1],[137,8.35],[143,8.35],[146,7],[146,0]]);
 for(const x of [75,139,142])tube(silver,x,cy,cz,8.44,.85,'x');
 body(silver,[[145,0],[145,6.6],[146.2,7.6],[153,7.6],[154.2,7],[154.2,5.25],[153.5,4.65],[153.5,0]]);
 // Dark socket floor and six bright walls.
 add(black,new T.CylinderGeometry(5.2,5.2,.36,6).rotateZ(-Math.PI/2),153.58,cy,cz);
 add(brushed,new T.CylinderGeometry(5.25,4.94,.76,6,1,true).rotateZ(-Math.PI/2),154,cy,cz);
 end('ride',9);
}

// Turned hub and a 0.35 mm pitch module rim on the parts rack. Keep the
// inboard face plain on the stationary stack, away from the pilot.
function spareGear(kit,m,x,y,z,teeth){
 const {turn,tube,live,brushed,add}=kit;
 const r=(teeth+2)*.175;
 if(live){
  const n=2*teeth;
  const g=new T.LatheGeometry([new T.Vector2(r,0),new T.Vector2(r,2.4),
   new T.Vector2(r-.95,2.4),new T.Vector2(2.6,1.7)],n);
  const p=g.attributes.position;
  for(let i=1;i<n;i+=2)for(let k=0;k<2;k++){
   const j=i*4+k,t=(r-.68)/r;
   p.setXYZ(j,t*p.getX(j),p.getY(j),t*p.getZ(j));
  }
  g.computeVertexNormals();
  add(m,g,x,y,z);
 }else turn(m,x,y,z,[[0,r],[2.25,r],[2.25,2.6]],10);
 turn(brushed,x,y,z,[[1.65,2.9],[4.5,2.9],[4.8,2.52],[4.8,1.15]],12);
 if(live)tube(kit.black,x+1.6,y+3.46,z+2.42,.78,.28,'z');
}

// Unmounted sponge is a hollow blank. Trued wheels sit in pairs on
// the pivoting bars. Keep a few pins bare so the hubs can be seen.
export function tyreRack(kit,o){
 const {block,tube,turn,silver,brushed,black,accent,gold,trim,shade,finish,begin,end,live}=kit;
 const foam=finish(0x161a20,0,.92),green=finish(0x699e80,0,.88);
 foam.pattern=green.pattern='sponge';
 const n=live?24:10;
 if(o.rack!==1){
  begin();
  const z=-48;
  for(const s of [-1,1])block(trim,-250,10.2,z+24*s,151,12.7,2.4);
  for(let i=0;i<4;i++){
   const x=-311+40*i;
   block(brushed,x,10,z,6,4,46);
   tube(silver,x,10,z,1.5,56,'z');
   tube(gold,x,10,z+27,3,4,'z');
   for(const side of [-1,1]){
    const at=z+side*12;
    tube(silver,x,34,at,1,46);
    tube(gold,x,13,at,2.5,2);
    const count=[[2,0],[1,2],[0,2],[2,1]][i][side<0?0:1];
    if(!count)continue;
    const h=i%2?16:20,r=i%2?8.35:9;
    // The thin recessed web continues all the way to the bore.
    for(let k=0;k<count;k++){
     const y=14+k*(h+.2);
     turn(foam,x,y,at,live?[[0,5.1,.38],[0,r-.45,.47],[.42,r,.6],[2.5,r],[h-2,r],[h-.45,r,k+1<count?.65:1],
      [h,r-.45,k+1<count?.5:1],[h,5.1,.75],[0,5.1,.35]]:[[0,5.1],[0,r],[h,r],[h,5.1]],n);
     if(k+1<count)continue;
     turn(i%2?black:brushed,x,y,at,[[h-3,1],[h-3,2],[h-5,2.3],[h-1,4.5],[h,4.9],[h,5.16],[0,5.16]],n);
     tube(silver,x,y+h-3,at,1.61,.64);
    }
   }
  }
  end('tyres',10,0,null,[-311,49,z-12]);
 }
 if(o.rack!==0){
  const z=o.rack===2?14:-48;
  begin();
  block(trim,-248,9.3,z,156,10.7,42,2);
  block(black,-248,15,z,150,1,37);
  for(let i=0;i<6;i++){
   const x=-310+i*25;
   tube(silver,x,42,z,1.15,55);
   const stock=[accent,black,gold][i%3];
   const count=[1,3,2,2,1,3][i];
   for(let j=0;j<count;j++)spareGear(kit,stock,x,15.5+j*4.85,z,34+(i+j)%5);
  }
  end('gear',10,0,null,[-235,22,z]);
 }
 if(o.extras!==0)return;
 // The natural rubber follows the 21.7 / 9.5 mm JK blank. The green
 // SBR pair uses approximate dimensions. Both have real open bores.
 for(const [x0,z0,r,b,h,mat] of [[-147,-45,10.85,4.75,22,foam],[-151,-18,10,5.1,18,green]]){
  shade(x0,3.98,z0,33,34);shade(x0+25,3.98,z0+3,33,34);
  begin();
  for(let i=0;i<2;i++){
   turn(mat,x0+25*i,3.82,z0+3*i,live?[[0,b,.22],[0,r-.2,.28],[.38,r,.56],[3.3,r],[h-.26,r],[h,r-.24],[h,b+.15,.85],[h-.18,b,.66],[h-3,b,.38],[0,b,.1]]:
    [[0,b,.2],[0,r,.63],[h,r],[h,b,.8],[0,b,.1]],n);
  }
  end('tyres',7);
 }
}

// Small, scale pinions in a shallow steel parts dish. One angular
// extrusion per piece, with the through bore visible from above.
export function partsDish(kit){
 const {begin,end,turn,add,shade,brushed,silver,gold,black,live}=kit;
 shade(192,4,111,85,85);
 begin();
 turn(brushed,192,3.8,111,[[0,0],[0,29],[2,32],[8,33],[8.6,32.7],[8.6,31.7],[7,31],[2,28],[2,0]],32);
 turn(black,192,5.7,111,[[0,0],[0,28],[.8,28],[.8,0]],32);
 for(let i=0;i<10;i++){
  const teeth=8+i%4,r=teeth*.2;
  const x=192+(i<6?18:8)*Math.cos(i*2.36),z=111+(i<6?18:8)*Math.sin(i*2.36);
  if(!live){
   turn(gold,x,6.5,z,[[0,r],[5,r],[5,.84]],10);
   continue;
  }
  const profile=new T.Shape();
  for(let j=0;j<=4*teeth;j++){
   const a=j*Math.PI/(2*teeth),d=r+(j%4<2?.34:-.24);
   profile[j?'lineTo':'moveTo'](Math.sin(a)*d,Math.cos(a)*d);
  }
  const hole=new T.Path();hole.absarc(0,0,.8,0,Math.PI*2,false);
  profile.holes.push(hole);
  const g=new T.ExtrudeGeometry(profile,{depth:4.7,bevelEnabled:false,curveSegments:5});
  add(i%4===0?silver:gold,g.rotateX(-Math.PI/2),x,6.5,z);
 }
 end('gear',9);
}

// Both sizes have the proportions of a flip-top paint bottle. The shorter
// shelf version leaves space for the five millimetre lift on hover.
export function paintPot(kit,i,x,y,z,shelf=false){
 const {turn,finish,live,begin,end,add,decal}=kit;
 const r=shelf?10.9:12.15,k=r/12,h=53*k,neck=8.35*k;
 const pigment=finish(pigments[i][0],0,.28),milk=finish(0xb7bbb8,0,.4);
 begin();
 if(!live){
  turn(pigment,x,y,z,[[0,0],[0,r],[h-2,r],[h,neck],[h,0]],10);
  turn(milk,x,y+h,z,[[0,neck],[15*k,neck],[15*k,0]],10);
 }else{
  // Heights, radii, local occlusion and thumb recess depth in a 24 mm bottle.
  const part=(material,profile,n)=>{
   const g=new T.LatheGeometry(profile.map(([v,u])=>new T.Vector2(u*k,v*k)),n,-Math.PI);
   const p=g.attributes.position,occlusion=new Float32Array(p.count);
   for(let j=0;j<p.count;j++){
    const [,,light=1,dip=0]=profile[j%profile.length];
    const d=p.getZ(j)>0?Math.max(0,1-(p.getX(j)/(k*4.8))**2)*dip:0;
    if(d)p.setZ(j,p.getZ(j)-d*k);
    // Close neighbours and the wall of the case shade the sides. Keep
    // this contact term local to the bottle when its door swings open.
    const facing=p.getZ(j)/(k*(material===milk?8.35:12));
    occlusion[j]=light*(1-.47*d)*(.72+.28*facing)*(shelf?.79:1);
   }
   if(material===milk){
    g.computeVertexNormals();
    // Share normals at the rear seam of the moulding.
    const normal=g.attributes.normal,a=new T.Vector3(),b=new T.Vector3();
    for(let j=0;j<profile.length;j++){
     const other=j+n*profile.length;
     a.fromBufferAttribute(normal,j).add(b.fromBufferAttribute(normal,other)).normalize();
     normal.setXYZ(j,a.x,a.y,a.z);normal.setXYZ(other,a.x,a.y,a.z);
    }
   }
   g.setAttribute('occlusion',new T.BufferAttribute(occlusion,1));
   add(material,g,x,y,z);
  };
  part(pigment,[[0,0,.32],[0,10.75,.45],[.45,11.57,.58],[1.35,12,.73],
   [8,12],[50.3,12],[51.65,11.57],[52.5,9.85,.88],[52.7,7,.38],[54,7,.38]],20);
  part(milk,[[53,7,.36],[53,7.77,.5],[53.5,8.35,.73],
   [58.8,8.35],[60.1,8.35,1,.27],[62.7,8.35,1,1.31],[64.4,8.35,.55,1.6],
   [64.65,7.92,.17,1.4],[64.95,7.99,.38],[65.13,8.41,.84],
   [67.11,8.41],[67.69,8.17],[68,7.42],[68,0]],24);
  // Raised catch over the thumb recess of the hinged cap.
  kit.block(milk,x,y+65.72*k,z+8.29*k,5.1*k,1.27*k,1.11*k,.36*k);
 }
 decal(3+i,x,y+30.75*k,z,r+(live?.12:.21),32*k);
 end(inkAction(i),shelf?5:10,0,pigments[i][1]);
}

export function cabinetDriver(kit,x,seat,z,dark){
 const {tube,black,silver,brushed,finish,accent,turn,add,live}=kit;
 const grip=finish((dark?black:accent).color,dark?.38:.54,dark?.43:.34);
 if(!live){
  tube(silver,x,seat-28,z,1.24,62);
  turn(grip,x,seat,z,[[0,0],[0,5],[4,8.5],[63,8.5],[65,6],[65,0]],12);
  for(const h of [6,56])turn(silver,x,seat,z,[[h,8.59],[h+1,8.59]]);
  turn(silver,x,seat,z,[[64.6,7],[70,7],[70,4.7],[68,4.7,.3],[68,0,.2]]);
  return;
 }
 // Bit holder, replaceable hex bit and the recessed retaining screw.
 tube(brushed,x,seat-21,z,1.2,45);
 add(silver,new T.CylinderGeometry(.733,.733,16,6),x,seat-51.5,z);
 turn(grip,x,seat,z,[[0,0,.24],[0,5,.3],[1,6,.45],[3,7.8,.65],[4.4,8.5,.84],
  [6,8.5],[12,8.5],[12.35,8.14,.48]],24);
 add(black,new T.CylinderGeometry(1.63,1.63,.37,16).rotateX(Math.PI/2),x,seat+9.2,z+8.41);
 add(silver,new T.CylinderGeometry(1.33,1.33,.16,16).rotateX(Math.PI/2),x,seat+9.2,z+8.58);
 add(black,new T.CylinderGeometry(.78,.78,.15,6).rotateX(Math.PI/2),x,seat+9.2,z+8.66);
 const knurled=grip.clone();knurled.pattern='upright';
 turn(knurled,x,seat,z,[[12.35,8.14,.45],[12.73,8.5],[54,8.5],[54.35,8.14,.52]],24);
 turn(grip,x,seat,z,[[54.35,8.14,.52],[54.7,8.5],[62,8.5],[63.2,8.25],
  [64.55,7.12],[64.66,6.45,.43]],24);
 for(const h of [56,59])turn(silver,x,seat,z,[[h,8.56],[h+.82,8.56]],24);
 // Turned lip around a six-sided nut socket. Both the depth and the
 // dark lower face stay visible from above, even with no shadow map.
 turn(silver,x,seat,z,[[64.6,6.45,.42],[65.1,7],[65.5,7.32],[69.15,7.32],
  [69.84,6.68],[69.87,5.5]],24);
 // Match the circular rim to the hexagon without burying the corners
 // of a second cylinder inside the lip. The inside faces point inward.
 const lip=new T.RingGeometry(5.1,5.5,24).rotateX(-Math.PI/2);
 const p=lip.attributes.position;
 for(let j=0;j<=24;j++){
  const t=(j%4-2)*Math.PI/12,r=Math.cos(Math.PI/6)/Math.cos(t);
  p.setXYZ(j,p.getX(j)*r,-.32,p.getZ(j)*r);
 }
 lip.computeVertexNormals();
 add(brushed,lip,x,seat+69.87,z);
 const socket=new T.CylinderGeometry(5.1,5.1,4,6,1,true,Math.PI/2);
 const index=socket.index.array;
 for(let j=0;j<index.length;j+=3)[index[j],index[j+2]]=[index[j+2],index[j]];
 socket.computeVertexNormals();
 add(brushed,socket,x,seat+67.55,z);
 add(black,new T.CircleGeometry(5.1,6).rotateX(-Math.PI/2),x,seat+65.55,z);
}
