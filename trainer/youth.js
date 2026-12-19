// St Petersburg, April 2026. §§5.3, 6.4–6.11 and junior results tables.
// Entries per class and team vacancies reproduce the published field.
// Driver IDs and team names are fictional. No personal data is loaded.
export const youthCalendar=[
 ['prod24',2,5,13],['junior32',3,5,15],['prod32',4,3,13],
 ['f132',4,5,10],['junior24',5,5,16]
].map(([model,day,minutes,count])=>({event:'u14',date:day+' апреля',course:'anaconda',model,minutes,count}));
export const youthClasses=['prod24','prod32','f132','junior24','junior32'];
export const youthTeams=['Вираж','Вектор','Темп','Спутник','Нева','Старт'];
const opponents=[
 ['prod24','f132','junior24','junior32'],
 ['prod24','prod32','f132','junior32'],
 ['prod32','f132','junior24','junior32'],
 ['prod24','prod32','f132'],
 ['prod32']
];

export function youthEntry(chosen,omit){
 if(!youthClasses.includes(chosen)||!youthClasses.includes(omit)||omit===chosen)throw Error('entry');
 return [chosen,...youthClasses.filter(m=>m!==chosen&&m!==omit)];
}

// Driver numbers persist across classes. Heat IDs are compact and always
// start at 0 for the player, even when the player races individually.
export function youthGrid(state,model){
 const round=youthCalendar.find(r=>r.model===model);
 if(!round)throw Error('class');
 const own=state.entries.u14?youthEntry(state.entries.u14,state.omit):[];
 const nominees=[own,...opponents].map((squad,team)=>{
  const member=squad.indexOf(model);
  return member<0?null:4*team+member;
 });
 const grid=new Set([0,...nominees.filter(n=>n!==null)]);
 // Rotate personal entries, keeping every nominated driver in the field.
 const start=youthCalendar.indexOf(round)*7;
 for(let i=0;grid.size<round.count;i++)grid.add(1+(start+i)%19);
 const numbers=[...grid].sort((a,b)=>a-b);
 return {numbers,ids:nominees.map(n=>n===null?null:numbers.indexOf(n))};
}

// Anchor the front of the field to a clean qualifier on lane 5.
// Level adjusts the trigger and the error probability in driver(), never
// power, grip or scoring. Use the same driver's number on a reload.
const pace={prod24:1.17,junior32:.7,prod32:.74,f132:1.15,junior24:1.53};
// The grid tries to set a single quick lap in qualifying. Over eight
// lanes it builds a larger braking margin for a repeatable race pace.
// These are empirical AI settings for this event only.
export const youthCornerPace={prod24:.87,junior32:.85,prod32:.93,f132:.7,junior24:.64};
export function youthLevels(state,model){
 const {numbers}=youthGrid(state,model);
 const offset=youthClasses.indexOf(model)*5;
 const skill=n=>(11*n+offset)%23;
 const order=numbers.slice(1).sort((a,b)=>skill(a)-skill(b));
 return numbers.map(n=>n?pace[model]*(1-.86*order.indexOf(n)/(order.length-1)):null);
}
