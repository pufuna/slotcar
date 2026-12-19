import {airReading,rideHeight,wings,tailHeight} from './aero.js';
import {formGrid} from './obj-mould.js';
import {decodeMould,nx,nz} from './mould-profile.js';
import {drives} from './drive.js';
import {shellNames} from './paint.js';

const $=id=>document.getElementById(id);
const fmt=(n,d=1)=>n.toFixed(d).replace('.',',');
function section({id,shell,wind,setup}){
 const grid=formGrid(id),h=decodeMould(id,shell),unit=drives[id].scale*1000;
 const line=[],tail=tailHeight(id,setup.wing);
 for(let i=0;i<nx;i++){
  const p=i*nz,[x]=grid[p];
  let y=0;
  for(let j=p;j<p+nz;j++)y=Math.max(y,grid[j][1]+h[j]*unit);
  if(id==='f132'||id==='g7'){line.push([x,y]);continue}
  const station=i*169/(nx-1)-85;
  y=rideHeight(id,id==='es24'?x:station,tail(station,y/unit)*unit,setup.clearance);
  if(id==='prod24'&&station>-32&&station<6)y=Math.min(y,wind.roof);
  line.push([x,y]);
 }
 if(id==='f132')line.unshift([-64,wind.rear],[-47,wind.rear],[-46,16],[-16,18],[-7,21],[4,20],[10,16]);
 return line;
}
function draw(profile,load){
 const {id,wind,wheels}=profile;
 const ctx=$('airProfile').getContext('2d');
 const outline=section(profile),front=id==='f132',unit=drives[id].scale*1000;
 const sx=id==='es32'?.81:unit;
 const wing=id==='g7';
 const ox=wing?289:310,deck=149,k=wing?1.57:2.48,px=x=>ox+k*x,py=y=>deck-k*y;
 const rear=(front?-44:-51)*sx;
 const mint='#78e5c4',blue='#6daae6',orange='#ff9776';
 ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,550,165);
 function line(x,y,a,b,color,width=1){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();
 }
 function label(t,x,y,color,align='center',size=12){
  ctx.fillStyle=color;ctx.font='600 '+size+'px Arial';ctx.textAlign=align;ctx.fillText(t,x,y);
 }
 for(let i=-9;i<=9;i++)line(px(i*10),14,px(i*10),deck,'#172230');
 for(let i=1;i<=5;i++)line(8,py(i*10),542,py(i*10),'#1c2837');
 line(8,deck,542,deck,'#455566',1.5);
 const left=px(outline[0][0]),wy=py(wind.rear);
 if(wing){
  ctx.fillStyle='rgba(117,204,238,.18)';ctx.beginPath();
  const cut=wind.outline;
  ctx.moveTo(px(cut[0][0]),py(cut[0][1]));
  for(const [x,y] of cut.slice(1))ctx.lineTo(px(x),py(y));
  ctx.fill();ctx.strokeStyle=blue;ctx.stroke();
  line(px(84),py(1),px(84+wind.spoiler),py(1),orange,2);
  label(fmt(wind.interceptor)+' мм',px(42.5),py(wind.interceptor)-6,blue);
 }
 const paint=ctx.createLinearGradient(0,wy,0,deck);
 paint.addColorStop(0,'#378990');paint.addColorStop(1,'#153641');
 ctx.beginPath();ctx.moveTo(left,py(front?14:2));
 for(const [x,y] of outline)ctx.lineTo(px(x),py(y));
 if(front)ctx.lineTo(px(75),py(2));
 ctx.lineTo(px(outline.at(-1)[0]),py(1.7));ctx.lineTo(px(front?-45:outline[0][0]),py(1.7));
 ctx.closePath();ctx.fillStyle=paint;ctx.fill();ctx.strokeStyle=mint;ctx.lineWidth=1.6;ctx.stroke();
 if(front)line(left,py(14),left+42,py(14),mint);
 if(id.startsWith('prod')){
  ctx.fillStyle='#102330';ctx.beginPath();ctx.moveTo(px(-35*sx),py(22*unit));
  ctx.lineTo(px(-19*sx),py(30*unit));ctx.lineTo(px(3*sx),py(30*unit));ctx.lineTo(px(18*sx),py(22*unit));ctx.fill();
 }
 function wheel(x,r){
  for(const [scale,color] of [[1.05,'#89a7b3'],[1,'#0c1219'],[.64,'#3b4e60'],[.45,'#17202b'],[.17,'#a6c4d2']]){
   ctx.fillStyle=color;ctx.beginPath();ctx.arc(px(x),py(r),r*k*scale,0,Math.PI*2);ctx.fill();
  }
 }
 wheel(rear,wheels.radius);wheel((front?43:48)*sx,front?7.6:7*unit);
 const x=left-18;
 line(x-6,wy,left,wy,orange);line(x,wy,x,deck,orange);line(x-6,deck,x+6,deck,orange);
 label(wing?'Интерцептор':'Крыло',x-11,wy+12,'#b4c3d6','right');
 label(fmt(wind.rear,2)+' мм',x-11,wy+30,wind.rear>wings[id].max?'#ff785f':orange,'right');
 function down(x,h,v){
  const y=py(h)-7,top=y-9-Math.min(28,Math.sqrt(v)*4.7);
  label(fmt(v)+' гс',px(x),top-6,blue);
  if(v>0){
   line(px(x),top,px(x),y,blue,2);
   for(const s of [-1,1])line(px(x),y,px(x)+s*4,y-5,blue,2);
  }
 }
 down(rear,wing?31:Math.max(wind.rear-2,front?25:26*unit),load.rear);
 down((front?58:62)*sx,front?12:22*unit,load.front);
}
export function windTunnel(profile,stock){
 const v=+$('airSpeed').value/3.6;
 const {id,shell,wind}=profile;
 $('airValue').textContent=$('airSpeed').value+' км/ч';
 const shape=typeof shell==='string'?'Своя форма':shellNames(id)[shell||0];
 $('airType').textContent=profile.name+' · '+shape;
 const load=airReading(profile,v),base=airReading(stock,v);
 draw(profile,load);
 const data=$('airData');data.replaceChildren();
 for(const [key,name] of [['load','Прижим'],['drag','Сопротивление']]){
  const cell=document.createElement('div'),b=document.createElement('b'),delta=document.createElement('small');
  const diff=base[key]?100*(load[key]/base[key]-1):0;
  b.textContent=fmt(load[key],2)+' гс';
  delta.textContent=(diff>0?'+':'')+fmt(diff)+' % к штатному';
  cell.append(name,b,delta);data.append(cell);
 }
 const cell=document.createElement('div'),b=document.createElement('b'),note=document.createElement('small');
 b.textContent=fmt(100*(profile.guideShare+wind.balance))+' %';
 note.textContent='Доля прижима';
 cell.append('На токосъёмнике',b,note);data.append(cell);
}
