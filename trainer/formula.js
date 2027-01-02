import {frontAxle} from './formula-spec.js';
import {wingHeight,wings} from './aero.js';
import {pressing} from './mould-profile.js';
import {printArt,raceNumber} from './stencils.js';
import * as T from 'three';
import {driver} from './eurosport.js';

// The open-wheel car uses its own millimetre geometry rather than a scaled closed shell.
const noseRows=[[-46,16.9,1,0],[-41,16.4,10,1.25],[-34,14,14,3],[-19,10,16,9],[0,9,13,8],
 [22,8,11,7],[48,7,8,5],[64,6,6,4],[73,6,4,3],[75,6,0,0]];
const curvesFor=stations=>stations[0].map((_,k)=>new T.SplineCurve(stations.map(a=>new T.Vector2(a[0],a[k]))));
const noseCurves=curvesFor(noseRows);
export const noseSection=u=>noseCurves.map(c=>c.getPoint(.55+.34*u).y);
export function makeFormula(opts){
 const {add,slab,oval,red:paint,black,scheme,macro,lacquer}=opts;
 const white=lacquer({color:0xffffff}),accent=lacquer({color:scheme.accent});
 accent.name='trim-coat';
 // Loft elliptical sections along the axis. End stations close the nose and tail.
 function hull(stations,z,mat){
  const curves=curvesFor(stations);
  const centre=stations===noseRows;
  const surface=centre&&pressing('f132',scheme.shape);
  const points=[],indices=[],uv=[];
  const rows=opts.rival?26:macro?168:72,sides=opts.rival?14:macro?72:36;
  for(let i=0;i<=rows;i++){
   const [x,y,w,h]=curves.map(c=>c.getPoint(i/rows).y);
   for(let j=0;j<=sides;j++){
    // The engine cover and both side pods are open pressings.
    // The centre wraps fully around only ahead of the cockpit.
    const a=(centre?2:1)*Math.PI*(j/sides-.5),b=i*(sides+1)+j;
    const delta=surface&&Math.cos(a)>0?surface((i/rows-.55)/.34,Math.sin(a)/.94):0;
    points.push(x,y+Math.cos(a)*h+delta,z+Math.sin(a)*w);
    uv.push((x+50)/128,1-j/sides);
    const bottom=centre&&x<25&&Math.cos(a-Math.PI/sides)<0;
    if(i&&j&&!bottom)indices.push(b-sides-2,b-sides-1,b,b-sides-2,b,b-1);
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  add(mat,geo);
 }
 // Pinstriping follows the changing section all the way around the nose.
 const transfer=document.createElement('canvas');
 paintNose(transfer,scheme,macro?16:8);
 const decal=new T.CanvasTexture(transfer);decal.colorSpace=T.SRGBColorSpace;decal.anisotropy=8;
 const nose=lacquer({map:decal});nose.name='f132-lexan';
 // Leave the bottom of the rotating can exposed through the motor
 // window in the pan. This tray belongs to the removable body.
 slab(black,3.25,1.3,0,46.5,1,51);
 for(const side of [-1,1])slab(black,-29.25,1.3,side*15.25,18.5,1,20.5);
 slab(black,45,1.3,0,37,1,27);
 hull(noseRows,0,nose);
 // The rear cut ends above the full swept diameter of the crown.
 // There is no solid tail cone inside the axle or a skin across the motor.
 hull([[-48.6,15.2,5.25,.84],[-38,14.95,7.35,3.8],[-22,16,8.35,6],[-12,19,6,8],[-8,19,4,6],[-7,18,0,0]],0,paint);
 oval(black,-8,22,0,1.9,3.8,4);
 oval(black,3,15,0,15,4,9.3);
 driver(opts,{x:2,y:2.6,z:0,scale:.876});
 // Curved halo and inclined front pillar over the cockpit.
 const hoop=new T.CatmullRomCurve3([[-8,20,-7.7],[1,24,-8],[11,24,-6],[15,24,0],[11,24,6],[1,24,8],[-8,20,7.7]].map(v=>new T.Vector3(...v)));
 add(black,new T.TubeGeometry(hoop,52,.83,9,false));
 add(black,new T.CylinderGeometry(.76,1,8.8,12).rotateZ(.24),16,20,0);
 for(const side of [-1,1]){
  add(black,new T.BoxGeometry(24,1.15,1.3).rotateZ(-.35),-48,16,side*6.8);
  add(black,new T.BoxGeometry(20,1.35,1.4).rotateZ(-.67),-50,11.8,side*10);
 }
 // Each foil has a curved section, rolled ends and a turned-up outer tip.
 function foil(mat,x,y,z,chord,span,angle,sweep,rise){
  const n=macro?44:22,m=macro?28:14,p=[],uv=[],tri=[];
  for(let j=0;j<=n;j++){
   const u=2*j/n-1;
   for(let k=0;k<m;k++){
    const t=Math.PI*2*k/m,v=(1+Math.cos(t))/2;
    const i=j*m+k,next=j*m+(k+1)%m;
    p.push(x+(v-.5)*chord+u*u*sweep,
     y+angle*(.5-v)+.37*Math.sin(t)+rise*u**4-.43*Math.sin(Math.PI*v),z+u*span/2);
    uv.push(v,j/n);
    if(j)tri.push(i-m,next-m,next,i-m,next,i);
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(tri);g.computeVertexNormals();
  add(mat,g);
 }
 const rear=wingHeight('f132',opts.wing),h=rear-29;
 const fw=wings.f132.front,rw=wings.f132.width;
 foil(black,-55.5,21+h,0,14,rw-1,2,0,.25);
 foil(paint,-53.5,24.9+h,0,12,rw-1,3,0,.37);
 foil(accent,-59.7,27.4+h,0,6,rw-1,2.1,0,.38);
 foil(black,64,2.33,0,19,fw-1,1,-1,.21);
 function link(a,b,r){
  const p=new T.Vector3(...a),d=new T.Vector3(...b).sub(p);
  const g=new T.CylinderGeometry(r*.79,r,d.length(),10);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));
  add(black,g,...p.lerp(new T.Vector3(...b),.5).toArray());
 }
 for(const s of [-1,1]){
  hull([[-36,5,0,0],[-30,7,5,5],[-14,9,9.3,7.6],[7,9,9.6,8.2],[17,9,9,7],[21,9,0,0]],s*16,paint);
  // Thin outer skirt, shoulder and returns at both ends.
  slab(paint,-6,8.06,25.5*s,54,11.88,.2);
  slab(opts.liner,-6,2.06,25.5*s,54,.12,.2);
  slab(paint,-6,13.89,22.95*s,54,.22,4.92);
  for(const x of [-32.91,20.91])slab(paint,x,8,22.95*s,.18,12,4.92);
  slab(black,-6,4.2,s*25.55,53,2.6,.25);
  oval(black,19,9,s*17,2.7,4.45,6);
  oval(paint,6,16,s*6,7,2,2);
  for(let i=0;i<6;i++)add(black,new T.BoxGeometry(1.63,.32,6.2).rotateY(-s*.34),-14+3.46*i,16.66+i*.114,16*s);
  for(const y of [5.4,10.2]){
   for(const x of [30,51])link([x,y,6*s],[43,y,27*s],.71);
   link([43,y,26*s],[frontAxle.x,frontAxle.radius,26*s],.81);
  }
  link([28,12,8*s],[43,5.6,26*s],.53);
  slab(accent,-6,14.34,s*25.55,53,1.18,.25);
  slab(opts.liner,-6,14.99,s*25.55,53,.12,.25);
  slab(accent,-55.5,21+h,s*(rw/2-.55),17,16,1);
  for(const x of [-61.5,-49.5])slab(black,x,14.5+h,16.9*s,1.3,.5,.16);
  slab(black,63,5,s*(fw/2-.5),22,7,.8);
  slab(accent,63,8.55,s*(fw/2-.5),22,.55,1);
  slab(black,67,3.42,s*3,6,3,.75);
  foil(paint,64,4.61,s*16.5,16,24,2,-1,.5);
  foil(accent,60,6.65,s*17.5,10,22,2.2,-2,.78);
  foil(black,57,8.2,s*18.5,6,20,1.66,-1,.31);
  slab(white,58,7.24,16*s,.58,1.65,.35);
 }
 const c=document.createElement('canvas');c.width=512;c.height=128;
 const ctx=c.getContext('2d');ctx.fillStyle=scheme.accent;ctx.fillRect(0,0,512,128);
 ctx.fillStyle='#161a28';ctx.font='italic 1000 91px Arial';ctx.textAlign='center';ctx.fillText('SLOTCAR',256,100,475);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 const logo=lacquer({map});
 for(const s of [-1,1])add(logo,new T.PlaneGeometry(34,8.5).rotateY(s<0?Math.PI:0),-6,9.7,25.78*s);
}

export function paintNose(transfer,scheme,s=transfer.width/128){
 transfer.width=128*s;transfer.height=64*s;
 const pen=transfer.getContext('2d');
 pen.scale(s,s);pen.translate(50,32);
 pen.fillStyle=scheme.base;pen.fillRect(-50,-32,128,64);
 if(scheme.stock!==false){
 for(const side of [-1,1]){
  pen.save();pen.scale(1,side);
  for(const [color,y] of [['#fffdf6',0],[scheme.accent,.74],['#161723',1.64]]){
   pen.fillStyle=color;pen.beginPath();
   pen.moveTo(-44,16+y);pen.lineTo(13,10+y);pen.lineTo(74,2+y);pen.lineTo(74,9);
   pen.lineTo(16,16);pen.lineTo(-44,22);pen.closePath();pen.fill();
  }
  pen.restore();
 }
 pen.save();pen.translate(35,0);pen.rotate(-Math.PI/2);
 pen.fillStyle='#fffcf3';pen.beginPath();pen.arc(0,0,6.45,0,Math.PI*2);pen.fill();
 pen.fillStyle='#111627';pen.font='italic 1000 9px Arial';pen.textAlign='center';pen.fillText(raceNumber(scheme,'07'),0,3.2,10.5);pen.restore();
 }
 printArt(pen,scheme);
}
