import * as T from 'three';
import {finishVertices,toolFinish} from './bench-finish.js';
import {solderStation,cutters} from './bench-tools.js';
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

// Merge by material inside each articulated part. Race scenery stays
// batched as a whole, including the seven other pilots' workstations.
export function bench(o,name,number,color,interactive=false){
 const group=new T.Group(),fixed=new Map(),hardware=toolFinish();
 let parts=fixed;
 function batch(parent){
  for(const [m,gs] of parts){
   const mesh=new T.Mesh(mergeGeometries(gs),m);
   mesh.castShadow=!m.isMeshBasicMaterial;mesh.receiveShadow=true;parent.add(mesh);
  }
 }
 function begin(){if(interactive)parts=new Map()}
 function end(action,travel=14,hinge=0,label){
  if(!interactive)return;
  const piece=new T.Group();
  batch(piece);group.add(piece);
  piece.userData.tool={action,travel,hinge,label};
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
 function add(m,g,x,y,z){
  if(g.index)g=g.toNonIndexed();
  if(m.isMeshStandardMaterial&&!m.map){
   finishVertices(g,m);m=hardware;
  }
  if(!parts.has(m))parts.set(m,[]);
  parts.get(m).push(g.translate(x,y,z));
 }
 function block(m,x,y,z,w,h,d,r=0,a=0){
  const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d);
  add(m,g.rotateY(a),x,y,z);
 }
 function tube(m,x,y,z,r,h,axis='y',end=r){
  const g=new T.CylinderGeometry(end,r,h,r>17?32:r>8?20:r>2?12:8);
  if(axis==='x')g.rotateZ(-Math.PI/2);
  if(axis==='z')g.rotateX(Math.PI/2);
  add(m,g,x,y,z);
 }
 function turn(m,x,y,z,profile,segments=24){
  const g=new T.LatheGeometry(profile.map(([h,r])=>new T.Vector2(r,h)),segments);
  add(m,g,x,y,z);
 }
 function line(m,r,...points){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const steps=points.length>100?points.length-1:points.length*5;
  add(m,new T.TubeGeometry(path,steps,r,8),0,0,0);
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
 if(o.iron===1)shade(343,4,-21,216,185);
 if(o.rack!==3)shade(-246,4,-32,241,o.rack===2?149:101);
 if(o.extras<2){
  shade(119,4,242,129,30);shade(47,4,242,77,12);
 }
 if(o.extras===0){
  shade(-376,.4,145,54,102);
  for(const s of [-1,1]){
   shade(-376+s*22,.45,211,37,129,s*.17);
   shade(-200,3.93,225+s*6,132,5);
  }
  shade(192,4,111,113,113);
  for(let i=0;i<3;i++)shade(92+i*47,4,-50,60,63);
 }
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
  if(!count)for(let k=-4;k<=4;k++){
   begin();tube(k%2?light:gold,k*43,y+23,-215,17,42);tube(black,k*43,y+49,-215,12,12);end('paint');
  }
 }
 tag(0,H-9,-146,180,25,number+'   /   '+name);
 block(finish(color),-99,H-9,-146,10,24,2);
 if(o.box!==2)for(const s of [-1,1]){
  const dx=W/2+84,x=s*dx;
  begin();block(paint,x,H/2,-166,158,H,18,4);
  block(trim,x+75*s,H/2,-149,6,H,26);
  for(const y of [8,H-8])block(trim,x,y,-149,157,8,26);
  for(const y of [H*.11,H*.59])block(trim,x,y,-119,154,10,8);
  end(s<0?'body':'repair',0,s*W/2);
  for(let i=0;i<5;i++){
   begin();
   const u=x-55+i*27;
   tube(silver,u,H*.58,-135,3,H*.35);
   tube(i%3?accent:black,u,H*.72,-135,10,H*.23);
   tube(black,u,H*.84,-135,11,7);
   tube(silver,u,H*.65,-135,10,3);
   end(s<0?'ride':'repair');
   begin();
   const tint=[0xf23421,0x0a8eff,0xffcd11,0x09d6bb,0xb05afb,0xec3586,0x83dc14,0xffffff,0x212431,0xfd6512][(s<0?0:5)+i];
   tube(finish(tint,.1,.25),u,H*.15,-133,11,H*.19);
   tube(black,u,H*.265,-133,7,H*.05);
   end('ink-'+tint.toString(16).padStart(6,'0'),10);
  }
 }
 // Adjustable arm and/or LED strip. The light and its visible diffuser match.
 if(o.lamp===0||o.lamp===2){
  block(trim,0,H-25,-113,W-40,13,82,3);
  block(bulb,0,H-32,-94,W-52,6,46,2);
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
 const kit={block,tube,line,add,turn,tag,begin,end,shade,black,rubber,accent,brushed,silver,gold,light};
 if(o.iron!==3)solderStation(o.iron,kit);
 if(o.rack!==3)for(let j=0;j<(o.rack===2?2:1);j++){
  const z=-48+j*60;
  begin();
  if(o.rack===1||j){
   block(trim,-248,10,z,164,11,48,3);
   for(let i=0;i<6;i++){
    const x=-311+i*25;
    tube(silver,x,37,z,1.6,52);
    for(let k=0;k<(i%3)+2;k++)tube(k%2?gold:accent,x,18+k*5,z,10,4);
   }
  }else{
   // Open storage rack inspired by KZA012. Hinges between the two rails,
   // turned keeper nuts in front, pairs of sponge tyres on upright pins.
   for(const s of [-1,1])block(gold,-248,10,z+24*s,157,12,2);
   for(let i=0;i<4;i++){
    const x=-313+43*i;
    block(black,x,11,z,6,5,47);
    tube(silver,x,11,z,1.65,56,'z');
    tube(trim,x,11,z+28,4,6,'z');
    for(const side of [-1,1]){
     const at=z+side*12;
     tube(silver,x,33,at,.95,43);
     if((i+side+2)%3===0)continue;
     for(let k=0;k<(side===1?2:1);k++){
      tube(rubber,x,20+k*13,at,10,12.6);
      tube(brushed,x,26.4+k*13,at,6,.45);
      tube(black,x,26.7+k*13,at,2.4,.4);
     }
    }
   }
  }
  end(o.rack===1||j?'gear':'tyres',10);
 }
 if(o.extras<2){
  begin();
  tube(accent,119,13,241,8.8,78,'x',7.9);
  tube(silver,49,13.2,241,1.7,62,'x');tube(brushed,15,13.2,241,1.4,7,'x');
  tube(brushed,78,13,241,3.4,15,'x',7);
  tube(rubber,99,13,241,9.1,34,'x');
  for(let i=0;i<6;i++)tube(accent,86+i*5,13,241,9.45,1.55,'x');
  tube(brushed,155,13,241,8.1,4,'x');tube(black,163,13,241,8.8,12,'x',7);
  end('ride',9);
  if(!o.extras){
   cutters(kit);
   begin();
   for(const s of [-1,1])tube(silver,-200,5.35,225+s*6,1.6,115,'x');
   end('wheels',10);
   for(let i=0;i<3;i++){
    const x=92+i*47;
    begin();
    const lid=i===1?accent:black;
    turn(light,x,3.8,-50,[[0,0],[0,17],[.8,19.5],[3,20],[52,20],[55,19.7],
     [58,18],[61,14],[62,11],[67,11],[67,0]],32);
    turn(lid,x,67,-50,[[0,0],[0,13],[1,14],[18,14],[20,12.5],[20,0]],32);
    tube(lid,x,65,-50,13,2.4);
    for(let n=0;n<28;n++){
     const a=n*Math.PI/14;
     block(lid,x+14*Math.sin(a),76,-50,.85,15,.9,0,a);
    }
    tube(i%2?black:accent,x,34,-50,20.12,35);
    const [label,action]=[['Масло','service'],['Намазка','wheels'],['Флюс','motor']][i];
    // Wrap the print around the bottle. Keep the letters in the central
    // part of the arc so the last characters remain legible at the desk.
    const map=print(512,320,(c,w,h)=>{
     c.fillStyle='#fffef2';c.fillRect(0,0,w,h);
     c.fillStyle=['#116283','#244335','#9a3721'][i];c.fillRect(0,0,w,76);
     c.textAlign='center';c.fillStyle='#ffffff';c.font='bold 43px sans-serif';
     c.fillText(['СМАЗКА','ШИНЫ','ПАЙКА'][i],w/2,54);
     c.fillStyle='#131b28';c.font='900 124px sans-serif';
     c.fillText(label.toUpperCase(),w/2,206,405);
     c.fillRect(70,232,372,5);c.font='bold 42px sans-serif';
     c.fillText('50 мл',w/2,289);
    });
    const towardPilot=-Math.atan2(x+145,685);
    const sticker=new T.CylinderGeometry(20.36,20.36,32,24,1,true,towardPilot-1.25,2.5);
    add(finish(0xffffff,0,.68,map),sticker,x,34,-50);
    end(action,14,0,label);
   }
   // Magnetic tray with brass pinions.
   begin();tube(brushed,192,9,111,41,9);tube(black,192,14,111,37,2);
   for(let i=0;i<8;i++){
    const x=192+22*Math.cos(i*2.4),z=111+22*Math.sin(i*2.4);
    tube(gold,x,20,z,4.6,10);tube(black,x,25,z,2,1);
    for(let n=0;n<10;n++){
     const a=n*Math.PI/5;
     block(gold,x+5*Math.sin(a),20,z+5*Math.cos(a),1.6,10,1.5,0,a);
    }
   }
   end('gear',9);
  }
 }
 batch(group);
 return group;
}
