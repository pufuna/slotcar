import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {awardsView} from './podium-view.js';
import {padUI} from './pad-ui.js';
import {sprintPodium} from './podium.js';
import {tunedProfile} from './setup.js';
import {circuit} from './track.js';
import {Session} from './simulation.js';
import {BotHeat,driver} from './racing.js';
import {pilotNames} from './pilot-style.js';

function sprint(model){
 const course=circuit('orsk'),random=()=>.5;
 const seats=model==='f132'?[0,5]:[3,0,6];
 const cars=seats.map((lane,i)=>new Session(lane,tunedProfile(model,model==='prod32'&&!i?'colour':'black'),course));
 const race=new BotHeat(cars[0],cars.slice(1),5,1,random);
 const gas=driver(cars[0],1.3,random);
 while(cars[0].finish==null&&race.tick<240*150)race.step(race.tick<0?0:gas(race.tick),.55,0);
 const who=s=>cars.indexOf(s);
 return sprintPodium(cars,s=>pilotNames[who(s)-1]??'Вы',s=>['scarlet','azure','lime'][who(s)]);
}
window.startAwards=async()=>{
 await Promise.all(['italic 900 48px Barlow','800 50px Manrope'].map(font=>document.fonts.load(font,'SLOTРИМ')));
 const renderer=new T.WebGLRenderer({antialias:true});
 const pm=new T.PMREMGenerator(renderer),source=new RoomEnvironment(),env=pm.fromScene(source,.025);
 pm.dispose();source.dispose();
 const awards=awardsView(renderer,{environment:env.texture});
 const el=id=>document.getElementById(id);
 const dialog=el('podium'),canvas=el('awards'),list=el('podiumFocus');
 const ui=padUI({turnPodium:awards.turn,inspect:()=>false,running:()=>false});
 const pad={index:0,id:'test',mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0}))};
 const poll=()=>ui(pad,'b7',performance.now(),.016);
 window.press=i=>{
  poll();pad.buttons[i].value=1;poll();pad.buttons[i].value=0;poll();
 };
 window.choose=i=>list.children[i].click();
 window.selectAt=(x,y)=>{
  const r=canvas.getBoundingClientRect();
  const point={clientX:r.left+r.width*x,clientY:r.top+r.height*y,bubbles:true};
  canvas.dispatchEvent(new PointerEvent('pointermove',point));
  const buttons=[...list.children],key=buttons.findIndex(b=>b.classList.contains('pointed'));
  canvas.dispatchEvent(new MouseEvent('click',point));
  return key;
 };
 window.openAward=model=>{
  const result=sprint(model);
  awards.show(result);
  return result.drivers.map(d=>d.name);
 };
 window.photo=()=>canvas.toDataURL('image/jpeg',.965);
 window.prizeInfo=()=>{
  const keys=[...list.children];
  return {open:dialog.open,active:keys.findIndex(el=>el.ariaPressed==='true'),text:canvas.ariaLabel,
   space:keys.every(el=>el.clientWidth>20)&&list.scrollWidth<=list.clientWidth+1&&dialog.scrollWidth<=dialog.clientWidth+1,
   gl:renderer.getContext().getError(),target:renderer.getRenderTarget()===null};
 };
 window.leaveAward=()=>new Promise(resolve=>{
  dialog.addEventListener('close',()=>resolve({...renderer.info.memory,buttons:list.children.length}),{once:true});
  el('podiumBack').click();
 });
};
