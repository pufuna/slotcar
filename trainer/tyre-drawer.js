import * as T from 'three';
import {block,stock} from './instrument-parts.js';
import {pairTray} from './bench-pair.js';
import {pageSize} from './refit.js';

const grade={soft:'Мягкая',stock:'Средняя',hard:'Жёсткая'};

// Slide a labelled insert out of the cabinet and place it on the setup
// block. The six cassettes can be lifted independently. In each one the
// removable wheel tray is the same part the pilot handles on the mat.
function tag(parent,p){
 const c=document.createElement('canvas');
 c.width=640;c.height=214;
 const ink=c.getContext('2d'),texture=new T.CanvasTexture(c);
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
 const card=new T.Mesh(new T.PlaneGeometry(59,19.7).rotateX(-Math.PI/2),
  new T.MeshBasicMaterial({map:texture}));
 card.name='pair-label';card.position.set(0,4.76,17.45);parent.add(card);
 let state;
 return (selected,hover)=>{
  const next=selected?'red':hover?'light':'plain';
  if(state===next)return;
  state=next;
  ink.fillStyle=selected?'#c8321f':hover?'#fff1c8':'#fffaf0';
  ink.fillRect(0,0,640,214);
  ink.fillStyle=selected?'#fff':'#202631';
  ink.textAlign='left';ink.font='bold 80px sans-serif';
  ink.fillText('№'+p.number,21,89,181);
  ink.textAlign='right';ink.font='bold 84px sans-serif';
  ink.fillText('Ø '+p.diameter.toFixed(3).replace('.',','),619,89,400);
  ink.fillStyle=selected?'#ffffff66':'#21334733';ink.fillRect(19,111,602,4);
  ink.fillStyle=selected?'#fff':'#3e4c5c';
  ink.font='bold 66px sans-serif';ink.textAlign='left';
  ink.fillText(grade[p.wheels.compound],22,188,340);
  ink.textAlign='right';ink.fillText(Math.round(p.wear*100)+'%',619,188,217);
  texture.needsUpdate=true;
 };
}

export function tyreDrawer(fits){
 const box=new T.Group(),body=stock(),wells=new Map();
 box.name='tyre-drawer';
 body.add(block(204,6,126,2),0,3,0,0x35404d,.45);
 body.add(block(198,1.3,120),0,6.6,0,0x222930,.1,.79);
 for(const side of [-1,1]){
  body.add(block(3.2,15,122,1),side*100,9,0,0x8997a1,.7);
  body.add(block(198,13,3,1),0,8,side*61,0x616d77,.6);
  body.add(block(193,1.1,1.1),0,14.4,side*61,0xc0c9ce,.76);
  body.add(block(1.7,7,118),side*32.5,10,0,0x4e5e6d,.48);
  for(const z of [-55,55]){
   body.add(new T.CylinderGeometry(1.28,1.28,.6,20),side*100,16.7,z,0xcad3da,.78);
   body.add(new T.CylinderGeometry(.61,.61,.09,6),side*100,17.02,z,0x252930);
  }
  body.add(block(7,5,7),side*22,7,64,0x8997a1,.76);
 }
 body.add(block(56,7,5,1.8),0,7,68,0x2d343b,.45);
 body.add(block(195,6,1.7),0,10,0,0x4e5e6d,.48);
 for(let i=0;i<pageSize;i++){
  const x=(i%3-1)*65,z=i<3?-29.6:29.6,fit=fits[i];
  body.add(block(63,1.2,56),x,7.85,z,0x161b22,.02,.84);
  if(!fit)continue;
  const seat=new T.Group(),tray=pairTray(fit);
  tray.position.set(61,-3.75,-231);
  seat.add(tray);
  const lip=stock();
  lip.add(block(62,4.7,20.6,1),0,2.35,17.45,0x899aa5,.68,.35);
  lip.finish(seat,'label-holder');
  const paint=tag(seat,fit.pair);
  seat.position.set(x,8.5,z);
  const number=fit.pair.number;
  seat.name='pair-'+number;
  seat.traverse(child=>{if(child.isMesh)child.userData.pairNumber=number});
  wells.set(number,{seat,paint});box.add(seat);
 }
 body.finish(box,'drawer-body');
 let active,hover;
 function update(){
  for(const [number,{seat,paint}] of wells){
   seat.position.y=8.5+(hover===number?4:active===number?1:0);
   paint(active===number,hover===number);
  }
 }
 box.select=number=>{active=number;update()};
 box.hover=number=>{
  if(hover===number)return false;
  hover=number;update();return true;
 };
 update();return box;
}
