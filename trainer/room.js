import {paletteIndex,pilotStation} from './lanes.js';
import {apron,hallScale,roomYaw,hallDoors,jambHalf,trimHalf,doorHead} from './hall-plan.js';
import {postSigns} from './post-signs.js';
import {stopPaint} from './stop-paint.js';
import {groovedDeck} from './groove.js';
import {fitHall} from './hall-fit.js';
import {clubhouse} from './clubhouse.js';
import {grainFinish} from './materials.js';
import {detailLevel,light} from './light.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {laneColor,edge,count,circuit,laneNumber} from './track.js';
const pi=Math.PI;
export const deckThickness=.093;
function canvasMap(w,h,paint){
 if(typeof document==='undefined')return new T.Texture();
 const c=document.createElement('canvas');c.width=w;c.height=h;
 // Keep a CPU backing store for the deck and the markings. An accelerated
 // canvas can lose all its pixels when the GPU process restarts.
 paint(c.getContext('2d',{willReadFrequently:true}),w,h);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=8;
 return tex;
}
function ribbon(scene,road,profile,material,repeats=1){
 const vertices=[],uv=[],indices=[];
 for(let i=0;i<=count;i++){
  profile.forEach(([off,h],j)=>{
   vertices.push(...edge(i,off,h,road));uv.push(j/(profile.length-1),i/count*repeats);
   const p=i*profile.length+j;
   if(i<count&&j<profile.length-1)indices.push(p,p+1,p+profile.length,p+1,p+1+profile.length,p+profile.length);
  });
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(indices);geo.computeVertexNormals();
 const part=new T.Mesh(geo,material);part.castShadow=part.receiveShadow=true;scene.add(part);
}
export function paintOrskNumbers(c,w,h){
 // Each 120 mm lane gets 1/8 of the texture. Offset the centre 37.5 mm
 // towards the pilot, leaving both conductors unobstructed.
 const pitch=h/8;
 c.font='bold 92px Arial';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff9ea';
 for(let i=0;i<8;i++)c.fillText(String(laneNumber(i,'orsk')),w/2,pitch*(i+.5+37.5/120));
}
function surface(base,course){
 const {halfDeck,lanes,pitch,mid}=course;
 let seed=217;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 return canvasMap(Math.round(4000*halfDeck),1024,(c,w,h)=>{
 c.fillStyle=base;c.fillRect(0,0,w,h);
 for(let i=0;i<130000;i++){
  c.fillStyle=random()>.5?'#fff2':'#0002';c.fillRect(random()*w,random()*h,1,1);
 }
 function stripe(x,wd,color){c.fillStyle=color;c.fillRect(x-wd/2,0,wd,h)}
 stripe(w/2,w,'#fff1');
 for(let i=0;i<lanes;i++){
  const x=w/2+(i-mid)*pitch*2000;
  for(const s of [-1,1]){
   const g=c.createLinearGradient(x+s*37,0,x+s*107,0);
   g.addColorStop(0,'#1b160d00');g.addColorStop(.5,'#241c1516');g.addColorStop(1,'#0000');
   stripe(x+s*72,70,g);
   for(let j=0;j<90;j++)stripe(x+s*(47+random()*54),random()*4,'#271a1102');
  }
  stripe(x,46,laneColor(i,course));
  stripe(x,38,'#383534');stripe(x,36,'#94989a');
  // The conductive strips are woven braid on each side of the guide slot.
  for(const s of [-1,1]){
   const metal=c.createLinearGradient(x+4*s,0,x+18*s,0);
   metal.addColorStop(0,'#44403e');metal.addColorStop(.24,'#aaa39a');
   metal.addColorStop(.65,'#d0cfc8');metal.addColorStop(1,'#615f5a');
   stripe(x+11*s,14,metal);
   for(let j=-4;j<h+4;j+=4){
    c.lineWidth=.85;
    for(let k=0;k<2;k++){
     c.strokeStyle=k?'#ffffff70':'#211f1dcc';
     c.beginPath();c.moveTo(x+s*4,j+k);c.lineTo(x+s*11,j+3+k);c.lineTo(x+s*18,j+k);c.stroke();
    }
   }
   for(let j=0;j<560;j++){
    c.fillStyle=j%3?'#1a120a33':'#fffbef44';c.fillRect(x+s*(4+random()*14),random()*h,.65,random()*48);
   }
  }

  for(let j=0;j<175;j++){
   const off=(random()>.5?1:-1)*(47+random()*54);
   c.fillStyle=random()>.4?'#12131417':'#d7cfc51c';
   c.fillRect(x+off,random()*h,.5+random()*1.9,random()*410);
  }
  // Interrupted lines of rubber build-up under the tyre shoulders.
  for(const s of [-1,1])for(let n=0;n<115;n++){
   const off=x+s*(42+(random()+random())*26);
   const from=random()*h,length=24+random()*210;
   c.strokeStyle=n%4?'#24181210':'#1c171419';
   c.lineWidth=.35+random()*1.6;
   for(const shift of [0,-h]){
    c.beginPath();c.moveTo(off,from+shift);
    c.quadraticCurveTo(off+2,from+shift+length*.6,off-1,from+shift+length);c.stroke();
   }
  }
  for(const s of [-1,1]){
   // Recessed slotted fasteners and dark countersinks beside the braid.
   c.save();c.translate(x+s*27,h*(.42+.04*(i%4)));c.rotate(i*2.7+s);
   const seat=c.createRadialGradient(-1,-1,.3,0,0,5.1);
   seat.addColorStop(0,'#e1dbcc');seat.addColorStop(.63,'#867e71');
   seat.addColorStop(.82,'#383636');seat.addColorStop(1,'#291d1444');
   c.fillStyle=seat;c.beginPath();c.arc(0,0,5.1,0,Math.PI*2);c.fill();
   c.fillStyle='#dfded8';c.fillRect(-3,.3,6,.9);
   c.fillStyle='#302e29';c.fillRect(-3,-.65,6,1.25);
   c.restore();
  }
 }
 stripe(9,8,'#f8f6dd');stripe(w-9,8,'#f8f6dd');
 });
}
export function hall(scene,refresh,course=circuit(),rubberTexture,tableOnly=false){
 const {road,id,lanes,mid,pitch,rail:wall,halfDeck:edgeWidth}=course,original=id==='ufa';
 const {sx,sz}=hallScale(course);
 let decor=false;
 const baked=(material,name)=>tableOnly?material:light(material,name,refresh,course,sx,sz,rubberTexture);
 const mat=(color,opts={})=>new T.MeshStandardMaterial({color,side:T.DoubleSide,...opts});
 const interior=new T.Group();
 interior.name='club-interior';interior.rotation.y=roomYaw(course);scene.add(interior);
 const groups=new Map(),fixtures=new Map(),endWall=new Map();
 let wallFixtures=false;
 function box(x,y,z,w,h,d,m,rot=0){
  // The workshop camera can look through the wall behind the benches.
  // Keep the windows and furniture on that side in their own batch.
  const batch=!decor?groups:wallFixtures&&z>=4?endWall:fixtures;
  if(decor){x*=sx;z*=sz;w*=sx;d*=sz}
  if(!batch.has(m))batch.set(m,[]);
  batch.get(m).push(new T.BoxGeometry(w,h,d).rotateY(rot).translate(x,y,z));
 }
 const rail=mat(course.railColor),metal=mat(0x6a737c,{metalness:.4}),ivory=mat(0xe7e6e2),blue=mat(course.wall),black=mat(0x171b20);
 const cherry=mat(0xff3625), wood=mat(0xc0ad8e);
 if(!tableOnly){grainFinish(wood,'plywood',detailLevel);grainFinish(rail,'rail',detailLevel)}
 const track=baked(mat(0xffffff,{map:surface(course.surface,course),roughness:.48,metalness:.08}),'road');
 const signs=postSigns(course,canvasMap);
 scene.userData.sightline=signs.userData.sightline;
 scene.add(groovedDeck(road,track,course),stopPaint(course),signs);
 for(const sign of [-1,1]){
  ribbon(scene,road,[[sign*edgeWidth,-deckThickness],[sign*edgeWidth,.032],[sign*wall,.032],[sign*wall,0]],rail);
  ribbon(scene,road,[[sign*(edgeWidth+.001),-.037],[sign*(edgeWidth+.001),-.026]],metal);
 }
 ribbon(scene,road,[[edgeWidth,-deckThickness],[-edgeWidth,-deckThickness]],rail);
 // Underpass shadows are included in the road illumination texture.
 const support=id==='orsk'?mat(0xb5b6be):wood;
 const stands=Math.floor(course.length);
 for(let i=0;i<stands;i++){
  const p=road[Math.floor(i*count/stands)];
  // Leave the entire lower crossing clear of the upper span's trestles.
  if((p.y>.08||course.underpass)&&road.some(q=>q.y<p.y-.07&&Math.hypot(p.x-q.x,p.z-q.z)<edgeWidth*2+.09))continue;
  const rot=Math.atan2(-p.nz,p.nx);
  box(p.x,p.y-.122,p.z,edgeWidth*2-.11,.072,.07,rail,rot);
  if(id==='umelets'||id==='anaconda'){
   for(const side of [-1,1]){
    const x=p.x+p.nx*.4*side,z=p.z+p.nz*.4*side;
    box(x,(p.y-.89)*.5,z,.037,p.y+.63,.037,black,rot);
    box(x,-.745,z,.074,.024,.074,black,rot);
   }
   box(p.x,-.55,p.z,.8,.034,.034,black,rot);
   continue;
  }
  // Plywood hourglass trestles under each span, visible from the drivers’ straight.
  const half=(p.y+.6)/2,foot=Math.min(.39,edgeWidth-.04);
  for(const sign of [-1,1]){
   const shape=new T.Shape();
   shape.moveTo(-foot,0);shape.lineTo(foot,0);shape.lineTo(.085,half);
   shape.lineTo(foot,half*2);shape.lineTo(-foot,half*2);shape.lineTo(-.085,half);
   shape.closePath();
   if(!groups.has(support)) groups.set(support,[]);
   groups.get(support).push(new T.ExtrudeGeometry(shape,{depth:.016,bevelEnabled:false})
    .rotateY(rot+sign*.78).translate(p.x,-.756,p.z));
  }
 }
 if(id==='orsk'){
  // Curved fascia follows the actual outside of the rail, including the bridge.
  const fascia=canvasMap(4096,128,(c,w,h)=>{
   c.fillStyle='#1357ad';c.fillRect(0,0,w,h);
   c.font='900 96px Arial';c.lineWidth=9;c.textAlign='center';
   for(const [x,caption,colour] of [[730,'АВТО-КАРТ','#e33317'],[2750,'ДВОРЕЦ ПИОНЕРОВ ГОРОДА ОРСКА','#164caa']]){
    c.strokeStyle='white';c.fillStyle=colour;
    c.strokeText(caption,x,98);c.fillText(caption,x,98);
   }
   for(const x of [115,1380,3950]){
    c.fillStyle='white';c.fillRect(x-98,12,196,104);
    c.fillStyle='#125196';c.font='italic 900 60px Arial';c.fillText('ОРСК',x,92);
   }
  });
  const letters=mat(0xffffff,{map:fascia});
  for(const sign of [-1,1]){
   const v=[],uv=[],faces=[];
   let d=0,last;
   for(let j=0;j<=count;j++){
    const a=edge(j,.5415*sign,-.084,road),b=edge(j,.5415*sign,.023,road);
    if(last)d+=Math.hypot(a[0]-last[0],a[1]-last[1],a[2]-last[2]);
    v.push(...a,...b);uv.push(sign*d,0,sign*d,1);last=a;
    const k=j*2;
    if(j)faces.push(k-2,k-1,k,k-1,k+1,k);
   }
   for(let n=0;n<uv.length;n+=2)uv[n]*=Math.round(d/4.2)/d;
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(v,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   g.setIndex(faces);g.computeVertexNormals();
   const side=new T.Mesh(g,letters);side.receiveShadow=true;scene.add(side);
  }
  const numbers=canvasMap(128,2048,paintOrskNumbers);
  const stencil=new T.MeshBasicMaterial({map:numbers,transparent:true,depthWrite:false,opacity:.91});
  for(const x of [-4,-1.5,1.08]){
   const label=new T.Mesh(new T.PlaneGeometry(.064,.96),stencil);
   label.rotation.x=-pi/2;label.position.set(x,.00045,road[0].z);scene.add(label);
  }
 }
 // Start and the eight driver stations.
 // Recessed banana sockets on the station panels. Batch the rings by
 // material with the other fixtures so each station adds no draw calls.
 function socket(x,z,sleeve){
  function ring(m,y,top,bottom,h){
   if(!groups.has(m))groups.set(m,[]);
   groups.get(m).push(new T.CylinderGeometry(top,bottom,h,20).translate(x,y,z));
  }
  ring(black,-.002,.013,.014,.005);
  ring(metal,.001,.012,.013,.002);
  ring(sleeve,.004,.0095,.011,.005);
  ring(metal,.0067,.005,.0055,.001);
  ring(black,.0073,.0036,.0036,.0004);
 }
 const start=road[0];
 for(let i=0;i<lanes;i++){
  const {x,z}=pilotStation(course,i);
  const colourIndex=paletteIndex(laneNumber(i,course),lanes);
  box(x,-.042,z,.505,.075,.19,mat(laneColor(i,course)));
  const tag=canvasMap(512,128,(c,w,h)=>{
   c.font='900 48px Arial';c.fillStyle=colourIndex===1||colourIndex===5?'#111':'white';c.textAlign='center';
   c.fillText('ДОРОЖКА '+laneNumber(i,course),w/2,80);
  });
  const sign=new T.Mesh(new T.PlaneGeometry(.31,.075),new T.MeshBasicMaterial({map:tag,transparent:true}));
  sign.name='driver-station-'+laneNumber(i,course);
  sign.rotation.x=-pi/2;sign.position.set(x,-.003,z-.054);scene.add(sign);
  for(let j=-1;j<2;j++)socket(x+j*.04,z+.013,[ivory,black,cherry][j+1]);
  box(x,-.105,z-.03,.36,.065,.09,rail);
  if(id==='umelets'){
   // Follow the oblique gate and keep both braids clear.
   for(const side of [-1,1])for(const column of [-1,1]){
    const across=(i-mid)*pitch+side*.035,along=column*.027;
    box(start.x+across*start.nx+along*start.nz,start.y+.0003,
     start.z+across*start.nz-along*start.nx,.054,.0003,.046,
     side===column?black:ivory,Math.atan2(start.nx,start.nz));
   }
  }else if(id==='kuznetsk'){
   for(let j=0;j<6;j++)for(let k=0;k<8;k++){
    if(k!==3&&k!==4&&(j+k)%2===0)box(start.x+(j-2.5)*.015,start.y+.0003,start.z+(i-mid)*pitch+(k-3.5)*.015,.015,.0003,.015,ivory);
   }
  }else for(const s of [-1,1])box(start.x,start.y+.0002,start.z+(i-mid)*pitch+s*(pitch/4+.004),.105,.0002,pitch/2-.013,original?cherry:ivory);
 }
 // The editor shares sockets, trestles, start and both bridge levels.
 // Finish the table without loading the building or mutating hall lighting.
 function finishTable(){
  for(const [material,geos] of groups){
   const obj=new T.Mesh(mergeGeometries(geos.map(g=>g.index?g.toNonIndexed():g)),material);
   obj.castShadow=material!==ivory;obj.receiveShadow=true;scene.add(obj);
  }
 }
 if(tableOnly)return finishTable();
 decor=true;
 let grainSeed=416;
 const random=()=>((grainSeed=grainSeed*16807%2147483647)/2147483647);
 const floor=canvasMap(512,512,(c,w,h)=>{
  c.fillStyle=course.floor;c.fillRect(0,0,w,h);
  if(id==='orsk'||id==='kuznetsk'){
   // Alternating blocks of narrow parquet strips.
   for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    c.save();c.translate(i*128+64,j*128+64);c.rotate((i+j)%2*pi/2);
    for(let k=0;k<4;k++){
     c.fillStyle=['#22080013','#f6bb651a','#3e11051c','#ffbe7020'][(k+i)%4];
     c.fillRect(-64,k*32-64,128,32);c.strokeStyle='#32180133';c.strokeRect(-64,k*32-64,128,32);
    }
    c.restore();
   }
  }else{
   c.fillStyle=id==='anaconda'||id==='umelets'?'#10080020':'#988e81';c.fillRect(0,0,2,h);c.fillRect(0,0,w,2);
  }
  if(id==='orsk'||id==='kuznetsk'){
   for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    c.save();c.translate(i*128+64,j*128+64);if((i+j)%2)c.rotate(pi/2);
    for(let n=0;n<250;n++){
     c.fillStyle=n%2?'#3919031a':'#ffeeb014';
     c.fillRect(random()*88-64,random()*128-64,random()*40,.8);
    }
    c.restore();
   }
  }
  for(let i=0;i<18000;i++){c.fillStyle=i%2?'#fff1':'#0001';c.fillRect(random()*w,random()*h,2,2)}
 });
 floor.repeat.set(original?28:id==='orsk'?14:22,(original?20:14)*(1+apron/14));
 box(0,-.8,apron/2,18,.08,14+apron,baked(mat(0xffffff,{map:floor}),'floor'));
 const plaster=mat(({orsk:0xfff4e3,umelets:0xcb9879,kuznetsk:0xffeed4,anaconda:0xf4ddce})[id]??0xedece3);
 // Split the actual plaster and skirting at each opening. Widths here
 // are converted back to plan units because box() scales the interior.
 const doors=hallDoors(id);
 function partition(name,base){
  const back=name==='back',side=name==='left'?-1:1;
  const finish=baked(plaster.clone(),name),scale=back?sx:sz;
  const end=back?8:5.5+apron;
  let start=back?-8:-5.5;
  function panel(l,r,bottom=-1.2){
   const u=(l+r)/2,y=(bottom+3.8)/2,h=3.8-bottom;
   if(back)box(u,y,-4.75,r-l,h,.16,finish);
   else box(side*7.8,y,u,.15,h,r-l,finish);
  }
  function baseboard(l,r){
   const u=(l+r)/2;
   if(back)box(u,-.707,-4.67+.009/sz,r-l,.104,.018/sz,base);
   else box(side*(7.725-.009/sx),-.707,u,.018/sx,.104,r-l,base);
  }
  let skirting=start;
  for(const {at} of doors.filter(d=>d.wall===name).sort((a,b)=>a.at-b.at)){
   panel(start,at-jambHalf/scale);
   panel(at-jambHalf/scale,at+jambHalf/scale,doorHead-.76);
   baseboard(skirting,at-trimHalf/scale);
   start=at+jambHalf/scale;skirting=at+trimHalf/scale;
  }
  panel(start,end);baseboard(skirting,end);
 }
 partition('back',original?metal:blue);
 const lamp=new T.MeshBasicMaterial({color:0xffffff});
 if(original){
 for(const x of [-7.3,-4.95,4.95,7.3])box(x,1,-4.42,.51,3.8,.56,blue);
 }
 const exterior=canvasMap(1024,512,(c,w,h)=>{
  const grad=c.createLinearGradient(0,0,0,h);
  grad.addColorStop(0,'#e1efff');grad.addColorStop(.4,'#fffffd');grad.addColorStop(1,'#b3c5b7');
  c.fillStyle=grad;c.fillRect(0,0,w,h);
  c.fillStyle='#d5cec2';c.fillRect(0,174,w,338);
  for(let j=0;j<2;j++)for(let k=0;k<8;k++){
   c.fillStyle='#a1afc5';c.fillRect(25+131*k,215+j*151,82,112);
   c.fillStyle='#e7e7ed';c.fillRect(64+131*k,215+j*151,6,112);
  }
  let seed=73;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let n=0;n<26;n++){
   const x=rand()*w,y=420-rand()*260;
   c.strokeStyle='#756349a0';c.lineWidth=7;c.beginPath();c.moveTo(x,512);c.lineTo(x-20,y);c.stroke();
   for(let j=0;j<420;j++){
    c.fillStyle=['#7b964190','#3a593ab0','#728c4db0','#b6c66a80'][j%4];
    c.beginPath();c.arc(x+(rand()+rand()-1)*88,y+(rand()+rand()-1)*141,rand()*13,0,2*pi);c.fill();
   }
  }
  c.filter='blur(4px)';c.drawImage(c.canvas,0,0);
  c.fillStyle='#f2faff9c';c.fillRect(0,0,w,h);
 });
 const windowMat=new T.MeshBasicMaterial({map:exterior});
 if(id==='orsk')windowMat.color.setRGB(1.82,1.8,1.68);
 for(const sign of [-1,1]){
  partition(sign===1?'right':'left',id==='anaconda'&&sign===1?blue:metal);
  if(!original)continue;
  for(let j=-1;j<=1;j++){
   const z=j*3.1;
   box(sign*7.64,.77,z,.17,1.48,1.96,metal);
   box(sign*7.54,.77,z,.06,1.38,1.89,windowMat);
   box(sign*7.48,.77,z,.08,1.42,.058,ivory);
   box(sign*7.51,.03,z,.41,.06,2.1,ivory);
   for(let k=-8;k<=8;k++)box(sign*7.56,-.34,z+k*.105,.16,.51,.092,ivory);
  }
  box(sign*7.36,1,-1.58,.65,3.8,.47,blue);
 }
 if(original){
 for(const sign of [-1,1]){
  if(!original)continue;
  for(let j=-1;j<=1;j++){
   const z=j*3.1;
   for(const a of [-.95,.95])box(sign*7.485,.765,z+a,.12,1.42,.046,ivory);
   for(const y of [.082,1.47])box(sign*7.485,y,z,.12,.038,1.92,ivory);
   box(sign*7.49,1.11,z,.067,.042,1.92,ivory);
   box(sign*7.5,-.35,z,.12,.44,1.81,metal);
   box(sign*7.43,-.09,z,.2,.05,1.84,ivory);
   box(sign*7.61,-.3,z+1,.048,.53,.048,ivory);
   box(sign*7.423,-.5,z,.06,.04,2.4,ivory);
  }
 }
 const gold=mat(0xf7b737,{metalness:.24,roughness:.31});
 // Club trophy shelf
 for(const y of [.46,1.01,1.56])box(-3.31,y,-4.30,2.24,.037,.33,wood);
 for(const x of [-4.43,-2.19])box(x,1.01,-4.30,.045,1.14,.33,wood);
 for(let i=0;i<12;i++){
  const x=-4.23+i%6*.36,y=.48+Math.floor(i/6)*.55,z=-4.24,sy=1-(i*7%5)*.068;
  box(x,y+.033,z,.16,.066,.12,black);
  box(x,y+.031,z+.063,.124,.035,.01,gold);
  const pts=[[.071,0],[.072,.022],[.024,.045],[.017,.122],[.056,.158],[.088,.235],[.095,.283],[.101,.29],[.093,.294],[.081,.234],[.055,.18],[0,.16]];
  const cup=new T.Mesh(new T.LatheGeometry(pts.map(([r,h])=>new T.Vector2(r,h*1.35*sy)),24),i%4===0?metal:gold);
  cup.position.set(x,y+.066,z);interior.add(cup);
  for(const side of [-1,1]){
   const handle=new T.Mesh(new T.TorusGeometry(.065,.006,6,18),cup.material);
   handle.position.set(x+side*.082,y+.066+sy*.294,z);handle.scale.set(.73,sy,1);interior.add(handle);
  }
 }
 }else{
  const timber=mat(0x98603c),cream=mat(0xf0e3c9);
  // In Orsk and Kuznetsk the windows run along the driver side.
  // They are visible in the end view and cast light across the table.
  wallFixtures=true;
  box(0,1.3,4.76,16,5,.16,plaster);
  if(id==='orsk'||id==='kuznetsk'){
   const drape=mat(0x729789,{roughness:.88});
   const linen=mat(0xe4ebe2);
   for(let j=-3;j<=3;j++){
    const x=j*2.12;
    box(x,1.21,4.62,1.67,2.44,.05,windowMat);
    for(const dx of [-.85,0,.85])box(x+dx,1.22,4.56,.055,2.47,.08,ivory);
    box(x,.02,4.54,1.87,.08,.23,ivory);
    for(let i=-7;i<=7;i++)box(x+i*.097,-.34,4.55,.064,.53,.18,ivory);
    if(id==='orsk')for(const dir of [-1,1]){
     // The side curtains gather above the sill, backed by sheer panels.
     const cloth=new T.PlaneGeometry(1,1,44,15);
     const pos=cloth.attributes.position;
     for(let k=0;k<pos.count;k++){
      const u=pos.getX(k)+.5,t=pos.getY(k)+.5;
      const fold=Math.cos(u*pi*10+.4*Math.sin(6*t));
      const width=.22+.34*t+.12*Math.cos(4.7*t);
      pos.setXYZ(k,(x+dir*(.84-width*u))*sx,2.56*t-.06,(4.36+.055*fold+.055*t)*sz);
     }
     cloth.computeVertexNormals();
     if(!endWall.has(drape))endWall.set(drape,[]);
     endWall.get(drape).push(cloth);
     if(dir===1){
      box(x+1.06,1.0,4.53,.39,3.54,.22,linen);
      for(let m=-1;m<=1;m++)box(x+1.06+m*.114,1.0,4.4,.094,3.52,.04,ivory);
      for(let k=0;k<13;k++)box(x+1.06,-.6+k*.26,4.36,.35,.013,.012,linen);
     }
    }
   }
  }
  if(id==='anaconda'){
   // Gym wall bars, blue matting and high lights.
   for(const x of [-2,1.1,4.2,6.6]){
    for(const a of [-.61,.61])box(x+a,.49,-4.43,.07,2.45,.14,timber);
    for(let i=0;i<13;i++)box(x,i*.18-.57,-4.40,1.18,.042,.054,wood);
    box(x,-.45,-4.15,1.85,.56,.27,blue);
   }
   for(let j=-6;j<=6;j++)box(j*1.14,2.09,-4.48,.28,.97,.08,lamp);
  }else if(id==='umelets'){
   // The open gallery has one continuous deck, slim steel balusters
   // and opaque infill below its handrail. Keep a full-height passage.
   const deck=1.48;
   for(let i=-3;i<=3;i++){
    box(i*2,deck+.334,-4.08,1.975,.59,.056,ivory);
    for(const a of [-.5,.5])box(i*2+a,deck+.456,-4.028,.019,.889,.022,black);
    box(i*2,deck+.914,-4.037,2,.044,.055,black);
    box(i*2,deck+.649,-4.042,2,.029,.045,black);
    box(i*2,deck+.015,-4.032,2,.043,.063,black);
   }
   for(let j=-7;j<=7;j+=2){
    box(j,.82,-4.12,.079,3.16,.116,black);
    box(j,-.702,-4.12,.106,.106,.147,metal);
   }
   box(0,deck-.078,-4.335,14.18,.124,.63,black);
   box(0,deck-.003,-4.335,14.18,.026,.64,timber);
  }else if(id==='orsk'){
   // Service stools near the ends of the straight, clear of the driving stations.
   for(const x of [-5.55,3.94]){
    const z=course.station+.11;
    for(const [radius,y,h,m] of [[.165,-.275,.047,rail],[.025,-.53,.45,metal],[.17,-.734,.04,metal]]){
     if(!groups.has(m))groups.set(m,[]);
     groups.get(m).push(new T.CylinderGeometry(radius,radius,h,40).translate(x,y,z));
    }
   }
  }else if(!course.plan){
   box(0,2.38,-3.06,15.4,.47,.42,ivory);
   for(let i=-2;i<=2;i++){
    box(i*2.78,1.01,-3.04,.39,3.55,.4,ivory);
    box(i*2.78,-.644,-3.04,.413,.225,.423,metal);
   }
   for(let i=-3;i<=3;i++){
    box(i*2,.94,-4.44,1.67,1.94,.11,windowMat);
    box(i*2,.94,-4.36,.055,2,.08,ivory);
    for(let n=-8;n<=8;n++){
     box(i*2+n*.095,.94,-4.341,.069,1.95,.013,cream,.32);
     box(i*2+n*.095,-.37,-4.37,.071,.51,.14,ivory);
    }
    box(i*2,-.051,-4.37,1.78,.07,.29,ivory);
   }
  }
 }
 wallFixtures=true;
 clubhouse({id,sx,sz,scene:interior,box,mat,canvasMap,wood,metal,ivory,blue,black});
 wallFixtures=false;
 scene.userData.updateTiming=interior.userData.updateTiming;
 fitHall({id,sx,sz,scene:interior,canvasMap});
 const ceiling=ivory.clone(),grid=mat(0xb7b6b0);
 box(0,2.81,apron/2,17,.06,12+apron,ceiling);
 for(let j=-13;j<=13;j++)box(j*.6,2.77,apron/2,.009,.01,9.33+apron,grid);
 for(let k=-8;k<=14;k++)box(0,2.77,k*.6,15.44,.01,.009,grid);
 for(let j=-3;j<=3;j++)for(let k=-2;k<=4;k++){
  box(j*2.4+.3,2.752,k*1.8+.3,.617,.056,.617,grid);
  box(j*2.4+.3,2.72,k*1.8+.3,.566,.02,.566,lamp);
  for(let i=-2;i<=2;i++)box(j*2.4+.3+i*.1,2.706,k*1.8+.3,.012,.012,.58,grid);
 }
 for(const [material,geos] of endWall){
  const obj=new T.Mesh(mergeGeometries(geos.map(g=>g.index?g.toNonIndexed():g)),material);
  obj.position.z=apron*sz;obj.layers.set(3);obj.receiveShadow=true;interior.add(obj);
 }
 finishTable();
 for(const [material,geos] of fixtures){
  const obj=new T.Mesh(mergeGeometries(geos.map(g=>g.index?g.toNonIndexed():g)),material);
  if([ceiling,grid,lamp].includes(material))obj.layers.set(1);
  else {obj.castShadow=material!==ivory;obj.receiveShadow=true}
  interior.add(obj);
 }
 scene.add(new T.HemisphereLight(0xfffaff,0xc8c1be,1.45));
 const key=new T.DirectionalLight(0xfff9ec,1.9);
 key.position.set(-2,9,3);key.castShadow=true;
 Object.assign(key.shadow.camera,{left:-7*sx,right:7*sx,bottom:-5*sz,top:5*sz,near:.1,far:16});
 key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0002;key.shadow.normalBias=.003;
 scene.add(key);
}
