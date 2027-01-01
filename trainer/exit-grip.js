// The forward force request and the residual wheel speed are different
// signals. Record the former at the force evaluation, without trying to
// infer it from a speed difference that decays after lifting the trigger.
export function gripTimeline(report,spin,end){
 const bursts=[];
 for(const [i,n] of report.request.entries()){
  if(n>1){
   if(i&&report.request[i-1]>1)bursts.at(-1).last=i;
   else bursts.push({first:i,last:i});
  }
 }
 // The slider runs through the skid. Neither trace extends into it.
 // Keep a single sample visible, even at either end of the slider.
 const x=i=>end?1000*i/end:0;
 const bar=bursts.map(({first,last})=>{
  const a=Math.max(0,x(first-.5)),b=Math.min(x(report.request.length-1),x(last+.5));
  return 'M'+a+' 2H'+Math.max(b,a+.01);
 }).join('');
 const {values,peak}=spin;
 let line='';
 if(peak>=0){
  const scale=22/Math.max(1,values[peak]);
  line=values.map((v,i)=>(i?'L':'M')+x(i)+' '+(29-v*scale)).join('');
  if(!end||values.length===1)line+='h.01';
 }
 return {bar,line,fill:line?line+'V29H0Z':'',starts:bursts.map(b=>b.first)};
}

export function tractionReadout(report,frame){
 if(frame>report.request.length-1)return null;
 // Same zero-order hold as the controller in filmPose. Never show a
 // fractional throttle value between two ticks of a digital trigger.
 const i=Math.floor(frame),request=report.request[i],over=request>1;
 const percent=Math.round(request*100);
 return {motor:Math.round(report.power[i]*100)+'%',over,
  traction:(over&&percent===100?'>100':percent)+'%'};
}
