import {choices,tunedProfile} from './setup.js';
import {motorTrials} from './motor-trials.js';

// A filter allows a change, including the fittings specific to that part.
// Keep the type of drive, shell, wheel cut and gear module fixed.
const groups=[
 ['frame','Шасси',['frame'],['torsion','frontBar','rearBar']],
 ['motor','Мотор',[],['unit','wire9','measuredKv','segments','timing','airGap','motor','rotor','can','arm','arm12']],
 ['contacts','Щётки',['carbon','spring','preload','shunts']],
 ['esc','Плата ESC',['board','program','esc','escBrake','escAuto']],
 ['pinion','Трибка',['pinion']],
 ['spur','Шестерня',['spur']],
 ['rims','Диски',['rim']],
 ['rubber','Резина',['compound','treatment']],
 ['lead','Балласт',['ballast'],['bias']]
];
const choicesCache=new WeakMap();
function catalogue(player,russian){
 const {id,tyres,setup,shell}=player,options=choices(id,setup);
 const list=[];
 for(const [code,title,fields,linked=[]] of groups){
  if(code==='contacts'&&setup.drive==='bldc'||code==='esc'&&setup.drive!=='bldc')continue;
  const allowed=[...fields,...linked],variants=[];
  const add=(profile,label)=>{
   if(russian&&profile.kit.issues.length)return;
   const patch={};
   for(const key of new Set([...Object.keys(setup),...Object.keys(profile.setup)])){
    if(profile.setup[key]===setup[key])continue;
    if(!allowed.includes(key))return;
    patch[key]=profile.setup[key];
   }
   if(!Object.keys(patch).length&&profile.tyres===tyres)return;
   variants.push({patch,label,tyres:profile.tyres});
  };
  if(code==='motor'){
   for(const trial of motorTrials(player,russian))add(trial.car,trial.name);
  }
  if(code==='rubber'&&id==='prod32'){
   const colour=tyres==='colour'?'black':'colour';
   add(tunedProfile(id,colour,setup,shell),colour==='colour'?'Цветная резина':'Чёрная резина');
  }
  for(const key of fields){
   if(!options[key])continue;
   const [name,values,labels]=options[key];
   for(const [i,v] of values.entries()){
    if(v===setup[key])continue;
    const profile=tunedProfile(id,tyres,{...setup,[key]:v},shell);
    if(profile.setup[key]!==v)continue;
    const text=labels?.[i]??String(v).replace('.',',');
    const caption=key==='frame'||key==='rim'?text:key==='ballast'?title+' '+v+' г':
     key==='pinion'||key==='spur'?title+' '+v:(key==='compound'?'Шины':name)+' · '+text;
    add(profile,caption);
   }
  }
  list.push({code,title,variants});
 }
 return list;
}
export function rivalParts(player,russian=false){
 let entries=choicesCache.get(player);
 if(!entries){entries=new Map();choicesCache.set(player,entries)}
 if(!entries.has(russian))entries.set(russian,catalogue(player,russian));
 return entries.get(russian);
}
function gcd(a,b){while(b)[a,b]=[b,a%b];return a}

// Enumerate combinations without materialising a cartesian product. The
// last entry of each group means unchanged. Omit the all-stock combination
// and spread early grid positions across the list, even on a short grid.
export function partsRival(player,index,parts,russian=false){
 const selected=rivalParts(player,russian).filter(g=>g.variants.length&&parts?.includes(g.code));
 const same={profile:player,changes:[]};
 if(!selected.length)return same;
 const count=selected.reduce((n,g)=>n*(g.variants.length+1),1)-1;
 let stride=selected.length===1?1:Math.ceil(.618*count);
 while(gcd(count,stride)!==1)stride++;
 let rank=index*stride%count;
 let profile=player;
 const changes=[];
 for(const {code,variants} of selected){
  const n=variants.length+1,slot=rank%n;
  rank=Math.floor(rank/n);
  if(slot===variants.length)continue;
  // A new magnetic pole count can invalidate the first ESC program.
  // Try another compatible choice in that group without losing the motor
  // or changing components the player kept fixed.
  for(let j=0;j<variants.length;j++){
   const part=variants[(slot+j)%variants.length];
   const spec={...profile.setup,...part.patch};
   const tyres=code==='rubber'?part.tyres:profile.tyres;
   const candidate=tunedProfile(player.id,tyres,spec,player.shell);
   if(russian&&candidate.kit.issues.length)continue;
   const keys=new Set([...Object.keys(spec),...Object.keys(candidate.setup)]);
   if([...keys].some(k=>spec[k]!==candidate.setup[k]))continue;
   profile=candidate;
   changes.push(part.label);
   break;
  }
 }
 return {profile,changes};
}
