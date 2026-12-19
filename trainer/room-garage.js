import {details,inspection,packCar} from './grid.js';
import {tunedProfile} from './setup.js';

const $=id=>document.getElementById(id);
export function roomGarage(ui,send,preview){
 let draft,opts,paint,entry;
 function reset(){
  if(opts)ui.closeGarage();
  draft=opts=entry=null;$('roomGarage').hidden=true;
 }
 function draw(){
  const issues=inspection(opts,draft);
  $('myCar').textContent=details(draft);
  $('myCheck').textContent=issues.join(' ')||(entry?'Заявка отправлена. Сборка зафиксирована.':
   opts.format==='ru'?'Техосмотр пройден.':'Модель допущена.');
  $('myCheck').classList.toggle('warn',!!issues.length);
  $('enterCar').disabled=!!issues.length;
  $('roomTools').hidden=!!entry;
  $('roomTyres').hidden=!!entry||opts.model!=='prod32';
  $('roomCompound').value=draft.tyres||'black';
  preview();
 }
 $('enterCar').onclick=()=>{
  if(!opts||entry||inspection(opts,draft).length)return;
  entry=packCar(draft,paint);
  draw();send(entry);
 };
 $('roomDefaults').onclick=()=>{
  draft=tunedProfile(opts.model,'black',{drive:opts.limit==='bldc'?'bldc':'dc'},draft.shell);
  draw();
 };
 $('roomCompound').onchange=()=>{
  draft=tunedProfile(opts.model,$('roomCompound').value,draft.setup,draft.shell);
  draw();
 };
 $('editCar').onclick=()=>{
  const original=draft;
  ui.edit(draft,opts.course,setup=>{
   if(draft!==original||entry||!setup)return;
   draft=tunedProfile(opts.model,draft.tyres,setup,draft.shell);draw();
  });
 };
 return {
  reset,
  draft:()=>draft?{profile:draft,paint}:null,
  open(config){
   if(config.format==='stock'||opts)return;
   opts=config;
   ({profile:draft,paint}=ui.personal(opts.model));
   $('roomGarage').hidden=false;draw();
  },
  matches(data){return entry&&JSON.stringify(data)===JSON.stringify(entry)}
 };
}
