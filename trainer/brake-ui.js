import {laneBrakeTrial} from './bench.js';
import {LaneBrake} from './lane-brake.js';

const fmt=x=>x.toFixed(2).replace('.',',');
export function brakePanel($,storage){
 const brake=new LaneBrake(storage);
 const slider=$('brake'),clear=$('brakeInherit'),save=$('brakeCommon');
 let course,measured,forecast,last;
 function refresh(){
  slider.value=brake.percent;
  $('bl').textContent=brake.percent+'%';
  $('brakeScope').textContent=brake.local?'Только здесь':'Общий';
  $('brakeTrack').textContent=course.city+' · '+course.name+' · дорожка '+brake.lane;
  clear.disabled=!brake.local;save.disabled=brake.percent===brake.common;
  clear.textContent='Вернуть общий · '+brake.common+'%';
  last=null;
 }
 function set(value){brake.set(value);refresh()}
 slider.oninput=()=>set(slider.valueAsNumber);
 clear.onclick=()=>set(brake.common);
 save.onclick=()=>{brake.promote();refresh()};
 function plot(id,trial,span){
  $(id+'Length').textContent=fmt(trial.distance)+' м';
  $(id+'Bar').style.width=100*trial.distance/span+'%';
 }
 return {
  select(next,lane,color){
   course=next;brake.select(next.id,lane);
   $('brakeMark').style.background=color;refresh();
  },
  fraction:pico=>brake.fraction(pico),
  adjust(delta,pico){
   if(pico)return 'Тормоз Pico · '+Math.round(pico.brake*100)+'% · Регулятор на пульте';
   if(delta)set(brake.percent+delta);
   return 'Тормоз '+brake.percent+'% · Дорожка '+brake.lane+(brake.local?'':' · Общий');
  },
  // The two reference runs are isolated from the live car. Never run
  // them from a keyboard/controller adjustment while driving.
  preview(car){
   if(last===car)return;
   if(car!==measured){
    measured=car;forecast=new Map();
   }
   function trial(percent){
    if(!forecast.has(percent))forecast.set(percent,laneBrakeTrial(car,course,percent));
    return forecast.get(percent);
   }
   const here=trial(brake.percent),base=trial(brake.common);
   const span=Math.max(here.distance,base.distance);
   plot('brakeHere',here,span);plot('brakeBase',base,span);
   $('brakeHereLabel').textContent='Здесь · '+brake.percent+'%';
   $('brakeBaseLabel').textContent='Общий · '+brake.common+'%';
   $('brakeCar').textContent=car.name+' · с 8 м/с';
   $('brakeDuration').textContent=fmt(here.time)+' с';
   last=car;
  }
 };
}
