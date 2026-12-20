import {productionFrameClass,hawkClass} from './frame-family.js';
import {juniorSpindle} from './fr4.js';
import {drives} from './drive.js';

// Slot Racing Shop. Width and seat diameter in mm, mass per PAIR in g.
// Only 'measured' entries have a published mass. Other weights, cone depths,
// dynamic characteristics and the sponge density are club estimates.
const rim=(code,name,diameter,width,grams,material,measured=false,offset=false)=>
 ({code,name,diameter,width,grams,material,measured,offset});
const small=[
 rim('bsv105','BSV',10.5,16,2.01,'plastic',true),
 rim('sk105','S&K',10.5,16,1.6,'plastic',true),
 rim('bsv95','BSV',9.5,16,1.55,'plastic'),
 rim('dural11','BSV',11,16,2.6,'dural',false,true),
 rim('t203','JK T203N',12,15.3,2.15,'plastic',false,true)
];
export const rims={
 prod32:[rim('t205','JK T205N',10.5,15.3,1.91,'plastic',false,true),...small],f132:small,
 prod24:[
  rim('bsv105','BSV',10.5,20,2.37,'plastic',true),
  rim('jk95','JK R3T',9.5,20,1.85,'carbon'),
  rim('bsv102','BSV',10.2,20,2.05,'plastic'),
  rim('jk11','JK R3I',11,20,2.5,'plastic')
 ],
 es32:[
  rim('bsv105','BSV',10.5,16,1.81,'plastic'),
  rim('bsv95','BSV',9.5,16,1.34,'plastic'),
  rim('b52','B52',10.2,16,.97,'magnesium',true),
  rim('offset','BSV',10.2,16,1.43,'plastic',false,true),
  rim('bsv11','BSV',11,16,1.98,'plastic')
 ],
 g7:[
  rim('plain','Koford M472P',12.7,20.2,1.6,'magnesium'),
  rim('sk105','S&K',10.5,20.2,1.7,'plastic',true),
  rim('bsv95','BSV',9.5,20,1.61,'plastic')
 ],
 es24:[
  rim('sk105','S&K',10.5,20.2,1.7,'plastic',true),
  rim('bsv95','BSV',9.5,20,1.61,'plastic'),
  rim('b52','B52',10.2,20,1.38,'magnesium',true),
  rim('sk11','S&K',11,20,1.86,'plastic',true)
 ]
};
rims.junior24=rims.prod24;
rims.junior32=rims.prod32;
export const materials={plastic:'пластик',carbon:'углеволокно',magnesium:'магний',dural:'дюралюминий'};
export const freshClearance=.8;
export function factoryRadius(id){
 const d=drives[id];
 return d.radius*d.scale*1000;
}
export function outerRadius(id,clearance=freshClearance){
 return factoryRadius(id)+(clearance-freshClearance);
}
// The axle mounts stay put. True both tyres to set the rear ride height.
// The default stays first for saved cars. The workshop displays sorted values.
export const cuts=[freshClearance,...Array.from({length:21},(_,i)=>(8+i)/20).filter(v=>v!==freshClearance)];
export const treatments=['normal','dry','sticky'];
export function wheelChoices(id){
 const names=rims[id].map(r=>r.name+'  Ø '+String(r.diameter).replace('.',',')+(r.offset?' · сдвиг':''));
 return {
  rim:['Диск задней оси',rims[id].map(r=>r.code),names],
  clearance:['Диаметр после проточки, мм',cuts,cuts.map(c=>(2*outerRadius(id,c)).toFixed(2).replace('.',',')+(c===freshClearance?' · штатный':''))],
  compound:['Жёсткость шин',['stock','soft','hard'],['Средняя','Мягкая','Жёсткая']],
  treatment:['Пропитка',treatments,['Обычная','Без пропитки','Цепкая']]
 };
}
const inner={g7:19.90,junior24:19.90,prod24:19.90,es24:19.90,es32:15.33,prod32:14.94,junior32:14.94,f132:17.0};
function foamMass(r,R){
 const hub=r.diameter/2;
 return 2*Math.PI*(R*R-hub*hub)*r.width*.00021;
}
export function pairInertia(r,R){
 const hub=r.diameter/2;
 // Two annular foam cylinders. The majority of rim mass sits in the barrel.
 return r.grams*.72*hub*hub+foamMass(r,R)*(R*R+hub*hub)/2;
}
function pair(r,R){
 return {mass:r.grams+foamMass(r,R),equivalent:pairInertia(r,R)/(R*R)};
}
// Nominal metric catalogue sizes. The same bushes and spindle diameter
// are used on both scales. Rim offset cannot shorten a solid axle.
const b1300=Object.freeze({name:'VITULA B1300',bore:2.36,od:4.76,length:2.4});
const spindle=(name,length)=>Object.freeze({name,length,bush:b1300});
const a9=spindle('JK A9',50),a1=spindle('JK A1',55);
export function productionAxle(id){
 return productionFrameClass(id)?hawkClass(id)?a9:a1:null;
}
// Slot Racing Shop lists M639 as 55 mm in its current product title.
// Bare chassis are sold without bearings. These are the game's builds,
// not a requirement of the frame maker or of the ES rules.
const grw=shield=>Object.freeze({name:shield?'GRW SSF682-ZZ':'GRW SSF682',
 bore:2,od:5,length:shield?2.3:1.5,shield,balls:7,lip:.34});
const euro=shield=>Object.freeze({name:'Koford M639',length:55,bearing:grw(shield)});
const es32=euro(false),es24=euro(true);
export const euroAxle=id=>id==='es32'?es32:id==='es24'?es24:null;
// 3/32-inch builds. Nominal metric sizes from the Russian catalogue.
// The two 0.060" ID Koford blanks differ by 1/8". Overall F length,
// ball count, widths, M235 OD, cuts and flange dimensions are estimates.
const support=(name,shield)=>Object.freeze({name:'Koford '+name,bore:2.36,od:4.76,
 length:shield?1.98:1.55,lip:.30,balls:8,shield,estimated:true});
const mid=Object.freeze({name:'Mid America MID520CF',length:57.15,
 bearing:support('M633',true),flats:[[0,8.4]],depth:.19});
const open=support('M235',false);
const wingShaft=(code,length)=>Object.freeze({name:'Koford '+code,length,channel:1.52,
 bearing:open,flats:[[-22.6,2.8],[16.93,2.05],[22.6,2.8]],depth:.13});
const long=wingShaft('M697F',53),short=wingShaft('M697N',53-25.4/8);
function raceAxle(id,frame){
 if(id==='junior24')return juniorSpindle;
 if(id==='f132')return mid;
 if(id==='g7')return frame==='narrow'?short:long;
 return null;
}
export function wheelKit(id,setup){
 const family=rims[id],rim=family.find(r=>r.code===setup?.rim)??family[0];
 const R=outerRadius(id,setup?.clearance),ref=factoryRadius(id);
 const stock=pair(family[0],ref),fresh=pair(rim,R);
 const wall=R-rim.diameter/2,compression=wall/(ref-family[0].diameter/2)-1;
 const spindle=productionAxle(id)??euroAxle(id)??raceAxle(id,setup?.frame);
 return {rim,wall,radius:R,...(spindle?{solid:!spindle.channel,bushings:!!spindle.bush,spindle}:{}),
  axle:id.startsWith('es')?2:2.36,
  edge:inner[id]+rim.width,offset:inner[id]+rim.width/2,
  grams:fresh.mass-stock.mass,inertia:fresh.equivalent-stock.equivalent,
  ratio:ref/R,grip:1+.018*compression+.17*(rim.width/family[0].width-1)};
}
