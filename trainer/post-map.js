import {marshalPosts,travel,nearestPost} from './marshal-posts.js';
import {paletteIndex,stripeColor} from './lanes.js';
import {laneNumber} from './track.js';
import {groupName} from './competition.js';

const darkInk=(number,lanes)=>[1,3,5].includes(paletteIndex(number,lanes));

// §§2.6.5–6. In a Russian series group A races last. TimedHeat still
// owns the finishing grid even after the series has seeded a new round.
export function marshalDuty(heat,group){
 const {grids,series,round}=heat,n=heat.player.course.lanes;
 if(!series.config.russian||heat.qual||heat.trial||!heat.results||round!==n-1)return null;
 const pilots=Array(n).fill(null);
 for(const s of grids[group])pilots[laneNumber(s.index,s.course)-1]=series.pilots[s.pilotId];
 return {pilots,next:grids.length>1?(group+grids.length-1)%grids.length:null,
  own:pilots.findIndex(p=>p?.id===0)+1};
}

const $=id=>document.getElementById(id);
const svg='http://www.w3.org/2000/svg';
function draw(course,duty){
 const posts=marshalPosts(course),panel=$('postDiagram');
 const width=520,scale=Math.min(480/(2*course.halfWidth),186/(2*course.halfDepth));
 const height=Math.max(135,Math.ceil(2*course.halfDepth*scale)+46);
 const project=({x,z})=>[width/2+x*scale,height/2+z*scale];
 const map=document.createElementNS(svg,'svg');
 map.setAttribute('viewBox','0 0 '+width+' '+height);
 map.setAttribute('aria-hidden','true');
 panel.replaceChildren(map);
 const path=(line,color,w,dash='')=>{
  const p=document.createElementNS(svg,'path');
  for(const [k,v] of Object.entries({d:line,stroke:color,'stroke-width':w,fill:'none',
   'stroke-linejoin':'round','stroke-dasharray':dash||'none'}))p.setAttribute(k,v);
  map.append(p);
 };
 const points=course.road.filter((_,i)=>i%4===0).map(p=>project(p).map(c=>c.toFixed(1)).join(' '));
 const line='M'+points.join('L')+'Z';
 path(line,'#151c24',18);path(line,'#797f84',14);path(line,'#b8bcc0',1.35,'4 4');
 const selected=document.createElementNS(svg,'path');
 selected.setAttribute('fill','none');selected.setAttribute('stroke','#ffc858');
 selected.setAttribute('stroke-width','5');selected.setAttribute('stroke-linecap','round');
 map.append(selected);
 const p=course.road[0],[x,z]=project(p);
 path('M'+(x-10*p.nx)+' '+(z-10*p.nz)+'l'+(20*p.nx)+' '+(20*p.nz),'#ff6751',3);
 const sign=course.reverse?-1:1;
 const arrow=document.createElementNS(svg,'path');
 arrow.setAttribute('fill','#fff');
 arrow.setAttribute('d','M0 -5L10 0L0 5Z');
 arrow.setAttribute('transform','translate('+x+' '+z+') rotate('+Math.atan2(-p.nx*sign,p.nz*sign)*180/Math.PI+') translate(5 0)');
 map.append(arrow);
 const buttons=[];
 function select(number){
  const mark=posts[number-1],who=duty?.pilots[number-1];
  for(const [i,b] of buttons.entries())b.setAttribute('aria-pressed',i===number-1);
  // Highlight the section served by this post, including a wrap at the line.
  const pieces=[];
  for(let i=0;i<points.length;i++){
   if(nearestPost(course,i/points.length)===mark)pieces.push('M'+points[i]+'L'+points[(i+1)%points.length]);
  }
  selected.setAttribute('d',pieces.join(''));
  const sector=Math.round(travel(course,mark.u)*100)%100;
  $('postInfo').textContent='Пост '+number+' · '+(duty?(who?who.name+(who.id===0?' (вы)':''):'Свободен')+' · ':'')+
   'около '+sector+' % круга';
 }
 for(const p of posts){
  const [x,z]=project(p),b=document.createElement('button'),n=p.number;
  b.type='button';b.textContent=n;
  b.setAttribute('aria-label','Пост '+n);
  b.style.left=100*x/width+'%';b.style.top=100*z/height+'%';
  b.style.background=stripeColor(n,course.lanes);
  b.style.color=darkInk(n,course.lanes)?'#17191e':'#fff';
  b.onclick=()=>select(n);
  buttons.push(b);panel.append(b);
 }
 select(duty?.own||(duty?duty.pilots.findIndex(Boolean)+1:1));
}

export function postMap(heat,group){
 const toggle=$('postToggle'),panel=$('postPanel');
 const course=heat.player.course;
 const enabled=heat.series.config.russian&&!heat.qual&&!heat.trial&&marshalPosts(course).length===course.lanes;
 toggle.hidden=!enabled;
 if(!enabled){
  panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.onclick=null;return;
 }
 const duty=marshalDuty(heat,group);
 toggle.textContent='Посты маршалов'+(duty?.own?' · ваш пост '+duty.own:'');
 const show=open=>{
  toggle.setAttribute('aria-expanded',open);
  panel.hidden=!open;
  if(!open)return;
  const next=duty?.next;
  $('postHint').textContent=next!=null?
   'Группа '+groupName(group)+' обслуживает группу '+groupName(next)+'. Номер поста совпадает с последней дорожкой.':
   heat.grids.length===1?'Одна группа. Для обслуживания заезда нужны свободные маршалы.':
   'Номер поста определяется по последней дорожке серии. Выберите пост на схеме.';
  draw(course,duty);
 };
 toggle.onclick=()=>show(panel.hidden);
 show(toggle.getAttribute('aria-expanded')==='true');
}
