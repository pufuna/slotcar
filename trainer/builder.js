import {design,template,templates,readLayout} from './layout.js';
import {saveTrack,removeTrack} from './library.js';
import {colors,venues,circuit} from './track.js';
import {rounded} from './venues.js';

const $=id=>document.getElementById(id);
const limit=(n,min,max)=>Math.min(max,Math.max(min,n));
const metres=n=>n.toFixed(2).replace('.',',')+' м';

export function trackBuilder(current,activate,panel){
 const canvas=$('planView'),c=canvas.getContext('2d');
 let plan,idx=0,history=[],drag,confirm=false,view;
 function line(pts,width,color,closed=false){
  c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);
  if(closed)c.closePath();c.strokeStyle=color;c.lineWidth=width;c.stroke();
 }
 function draw(v){
  const w=canvas.width,h=canvas.height;
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);
  const {scale,x,y}=view;
  c.setTransform(scale,0,0,scale,x,y);
  for(let i=-1000;i<=1000;i+=100)line([[i,100],[i,-900]],1.5,'#243444');
  for(let i=0;i<=800;i+=100)line([[-1100,-i],[1100,-i]],1.5,'#243444');
  const pts=plan.nodes.map(([a,b])=>[a,-b]);
  if(v){
   const path=rounded(v.points);
   const coords=[];
   path.forEach(([px,py],i)=>{
    const [bx,by]=path[(i+1)%path.length];
    const n=Math.max(1,Math.ceil(Math.hypot(bx-px,by-py)/.04));
    for(let j=0;j<n;j++)coords.push([(px+j*(bx-px)/n)*100,(py+j*(by-py)/n)*100]);
   });
   function deck(seq,closed){
    line(seq,112,'#607785',closed);line(seq,106,'#2e404e',closed);
    const normals=seq.map((p,i)=>{
     const a=seq[i-1]??(closed?seq.at(-1):p),b=seq[i+1]??(closed?seq[0]:p);
     const d=Math.hypot(b[1]-a[1],b[0]-a[0])||1;
     return [(a[1]-b[1])/d,(b[0]-a[0])/d];
    });
    colors.forEach((color,k)=>{
     const offset=(3.5-k)*12;
     line(seq.map(([x,y],i)=>[x+normals[i][0]*offset,y+normals[i][1]*offset]),4.3,color,closed);
    });
   }
   deck(coords,true);
   if(v.spans.length){
    const [[,a,b]]=v.spans;
    let dist=0;
    const top=coords.filter(([x,y],i)=>{
     if(i)dist+=Math.hypot(x-coords[i-1][0],y-coords[i-1][1])/100;
     return dist>=a-.32&&dist<=b+.32;
    });
    line(top,129,'#091117aa');deck(top,false);
   }
   const gate=coords[0][0],d=plan.reverse?-1:1;
   line([[gate,-54],[gate,54]],6,'white');
   line([[gate+d*23,-17],[gate+d*45,0],[gate+d*23,17]],7,'white');
   for(let i=0;i<8;i++){
    c.fillStyle=colors[7-i];
    c.fillRect(v.stationX*100+(i-4)*51,65,48,13);
   }
  }
  if(!v){c.setLineDash([10,8]);line(pts,2,'#ff7765',true);c.setLineDash([])}
  c.font='bold '+Math.round(23/scale)+'px Manrope';c.textAlign='center';c.textBaseline='middle';
  pts.forEach(([x,y],i)=>{
   c.beginPath();c.arc(x,y,(i===idx?27:22)/scale,0,Math.PI*2);
   c.fillStyle=i===idx?'#fa4839':'#101b25';c.fill();
   c.strokeStyle=i===idx?'white':'#95b3c5';c.lineWidth=2/scale;c.stroke();
   c.fillStyle='white';c.fillText(i+1,x,y);
  });
 }
 function fit(){
  canvas.height=Math.round(canvas.width*canvas.clientHeight/canvas.clientWidth);
  const scale=Math.min(canvas.width/2190,canvas.height/995);
  view={scale,x:canvas.width/2,y:canvas.height-97*scale};
 }
 function status(msg,bad=false){
  $('layoutStatus').textContent=msg;$('layoutStatus').classList.toggle('invalid',bad);
 }
 function refresh(){
  let v;
  try{
   v=design(plan);
   status(metres(v.length)+'　·　8 дорожек　·　Шаг 12 см　·　'+(v.spans.length?'Мост 23,5 см':'Без моста'));
  }catch(e){status(e.message,true)}
  $('layoutSave').disabled=$('layoutExport').disabled=!v;
  $('layoutUndo').disabled=!history.length;
  $('layoutDrop').disabled=idx<2||plan.nodes.length<=4;
  $('layoutAdd').disabled=plan.nodes.length>=28||idx===0;
  $('layoutY').disabled=idx<2;
  for(const [i,key] of ['X','Y','R'].entries())$('layout'+key).value=plan.nodes[idx][i];
  $('layoutPoint').value=idx;
  draw(v);
 }
 function sync(){
  $('layoutName').value=plan.name;
  $('layoutGate').value=plan.start;
  $('layoutDir').value=+plan.reverse;
  $('layoutUpper').value=plan.upper;
  $('layoutPoint').replaceChildren(...plan.nodes.map((_,i)=>new Option(i+1,i)));
  $('layoutPreset').value='';
  refresh();
 }
 function mark(){
  history.push({plan:structuredClone(plan),idx});
  if(history.length>60)history.shift();
 }
 function reset(p){plan=structuredClone(p);idx=0;sync()}
 function open(p){
  history=[];panel('builder');fit();reset(p);
 }
 new ResizeObserver(()=>{if(canvas.clientWidth&&plan){fit();refresh()}}).observe(canvas);
 $('layoutPreset').append(new Option('Шаблоны…',''),...templates.map(([name],i)=>new Option(name,i)));
 $('layoutPreset').onchange=e=>{if(e.target.value!==''){mark();reset(template(+e.target.value))}};
 $('layoutPoint').onchange=e=>{idx=+e.target.value;refresh()};
 $('layoutName').oninput=e=>{plan.name=e.target.value.trim();refresh()};
 $('layoutGate').onchange=e=>{mark();plan.start=+e.target.value;refresh()};
 $('layoutDir').onchange=e=>{mark();plan.reverse=!!+e.target.value;refresh()};
 $('layoutUpper').onchange=e=>{mark();plan.upper=+e.target.value;refresh()};
 $('layoutUndo').onclick=()=>{if(history.length){({plan,idx}=history.pop());sync()}};
 for(const [i,key] of ['X','Y','R'].entries())$('layout'+key).onchange=e=>{
  const n=+e.target.value;mark();
  plan.nodes[idx][i]=limit(Math.round(n),+e.target.min,+e.target.max);refresh();
 };
 $('layoutDrop').onclick=()=>{mark();plan.nodes.splice(idx,1);idx--;sync()};
 $('layoutAdd').onclick=()=>{
  mark();
  const a=plan.nodes[idx],b=plan.nodes[(idx+1)%plan.nodes.length];
  const next=[Math.round((a[0]+b[0])/2),Math.max(115,Math.round((a[1]+b[1])/2)),75];
  plan.nodes.splice(++idx,0,next);sync();
 };
 function position(e){
  const r=canvas.getBoundingClientRect();
  return [((e.clientX-r.left)*canvas.width/r.width-view.x)/view.scale,
          (view.y-(e.clientY-r.top)*canvas.height/r.height)/view.scale];
 }
 canvas.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  const [x,y]=position(e);
  let nearest=45/view.scale,index=-1;
  plan.nodes.forEach(([a,b],i)=>{const d=Math.hypot(x-a,y-b);if(d<nearest){nearest=d;index=i}});
  if(index<0)return;
  idx=index;const [px,py]=plan.nodes[idx];
  drag={id:e.pointerId,x:x-px,y:y-py};canvas.setPointerCapture(e.pointerId);refresh();
 };
 canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const [x,y]=position(e),p=plan.nodes[idx],step=e.shiftKey?1:5;
  const a=limit(Math.round((x-drag.x)/step)*step,-1000,1000);
  const b=idx<2?0:limit(Math.round((y-drag.y)/step)*step,115,800);
  if(a===p[0]&&b===p[1])return;
  if(!drag.marked){mark();drag.marked=true}
  p[0]=a;p[1]=b;refresh();
 };
 canvas.onlostpointercapture=()=>{drag=null};
 $('layoutSave').onclick=()=>{
  try{
   const v=saveTrack(plan);activate(v.id);$('modal').close();
  }catch(e){status(e.message,true)}
 };
 $('layoutExport').onclick=()=>{
  const a=document.createElement('a');
  a.download=plan.name+'.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(plan,null,2)],{type:'application/json'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 $('layoutImport').onclick=()=>$('layoutFile').click();
 $('layoutFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
   if(file.size>16384)throw Error('Максимальный размер файла 16 КБ.');
   const imported=readLayout(JSON.parse(await file.text()));
   mark();reset(imported);
  }catch(e){status(e instanceof SyntaxError?'Не удалось прочитать файл JSON.':e.message,true)}
 };
 function library(){
  const v=current();
  $('layoutWarning').hidden=true;
  $('deleteLayout').textContent='Удалить';confirm=false;
  $('editLayout').hidden=$('deleteLayout').hidden=!v.plan;
  const list=$('venueOptions');list.replaceChildren();
  for(const item of venues){
   if(item.guest)continue;
   const b=document.createElement('button'),course=circuit(item.id);
   const w=course.halfWidth,h=course.halfDepth;
   const pts=course.road.filter((p,i)=>i%6===0).map(p=>p.x.toFixed(3)+','+p.z.toFixed(3)).join(' ');
   b.dataset.id=item.id;b.setAttribute('aria-pressed',v.id===item.id);
   b.innerHTML='<svg><polygon/></svg><span><b></b><small></small></span><em></em>';
   b.querySelector('svg').setAttribute('viewBox',[-w,-h,2*w,2*h].join(' '));
   b.querySelector('polygon').setAttribute('points',pts);
   b.querySelector('b').textContent=item.city+' · '+item.name;
   b.querySelector('small').textContent=item.address+' · '+metres(item.length);
   b.querySelector('em').textContent=item.plan?'Своя':item.points?'Эскиз':'Паспорт';
   b.onclick=()=>{activate(item.id);$('modal').close()};
   list.append(b);
  }
  panel('venues');
 }
 $('layoutBack').onclick=library;
 $('location').onclick=library;
 $('createLayout').onclick=()=>open(template());
 $('editLayout').onclick=()=>open(current().plan);
 $('deleteLayout').onclick=()=>{
  if(!confirm){confirm=true;$('deleteLayout').textContent='Точно удалить?';return}
  const id=current().id;
  try{
   // Switch before dropping the cached mesh so lane selection can still be resolved.
   activate('ufa');removeTrack(id);library();
  }catch(e){
   activate(id);$('layoutWarning').textContent=e.message;$('layoutWarning').hidden=false;
  }
 };
}
