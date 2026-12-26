// Observe one deliberate stroke. A pad may reuse its arrays, so the
// released positions must be scalar copies. Ignore the button that started
// the search until it has been released (e.g. A on a standard controller).
export function learnTrigger(pad,start){
 const axes=pad.axes.slice();
 const buttons=pad.buttons.map(b=>b.value>.1?null:b.value);
 let target;
 return (next,now)=>{
  if(now-start>=15000)return {error:'timeout'};
  if(next.axes.length!==axes.length||next.buttons.length!==buttons.length)return {error:'signal'};
  let returned=false;
  function observe(channel,zero,value){
   if(!Number.isFinite(value)||!Number.isFinite(zero))return 'signal';
   const distance=Math.abs(value-zero);
   if(target?.channel===channel){
    const stroke=target.peak-zero;
    if((value-zero)*Math.sign(stroke)<-.1)return 'ambiguous';
    if(distance>Math.abs(stroke))target.peak=value;
    returned=distance<=.05;
   }else if(distance>=.25){
    if(target)return 'ambiguous';
    target={channel,zero,peak:value};
   }
  }
  for(const [i,zero] of axes.entries()){
   const error=observe('a'+i,zero,next.axes[i]);
   if(error)return {error};
  }
  for(const [i,zero] of buttons.entries()){
   const value=next.buttons[i].value;
   if(zero===null){
    if(value<=.05)buttons[i]=value;
    continue;
   }
   const error=observe('b'+i,zero,value);
   if(error)return {error};
  }
  return {target,returned};
 };
}
