import {laminate} from './fr4.js';
import {hawkClass} from './frame-family.js';
import * as T from 'three';
import {lspBoard} from './lsp-view.js';
import {escBoard} from './esc.js';

// A removable board in real mm. The three motor pads face the axle and
// the two power pads face the guide, regardless of body scale or handedness.
export function eCom({id,setup,frame,part,combine,metal}){
 const spec=escBoard(id,setup);
 const {length:L,width:W,code,x}=spec;
 const single=code==='ec1',both=code==='ec2',half=code==='ec15';
 const board=new T.Group();
 board.name='esc';board.userData.spec=spec;
 const scale=frame.parent.scale;
 board.scale.set(.001/scale.x,.001/scale.y,frame.scale.z*.001/scale.z);
 // Top of the C95 bridge, Parma latch, pan rails or Dubick crossbar.
 // Half boards stand on the lower components, double boards on the sleeve.
 const [base,anchor,span]=setup.frame==='parma'?[3.82,1,6]:
  id==='prod24'||id==='junior24'?[2.98,7.65,2.1]:hawkClass(id)?[2.2,6,9]:
  id==='f132'?[2.9,3,6]:setup.frame==='genesis'?[1.62,5,12]:
  id==='es24'||id==='g7'?[3.17,0,4]:[2.39,0,4];
 const clearance=spec.lsp?1.55:both?1.9:half?1.10:0;
 const h=base+.23+.35+clearance;
 board.position.set(x*board.scale.x,h*board.scale.y,0);
 frame.add(board);
 const seat=id==='junior24'?.8+laminate(setup.frame).gauge:base;
 const bond=base+.23-seat;
 const tape=new T.BoxGeometry(span*board.scale.x,bond*board.scale.y,5.6*Math.abs(board.scale.z))
  .translate(anchor*board.scale.x,(seat+bond/2)*board.scale.y,0);
 part(frame,'esc-adhesive',tape,metal(0x70695e,.08,.72));
 if(spec.lsp)return lspBoard({board,spec,part,combine,metal,frame});
 const mesh=(name,batch,material)=>part(board,name,combine(batch),material);
 const mark=[],feet=[],packs=[],gates=[],caps=[],solder=[],plating=[],vias=[];
 const body=(batch,u,v,y,l,w,d,side=1)=>batch.push(new T.BoxGeometry(l,d,w).translate(u,side*(y+d/2),v));
 const disc=(batch,u,v,y,r,side)=>batch.push(new T.CylinderGeometry(r,r,.017,10).translate(u,side*y,v));
 const X=L/2,Z=W/2,mp=-X+1.93,pp=X-2.1,dz=Z-2.07;
 const face=half?-1:1;
 // Silk, tracks and legends are printed on the laminate itself.
 const shape=new T.Shape(),r=.51;
 for(let j=0;j<4;j++){
  const a=j*Math.PI/2;
  shape.absarc((j===0||j===3?1:-1)*(X-r-.04),(j<2?1:-1)*(Z-r-.04),r,a,a+Math.PI/2);
 }
 const slab=new T.ExtrudeGeometry(shape,{depth:.62,bevelSegments:2,bevelThickness:.04,bevelSize:.04});
 slab.rotateX(Math.PI/2).translate(0,.31,0);
 part(board,'pcb',slab,metal(both?0x312c29:0xe9ebde,.07,.53));
 function print(side){
  const c=document.createElement('canvas');c.width=1024;c.height=704;
  const g=c.getContext('2d');g.scale(c.width/L,c.height/W);g.translate(X,Z);
  g.lineWidth=.09;g.strokeStyle=both?'#92755d':'#96afa8';
  for(let n=-1;n<=1;n++)for(const d of [-.24,0,.24]){
   const y=n*dz+d;
   g.beginPath();g.moveTo(mp+1.73,y);g.lineTo(-4.6,y);
   g.lineTo(-2.1,n*3.1+d);g.lineTo(1.7,n*3.1+d);
   g.lineTo(3.2,n*1.14+d);g.lineTo(7,n*1.14+d);g.stroke();
  }
  g.fillStyle=both?'#f9dfb9':'#161d24';g.textAlign='center';g.textBaseline='middle';
  g.save();
  if(single){g.translate(3.41,4.3);g.rotate(-Math.PI/2)}
  g.font='bold '+(single?'.95':'1.22')+'px sans-serif';
  if(!both)g.fillText('E-COM   '+spec.program,0,single?0:-Z+1.01,single?7:8);
  g.restore();
  if(side===1){
   g.font='bold 1.25px sans-serif';
   for(const s of [-1,1])g.fillText(s<0?'−':'+',X-2,s*(dz-2.45));
   for(let j=-1;j<=1;j++){
    g.save();g.translate(mp+2.25,j*dz);g.rotate(-Math.PI/2);
    g.font='bold .77px sans-serif';g.fillText('MOT'+(2-j),0,0,3.8);g.restore();
   }
   if(half){
    g.font='bold .59px sans-serif';
    for(const [i,t] of ['GND','3V3','CLK','IO'].entries())g.fillText(t,1.3+2.12*i,Z-1.6);
   }
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const ink=new T.MeshStandardMaterial({map,transparent:true,alphaTest:.32,roughness:.72});
  part(board,'silk',new T.PlaneGeometry(L-.18,W-.18).rotateX(-side*Math.PI/2).translate(0,.356*side,0),ink);
 }
 print(1);if(half)print(-1);
 function pad(u,v,w){
  body(plating,u,v,.353,3.2,w,.09);
  for(let row=-1;row<=1;row++)for(let col=-1;col<=1;col++)disc(vias,u+.59*row,v+.59*col,.45,.12,1);
 }
 for(let i=-1;i<=1;i++)pad(mp,i*dz,3.23);
 for(const sign of [-1,1])pad(pp,sign*dz,3.1);
 function cap(u,v,l,w,d,side=1){
  body(caps,u,v,.42,l-.54,w,d,side);
  for(const a of [-1,1])body(solder,u+a*(l-.27)/2,v,.36,.33,w+.06,d+.09,side);
 }
 function chip(u,v,l,w,side,group=gates){
  body(group,u,v,.47,l,w,.91,side);
  for(let n=-1;n<=1;n++)for(const a of [-1,1])
   body(feet,u+n*l*.31,v+a*w*.46,.36,.24,.45,.24,side);
  disc(mark,u-l*.31,v-w*.21,1.386,.125,side);
 }
 for(const j of [-1,0,1]){
  const v=j*(both?4.7:Z-2.1);
  if(single){
   // The flat V2 has a row of three larger packages next to the phase pads.
   chip(-6.07,v,3.4,3.37,face,packs);
   chip(-1.5,j*2.87,1.6,1.4,face);
   for(const u of [-3.34,.33])for(const a of [-.51,.51])cap(u,j*2.87+a,.98,.62,.44);
  }else{
   const a=both?-5.62:-X+1.99;
   for(const u of [a,a+3.74])chip(u,v,3.34,3.28,face,packs);
   if(half){
    chip(-.45,j*2.83,1.62,1.25,face);
    for(const a of [-.55,.55])cap(1.66,j*2.83+a,1.08,.72,.44,face);
   }
  }
 }
 const cx=single?6.92:both?3.86:6,cz=0;
 body(gates,cx,cz,.5,4.55,4.55,.93,face);
 for(let n=-4;n<=4;n++)for(const d of [-1,1]){
  body(feet,cx+n*.45,cz+d*2.44,.36,.24,.85,.25,face);
  body(feet,cx+d*2.44,cz+n*.45,.36,.85,.24,.25,face);
 }
 disc(mark,cx-1.59,cz+1.59,1.44,.2,face);
 if(!single)for(const d of [-1,1])for(let n=0;n<3;n++)cap(cx-1.5+n*1.52,cz+d*3.8,1.15,.62,.55,face);
 if(half){
  for(let n=-2;n<=2;n++)cap(-5.65,2.52*n,3.4,1.97,1.22);
  for(const d of [-1,1])cap(7.43,1.22*d,3.7,1.82,1.25);
  for(let n=0;n<4;n++){
   cap(.94+1.77*n,-3.62,1.25,1.85,.94);
   disc(plating,1.3+2.12*n,Z-.61,.375,.42,1);
   disc(vias,1.3+2.12*n,Z-.61,.39,.255,1);
  }
  chip(1,0,3,2.3,1);chip(3.68,0,1,1.66,1);
 }else if(both){
  // The double-sided V2 carries a white insulating sleeve with exposed ends.
  for(const d of [-1,1])cap(9.27,1.04*d,2.71,1.66,1.02);
  const white=metal(0xcfd4d8,.1,.32);
  // Heat shrink follows the packages. Its folded edges leave both rows
  // of solder pads clear. The exposed rim keeps the published 4.5 mm height.
  const film=[-1,1].map(sign=>{
   const geo=new T.PlaneGeometry(14.55,W-.06,48,48).rotateX(-sign*Math.PI/2);
   const p=geo.attributes.position;
   for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getZ(i),k=Math.abs(v);
    const hump=Math.exp(-((u-3.8)**4+k**4)/114)+Math.exp(-((u+4.1)**4+(k-4.3)**4)/102);
    const height=1.81+.35*hump+.024*Math.cos(1.91*u+v);
    p.setY(i,sign*(height+(2.25-height)*Math.max(0,1-(Z-k-.03)/.87)));
   }
   geo.computeVertexNormals();
   return geo.translate(-.28,0,0);
  });
  mesh('insulation',[...film,...[-1,1].map(s=>new T.BoxGeometry(14.55,4.5,.1).translate(-.28,0,s*(Z-.05)))],white);
 }else{
  for(const d of [-1,1]){
   for(const a of [4.67,6.81])cap(6.7,d*a,3.24,1.7,.98);
   chip(-.39,d*6.02,2.65,2.2,1);
   cap(-3.01,d*6.36,1.51,.74,.43);
   cap(10.43,d*1.1,1.47,.66,.54);
  }
 }
 mesh('mosfets',packs,metal(0x242832,.19,.53));
 mesh('logic',gates,metal(0x171b22,.13,.64));
 mesh('terminations',feet.concat(solder),metal(0xa6a6a4,.63,.35));
 mesh('capacitors',caps,metal(0x977952,.34,.44));
 mesh('solder-pads',plating,metal(0xdca749,.68,.27));
 mesh('vias',vias,metal(0x46391f,.52,.42));
 mesh('pin-marks',mark,metal(0x797777,.22,.52));

 function padPoint(u,v){
  return new T.Vector3(u,.84,v*frame.scale.z).multiply(board.scale).add(board.position);
 }
 return {phase:j=>padPoint(mp,j*dz),power:sign=>padPoint(pp,sign*dz)};
}
