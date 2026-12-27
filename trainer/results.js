import {fieldService} from './run-readings.js';
import {standings,nickname} from './heat.js';
import {laneNumber} from './track.js';
import {pilotNames,abilityName,equipmentLine} from './opponents.js';

export const safeName=name=>/^[=+@-]/.test(name)?"'"+name:name;
export const csvRows=rows=>'\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(';')).join('\r\n');
export function saveCSV(text,filename){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
 a.download=filename;
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
export function sprintProtocol(heat,playerName){
 const rows=[['Место','Пилот','Дорожка','Трасса','Класс','Уровень','Модель и передача',
  'Круг','Время круга, с','Состояние','Время заезда, с','Полных кругов','Сервис, с']];
 const fmt=n=>(Math.round(n*1000)/1000).toFixed(3).replace('.',',');
 for(const [rank,s] of standings(heat.cars).entries()){
  const i=heat.cars.indexOf(s),name=i?pilotNames[i-1]:nickname(playerName)||'Вы';
  const base=[rank+1,safeName(name),laneNumber(s.index,s.course.id),safeName(s.course.city+' · '+s.course.name),
   s.car.name,i?abilityName(s.level):'Пилот',equipmentLine(s.car)];
  // A partial lap has no recorded lap time. Totals appear just once,
  // beside each driver's last row, including drivers yet to cross start.
  s.laps.forEach((lap,j)=>rows.push([...base,j+1,fmt(lap.time),
   s.finish!=null&&j===s.laps.length-1?'Финиш':'Завершён']));
  if(s.finish==null)rows.push([...base,s.laps.length+1,'',
   s.servicing?'Сервис':s.started?'Не завершён':'До старта круга']);
  rows.at(-1).push(fmt(s.finish??s.clock),s.laps.length,fmt(fieldService(s).paid/1000));
 }
 for(const row of rows)while(row.length<rows[0].length)row.push('');
 return csvRows(rows);
}
