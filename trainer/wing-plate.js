import {wingFrame,wingPivot,railAt,wingAxle,tailHeight} from './wing-spec.js';

// The G7 chassis is a single aluminium blank with two long windows.
// Coordinates from Koford's Wide Rail Xtra, M736F and M531R photographs.
// The V joints and front ears are part of the continuous cut, not bars
// superimposed on a solid floor. Local +x points towards the guide.
const other=path=>path.map(([x,z])=>[x,-z]);
const both=half=>[...half,...other(half).reverse()];
const ring=(x,y,r,n=36)=>Array.from({length:n},(_,i)=>
 [x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n)]);

export function wingCut(key){
 if(key==='m531r')return omoBlank();
 const narrow=key==='narrow',f=wingFrame(key),p=wingPivot(key);
 const spine=narrow?1.24:2.08;
 const outside=x=>railAt(f,x)+f.rail/2,inside=x=>railAt(f,x)-f.rail/2;
 const front=narrow?p-7:p+1.6,rear=narrow?-18.6:-22.3;
 const half=[[rear-.8,.46],[-32,12.41],[-54.9,12.41],[-54.9,13.43],
  [-48,13.43],[-48,14.57],[-54.9,14.57],[-54.9,15.59],[-32.5,15.59],
  [-30,28.6],[-30,37.4],[-26.65,37.4],[-26.65,outside(-26.65)]];
 if(narrow)half.push([-1,outside(-1)],[-1,36.3],[1,36.3],[1,outside(1)]);
 half.push([front-2,outside(front-2)],[front-2,37.7],[front+1.55,37.7],
  [front+1.55,27.7],[front-8.3,8.4],[front-8.4,6.6],[p-.5,5.5]);
 for(let i=0;i<10;i++){
  const a=(10-i)*Math.PI/20;
  half.push([p+5.1*Math.cos(a),5.1*Math.sin(a)]);
 }
 const cut=[[rear+3.1,spine+1],[rear+1,4.55],[-28.3,13.1],[-28.25,15],
  [-25.7,inside(-25.7)-1.4],[-24.5,inside(-24.5)],[front-3.85,inside(front-3.85)],
  [front-3.31,inside(front-3.31)-1.9],[front-12.5,6.05],[front-15.5,spine+1],
  [front-17,spine],[rear+5.8,spine]];
 const holes=[ring(p,0,2.52),cut,other(cut)];
 if(!narrow)holes.push(both([[p-5.8,.58],[p-8,2.32],[p-9.4,2.08],[p-10.4,.62]]));
 return {shape:both(half),holes};
}

// Koford M531R.JPG. Outline traced in chassis coordinates with the axle
// at -51. The small inner tabs support the horizontal wheel clips.
function omoBlank(){
 const f=wingFrame('m531r'),p=wingPivot('m531r');
 const outer=x=>railAt(f,x)+f.rail/2,inner=x=>railAt(f,x)-f.rail/2;
 const rim=[[-25.35,.61],[-35.5,12.05],[-36.6,12.47],[-54.7,12.47],
  [-54.7,13.43],[-48.25,13.43],[-48.25,14.57],[-54.7,14.57],[-54.7,15.59],
  [-38.4,15.59],[-37.42,16.28],[-26.68,38.94],[-24.22,38.94],
  [-24.22,outer(-24.22)+.38],[-23.8,outer(-23.8)],[54.1,outer(54.1)],
  [54.5,37.65],[54.5,40.44],[57.83,40.44]];
 // Two scallops on each ear, milled into the leading edge.
 for(const [x,z,r] of [[58.06,37.25,1.08],[58.74,33.2,1.03]]){
  for(let i=0;i<=12;i++){
   const a=Math.PI*i/12;
   rim.push([x-r*Math.sin(a),z+r*Math.cos(a)]);
  }
 }
 rim.push([59.39,28.96],[48.52,9.21],[48.16,8.35],[48.23,7.14],
  [48.84,6.12],[49.7,5.46],[50.91,5.14],[p,5.14]);
 for(let i=1;i<15;i++){
  const a=i*Math.PI/30;
  rim.push([p+5.14*Math.sin(a),5.14*Math.cos(a)]);
 }
 const port=[[-22.12,2.1],[-22.84,2.39],[-33.27,12.87],[-33.88,13.85],
  [-33.9,14.87],[-33.55,15.96],[-27.55,30.77],[-26.19,30.77],[-25.57,32.74],
  [-24.8,inner(-24.8)],[43.9,inner(43.9)],[44.84,inner(44.84)-.4],
  [45.44,32.62],[46.13,32.43],[46.88,33.36],[47.56,inner(47.56)],
  [52.55,inner(52.55)],[53.59,33.67],[54.13,32.95],[54.16,31.72],
  [54.02,30.12],[37.18,3.54],[36.24,2.64],[35.02,2.14]];
 const relief=both([[p-5.62,.29],[p-7.64,1.62],[p-8.72,2.02],
  [p-9.78,1.92],[p-10.61,1.29],[p-11.02,.52]]);
 return {shape:both(rim),holes:[ring(p,0,2.52),port,other(port),relief]};
}

// Two separate sheet steel pillow blocks, with a narrow locating tenon,
// radiused crown and forward-facing solder tails. Plane x/y about the axle.
function omoPost(top,bearing,side){
 const post=[[-3.72,top],[-3.72,top-.24],[-3.15,top-.81],
  [-3.15,top-1.42],[2.5,top-1.42],[2.5,top],[side>0?13.5:11.5,top],
  [side>0?13.5:11.5,top+tailHeight],[6.88,top+tailHeight],[6.2,top+1.25],[5.98,top+2.32],
  [4.23,top+2.32],[3.58,top+3.45]];
 for(let i=0;i<=22;i++){
  const a=2*Math.PI*i/36;
  post.push([4.18*Math.cos(a),bearing+4.18*Math.sin(a)]);
 }
 post.push([-2.22,top+3.43],[-2.25,top+2.16],[-3.72,top+2.16]);
 return {shape:post,bore:ring(0,bearing,3.14),gauge:.9};
}

// The steel motor-box brace has a step on one leg. It is not a second
// straight rear axle. The two feet sit over the fork ends.
const omoBrace=[[-48.22,14.66],[-55.21,14.66],[-56.22,14.04],[-56.67,13.12],
 [-56.67,1.19],[-55.15,.12],[-55.15,-12.1],[-54.6,-14.04],[-53.63,-14.66],
 [-47.5,-14.66],[-47.5,-15.53],[-54.27,-15.53],[-55.58,-14.02],[-56.24,-12.5],
 [-56.24,-.58],[-57.75,.54],[-57.75,13.32],[-57.18,14.74],[-55.68,15.57],
 [-48.22,15.57]];


export function wingFittings(key,bearing){
 const top=.8+wingFrame(key).thickness;
 if(key==='m531r')return {
  braces:[omoBrace],posts:[-1,1].map(side=>omoPost(top,bearing,side))
 };
 const ax=wingAxle;
 const half=[[ax-6,.45],[ax-4.8,11.8],[ax-3.3,13.75],[ax+.8,13.75],
  [ax+.8,12.55],[ax-2.95,12.55],[ax-3.62,11.6],[ax-4.65,.45]];
 const shape=[[-4.36,top],[-4.36,bearing]];
 for(let i=1;i<=28;i++)shape.push([-4.36*Math.cos(i*Math.PI/28),bearing+4.36*Math.sin(i*Math.PI/28)]);
 shape.push([4.36,top]);
 const post={shape,bore:ring(0,bearing,3.14),gauge:1.06};
 return {braces:[half,other(half)],posts:[post,post]};
}

// Compare the nominal plates, pillow blocks and motor braces with M414V.
// Omit minor bevels and the masses of common hardware, tubes and solder.
// g, mm. X moment is about the rear axle, Y about the track surface.
export function wingMetal(key){
 const {thickness}=wingFrame(key),top=.8+thickness;
 const alu=.00270,steel=.00785;
 const {shape,holes}=wingCut(key),{posts,braces}=wingFittings(key,9.652);
 let grams=0,moment=0,vertical=0;
 function add(g,x,y){
  grams+=g;moment+=g*(x-wingAxle);vertical+=g*y;
 }
 function plate(loop,perArea,x0,y0){
  let area=0,mx=0,my=0;
  for(let i=0;i<loop.length;i++){
   const [x,y]=loop[i],[u,v]=loop[(i+1)%loop.length];
   const a=(x*v-y*u)/2;
   area+=a;mx+=a*(x+u)/3;my+=a*(y+v)/3;
  }
  add(Math.abs(area)*perArea,x0+mx/area,y0??my/area);
 }
 const blank=thickness*alu;
 plate(shape,blank,0,.8+thickness/2);
 for(const hole of holes)plate(hole,-blank,0,.8+thickness/2);
 const base=grams;
 for(const {shape,bore,gauge} of posts){
  const density=(key==='m531r'?steel:alu)*gauge;
  plate(shape,density,wingAxle);plate(bore,-density,wingAxle);
  if(key!=='m531r')add(6*1.42*1.08*alu,wingAxle,top-.69);
 }
 const pillars=grams-base;
 for(const brace of braces)plate(brace,steel*.72,0,top+.41);
 if(key!=='m531r')add(1.45*.78*1.05*steel,wingAxle-5.25,top+.42);
 return {grams,moment,vertical,base,pillars,brace:grams-base-pillars};
}
const wide=wingMetal('wide'),omo=wingMetal('m531r');
export const omoDelta={
 grams:omo.grams-wide.grams,moment:omo.moment-wide.moment,vertical:omo.vertical-wide.vertical
};
