import * as T from 'three';
import {fittingRanges} from './bench-rings.js';
import {finishVertices,toolFinish} from './bench-finish.js';
import {solderStation,cutters} from './bench-tools.js';
import {serviceSupplies,tyreRack,driver,partsDish,paintPot,supplyPrints,cabinetDriver} from './bench-supplies.js';
import {setupBlock} from './setup-block.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Original models in millimetres. Batch fixed fittings by finish, separately
// from the cars so a change of mat doesn't rebuild the running gear.
function print(w,h,draw){
 const canvas=document.createElement('canvas');
 canvas.width=w;canvas.height=h;
 draw(canvas.getContext('2d'),w,h);
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return map;
}
function grain(base){
 return print(1024,512,(c,w,h)=>{
  c.fillStyle=base;c.fillRect(0,0,w,h);
  for(let i=0;i<1800;i++){
   const y=i*73%h,x=i*167%w;
   c.strokeStyle=i%3?'#3b1a050d':'#fff3d924';c.lineWidth=1+i%3*.45;
   c.beginPath();c.moveTo(x-200,y);c.quadraticCurveTo(x,y+5*Math.sin(i),x+240,y);c.stroke();
  }
 });
}
export const matPalette=['#157877','#303840','#15499d','#20614c','#81243e','#4c3886'];
function cuttingMat(options){
 // Draw in millimetres. Compensate for the non-square texel footprint:
 // 654 × 379 mm of rubber mapped onto a 1536 × 768 image.
 return print(1536,768,(c,w,h)=>{
  c.fillStyle=matPalette[options.mat];
  c.fillRect(0,0,w,h);
  c.scale(w/654,h/379);
  // Fine, stationary knife marks in the working area.
  for(let i=0;i<120;i++){
   const x=58+(i*157)%507,y=49+(i*59)%287;
   c.strokeStyle=i%2?'#ffffff16':'#10132023';c.lineWidth=.32;
   c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.sin(i)*43,y+Math.cos(i*.51)*31);c.stroke();
  }
  if(options.pattern===2)return;
  c.translate(27,19.5);
  c.lineWidth=.72;c.strokeStyle='#ebfff6ab';c.strokeRect(0,0,600,340);
  c.fillStyle='#f6ffffcd';c.textAlign='center';c.font='bold 6px sans-serif';
  if(!options.pattern){
   for(let i=0;i<=600;i+=5){
    c.strokeStyle=i%50?'#ffffff35':'#ffffff81';c.lineWidth=i%50?.35:.56;
    c.beginPath();c.moveTo(i,0);c.lineTo(i,i%10?-2:340);
    if(i<=340){c.moveTo(0,i);c.lineTo(i%10?-2:600,i)}
    c.stroke();
    if(i%50===0){
     c.fillText(i/10,i,-5);
     if(i&&i<=340)c.fillText(i/10,-8,i+2);
    }
   }
   c.strokeStyle='#ebfff65e';c.lineWidth=.45;
   c.beginPath();
   for(const a of [30,45,60]){
    c.moveTo(0,340);c.lineTo(133*Math.cos(a*Math.PI/180),340-133*Math.sin(a*Math.PI/180));
   }
   c.stroke();
  }
  c.textAlign='left';c.font='italic 900 10px sans-serif';c.fillText('///  SLOT CAR',0,353);
  c.strokeStyle='#ebfff6ab';
  for(let i=0;i<4;i++){
   c.beginPath();c.arc(563,302,6+i*8,0,Math.PI*2);c.stroke();
  }
 });
}

// The rear wall and side panels of the open wooden case receive less
// light than its front edge. Bake this into the wood's vertex colours so
// opening a drawer never leaves a screen-space shadow on a neighbouring tool.
function woodTone(g,x,z,width){
 const p=g.attributes.position;
 const colors=new T.Uint8BufferAttribute(p.count*3,3,true);
 for(let i=0;i<p.count;i++){
  const depth=T.MathUtils.clamp((-z-p.getZ(i)-164)/165,0,1);
  const side=Math.abs(x+p.getX(i))/(width/2);
  const edge=T.MathUtils.smoothstep(side,.72,.96);
  const value=(1-.78*Math.sqrt(depth))*(1-.45*edge*depth);
  colors.setXYZ(i,value,value,value);
 }
 g.setAttribute('color',colors);
}

// Merge by material inside each articulated part. Race scenery stays
// batched as a whole, including the seven other pilots' workstations.
export function bench(o,name,number,color,interactive=false){
 const group=new T.Group(),fixed=new Map(),hardware=toolFinish();
 group.fittings=[];
 let parts=fixed,door=0;
 function batch(parent){
  for(const [m,gs] of parts){
   const mesh=new T.Mesh(mergeGeometries(gs),m);
   if(interactive&&m===hardware){
    fittingRanges(mesh,gs);
    if(mesh.userData.rings)group.fittings.push(mesh);
   }
   mesh.castShadow=!m.isMeshBasicMaterial;mesh.receiveShadow=true;parent.add(mesh);
  }
 }
 function begin(){if(interactive)parts=new Map()}
 function end(action,travel=14,hinge=0,label,anchor){
  if(!interactive)return;
  const piece=new T.Group();
  batch(piece);group.add(piece);
  piece.userData.tool={action,travel,hinge,label,door,anchor};
  parts=fixed;
 }

 function finish(color,metalness=0,roughness=.54,map=null){
  return new T.MeshStandardMaterial({color,metalness,roughness,map});
 }
 const black=finish(0x171b22),rubber=finish(0x282c33,0,.91),silver=finish(0xb4bfcd,.76,.32),
 gold=finish(0xd79c40,.66,.29),light=finish(0xd4d8df),brushed=finish(0x687785,.58),
 trim=[silver,gold,brushed][o.trim],accent=finish([0xe23624,0x2175f1,0xffb60a,0x00b8a5,0xf33c86][o.tools],.09,.32),
 paint=finish([0x22262e,0xffffff,0x155796,0xa7b6c8][o.box],o.box===1?0:.18,.43,o.box===1?grain('#b5652f'):null),
 bulb=new T.MeshBasicMaterial({color:[0xfffdf3,0xffd582,0xabddff][o.tint]}),
 top=finish(0xffffff,0,.51,grain(['#ce9e68','#3d424b','#834627','#e1dfd8'][o.top])),
 indeck=finish(0xffffff,0,.83,cuttingMat(o));
 if(paint.map)paint.vertexColors=true;
 function add(m,g,x,y,z){
  if(m===paint&&paint.map)woodTone(g,x,z,W);
  if(m.isMeshStandardMaterial&&!m.map){
   finishVertices(g,m);m=hardware;
  }else if(g.index)g=g.toNonIndexed();
  if(!parts.has(m))parts.set(m,[]);
  parts.get(m).push(g.translate(x,y,z));
 }
 function block(m,x,y,z,w,h,d,r=0,a=0){
  const wood=m===paint&&paint.map;
  const nx=wood&&w>100?(interactive?10:4):1,nz=wood&&d>100?(interactive?6:2):1;
  const g=r&&(interactive||r>=4)?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d,nx,1,nz);
  add(m,g.rotateY(a),x,y,z);
 }
 function tube(m,x,y,z,r,h,axis='y',end=r){
  const n=r>17?32:r>8?20:r>2?12:8;
  const g=new T.CylinderGeometry(end,r,h,interactive?n:Math.max(6,n/2));
  if(axis==='x')g.rotateZ(-Math.PI/2);
  if(axis==='z')g.rotateX(Math.PI/2);
  add(m,g,x,y,z);
 }
 function turn(m,x,y,z,profile,segments=24){
  const g=new T.LatheGeometry(profile.map(([h,r])=>new T.Vector2(r,h)),interactive?segments:Math.min(segments,10));
  if(profile.some(p=>p.length>2)){
   const ao=new Float32Array(g.attributes.position.count);
   for(let i=0;i<ao.length;i++)ao[i]=profile[i%profile.length][2]??1;
   g.setAttribute('occlusion',new T.BufferAttribute(ao,1));
  }
  add(m,g,x,y,z);
 }
 function line(m,r,...points){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const steps=points.length>100?points.length-1:points.length*5;
  add(m,new T.TubeGeometry(path,interactive?steps:Math.ceil(.55*steps),r,interactive?8:5),0,0,0);
 }
 // A separate padded cell for each moving drawer. A single shared map
 // replaces a texture (and a material) per label in a full room.
 const cols=3,rows=[6,4,4,8][o.box],cell=384,step=88;
 let ink,index=0;
 const sheet=print(cell*cols,step*rows,c=>{ink=c});
 const printFace=new T.MeshBasicMaterial({map:sheet});
 function tag(x,y,z,w,h,caption,bg='#172131',fg='white'){
  const u=index%cols*cell,v=Math.floor(index/cols)*step;
  index++;
  ink.fillStyle=bg;ink.fillRect(u,v,cell,step);
  ink.font='bold 44px sans-serif';ink.fillStyle=fg;
  ink.textAlign='center';ink.fillText(caption,u+cell/2,v+60,cell-46);
  const label=new T.PlaneGeometry(w,h),uv=label.attributes.uv;
  for(let i=0;i<uv.count;i++){
   uv.setXY(i,(u+9+uv.getX(i)*(cell-18))/sheet.image.width,
    1-(v+9+(1-uv.getY(i))*(step-18))/sheet.image.height);
  }
  add(printFace,label,x,y,z);
 }
 const contact=new T.MeshBasicMaterial({transparent:true,depthWrite:false,
  map:print(128,128,c=>{
   const g=c.createRadialGradient(64,64,0,64,64,64);
   g.addColorStop(0,'#000b');g.addColorStop(.58,'#0007');g.addColorStop(1,'#0000');
   c.fillStyle=g;c.fillRect(0,0,128,128);
  })
 });
 function shade(x,y,z,w,d,a=0){
  add(contact,new T.PlaneGeometry(w,d).rotateX(-Math.PI/2).rotateY(a),x,y,z);
 }
 // Bench, apron and a non-reflective self-healing cutting mat.
 block(top,0,-18,-15,978,36,710,6);
 // Keep the legs separate. A bounding sphere spanning the entire height
 // pulled every small fitting into the pilot view behind the camera.
 parts=new Map();
 block(black,0,-59,298,946,46,22);
 shade(0,-746,0,976,902);
 for(const x of [-445,445])for(const z of [-308,288]){
  block(brushed,x,-392,z,42,712,42,3);
  shade(x,-745,z,86,122);
 }
 batch(group);parts=fixed;
 block(black,0,1.8,96,658,3.6,383,1.75);
 add(indeck,new T.PlaneGeometry(654,379).rotateX(-Math.PI/2),0,3.7,96);
 const H=[322,335,200,442][o.box],W=[440,475,484,555][o.box];
 shade(0,.35,-199,W*1.6,248);
 if(o.box!==2)for(const s of [-1,1])shade(s*(W/2+84),.5,-153,242,113);
 if(o.plate!==3)shade(0,3.83,121,322,164);
 if(o.iron!==3)shade(327,4,163,165,245);
 if(o.rack!==3)shade(-246,4,-32,241,o.rack===2?149:101);
 if(o.extras===0){
  shade(-376,.4,145,54,102);
  for(const s of [-1,1]){
   shade(-376+s*22,.45,211,37,129,s*.17);
   shade(-200,3.93,225+s*6,132,5);
  }
 }
 const kit={trim,live:interactive,print,finish,block,tube,line,add,turn,tag,begin,end,shade,black,rubber,accent,brushed,silver,gold,light};
 if(o.box!==2||!o.extras)kit.decal=supplyPrints(kit,hardware);
 // Open race box, steel corners, lid catches and drawer pulls.
 block(paint,0,H/2,-336,W,H,14);
 for(const y of [8,H-8])block(paint,0,y,-245,W,16,194,3);
 for(const s of [-1,1]){
  const x=s*(W/2-6);
  block(paint,x,H/2,-247,12,H,187);
  block(trim,x,H/2,-151,14,H,7,2);
  for(const y of [12,H-12])block(trim,x,y,-163,22,23,35,3);
  block(trim,s*71,H+10,-239,13,22,24,3);
 }
 block(black,0,H+25,-239,156,18,24,7);
 const shelves=[5,4,3,7][o.box],pitch=(H-36)/shelves;
 for(let j=0;j<shelves;j++){
  const y=18+j*pitch;
  if(o.box===3&&j===3)continue;
  block(paint,0,y,-249,W-20,5,170);
  if(o.box===3&&j===2){
   // A lit open bay separates the two banks of parts drawers.
   block(trim,0,y,-161,W-21,8,36,2);
   if(o.lamp===0||o.lamp===2)block(bulb,0,y+pitch*2-6,-183,W-50,5,32);
   for(let i=0;i<7;i++){
    const x=-219+i*73;
    begin();block(black,x,y+12,-215,64,16,84,3);
    for(const s of [-1,1]){
     const z=-208+s*17;
     tube(i%2?brushed:silver,x,y+36,z,14,42,'x');
     tube(i%3?accent:gold,x+20,y+36,z,14,9,'x');
     tube(silver,x-30,y+36,z,2,20,'x');
    }
    block(i%2?accent:silver,x,y+67,-206,62,7,60,2);
    for(const side of [-1,1])block(brushed,x+side*24,y+80,-206,8,24,44);
    end('motor');
   }
   continue;
  }
  const count=o.box===1&&j===1?0:j%3===0?2:o.box===3?5:3;
  const dx=(W-32)/count;
  for(let k=0;k<count;k++){
   const x=(k-(count-1)/2)*dx;
   begin();
   block(o.box===1?paint:j%2?brushed:black,x,y+pitch/2,-253,dx-4,pitch-5,146,3);
   const handle=Math.min(dx*.58,84);
   block(trim,x,y+pitch*.64,-164,handle,6,6,1.7);
   for(const side of [-1,1])block(trim,x+side*(handle/2-3),y+pitch*.64,-173,6,6,15,1);
   block(rubber,x,y+pitch*.28,-179.8,Math.min(93,dx-12),Math.min(20,pitch*.34),1);
   const levels=[
    [['case','ШАССИ'],['motor','МОТОРЫ']],
    [['tyres','ШИНЫ'],['gear','ШЕСТЕРНИ'],['body','КУЗОВА'],['service','ПРИВОД'],['ride','ХОДОВАЯ']],
    [['ride','ХОДОВАЯ'],['repair','РЕМОНТ'],['paint','КРАСКИ']],
    [['service','ПРИВОД'],['inspect','ОСМОТР']],
    [['wheels','ДИСКИ'],['bench','СТЕНД'],['aero','КРЫЛЬЯ'],['check','ТЕХКОМ'],['repair','РЕМОНТ']],
    [['body','КУЗОВА'],['paint','КРАСКИ'],['ride','ХОДОВАЯ'],['repair','РЕМОНТ'],['inspect','ОСМОТР']],
    [['case','ШАССИ'],['motor','МОТОРЫ']]
   ];
   // A compact box and an open wooden shelf have fewer compartments.
   const [key,title]=o.box===1&&j===2?[['tyres','ШИНЫ'],['gear','ШЕСТЕРНИ'],['body','КУЗОВА']][k]:levels[j][k];
   tag(x,y+pitch*.28,-179,Math.min(89,dx-16),Math.min(17,pitch*.3),title,'#d7dde0','#1a2636');
   if(j)for(const sign of [-1,1])tube(silver,x+sign*(dx/2-11),y+pitch*.52,-179,2,4,'z');
   end(key,-39);
  }
  if(!count)for(let k=0;k<9;k++){
   const x=(k-4)*39;
   shade(x,y+2.72,-210,39,41);
   paintPot(kit,k,x,y+2.56,-210,true);
  }
 }
 const strip=o.lamp===0||o.lamp===2;
 const front=strip?-127:-146;
 tag(0,H-9,front,180,25,number+'   /   '+name);
 block(finish(color),-99,H-9,front,10,24,2);
 if(o.box!==2)for(const s of [-1,1]){
  const dx=W/2+84,x=s*dx;
  begin();block(paint,x,H/2,-166,158,H,18,4);
  block(trim,x+75*s,H/2,-149,6,H,26);
  for(const y of [8,H-8])block(trim,x,y,-149,157,8,26);
  for(const y of [23,H*.59])block(trim,x,y,-119,154,8,7);
  block(trim,x,10,-137,150,4,38);
  block(trim,x,H*.59,-137,150,3,38);
  // Contact belongs to the moving support, not to the lifted prop.
  for(let i=0;i<5;i++){
   const u=x-54+i*27;
   shade(u,12.21,-136,36,35);
   shade(u,H*.59+1.69,-136,23,22);
  }
  end(s<0?'body':'repair',0,s*W/2);
  door=s*W/2;
  for(let i=0;i<5;i++){
   const u=x-54+i*27;
   begin();
   cabinetDriver(kit,u,H*.59+1.5,-136,i%3===0);
   end(s<0?'ride':'repair');
   paintPot(kit,(s<0?0:5)+i,u,12.05,-136);
  }
  door=0;
 }
 // Adjustable arm and/or LED strip. The light and its visible diffuser match.
 if(strip){
  // The diffuser sits under the top lip, above the fully extended handles.
  block(trim,0,H-8,-140,W-40,15,24,2);
  block(bulb,0,H-17,-138,W-52,3,17,1);
 }
 if(o.lamp===1||o.lamp===2){
  tube(black,-411,9,-46,48,18);shade(-411,.45,-46,137,136);
  const pivot=[-435,H*.73,-143];
  for(const z of [0,15])line(trim,5,[-411,13,-46+z],pivot,[-290,H+47,-36+z]);
  tube(black,...pivot,17,38,'z');
  tube(paint,-290,H+18,-36,62,69,'y',23);
  tube(bulb,-290,H-17,-36,58,4);
 }
 if(o.lamp!==3){
  const lamp=new T.PointLight(bulb.color,.088,.85,2);
  lamp.layers.set(4);lamp.position.set(o.lamp===1?-250:0,H*.8,-32);group.add(lamp);
 }
 if(o.plate!==3)group.add(setupBlock(o.plate,print));
 if(o.iron!==3)solderStation(o.iron,kit);
 if(o.rack!==3)tyreRack(kit,o);
 if(o.extras<2){
  driver(kit);
  if(!o.extras){
   cutters(kit);
   begin();
   for(const s of [-1,1])tube(silver,-200,5.35,225+s*6,1.6,115,'x');
   end('wheels',10);
   serviceSupplies(kit);
   partsDish(kit);
  }
 }
 batch(group);
 return group;
}
