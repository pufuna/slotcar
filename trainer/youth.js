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

// The 6–17 field is a separate category, not a promotion from U14.
// St Petersburg 2026: team sheet p. 2 and class sheets pp. 6, 10, 13, 17, 21.
export const openYouthCalendar=[
 ['prod24',2,5,28],['es32',3,5,27],['prod32',4,3,23],
 ['f132',4,5,17],['es24',5,5,25]
].map(([model,day,minutes,count])=>({event:'u18',date:day+' апреля',course:'anaconda',model,minutes,count}));
export const openYouthClasses=['prod24','prod32','f132','es24','es32'];
const openTeams=[...youthTeams,'Зенит','Ротор','Форсаж'];
const openOpponents=[
 ['prod24','prod32','es24','es32'],
 ['f132','es24','es32'],
 ['prod24','f132','es24','es32'],
 ['prod24','prod32','es24','es32'],
 ['prod24','prod32','f132','es32'],
 ['prod24','prod32','f132'],
 ['prod32','es32'],
 ['prod24']
];
export const youthSeries={
 u14:{calendar:youthCalendar,classes:youthClasses,teams:youthTeams,opponents},
 u18:{calendar:openYouthCalendar,classes:openYouthClasses,teams:openTeams,opponents:openOpponents}
};
export const youthEvent=event=>event==='u14'||event==='u18';
export function youthEntry(chosen,omit,event='u14'){
 const {classes}=youthSeries[event];
 if(!classes.includes(chosen)||!classes.includes(omit)||omit===chosen)throw Error('entry');
 return [chosen,...classes.filter(m=>m!==chosen&&m!==omit)];
}

// Driver numbers persist across classes. Heat IDs are compact and always
// start at 0 for the player, even when the player races individually.
export function youthGrid(state,model){
 const {calendar,teams,opponents}=youthSeries[state.category];
 const round=calendar.find(r=>r.model===model);
 if(!round)throw Error('class');
 const entry=state.entries[state.category];
 const own=entry?youthEntry(entry,state.omit,state.category):[];
 const nominees=[own,...opponents].map((squad,team)=>{
  const member=squad.indexOf(model);
  return member<0?null:4*team+member;
 });
 const grid=new Set([0,...nominees.filter(n=>n!==null)]);
 // Rotate personal entries, keeping every nominated driver in the field.
 const start=calendar.indexOf(round)*7;
 const pool=state.category==='u18'?4*teams.length-1:19;
 for(let i=0;i<pool&&grid.size<round.count;i++)grid.add(1+(start+i)%pool);
 if(grid.size!==round.count)throw Error('field');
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
const openPace={prod24:1.33,es32:1.48,prod32:.95,f132:1.44,es24:2};
export const openCornerPace={prod24:.837,es32:.888,prod32:.92,f132:.685,es24:.66};
export function youthLevels(state,model){
 const {numbers}=youthGrid(state,model);
 const open=state.category==='u18';
 const offset=youthSeries[state.category].classes.indexOf(model)*5;
 const skill=n=>(11*n+offset)%(open?37:23);
 const order=numbers.slice(1).sort((a,b)=>skill(a)-skill(b));
 const target=(open?openPace:pace)[model];
 return numbers.map(n=>n?target*(1-.86*order.indexOf(n)/(order.length-1)):null);
}
