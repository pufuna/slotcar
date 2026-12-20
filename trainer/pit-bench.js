import * as T from 'three';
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
 return print(1536,768,(c,w,h)=>{
  c.fillStyle=matPalette[options.mat];
  c.fillRect(0,0,w,h);
  if(options.pattern===2)return;
  c.lineWidth=2;c.strokeStyle='#ebfff6ab';c.strokeRect(48,24,w-96,h-48);
  c.fillStyle='#f6ffffcd';c.font='bold 14px sans-serif';
  if(!options.pattern)for(let i=0;i<=60;i++){
   c.strokeStyle=i%5?'#ffffff30':'#ffffff65';c.lineWidth=i%5?1:1.75;
   const x=48+24*i;
   c.beginPath();c.moveTo(x,24);c.lineTo(x,744);
   if(i<=30){c.moveTo(48,24+i*24);c.lineTo(1488,24+i*24)}
   c.stroke();
   if(i%5===0)c.fillText(i,x-5,761);
  }
  c.font='italic 900 28px sans-serif';c.fillText('///  SLOT CAR',72,716);
  for(let i=0;i<4;i++){
   c.beginPath();c.arc(1410,661,14+i*16,0,Math.PI*2);c.stroke();
  }
 });
}
// Merge by material inside each articulated part. Race scenery stays
// batched as a whole, including the seven other pilots' workstations.
export function bench(o,name,number,color,interactive=false){
 const group=new T.Group(),fixed=new Map();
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
  if(!parts.has(m))parts.set(m,[]);
  parts.get(m).push((g.index?g.toNonIndexed():g).translate(x,y,z));
 }
 function block(m,x,y,z,w,h,d,r=0,a=0){
  const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d);
  add(m,g.rotateY(a),x,y,z);
 }
 function tube(m,x,y,z,r,h,axis='y',end=r){
  const g=new T.CylinderGeometry(end,r,h,r>10?32:16);
  if(axis==='x')g.rotateZ(-Math.PI/2);
  if(axis==='z')g.rotateX(Math.PI/2);
  add(m,g,x,y,z);
 }
 function line(m,r,...points){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  add(m,new T.TubeGeometry(path,6*points.length,r,8),0,0,0);
 }
 function tag(x,y,z,w,h,caption,bg='#172131',fg='white'){
  const map=print(512,96,(c,s,t)=>{
   c.fillStyle=bg;c.fillRect(0,0,s,t);c.font='bold 60px sans-serif';c.fillStyle=fg;
   c.textAlign='center';c.fillText(caption,s/2,69,s-32);
  });
  add(new T.MeshBasicMaterial({map}),new T.PlaneGeometry(w,h),x,y,z);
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
 block(black,0,-59,298,946,46,22);
 shade(0,-746,0,976,902);
 for(const x of [-445,445])for(const z of [-308,288]){
  block(brushed,x,-392,z,42,712,42,3);
  shade(x,-745,z,86,122);
 }
 block(black,0,1.8,96,658,3.6,383,1.75);
 add(indeck,new T.PlaneGeometry(654,379).rotateX(-Math.PI/2),0,3.7,96);
 const H=[322,335,200,442][o.box],W=[440,475,484,555][o.box];
 shade(0,.35,-199,W*1.6,248);
 if(o.box!==2)for(const s of [-1,1])shade(s*(W/2+84),.5,-153,242,113);
 if(o.plate!==3)shade(0,3.83,121,322,164);
 if(o.iron!==3)shade(327,4,163,165,245);
 if(o.iron===1)shade(343,4,-21,216,185);
 if(o.rack!==3)shade(-246,4,-32,241,o.rack===2?149:101);
 if(o.extras<2)shade(111,4,242,144,31);
 if(o.extras===0){
  shade(-376,.4,183,90,200);shade(192,4,111,113,113);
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
   block(trim,x,y+pitch*.63,-174,Math.min(dx*.58,84),7,14,2);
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
 // Iron, cable, brass wool and coil stand.
 if(o.iron!==3){
  if(o.iron===1){
   block(rubber,340,56,-17,130,110,119,9);
   block(black,340,58,43,118,92,8,4);
   tag(340,76,48,95,24,'320 °C','#06282a','#65ffe7');
   tube(brushed,315,38,53,14,16,'z');block(accent,366,36,50,24,19,6,2);
  }
  const compact=o.iron===2;
  block(black,327,11,163,110,14,167,5);
  tube(brushed,327,20,206,35,12);tube(gold,327,27,206,30,7);
  if(!compact){
   const coil=[];
   for(let i=0;i<=112;i++){
    const a=i*Math.PI/8;
    coil.push([319+Math.cos(a)*20,41+Math.sin(a)*20,87+i*.54]);
   }
   line(silver,2,...coil);block(brushed,317,21,128,47,10,38);
  }
  const y=compact?33:41;
  begin();tube(silver,319,y,126,5,99,'z');tube(silver,319,y,62,1,30,'z',6);
  tube(accent,319,y,215,compact?9:14,108,'z');
  for(let i=0;i<7;i++)tube(black,319,y,167+i*5,compact?11:16,2,'z');
  end('repair',11);
  line(black,3,[319,y,265],[326,24,284],[416,6,260],[433,6,101],[423,11,-52],[373,31,-81]);
 }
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
  begin();tube(accent,119,13,241,9,83,'x');tube(silver,46,13,241,2.4,64,'x');
  for(let i=0;i<6;i++)tube(black,84+i*5,13,241,9.3,1.8,'x');
  end('ride',9);
  if(!o.extras){
   begin();
   // Pliers, parted jaws, side cutters and spare axles.
   for(const s of [-1,1]){
    line(accent,7,[-376+s*27,9,252],[-376+s*21,9,216],[-376+s*17,9,174]);
    line(silver,5,[-376+s*17,9,174],[-376,9,145],[-376-s*9,9,107]);

   }
   tube(brushed,-376,12,145,12,14);end('repair',10);
   begin();
   for(const s of [-1,1])tube(silver,-200,6,225+s*6,1.6,115,'x');
   end('wheels',10);
   for(let i=0;i<3;i++){
    const x=92+i*47;
    begin();tube(light,x,36,-50,20,64);tube(i%2?accent:black,x,78,-50,14,22);
    tube(i%2?black:accent,x,39,-50,20.2,29);
    const [label,action]=[['Масло','service'],['Намазка','wheels'],['Флюс','motor']][i];
    // Wrap the print around the bottle. Keep the letters in the central
    // part of the arc so the last characters remain legible at the desk.
    const map=print(512,256,(c,w,h)=>{
     c.fillStyle='#fffbec';c.fillRect(0,0,w,h);
     c.fillStyle='#131b28';c.font='900 151px Arial, sans-serif';
     c.textAlign='center';c.fillText(label.toUpperCase(),w/2,182,420);
    });
    const towardPilot=-Math.atan2(x+145,685);
    const sticker=new T.CylinderGeometry(20.45,20.45,22,22,1,true,towardPilot-1.15,2.3);
    add(new T.MeshBasicMaterial({map}),sticker,x,39,-50);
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
