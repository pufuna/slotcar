// The same room transport, input queue and podium as a live game. Keep
// WebGL out of the network test so two software renderers do not skew time.
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {awardsView} from './podium-view.js';
import {friends} from './friends.js';
import {Session} from './simulation.js';
import {circuit} from './track.js';
import {sprintPodium} from './podium.js';
import {readOutfit,saveOutfit,packOutfit} from './driver-outfit.js';
const el=window.el=id=>document.getElementById(id);
window.click=id=>el(id).click();

window.runRoom=(look,gas)=>{
 if(!saveOutfit(look))throw Error('Storage');
 let car,stage;
 const net=window.net=friends({
  options:()=>({lane:2,course:'orsk',model:'es24',description:'Орск'}),
  describe:()=>'Орск',outfit:()=>packOutfit(readOutfit()),
  pits:{show(){},hide(){}},progress(){},foregroundKeys:()=>null,
  setup(options,lane,grid){
   const series=options.lanes.map((i,n)=>new Session(i,grid[n].profile,circuit(options.course)));
   car=series.find(s=>s.index===lane);return series;
  },
  podium(cars,name){
   const photo=stage=sprintPodium(cars,name,s=>s.index===2?'azure':'scarlet',true,car);
   window.result=photo.drivers.map(({name,outfit,laps,best,finish,lane})=>({name,outfit,laps,best,finish,lane}));
  },
  exit(){}
 });
 window.snapshot=async()=>{
  await Promise.all(['italic 900 48px Barlow','800 50px Manrope'].map(font=>document.fonts.load(font,'SLOTРИМ')));
  const renderer=new T.WebGLRenderer({antialias:true});
  const pm=new T.PMREMGenerator(renderer),source=new RoomEnvironment(),env=pm.fromScene(source,.025);
  pm.dispose();source.dispose();
  const view=awardsView(renderer,{environment:env.texture});
  view.show(stage);
  const cards=[...el('podiumFocus').children].slice(2);
  if(!stage.drivers.every((s,i)=>cards[i].textContent.endsWith('дорожка '+s.lane)))throw Error('Ambiguous nickname');
  const bytes=el('awards').toDataURL();
  el('podiumBack').click();
  env.dispose();renderer.dispose();
  return bytes;
 };
 window.roster=()=>net.cars.map(s=>[s.index,net.pilotName(s.index),s.outfit]);
 window.startFrames=[];
 setInterval(()=>{
  if(net.active){
   if(net.driving)net.step(car,gas,.55,0);
   net.display();
   if(net.countdown>0)window.startFrames.push([net.startOffset,net.countdown,car.clock]);
  }
 },16);
 click('friends');
 el('nickname').value='Вираж';
 el('connectionMode').value='lan';el('netFormat').value='stock';el('connectionMode').onchange();
 return packOutfit(readOutfit());
};
