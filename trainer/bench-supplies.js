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
   c.fillText('КРАСКА',0,-44,214);
   c.font='italic bold 27px sans-serif';c.fillText('ДЛЯ ЛЕКСАНА',0,33,197);
   c.fillStyle='#fff5db';c.fillRect(-154,51,308,47);
   c.fillStyle='#172030';c.font='bold 30px sans-serif';c.fillText(name.toUpperCase(),0,85,206);
   c.fillStyle='#'+tint.toString(16).padStart(6,'0');c.fillRect(-154,99,308,30);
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
 const n=kit.live?80:32;
 const side=new T.CylinderGeometry(r,r,h,n,1,true),p=side.attributes.position;
 for(let i=0;i<p.count;i++){
  const t=i%(n+1)%2?1-.48/r:1;
  p.setXYZ(i,t*p.getX(i),p.getY(i),t*p.getZ(i));
 }
 side.computeVertexNormals();
 kit.add(m,side,x,y+h*.5,z);
 kit.tube(m,x,y+h+.42,z,r-.26,.93,'y',r-.98);
}

export function serviceSupplies(kit){
 const {turn,tube,finish,shade,begin,end,light,silver,black}=kit;
 const label=kit.decal,red=finish(0xd51b14,0,.26),milk=finish(0xebece7,0,.35);
 const n=kit.live?32:16;
 // Needle oiler, red oil up to the shoulder. The friction cap protects
 // the fine steel needle and is a different part from the neck collar.
 const x=92,z=-41;
 shade(x,3.98,z,45,46);
 begin();
 const oil=finish(0x9e2619,.04,.22);
 turn(oil,x,3.8,z,[[0,0],[0,11],[.7,12.4],[2,13],[27,13],[29,12.5],[30,12],[30,0]],n);
 turn(finish(0xe4b69c,0,.31),x,33.75,z,[[0,12],[1.7,10.5],[3.5,7.3],[6,7.3],[6,0]],n);
 tube(milk,x,39,z,8.35,1.2);
 cap(kit,milk,x,40,z,9,10);
 turn(light,x,50.9,z,[[0,6],[1.3,4],[5,2.8],[5,0]],16);
 tube(silver,x,68,z,.58,25);
 tube(red,x,83,z,1.9,12,'y',1.45);
 tube(red,x,77,z,2.08,1.3);
 label(0,x,19,z,13.13,22);
 end('service',12,0,'Масло');
 // Wider amber squeeze bottle, white threaded collar, conical dispenser.
 const a=137,b=-55;
 shade(a,3.98,b,56,57);
 begin();
 const honey=finish(0xb36517,.02,.23);
 turn(honey,a,3.8,b,[[0,0],[0,14.4],[.7,16],[2.1,16.75],[37,16.75],[37.6,16.6],[37.6,0]],n);
 turn(finish(0xe7d1b4,0,.35),a,41.32,b,[[0,16.65],[3.4,16.6],[5.5,16],[8,14],[10,10],[13,10],[13,0]],n);
 tube(light,a,53.8,b,12.3,2);
 cap(kit,milk,a,55.3,b,13.1,14);
 turn(milk,a,70.2,b,[[0,7.4],[2,6.6],[5,4.7],[15,3.3],[15,0]],18);
 tube(red,a,88.6,b,4,10.3,'y',2.45);
 tube(red,a,84.6,b,4.2,1.55);
 label(1,a,23.5,b,16.9,29);
 end('wheels',12,0,'Намазка');
 // Open flux tin and the matching printed lid laid beside it.
 const tx=194,tz=-58;
 shade(tx,3.98,tz,67,65);shade(tx+6,3.98,-8,66,63);
 begin();
 turn(silver,tx,3.8,tz,[[0,0],[0,19],[.65,21],[14,21],[15,21.5],[16,21.1],[16,19.5],[10,19.5],[10,0]],n);
 tube(black,tx,15,tz,19.6,1);
 const wax=finish(0x411e12,.06,.36);
 turn(wax,tx,15.4,tz,[[1.65,19.55],[1,17.4],[.95,15],[.4,11],[.88,9],[.25,4],[.25,0]],n);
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
 const foam=finish(0x1d1e22,0,.92),green=finish(0x98bfa4,0,.88);
 foam.pattern=green.pattern='sponge';
 const n=live?20:10;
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
     turn(foam,x,y,at,[[0,5.1],[0,r-.45],[.42,r],[h-.45,r],[h,r-.45],[h,5.1],[0,5.1]],n);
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
   turn(mat,x0+25*i,3.82,z0+3*i,[[0,b],[0,r-.2],[.38,r],[h-.26,r],[h,r-.24],[h,b+.15],[h-.18,b],[0,b]],n);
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
 const pigment=finish(pigments[i][0],0,.31),milk=finish(0xd6d9d4,0,.47);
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
    occlusion[j]=light*(1-.47*d);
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
   [8,12],[50.3,12],[51.65,11.57],[52.5,9.85,.88],[52.7,7,.38],[54,7,.38]],16);
  part(milk,[[53,0,.32],[53,7.77,.5],[53.5,8.35,.73],
   [58.8,8.35],[60.1,8.35,1,.27],[62.7,8.35,1,1.31],[64.55,8.35,.55,1.6],[64.74,7.93,.26,1.4],[64.91,8.35,.72],
   [65.22,8.39],[67.42,8.39],[68,7.9],[68,0]],18);
 }
 decal(3+i,x,y+30.75*k,z,r+(live?.12:.21),32*k);
 end(inkAction(i),shelf?5:10,0,pigments[i][1]);
}

export function cabinetDriver(kit,x,seat,z,dark){
 const {tube,black,silver,finish,accent,turn}=kit;
 const grip=dark?black:finish(accent.color,.51,.34);
 tube(silver,x,seat-26,z,1.26,58);
 tube(black,x,seat-55,z,.76,9);
 turn(grip,x,seat,z,[[0,0],[0,5],[4,8.5],[63,8.5],[65,6],[65,0]],14);
 for(const h of [6,54,57])tube(silver,x,seat+h,z,8.59,.91);
 tube(silver,x,seat+67,z,7,6);
 tube(black,x,seat+70,z,4.76,.5);
}
