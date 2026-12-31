import {timingRows,conditionData,covered,layoutTags,laneInk} from './race-panels.js';
import {laneNumber} from './track.js';
import {onTrack} from './race-view.js';

const $=id=>document.getElementById(id);
function text(el,s){
 if(el.textContent!==String(s))el.textContent=s;
}
function show(el,yes){
 if(el.hidden===!!yes)el.hidden=!yes;
}
function el(parent,tag='div',cls=''){
 const node=document.createElement(tag);if(cls)node.className=cls;
 parent.append(node);return node;
}
function chip(node,n,lanes){
 if(node.dataset.lane===n+'/'+lanes)return;
 node.dataset.lane=n+'/'+lanes;
 text(node,n);Object.assign(node.style,laneInk(n,lanes));
}
function header(box){
 const bar=el(box,'div','panelTitle');
 return [el(bar,'strong'),el(bar,'span')];
}

function orderPanel(box){
 const [title,note]=header(box);
 const table=el(box,'table'),head=el(el(table,'thead'),'tr');
 const body=el(table,'tbody'),empty=el(box,'p');
 text(empty,'Завершите круг, чтобы увидеть время');
 let mode='';
 return options=>{
  const {title:label,note:place,headers,history,rows}=timingRows(options);
  text(title,label);text(note,place);show(empty,!rows.length);
  const key=headers.join('/');
  if(mode!==key){
   mode=key;head.replaceChildren();body.replaceChildren();
   table.classList.toggle('lapList',!!history);
   for(const h of headers)text(el(head,'th'),h);
  }
  while(body.rows.length>rows.length)body.deleteRow(-1);
  rows.forEach((r,i)=>{
   const row=body.rows[i]??body.insertRow();
   if(!row.cells.length){
    row.insertCell();
    if(!history){
     const name=el(row.insertCell(),'div','panelDriver');
     el(name,'b','laneChip');el(name,'span');
    }
    row.insertCell();row.insertCell();
   }
   row.classList.toggle('leading',!!r.best);
   row.classList.toggle('mine',!!r.focus);
   row.classList.toggle('following',!!r.watch);
   row.classList.toggle('jump',i===1&&rows[0].place+1<r.place);
   text(row.cells[0],r.place);
   if(!history){
    const name=row.cells[1].firstChild;
    chip(name.firstChild,r.lane,options.course.lanes);text(name.lastChild,r.name);
   }
   text(row.cells[headers.length-2],r.first);text(row.cells[headers.length-1],r.second);
  });
 };
}

const pct=value=>Math.round(100*value)+'%';
function conditionPanel(box){
 const [car,tile]=header(box),n=el(tile,'b','laneChip'),name=el(tile,'span');
 const dims=el(box),wearTitle=el(box,'div','panelLabel'),wear=el(box),
       damageTitle=el(box,'div','panelLabel'),damage=el(box,'div','panelDamage');
 text(wearTitle,'Износ');text(damageTitle,'Повреждения');
 function updateRows(parent,rows){
  while(parent.children.length>rows.length)parent.lastChild.remove();
  rows.forEach(([label,value,warn],i)=>{
   const row=parent.children[i]??el(parent,'div','reading');
   if(!row.firstChild){
    el(row,'span');if(parent===wear)el(el(row,'div','wearGauge'),'div');el(row,'b');
   }
   text(row.firstChild,label);
   text(row.lastChild,parent===dims?value:pct(value));
   if(parent===wear)row.children[1].firstChild.style.width=pct(value);
   row.classList.toggle('critical',parent===dims?!!warn:value>=.8);
  });
 }
 return ({heat,watch,own,course,name:pilot})=>{
  const s=heat?.spectator?watch:own;
  text(car,s.car.name);chip(n,laneNumber(s.index,course),course.lanes);
  text(name,heat?.spectator?pilot(s):'Моя модель');
  const state=conditionData(s);
  updateRows(dims,state.dims);updateRows(wear,state.wear);updateRows(damage,state.damage);
 };
}

function nameTags(layer){
 const pen=document.createElement('canvas').getContext('2d'),pool=[];
 pen.font='800 12px Manrope';
 function add(){
  const line=el(layer,'div','nameLine'),tag=el(layer,'div','pilotTag');
  return {line,tag,badge:el(tag,'b','laneChip'),label:el(tag,'span')};
 }
 return ({own,watch,mode,car,opponents,name,course,camera,screen,stations,stationLens})=>{
  const {width,height,left,top}=screen.getBoundingClientRect();
  const items=[],blocked=[];
  for(const id of ['liveOrder','liveState','viewStrip','botBar','raceBar','damageAlert','caution','message','viewFeedback']){
   const box=$(id);
   if(!box.hidden&&box.offsetWidth)blocked.push(box.getBoundingClientRect());
  }
  function project(s,mesh,rig){
   if(!mesh.visible)return;
   const anchor=mesh.position.clone();
   if(rig){
    const close=stationLens===2;
    if(close&&s!==watch)return;
    const bone=close?rig.joints.lever:rig.joints.head;
    bone.getWorldPosition(anchor);
    anchor.y+=(close?.064:.226)*mesh.scale.y;
   }else{
    if(!onTrack(s)||s===watch&&mode==='hood')return;
    anchor.y+=.04;
   }
   const v=anchor.clone().project(camera);
   if(Math.abs(v.x)>1||Math.abs(v.y)>1||Math.abs(v.z)>1||!rig&&covered(anchor,camera.position,course))return;
   const label=name(s),lane=laneNumber(s.index,course);
   items.push({label,lane,x:left+(1+v.x)*width/2,y:top+(1-v.y)*height/2,
    width:Math.min(147,Math.ceil(pen.measureText(label).width)+33),watch:s===watch});
  }
  if(stations){
   for(const rig of stations.values())project(rig.owner,rig.mesh,rig);
  }else{
   project(own,car);
   for(const {rival,body} of opponents)project(rival,body);
  }
  items.sort((a,b)=>b.watch-a.watch||b.y-a.y||a.lane-b.lane);
  const positions=layoutTags(items,layer.clientWidth,layer.clientHeight,blocked);
  while(pool.length<positions.length)pool.push(add());
  pool.forEach(({line,tag,badge,label},i)=>{
   const p=positions[i];show(line,p);show(tag,p);if(!p)return;
   chip(badge,p.lane,course.lanes);text(label,p.label);
   tag.classList.toggle('following',p.watch);
   tag.style.width=p.width+'px';
   tag.style.transform='translate('+p.left+'px,'+p.top+'px)';
   const dx=p.left+p.width/2-p.x,dy=p.top+21-p.y;
   line.style.transform='translate('+p.x+'px,'+p.y+'px) rotate('+Math.atan2(dy,dx)+'rad) scaleX('+Math.hypot(dx,dy)+')';
  });
 };
}

export function racePanels(){
 const order=$('liveOrder'),condition=$('liveState'),tags=$('carTags');
 const updateOrder=orderPanel(order),updateState=conditionPanel(condition),updateTags=nameTags(tags);
 let next=0,last,target;
 return (now,active,prefs,options)=>{
  const enabled=active&&$('cameraHelp').hidden&&!document.body.classList.contains('clearRoad');
  const timing=enabled&&prefs.showOrder,state=enabled&&prefs.showCondition;
  const fresh=timing&&order.hidden||state&&condition.hidden||last!==options.own||target!==options.watch;
  show(order,timing);show(condition,state);show(tags,enabled&&prefs.showNames);
  if((timing||state)&&(fresh||now>=next)){
   if(timing)updateOrder(options);
   if(state)updateState(options);
   last=options.own;target=options.watch;next=now+160;
  }
  if(!tags.hidden)updateTags(options);
 };
}
