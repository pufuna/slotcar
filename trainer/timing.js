import {circuit,laneColor,laneNumber} from './track.js';

const seconds=t=>t.toFixed(3).replace('.',',');
const bests=new WeakMap();
function bestLap(car){
 // Each heat owns distinct sessions. Incoming network packets can finish
 // several laps between two visible frames of the wall monitor.
 let data=bests.get(car);
 if(!data){data={count:0,time:Infinity};bests.set(car,data)}
 while(data.count<car.laps.length){
  const lap=car.laps[data.count++];
  if(!lap.mixed)data.time=Math.min(data.time,lap.time);
 }
 return data.time;
}
export function boardRows(id,local,rivals,records,network){
 const cars=Array(circuit(id).lanes).fill(null);
 if(local)cars[local.index]=local;
 for(const {rival} of rivals)cars[rival.index]=rival;
 return cars.map((car,i)=>{
  const previous=local?.otherLanes?.get(i);
  const last=(car?.laps??previous)?.at(-1),finished=car?.finish!=null;
  const best=Math.min(car?.carried?.best??Infinity,!network&&records[i]>0?records[i]:Infinity,car?bestLap(car):Infinity);
  return {
   number:laneNumber(i,id),color:laneColor(i,id),active:!!car,local:i===local?.index,
   lap:car?String((car.carried?.laps??0)+car.laps.length+(finished?0:1)):previous?.length?String(previous.length):'—',
   clock:!car?'—':car.clock+1e-8<car.pitTime?(finished?'СНЯТА':'СЕРВИС'):finished?'ФИНИШ':(car.started?car.lapTime:0).toFixed(1).replace('.',','),
   last:last?seconds(last.time):'—',
   best:Number.isFinite(best)?seconds(best):'—'
  };
 }).sort((a,b)=>a.number-b.number);
}

export function paintBoard(c,rows,network){
 function label(text,x,y,size,color='#f5f8fe',align='center',limit=185){
  c.font='bold '+size+'px Arial';c.fillStyle=color;c.textAlign=align;
  c.fillText(text,x,y,limit);
 }
 c.fillStyle='#101e32';c.fillRect(0,0,960,608);
 label(network==='bots'?'ГОНКА С БОТАМИ':typeof network==='string'?network.toUpperCase():network?'СОВМЕСТНЫЙ ЗАЕЗД':'ТРЕНИРОВКА',35,50,35,'#f1f7ff','left',620);
 label('ВРЕМЯ В СЕКУНДАХ',925,48,21,'#b1c8e3','right',286);
 const xs=[112,278,451,638,827];
 ['ДОРОЖКА','КРУГ','СЕЙЧАС','ПРОШЛЫЙ','ЛУЧШИЙ'].forEach((t,i)=>label(t,xs[i],99,25,'#bfd3e9'));
 for(const [i,row] of rows.entries()){
  const y=114+(472/rows.length-59)/2+i*472/rows.length;
  c.fillStyle=row.local?'#255876':row.active?'#27415f':i%2?'#1d3049':'#192b42';
  c.fillRect(28,y,904,56);
  c.fillStyle=row.color;c.fillRect(38,y+7,53,42);
  label(row.number,137,y+40,35);
  [row.lap,row.clock,row.last,row.best].forEach((t,j)=>{
   const color=t==='—'?'#7990a9':j===3?'#77f5c5':'#fff';
   label(t,xs[j+1],y+40,35,color,'center',174);
  });
 }
}

// onBeforeRender only runs when the board is in the view frustum. The
// tenth-second readout doesn't need a full GPU upload every simulation step.
export function liveBoard(mesh,id){
 // A guest can see the host hall before joining a heat.
 let state={local:null,rivals:[],records:[],network:'Подготовка',moving:false,now:0},lastPaint='',next=0;
 const map=mesh.material.map;
 mesh.onBeforeRender=()=>{
  if(!state||!map.image)return;
  const {local,rivals,records,network,moving,now}=state;
  if(moving&&now<next)return;
  next=now+100;
  const rows=boardRows(id,local,rivals,records,network);
  const key=JSON.stringify([network,rows]);
  if(key===lastPaint)return;
  lastPaint=key;
  paintBoard(map.image.getContext('2d'),rows,network);map.needsUpdate=true;
 };
 return (local,rivals,records,network,moving,now)=>{
  if(state?.local!==local||state?.network!==network||state?.moving!==moving)next=0;
  state={local,rivals,records,network,moving,now};
 };
}
