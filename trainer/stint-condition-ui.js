import {dimensions,reading,serviceText} from './stint-condition.js';
import {stripeColor} from './lanes.js';

function tag(name,text,style){
 const node=document.createElement(name);
 node.textContent=text;
 if(style)node.className=style;
 return node;
}
const ms=n=>reading(n,'с')+' с';
const size=v=>v==null?'—':reading(v,'мм');
const warning=(key,value)=>value!=null&&(key==='gear'&&value<=0||key==='clearance'&&value<180);

export function drawCondition(root,book,selected,choose){
 const {qual,course}=book,entries=book.visits??book.entries,all=selected<0;
 const entry=entries[selected],c=entry?.condition;
 const logs=all?entries.map(e=>e.condition).filter(Boolean):c?[c]:[];
 root.replaceChildren();
 const header=tag('div','','wearHeading');
 const title=all?'Износ по дорожкам':entry.round?entry.title+' · Дорожка '+entry.lane:entry.title;
 header.append(tag('h3',title));
 root.append(header);
 if(!logs.length){
  root.append(tag('p','В старом сохранении нет замеров для этого заезда.'));
  return;
 }
 const paid=logs.reduce((n,r)=>n+r.paid,0);
 const total=tag('span','Сервис ');
 total.append(tag('b',ms(paid)));header.append(total);
 const table=document.createElement('table');
 const heading=table.createTHead().insertRow(),body=table.createTBody();
 const columns=all?[qual?'Попытка':'Заезд','Клиренс, мм','Ø Л, мм','Ø П, мм','Мотор','Сервис, с']:
  ['Параметр','Старт',entry.live?'Сейчас':entry.status?'К остановке':'Финиш','Изменение'];
 for(const text of columns)heading.append(tag('th',text));
 if(all){
  for(const [index,e] of entries.entries()){
   const r=e.condition,row=body.insertRow(),link=tag('button',String(e.round)+' · дор. '+e.lane);
   const chip=tag('i','');chip.style.background=stripeColor(e.lane,course.lanes);
   link.prepend(chip);
   link.onclick=()=>choose(index);
   row.insertCell().append(link);
   if(!r){
    const missing=row.insertCell();missing.colSpan=5;missing.textContent='Нет замеров';continue;
   }
   const end=r.end;
   const gap=row.insertCell();
   gap.textContent=size(end.clearance);
   if(warning('gear',end.gear)||warning('clearance',end.clearance))gap.className='wearRisk';
   row.insertCell().textContent=size(end.left);
   row.insertCell().textContent=size(end.right);
   row.insertCell().textContent=end.temp==null?'—':reading(end.temp,'°C')+'°';
   const work=row.insertCell();
   work.textContent=r.paid||r.left?reading(r.paid,'с'):'—';
   if(r.left)work.append(' →');
   work.title=serviceText(r);
  }
 }else{
  for(const [key,name,unit] of dimensions){
   const a=c.start[key],b=c.end[key],row=body.insertRow();
   row.insertCell().textContent=name+', '+unit;
   const show=v=>v==null?'—':reading(v,unit);
   row.insertCell().textContent=show(a);
   const end=row.insertCell();end.textContent=show(b);
   if(warning(key,b))end.className='wearRisk';
   const diff=row.insertCell();
   if(a==null||b==null||a===b)diff.textContent='—';
   else{
    diff.textContent=(b>a?'+':'−')+show(Math.abs(b-a));
    if(key!=='temp')diff.className=(b>a)===(unit==='мм')?'wearGain':'wearRisk';
   }
  }
 }
 const info=all?
  (logs.some(r=>r.left)?'Стрелка в столбце «Сервис» означает незавершённую работу. Выберите заезд для подробностей.':
   'Выберите заезд для сравнения со стартом. Диаметры задних колёс указаны в мм.'):
  serviceText(c)||'Модель не обслуживали.';
 root.append(table,tag('p',info,'wearWork'));
 root.scrollTop=0;
}
