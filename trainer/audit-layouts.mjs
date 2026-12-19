// node audit-layouts.mjs > layouts.svg
// Read the built paths, including their heights and timing offsets.
// Intersect the actual rails in plan, independently of point spacing.
import assert from 'node:assert/strict';
import {venues,circuit,edge,lane,laneIndex,laneColor,count} from './track.js';
const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1720" height="1540" viewBox="0 0 1720 1540"><rect width="100%" height="100%" fill="#f3f0e9"/>'];
const ink='#152738',red='#cb3323';
const fmt=(n,d=2)=>n.toFixed(d).replace('.',',');
function text(x,y,label,size,fill=ink,weight=500){
 svg.push(`<text x="${x}" y="${y}" font-family="DejaVu Sans,sans-serif" font-weight="${weight}" font-size="${size}" fill="${fill}">${label}</text>`);
}
text(48,58,'SLOTCAR',32,red,800);text(257,58,'Проверка геометрии',32,ink,800);
text(48,94,'Схемы из симулятора   /   Вид сверху   /   Посты пилотов внизу   /   Стрелка показывает направление на старте',20);
const cross=(x,z,a,b)=>x*b-z*a;
function intersections(line,other=line){
 const cuts=[];
 for(let i=0;i<count;i++){
  const [x,y,z]=line[i],[x1,y1,z1]=line[(i+1)%count],a=x1-x,b=z1-z;
  for(let j=line===other?i+2:0;j<(line===other?Math.min(count,i+count-1):count);j++){
   const p=other[j],u=p[0]-x,v=p[2]-z;
   if(Math.abs(u)>.18||Math.abs(v)>.18)continue;
   const q=other[(j+1)%count],c=q[0]-p[0],d=q[2]-p[2],det=cross(a,b,c,d);
   if(Math.abs(det)<1e-12)continue;
   const t=cross(u,v,c,d)/det,l=cross(u,v,a,b)/det;
   if(t<0||t>=1||l<0||l>=1)continue;
   const dy=y+(y1-y)*t-p[1]-(q[1]-p[1])*l;
   cuts.push({i,j,dy,top:dy>0?i:j});
  }
 }
 return cuts;
}
for(const [k,v] of venues.entries()){
 const {id}=v,c=circuit(id),r=c.road,w=c.halfDeck;
 const strip=o=>r.map((_,i)=>edge(i,o,0,r));
 const centre=strip(0),cuts=intersections(centre);
 assert.equal(cuts.length,1,id+' crossing');
 const rails=[...intersections(strip(w)),...intersections(strip(-w)),...intersections(strip(w),strip(-w))];
 const gaps=rails.map(({dy})=>Math.abs(dy));
 assert.ok(gaps.length>=4&&gaps.every(n=>n>.093+.032+.04),id+' clearance');
 const lengths=Array.from({length:8},(_,i)=>lane(i,c).length);
 const gx=j=>laneIndex(j,id);
 assert.equal(laneColor(gx(1),id),'#e52a30');
 assert.equal(laneColor(gx(8),id),'#1b1b20');
 const redAtPost=c.pilotStraight.z+c.pilotStraight.nz*(gx(1)-c.mid)*c.pitch;
 assert.ok(Math.abs(c.station-redAtPost-.215)<.005,id+' red slot');
 assert.ok(c.pilotStraight.nz*(gx(1)-gx(8))>0);
 const peak=Math.max(...r.map(p=>p.y)),dip=Math.min(...r.map(p=>p.y));
 const grade=Math.max(...centre.map(([x,y,z],i)=>{
  const [a,b,d]=centre[(i+1)%count];return Math.abs(b-y)/Math.hypot(x-a,z-d);
 }));
 const ds=centre.reduce((t,p,i)=>t+Math.hypot(...p.map((x,j)=>x-centre[(i+1)%count][j])),0);
 assert.ok(Math.abs(ds-c.length)<.002,id+' length');
 const ratio=Math.min(738/(c.halfWidth*2),296/(c.halfDepth*2));
 const ox=449+(k%2)*823,oy=344+Math.floor(k/2)*466;
 const p=(i,off=0)=>{const [x,,z]=edge(i,off,0,r);return [(x*ratio).toFixed(2),(z*ratio).toFixed(2)]};
 svg.push(`<rect x="${ox-403}" y="${oy-218}" width="804" height="450" rx="14" fill="white"/>`);
 text(ox-375,oy-174,v.city+'   /   '+v.name,21,ink,700);
 text(ox+256,oy-174,fmt(c.length)+' м',22,red,700);
 svg.push(`<g transform="translate(${ox} ${oy})">`);
 const ids=Array.from({length:count/3},(_,i)=>3*i);
 const path=(list,off,width,stroke,close=false)=>svg.push(`<path d="M${list.map(i=>p(i,off).join(',')).join(' ')}${close?'Z':''}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" fill="none"/>`);
 function deck(list,close){
  path(list,0,ratio*2*w+2,ink,close);path(list,0,ratio*2*w,'#cfd6d6',close);
  for(let i=1;i<=8;i++)path(list,(gx(i)-c.mid)*c.pitch,i===1||i===8?1.95:1.04,i===1?red:i===8?ink:'#88959b',close);
 }
 deck(ids,true);
 const b=cuts[0],run=Math.round(count*.95/ds),over=Array.from({length:2*run+1},(_,i)=>b.top+i-run);
 deck(over,false);
 const [x,z]=p(0),a=Math.atan2(-r[0].nx,r[0].nz)*180/Math.PI+(v.reverse?180:0);
 svg.push(`<g transform="translate(${x} ${z}) rotate(${a})"><rect x="-2" y="${-w*ratio}" width="4" height="${2*w*ratio}" fill="white" stroke="#1b2b36"/><path d="M5 -7 L21 0 L5 7 Z" fill="${red}" stroke="white"/></g>`);
 for(let i=0;i<8;i++)svg.push(`<rect x="${(c.stationX+(i-3.5)*.51)*ratio-7}" y="${c.station*ratio+3}" width="14" height="6" rx="2" fill="#294462"/>`);
 svg.push('</g>');
 const delta=Math.abs(b.dy);
 text(ox-375,oy+203,'Уровни на пересечении   '+fmt(delta*100,1)+' см      /      Шаг пазов   '+Math.round(c.pitch*1000)+' мм',18);
 console.error(id,ds.toFixed(5),Math.min(...lengths).toFixed(4),Math.max(...lengths).toFixed(4),fmt(dip,3),fmt(peak,3),fmt(grade*100,1),fmt(delta,3),gaps.map(n=>fmt(n,3)).join(' '));
}
text(911,1124,'Как читать схему',25,ink,700);
['Красная дорожка № 1 ближе всего к пилотам.','Чёрная № 8 проходит по дальнему краю.','Поперечная отметка показывает линию отсечки.','','Длина указана по оси полотна с учётом высоты.','Перепад измерен между поверхностями трассы.','Масштаб подобран отдельно для каждого зала.','','СЮТ восстановлена по паспорту. Остальные схемы','приблизительны, особенно под мостами.'].forEach((s,i)=>text(911,1170+i*32,s,20));
console.log(svg.join('\n')+'\n</svg>');
