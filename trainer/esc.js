import {hawkClass} from './frame-family.js';
// DoSlot E-Com sheets 6284, 6258, 6257 and LSP eCOM products. Millimetres and
// grams without leads. The compact club controller is the historic setup.
// Brake, rise time and heat factors are simulation estimates, not firmware.
const boards={
 club:'Клубная',
 ec15:'DoSlot · 1,5',
 ec1:'DoSlot · V2 односторонняя',
 ec2:'DoSlot · V2 двусторонняя',
 lsp:'LSP · Raivis Edition',
 auto:'LSP · Auto-Brake',
 plus:'LSP · Auto-Brake Plus',
 isra:'LSP · Production 1/24'
};
const physical={
 ec15:[25,16.5,2,.97],
 ec1:[25,17,1.6,1],
 ec2:[23,15,2.2,1.05],
 // LSP dimensions from latslot.lv. Unwired masses and thermal
 // multipliers are estimates. Plus uses the same program in both modes.
 lsp:[23.5,18.5,1.8,1],
 auto:[28,20,2.2,1],
 plus:[28,20,2.2,1],
 isra:[28,20,2.2,1]
};
const profiles={
 W:['Универсальная',.016,1],
 Y:['Плавная',.029,.91],
 N:['Обычная',.018,.94],
 NS:['Мягкая',.041,.94],
 NA:['Резкая',.008,.94]
};
const latvian=['lsp','auto','plus','isra'];
const angles={
 2:['Резкий',.008],10:['Спортивный',.016],
 20:['Плавный',.026],30:['Мягкий',.039]
};
export function controllerList(id,poles,kv){
 const fits12=poles===12;
 const list=Object.keys(boards).filter(code=>{
  if(code==='isra')return id==='prod24'&&kv<=(fits12?16000:32000);
  return !latvian.includes(code)||kv<=(fits12?19000:38000);
 });
 return ['Плата ESC',list,list.map(k=>boards[k])];
}
export function controllerOptions(code,poles,kv){
 if(!Object.hasOwn(physical,code))return {
  esc:['Отклик регулятора',['normal','soft','fast'],['Линейный','Плавный старт','Быстрый старт']],
  escBrake:['Тормоз ESC',[100,80,60,40,20,0],[100,80,60,40,20,0].map(n=>n+' %')]
 };
 if(latvian.includes(code)){
  const list=code==='isra'?[10]:[10,2,20,30];
  const options={program:['Опережение ESC',list,list.map(k=>k+'° · '+(code==='isra'?'Фиксированное':angles[k][0]))]};
  if(code==='plus')options.escAuto=['Тормоз при сходе',['on','off'],['Включён','Отключён']];
  return options;
 }
 // V2 double-sided has a single universal white program. Newer boards
 // pair the normal family with 6 magnets, and Y with either 6 or slow 12.
 const list=code==='ec2'?['W']:poles===6?['N','NS','NA','Y']:kv<=11000?['W','Y']:['W'];
 return {program:['Прошивка ESC',list,list.map(k=>k+' · '+profiles[k][0])]};
}
export function escBoard(id,s){
 if(!Object.hasOwn(physical,s?.board))return null;
 const [length,width,grams,thermal]=physical[s.board];
 // Keep the 28 mm board between the two upper straps.
 const x=id==='junior24'&&s.frame==='kolhoza'?8.5:hawkClass(id)?7:5;
 if(latvian.includes(s.board)){
  const [title,ramp]=angles[s.program];
  const autoBrake=s.board==='auto'||s.board==='isra'||(s.board==='plus'&&s.escAuto!=='off');
  return {code:s.board,name:boards[s.board],lsp:true,program:s.program,title,ramp,
   length,width,grams,x,delta:grams-1.6,heat:thermal,brake:1,autoBrake,minV:2,maxV:15};
 }
 const [title,ramp,heat]=profiles[s.program];
 const brake={ec15:1.10,ec1:1.06,ec2:1}[s.board];
 return {code:s.board,name:boards[s.board],program:s.program,title,ramp,
  length,width,grams,x,delta:grams-1.6,heat:heat*thermal,brake,minV:1.7,maxV:17};
}
export function escLabel(kit){
 const board=kit.board;
 if(!board)return '';
 if(board.lsp){
  const name={lsp:'Raivis',auto:'Auto-Brake',plus:'Plus',isra:'Production'}[board.code];
  return 'LSP '+name+' · '+board.program+'°'+(board.code==='plus'?(board.autoBrake?' · автотормоз':' · накат'):'');
 }
 return 'E-Com '+({ec15:'1,5',ec1:'V2 1-ст.',ec2:'V2 2-ст.'})[board.code]+' · '+board.program;
}
