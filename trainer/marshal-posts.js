import {pilotStation} from './lanes.js';

// Russian rules §5.1.3. Plan once in the coordinate system of the deck,
// so every slot sees the same post even in a turn or on a reversed layout.
// Rounded hundredths of the original trace with at least two unassisted
// deslots, outside stop zones. See post-sweep.mjs, seed 2591. These are
// simulator observations, not measured accident rates at the clubs.
const bends={
 ufa:[[4,5],[5,5],[9,4],[24,4],[41,4],[51,4],[52,6],[69,12],[70,16],[71,2],[72,2],[82,11],[90,3],[91,5],[92,3],[93,2]],
 orsk:[[19,8],[20,11],[28,4],[29,6],[36,2],[44,5],[77,4],[85,7],[92,2],[95,13],[96,17]],
 anaconda:[[6,2],[7,2],[9,3],[13,4],[18,8],[19,2],[30,9],[32,5],[33,2],[50,3],[62,6],[63,6],[69,10],[70,2],[79,3],[80,4],[81,7],[84,2]],
 kuznetsk:[[14,2],[23,2],[24,7],[40,5],[43,2],[44,2],[47,10],[48,6],[65,3],[66,3],[67,4],[82,3],[90,12],[91,15]],
 umelets:[[18,5],[50,6],[51,2],[55,2],[60,3],[61,3],[68,5],[88,4],[89,13],[90,2]],
};
const cache=new WeakMap();
const sq=x=>x*x;
const circle=d=>Math.min(Math.abs(d),1-Math.abs(d));
export const postOffset=.213,postRadius=.19;
export const travel=(course,u)=>course.reverse&&u>0?1-u:u;

export function marshalPosts(course){
 if(cache.has(course))return cache.get(course);
 const {road,lanes,length,halfDeck}=course,n=road.length;
 const left=pilotStation(course,0),right=pilotStation(course,lanes-1);
 const step=Math.max(1,Math.round(n*.12/length));
 const delta=Math.max(1,Math.round(n*.23/length));
 const at=i=>road[(i+n)%n];
 const samples=[],candidates=[];
 // A cell spans more than the half-width and the largest free radius.
 // Only test the surrounding nine cells, including the other bridge deck.
 const cell=halfDeck+.32,bins=new Map(),bin=(x,z)=>Math.floor(x/cell)*65536+Math.floor(z/cell);
 for(const p of road){
  const key=bin(p.x,p.z);
  if(!bins.has(key))bins.set(key,[]);
  bins.get(key).push(p);
 }
 function clear(x,z,r){
  if(z>left.z-.13-r&&Math.abs(z-left.z)<.86+r&&x>left.x-.27-r&&x<right.x+.27+r)return false;
  const d2=sq(halfDeck+r);
  const key=bin(x,z);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const row=bins.get(key+i*65536+j);
   if(row)for(const p of row)if(sq(p.x-x)+sq(p.z-z)<d2)return false;
  }
  return true;
 }
 for(let i=0;i<n;i+=step){
  const p=road[i],a=at(i-delta),b=at(i+delta);
  const turn=a.nx*b.nz-a.nz*b.nx;
  const k=Math.abs(turn)*n/(2*delta*length);
  const u=i/n;
  if(k>.06)samples.push({u,weight:Math.min(1.5,k),covered:0});
  if(circle(u)*length<.45)continue;
  for(const side of [-1,1]){
   const nx=p.nx*side,nz=p.nz*side;
   const x=p.x+(halfDeck+postOffset)*nx,z=p.z+(halfDeck+postOffset)*nz;
   if(!clear(x,z,postRadius))continue;
   const open=clear(x+.19*nx,z+.19*nz,.31);
   const outside=turn*side<0;
   candidates.push({i,u,x,z,y:p.y,nx,nz,k,open,outside});
  }
 }
 // Prefer the outside of a bend and leave room behind the sign. Cover
 // remaining bends before doubling up on a long, sweeping turn.
 // A cluster of four incidents weighs about as much as a metre of
 // tight bend. Custom layouts rely only on their own geometry.
 if(!course.plan)for(const [centile,hits] of bends[course.id]??[]){
  samples.push({u:centile/100,weight:4*Math.sqrt(hits),covered:0});
 }
 // Keep markers separately selectable on the 520-unit plan, even
 // when an editor track extends well beyond the club dimensions.
 const separation=Math.max(.8,31*Math.max(2*course.halfWidth/480,2*course.halfDepth/186));
 const posts=[],range=Math.min(2.5,.35*length/lanes);
 const weight=(p,s)=>Math.max(0,1-sq(circle(p.u-s.u)*length/range));
 for(let j=0;j<lanes;j++){
  let best,score=-1;
  for(const p of candidates){
   let spacing=Infinity;
   for(const q of posts)spacing=Math.min(spacing,sq(q.x-p.x)+sq(q.z-p.z));
   if(spacing<.45**2)continue;
   const gap=posts.reduce((r,q)=>Math.min(r,circle(q.u-p.u)*length),length/lanes);
   let gain=0;
   for(const s of samples)gain+=s.weight*Math.max(0,weight(p,s)-s.covered);
   const value=(gain+.12)*(.55+.45*Math.min(1,p.k*2))*(p.open?1:.4)*
    (p.outside?1:.64)*Math.min(1,gap/(.55*length/lanes));
   // Relax plan spacing only if there is no other free turn.
   const rank=value*(spacing>=separation**2?1:spacing>=.8**2?1e-6:1e-12);
   if(rank>score){best=p;score=rank}
  }
  if(!best)break;
  posts.push(best);
  for(const s of samples)s.covered=Math.max(s.covered,weight(best,s));
 }
 posts.sort((a,b)=>travel(course,a.u)-travel(course,b.u));
 posts.forEach((p,i)=>p.number=i+1);
 cache.set(course,posts);
 return posts;
}

// Distance along the centreline, not across the floor. Two arms of a
// hairpin or the upper and lower decks can occupy the same screen space.
export function nearestPost(course,u){
 const posts=marshalPosts(course);
 return posts.length?posts.reduce((a,b)=>circle(b.u-u)<circle(a.u-u)?b:a):null;
}
