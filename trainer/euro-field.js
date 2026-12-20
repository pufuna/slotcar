// Koford 2026, pp. 8–9. The dimensions below are nominal, before
// grinding. .250 magnets cover the .240 short stack. The catalogue
// does not specify the final height of every individual ground piece.
const is456=arm=>Math.abs(arm.diameter-.456*25.4)<1e-6;
function blank(arm,count){
 if(arm.zhb)return ['ZHB 12M','ZHB',.450];
 const small=arm.name==='M275M-E',short=arm.name==='M255F-E';
 if(small){
  if(is456(arm))return [count===4?'M277EQ-300':'M277ES-300','M728',.430];
  if(count===4)return ['M277FQ-300','M496',.400];
  if(count===6)return ['M277FQ-300 + A300','M496',.450,[4,1,4]];
  return [null,null,.450];
 }
 const size=short?'250':'300',can=short?'M652':'M728';
 switch(count){
  case 2:return ['M277ET-'+size,can,.430];
  case 4:return ['M277RQ'+size,'M521',.480];
  case 6:return ['M277B6-'+size,'M521',.480,[1,1,1]];
  case 10:return ['M277EP-'+size+' + EA',can,.430,[166,53,53,53,166]];
  case 16:return [short?null:'M277EO-300 + EA',short?null:can,.430,[83,53,53,53,53,53,53,83]];
  case 24:
   // For E24 keep ten .027 centre cards. Split the remaining height
   // using the relative widths of the two outer blanks EP and EO.
   return short?['M277E32-250','M729',.430]:
    ['M277E24-300','M728',.450,[120,...Array(10).fill(27),60]];
  default:return [null,null,.450];
 }
}

// Two fixed poles, regardless of how many pieces make up each one.
// The modelled differences are relative to the stock six-piece build.
// Heat and torque coefficients are estimates, not supplier measurements.
export function euroField(arm,count){
 // Koford race results pair .485 arms with a .620 M735 can and
 // 28 pieces. The M283s specify .490 arms and a .480 CNC housing.
 // Use the M471I as a dimensional reference for the latter. The
 // exact ground profile of either assembled system is unpublished.
 if(arm.name.startsWith('M199SAW')){
  const light=arm.name==='M199SAW · Ø .485';
  const n=light?28:count===24?24:20;
  const height=light?.465:.480;
  // M277NN .032" centre pieces and estimated .042" for the 20.
  // Leave the remaining height to a pair of wider outer pieces.
  const cards=n/2-2,centre=(n===20?.042:.032)/height,tip=(1-cards*centre)/2;
  return {code:light?'Open · 28 сегм.':'M283-'+n+'-350',can:light?'M735':'M471I',
   count:n,shares:[tip,...Array(cards).fill(centre),tip],
   height:height*25.4,length:.350*25.4,
   // Estimate the shorter pole face and the reduction in eddy losses
   // from extra seams. Keep the 20/24 calibration exactly as before.
   gain:light?1.016*(.465/.480)**.5:n===24?1.008:1,
   loss:light?.954:n===24?.977:1};
 }
 // 12M is a single 12-piece assembly, with six pieces per pole.
 if(arm.zhb)count=12;
 const [code,can,height,weights=Array(count/2).fill(1)]=blank(arm,count);
 const sum=weights.reduce((a,b)=>a+b,0);
 const shares=weights.map(w=>w/sum);
 const centre=shares.length>1&&shares.length%2?shares[(shares.length-1)/2]:0;
 const split=Math.log2(count/6);
 const gain=1+.016*split+.10*(height/.480-1)+.018*(centre-1/3);
 const loss=1-.054*split+.32*(1-height/.480);
 return {code,can,shares,count,height:height*25.4,length:(arm.name==='M255F-E'?.250:.300)*25.4,gain,loss};
}

// The manufacturer lists the FQ/A sets for .459 and .480 and the
// ES-250 singles for .456. Keep the other custom cuts on a plain pair.
export function formulaCounts(arm){
 switch(arm?.name){
  case 'M275EH':return is456(arm)?[2]:Math.abs(arm.diameter-.459*25.4)<1e-6?[2,4,6]:[];
  case 'M255F-E':return [2,4,6,10,24];
  default:return [];
 }
}
export function formulaField(arm,count){
 if(arm.name==='M275EH'&&is456(arm)&&count===2){
  return {code:'M277ES-250',can:'M652',count,shares:[1],height:.430*25.4,length:.250*25.4,gain:1,loss:1,ironLoss:1};
 }
 // Keep the original single magnet per pole, including its calibration.
 if(count===2||!formulaCounts(arm).includes(count))return null;
 // Same two poles. Model a small change per doubling of the number
 // of pieces. These relative corrections are not catalogue data.
 const split=Math.log2(count/2);
 const factors={gain:1+.008*split,loss:1,ironLoss:1-.027*split};
 if(count===10||count===24)return {...euroField(arm,count),...factors};
 const quad=count===4;
 return {code:quad?'M277FQ250':'M277FQ250 + A250',can:null,count,
  shares:quad?[.5,.5]:[4/9,1/9,4/9],height:(quad?.400:.450)*25.4,length:.250*25.4,...factors};
}

export function fieldLabel({kit,setup,id}){
 const f=kit.field;
 const mm=value=>value.toFixed(2).replace('.',',')+' мм';
 return [f.code??'Клубная сборка',f.can,'2 × '+f.count/2,id?.startsWith('es')||id==='g7'?'высота '+mm(f.height):null,'длина '+mm(f.length),'зазор '+mm(setup.airGap)].filter(Boolean).join(' · ');
}

// Koford 2026 pp. 5, 8–9. The ground M728 and M729 use a .012" wall.
// The M521 wall, old M496 seat and M652 bore are estimates. Keep an
// unlisted build distinct even if it shares a nominal diameter.
export function euroHousing(pack){
 const type=pack.can;
 if(type==='M471I'||type==='M735'){
  const inside=(type==='M735'?.620:.630)*25.4/2,wall=.015*25.4;
  return {inside,wall,height:pack.height,outside:inside+wall,known:true};
 }
 const known=type==='M728'||type==='M729';
 const bore=type==='ZHB'?.577:type==='M521'?.630:type==='M496'?.615:.578;
 const height=type==='M728'||type==='M496'?.450*25.4:pack.height;
 // Slot Racing Shop lists the M652 outside diameter as .620".
 const inside=bore*25.4/2,wall=type==='M652'?.620*25.4/2-inside:.012*25.4;
 return {inside,wall,height,outside:inside+wall,known,...(type==='ZHB'?{knownBore:true}:{})};
}
