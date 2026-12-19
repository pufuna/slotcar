// Koford 2026, pp. 8–9. The dimensions below are nominal, before
// grinding. .250 magnets cover the .240 short stack. The catalogue
// does not specify the final height of every individual ground piece.
function blank(arm,count){
 const small=arm.name==='M275M-E',short=arm.name==='M255F-E';
 if(small){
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
 // The G7 options have two poles with ten or twelve cards per pole.
 // Small relative flux and eddy loss corrections are estimates.
 if(arm.name.startsWith('M199SAW')){
  const n=count===24?24:20;
  return {code:'M283-'+n+'-350',can:'CNC .480',count:n,shares:Array(n/2).fill(2/n),
   height:.480*25.4,length:.350*25.4,gain:n===24?1.008:1,loss:n===24?.977:1};
 }
 const [code,can,height,weights=Array(count/2).fill(1)]=blank(arm,count);
 const sum=weights.reduce((a,b)=>a+b,0);
 const shares=weights.map(w=>w/sum);
 const centre=shares.length>1&&shares.length%2?shares[(shares.length-1)/2]:0;
 const split=Math.log2(count/6);
 const gain=1+.016*split+.10*(height/.480-1)+.018*(centre-1/3);
 const loss=1-.054*split+.32*(1-height/.480);
 return {code,can,shares,count,height:height*25.4,length:(arm.name==='M255F-E'?.250:.300)*25.4,gain,loss};
}

export function fieldLabel({kit,setup}){
 const f=kit.field;
 const mm=value=>value.toFixed(2).replace('.',',')+' мм';
 return [f.code??'Клубная сборка',f.can,'2 × '+f.count/2,'длина '+mm(f.length),'зазор '+mm(setup.airGap)].filter(Boolean).join(' · ');
}
