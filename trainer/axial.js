import {hawkClass,canDriveClass,salon12} from './frame-family.js';
// Bearing envelope in mm. Free space and shim sizes in integer microns.
// Stations are measured from the magnetic centre, not from either cap.
const bearings={
 p2015:['ProSlot PS-2015',2,5,1.5,'bush'],
 m509:['Koford M509',2,5,1.5,'bush',true],
 grw:['GRW SSF682',2,5,1.5,'open',true],
 zz:['GRW SS682-ZZ',2,5,2.3,'shield'],
 d607:['Dubick 607',2,5,2.3,'shield',true],
 d605:['Dubick 605',2,5,2.5,'open'],
 d606:['Dubick 606',2,6,2.3,'open'],
 mini:['Открытый',1.5,4,1.2,'open'],
 m763:['Koford M763',1.5,4,2,'open'],
 m764:['Koford M764',1.5,5,2.6,'open'],
 slim:['Штатная опора',1.25,4,1.2,'open']
};
const labels={bush:'бронза',open:'открытый',shield:'закрытый'};
const kinds={bush:1,open:.65,shield:.78};
const spacers={76:'Koford M266',100:'Cahoza 36',180:'Cahoza 37',254:'Slick 7 SL7-108',300:'Cahoza 38'};
const number=n=>String(n).replace('.',',');
export const axialKeys=['coverSeat','driveSeat','coverShim','driveShim'];
function catalogue(id,s){
 if(s.drive==='bldc'||id==='f132'&&s.frame==='mack')return null;
 const prod=canDriveClass(id)||salon12(id,s.frame),hawk=hawkClass(id);
 const bore=prod?2:Number(s.shaft)||1.5;
 // The M735 build uses 5 mm carriers. The M764 is a documented
 // 1.5 mm shaft alternative, not a relabelled M637. Keep old M283
 // seat indices unchanged in SC54 and in saved setups.
 const wing=id==='g7'&&s.rotor==='g485';
 const list=wing?(bore===2?['d605','grw','zz','d607']:['m764']):bore===2?(prod?['m509','p2015','grw','zz','d607','d605','d606']:
  ['grw','zz','d605','d606','d607']):bore===1.25?['slim']:['mini','m763','m764'];
 // Fit carriers to the same thrust datum. A wider bearing protrudes
 // further out of the housing. Do not subtract its width a second time.
 // The Hawk brush is closer to one end of the commutator.
 const a=hawk?135:200,b=hawk?250:200;
 const sizes=bore===2?[0,76,100,180,254,300]:[0,50,100,150,200,250];
 return {list,bore,a,b,sizes};
}
function bearing(k){
 const [name,bore,od,width,kind,flange=false]=bearings[k];
 return {key:k,name,bore,od,width,kind,flange};
}
function washer(n,bore){
 return n?(bore===2?spacers[n]:'Под вал '+number(bore))+' · '+number(n/1000)+' мм':'Без шайбы';
}
const read=(list,n)=>list.includes(+n)?+n:0;
export function axialOptions(id,s={}){
 const c=catalogue(id,s);if(!c)return {};
 const {list,bore,a,b,sizes}=c;
 const name=list.map(k=>{
  const r=bearing(k);
  return r.name+' · '+number(bore)+'×'+r.od+' × '+number(r.width)+(r.kind==='open'?'':' · '+labels[r.kind]);
 });
 const space=a+b-read(sizes,s.coverShim);
 const options=(label,values)=>[label,values,values.map(v=>washer(v,bore))];
 return {
  coverSeat:['Опора в крышке',list,name],driveSeat:['Опора в стакане',list,name],
  coverShim:options('Шайба у коллектора',sizes),
  driveShim:options('Шайба у трибки',sizes.filter(v=>space-v>=20))
 };
}
export function axialKit(id,s={}){
 const c=catalogue(id,s);if(!c)return null;
 const {list,bore,a,b,sizes}=c;
 const seat=k=>bearing(list.includes(k)?k:list[0]);
 const cover=seat(s.coverSeat),drive=seat(s.driveSeat);
 const left=read(sizes,s.coverShim),right=read(sizes.filter(v=>a+b-left-v>=20),s.driveShim);
 const lo=left-a,hi=b-right;
 // The core must stay between both stops even if one of them
 // extends past the centre of the field. Positive is towards the pinion.
 const shift=Math.max(lo,Math.min(hi,0)),play=hi-lo;
 const modified=!!(left||right||cover.key!==list[0]||drive.key!==list[0]);
 const slip=(kinds[cover.kind]+kinds[drive.kind])/2-kinds[bearings[list[0]][4]];
 const pressure=Math.abs(shift)/100;
 return {bore,cover,drive,a,b,left,right,lo,hi,play,shift,
  gapCover:shift-lo,gapDrive:hi-shift,slip,pressure,modified,
  coverLabel:washer(left,bore),driveLabel:washer(right,bore)};
}
export function axialLabel({axial:k},full=false){
 if(!k||!full&&!k.modified)return '';
 return (k.cover.key===k.drive.key?'2 × '+k.cover.name:k.cover.name+' / '+k.drive.name)+
  (k.left||k.right?' · '+k.left+' / '+k.right+' мкм':'')+' · люфт '+number(k.play/1000)+' мм';
}
// A hot shaft consumes some free travel. The effect of differential
// expansion is estimated for a small steel rotor, in microns per kelvin.
export const hotPlay=(k,temp)=>k.play-.22*Math.max(0,temp-22);
export function thrust(k,temp){
 if(!k||!k.modified)return 0;
 const tight=Math.max(0,1-hotPlay(k,temp)/45);
 return k.pressure+Math.min(2,tight*tight);
}
// Stock bearing drag is already included in the reference motor curve.
// Apply the change only. Thrust opposes motion, including free coasting.
export function bearingDrag(car,v,temp=22){
 const k=car.kit?.axial;
 return k?.modified?(.072*k.slip+.092*thrust(k,temp))*v:0;
}
