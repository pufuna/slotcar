import * as T from 'three';
import {stock,barrel,block,label,specimen} from './instrument-parts.js';

const steel=0xc5cbd0,gun=0x29323c,shoe=0x141820,anodised=0xaf271b,brass=0xc58a44;
const spindleZ=-12,height=29,drumR=8;
const screw=(parts,x,y,z)=>{
 parts.add(new T.CylinderGeometry(1.65,1.65,.85,20),x,y,z,steel,.74,.3);
 parts.add(new T.CylinderGeometry(.8,.8,.07,6),x,y+.43,z,shoe);
};

// Each wheel starts as a private copy of that side of the fitted axle.
// Remove material only outside the bead. Never scale the magnesium web,
// the bore, or the tyre width along with the rolling radius.
function mounted(model,sign,rotor){
 const wheel=specimen(model,sign).finish(rotor,sign<0?'truer-left':'truer-right');
 wheel.position.x=sign*1.25;
 wheel.rotation.z=-sign*Math.PI/2;
 const bead=model.getObjectByName('rear-wheels').userData.kit.rim.diameter/2;
 const pos=wheel.geometry.attributes.position,fresh=pos.array.slice(),points=[];
 let radius=0;
 // The specimen index only references one side of the original axle.
 for(const i of new Set(wheel.geometry.index.array)){
  const r=Math.hypot(pos.getX(i),pos.getZ(i));
  if(r>bead){points.push([i,r]);radius=Math.max(r,radius)}
 }
 let last;
 return target=>{
  if(last===target)return;
  last=target;
  const cut=(radius-target)/(radius-bead);
  for(const [i,r] of points){
   const f=1-cut*(r-bead)/r;
   pos.setX(i,fresh[3*i]*f);pos.setZ(i,fresh[3*i+2]*f);
  }
  pos.needsUpdate=true;
 };
}

function filings(parent,colour){
 // Independent piles below the two contact patches. Seeded once, then
 // reveal more shavings as stock comes off. No per-frame allocations.
 let seed=419;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 const group=new T.Group();parent.add(group);
 const patch=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
 const map=document.createElement('canvas');map.width=512;map.height=320;
 const ctx=map.getContext('2d',{willReadFrequently:true});
 ctx.filter='blur(12px)';ctx.fillStyle='#100b08';ctx.fillRect(22,22,468,276);
 const shade=new T.Mesh(patch,new T.MeshBasicMaterial({transparent:true,opacity:.46,depthWrite:false,map:new T.CanvasTexture(map)}));
 shade.scale.set(163,1,100);shade.position.set(-5,.014,0);shade.raycast=()=>{};group.add(shade);
 return [-1,1].map(side=>{
  const bits=stock();
  for(let i=0;i<200;i++){
   const s=.07+.17*rand(),x=side*(1+rand()*19);
   bits.add(new T.TetrahedronGeometry(s).scale(1.6,1,1),x,9+s*.33,-4+(rand()+rand()-1)*12,colour,.08,.91);
  }
  const pile=bits.finish(group,side<0?'swarf-left':'swarf-right');
  pile.raycast=()=>{};
  return loss=>pile.geometry.setDrawRange(0,12*Math.min(200,Math.round(1500*loss)));
 });
}

// Elastic O-ring drive. The two flights are common external tangents
// of the pulleys and follow the slide right up to the diameter stop.
function belt(base,arbor,abrasive){
 const x=41.5,r=5.8,s=r/1.47;
 for(const [hub,radius] of [[arbor,r],[abrasive,s]]){
  hub.add(barrel(radius-.44,3.8),x,0,0,steel,.74);
  for(const k of [-1,1])hub.add(barrel(radius+.54,.69),x+k*1.52,0,0,brass,.58);
  hub.add(new T.TorusGeometry(radius,.65,9,48).rotateY(Math.PI/2),x,0,0,shoe);
 }
 const flights=[-1,1].map(()=>{
  const strip=stock();
  strip.add(barrel(.64,1).rotateY(Math.PI/2),0,0,0,shoe);
  return strip.finish(base,'truer-belt');
 });
 return spacing=>{
  const slope=(r-s)/spacing,straight=Math.sqrt(1-slope*slope);
  for(const [index,sign] of [[0,-1],[1,1]]){
   const strand=flights[index];
   strand.position.set(x,height+sign*(r+s)*.5*straight,spindleZ+(spacing+(r+s)*slope)*.5);
   strand.scale.z=spacing*straight;
   strand.rotation.x=sign*Math.asin(slope);
  }
 };
}

export function truerView(model,reading){
 const base=new T.Group(),frame=stock();
 base.name='tyre-truer';base.position.set(1,18.02,120);
 const kit=model.getObjectByName('rear-wheels').userData.kit;
 const dust=filings(base,model.getObjectByName('tyres').material.color.getHex());
 // Feet, chamfered billet and locating screws.
 frame.add(block(148,7,84,2),-5,5.5,0,gun,.54,.35);
 frame.add(block(147,1,83,1),-5,4,0,steel,.73,.22);
 for(const x of [-72,62])for(const z of [-35,35]){
  frame.add(new T.CylinderGeometry(5.5,5,2.4,32),x,1.2,z,shoe);
  screw(frame,x,9.25,z);
 }
 // Motor, cooling slots, mounting flange and outboard bearing.
 for(const [x,r,l,colour] of [[-55,14,34,steel],[-73.2,12.7,3,shoe],[-36.5,12.5,3,anodised],[-33,8,4,steel]]){
  frame.add(barrel(r,l),x,height,spindleZ,colour,.57,.27);
 }
 for(let i=0;i<14;i++){
  const a=i*Math.PI/7;
  frame.add(block(7,.5,2.2,.23).rotateX(a),-64,height+13.9*Math.cos(a),spindleZ+13.9*Math.sin(a),shoe);
 }
 frame.add(block(32,8,20,1),-55,13,spindleZ,anodised,.47);
 for(const sign of [-1,1]){
  const z=spindleZ+sign*5;
  const path=[[-74.5,29,z],[-79,29,z],[-82.5,26,z+2],[-82.5,18,z+5],[-79,15,6+sign*3],[-71,14,9+sign*3],[-69,9,9+sign*3]];
  frame.add(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p))),28,1.16,10),0,0,0,sign>0?0xc92816:shoe);
  frame.add(barrel(1.65,2.4),-75.3,height,z,brass,.68);
  frame.add(new T.CylinderGeometry(2.35,2.35,1.4,16),-69,9.5,9+sign*3,shoe);
 }
 for(const sign of [-1,1]){
  const x=sign*29;
  frame.add(block(6,23,17,1.4),x,20.5,spindleZ,anodised,.52);
  frame.add(barrel(8.5,6),x,height,spindleZ,anodised,.54);
  frame.add(barrel(5.2,6.6),x,height,spindleZ,steel,.73,.25);
  frame.add(barrel(3.2,6.9),x,height,spindleZ,shoe);
  frame.add(block(8,3,26),x,10.5,spindleZ,anodised,.55);
  for(const z of [-22.5,-1.5])screw(frame,x,12.3,z);
 }
 const drive=new T.Group(),arbor=stock();
 drive.position.set(0,height,spindleZ);drive.name='truer-arbor';base.add(drive);
 arbor.add(barrel(kit.axle/2,80),5,0,0,steel,.77,.24);
 arbor.add(barrel(3,2.5),0,0,0,brass,.58);
 for(const side of [-1,1]){
  const start=1.25+kit.rim.width;
  arbor.add(barrel(3.45,25.9-start),side*(25.9+start)*.5,0,0,steel,.74);
  arbor.add(barrel(2.55,3),side*(start-1.5),0,0,brass,.58);
 }
 const drumParts=stock(),tension=belt(base,arbor,drumParts);
 arbor.add(barrel(6.6,7),36.1,0,0,gun,.46,.37,'knurl');
 arbor.add(barrel(4.5,2),44,0,0,steel,.75);
 arbor.add(block(5,.32,1),36.2,6.6,0,0xfbc65c);
 arbor.finish(drive,'truer-collets');
 const turn=[mounted(model,-1,drive),mounted(model,1,drive)];
 // A narrow chalk witness disappears once its part of the tread is cut.
 const marks=[-1,1].map(sign=>{
  const line=new T.Mesh(new T.CylinderGeometry(1,1,kit.rim.width*.65,4,1,true,.2,.042),
    new T.MeshBasicMaterial({color:0xf9eac7,transparent:true,depthWrite:false}));
  line.rotation.z=Math.PI/2;line.position.x=sign*(kit.rim.width/2+1.25);
  drive.add(line);return line;
 });
 // Floating carriage, linear ways and threaded feed screw.
 for(const x of [-33,33]){
  frame.add(barrel(2.5,39).rotateY(Math.PI/2),x,13,17,steel,.76,.22);
  for(const z of [1,34]){
   frame.add(block(10,9,5),x,13,z,steel,.69);
   screw(frame,x,17.7,z);
  }
 }
 const carriage=new T.Group(),bed=stock();
 base.add(carriage);
 bed.add(block(78,6,17,1),0,16,0,steel,.68);
 for(const x of [-33,33]){
  bed.add(block(12,6,14),x,13,0,anodised,.42);
  bed.add(block(9,11,14,1),x,24.5,0,gun,.49);
  bed.add(barrel(7,9),x,height,0,gun,.55);
  bed.add(barrel(4.9,9.8),x,height,0,steel,.69);
  bed.add(barrel(3.2,10.1),x,height,0,brass,.7);
 }
 bed.add(block(20,6,8),0,14,11,gun,.53);
 bed.finish(carriage,'truer-feed');
 drumParts.add(barrel(2,84),1.5,0,0,steel,.76);
 drumParts.add(barrel(7.7,52),0,0,0,steel,.74);
 drumParts.add(barrel(drumR,46),0,0,0,0x966347,.18,.89,'sponge');
 for(const sign of [-1,1])drumParts.add(barrel(7.83,1.3),sign*24,0,0,brass,.6);
 drumParts.add(block(1,.34,1),24,7.86,0,shoe);
 const drum=drumParts.finish(carriage,'truer-abrasive');drum.position.y=height;
 const knob=stock();
 knob.add(barrel(2.22,29),-20,0,0,steel,.69);
 for(let i=0;i<15;i++)knob.add(barrel(2.55,.54),-29+i*1.24,0,0,gun,.65);
 knob.add(barrel(8.7,10),0,0,0,gun,.52,.33,'knurl');
 knob.add(barrel(8.8,4),-7,0,0,steel,.78);
 for(let i=0;i<40;i++){
  const a=i*Math.PI/20;
  knob.add(new T.BoxGeometry(i%5?1.5:3,.11,.21).rotateX(a),-6.9,8.8*Math.cos(a),8.8*Math.sin(a),i?gun:anodised,.2);
 }
 knob.add(barrel(6,1),5.5,0,0,anodised,.58);
 const handle=knob.finish(base,'truer-handwheel');handle.position.set(0,14.4,48);
 frame.add(block(18,9,7),0,13.5,33,steel,.73);
 frame.add(block(1.6,.6,4),0,18.26,33,anodised);
 // Switch and data plate.
 frame.add(block(25,6,22,1),-55,12,23,shoe);
 frame.add(new T.CylinderGeometry(8,8,2,40),-55,15,23,steel,.74);
 const button=stock();
 button.add(new T.CylinderGeometry(6.3,6.7,3,40),0,0,0,0xd6311c,.17);
 const toggle=button.finish(base,'truer-switch');
 toggle.position.set(-55,17,23);
 const lamp=new T.Mesh(new T.SphereGeometry(1.9,16,8),new T.MeshBasicMaterial());
 lamp.position.set(-45.4,15,15);base.add(lamp);
 frame.add(block(24,7,48,1),55,12.5,4,anodised,.61);
 frame.add(block(21,1,30),55,16,8,shoe);
 for(const z of [-16,24])screw(frame,55,16.3,z);
 label(base,55,16.55,-1,18,6,'#141820','#f2e8dd')('Ø  ММ');
 const lcd=label(base,55,16.57,8,19,7.8,'#ced4b5','#13181d');
 label(base,55,16.55,18,18,4,'#141820','#f2e8dd')('МАКС');
 frame.finish(base,'truer-bed');
 function move(m){
  drive.rotation.x=m.turns*Math.PI*2;
  for(let i=0;i<2;i++){
   turn[i](m.radii[i]);dust[i](m.loss[i]);
   const chalk=marks[i],r=m.radii[i]+.024;
   chalk.scale.set(r,1,r);
   chalk.material.opacity=.8*Math.max(0,1-m.loss[i]/.018);
  }
  tension(drumR+m.position);
  carriage.position.z=spindleZ+drumR+m.position;
  drum.rotation.x=drive.rotation.x*1.47;
  handle.rotation.order='YXZ';
  handle.rotation.y=-Math.PI/2;
  handle.rotation.x=m.position*4*Math.PI;
  lamp.material.color.setHex(m.power?0x48ff8b:0x343b3c);
  toggle.position.y=m.power?16:17;
  lcd((2*Math.max(...m.radii)).toFixed(3).replace('.',','));
 }
 move(reading);base.move=move;return base;
}
