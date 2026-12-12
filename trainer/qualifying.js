// Best Qual. column in milliseconds, Ufa SYuT, December 2024.
// The lane is unknown. These times are for comparison only.
export const qualifyingMs={es32:3872,prod24:4228,f132:4570};

const seconds=ms=>(ms/1000).toFixed(3).replace('.',',')+' с';
export function comparison(id,lap){
 const best=qualifyingMs[id];
 if(!best)return null;
 const result={best:seconds(best),gap:'',faster:false};
 if(!lap)return result;
 if(!lap.valid)return {...result,gap:'Сход'};
 const delta=Math.round(lap.time*1000)-best;
 result.gap=(delta<0?'−':delta>0?'+':'')+seconds(Math.abs(delta));
 result.faster=delta<0;
 return result;
}
