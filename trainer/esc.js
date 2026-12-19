// DoSlot E-Com product sheets 6284, 6258 and 6257. Millimetres and
// grams without leads. The compact club controller is the historic setup.
// Brake, rise time and heat factors are simulation estimates, not firmware.
const boards={
 club:'Клубная',
 ec15:'DoSlot · 1,5',
 ec1:'DoSlot · V2 односторонняя',
 ec2:'DoSlot · V2 двусторонняя'
};
const physical={
 ec15:[25,16.5,2,.97],
 ec1:[25,17,1.6,1],
 ec2:[23,15,2.2,1.05]
};
const profiles={
 W:['Универсальная',.016,1],
 Y:['Плавная',.029,.91],
 N:['Обычная',.018,.94],
 NS:['Мягкая',.041,.94],
 NA:['Резкая',.008,.94]
};
export const controllerList=['Плата ESC',Object.keys(boards),Object.values(boards)];
export function controllerOptions(code,poles,kv){
 if(!Object.hasOwn(physical,code))return {
  esc:['Отклик регулятора',['normal','soft','fast'],['Линейный','Плавный старт','Быстрый старт']],
  escBrake:['Тормоз ESC',[100,80,60,40,20,0],[100,80,60,40,20,0].map(n=>n+' %')]
 };
 // V2 double-sided has a single universal white program. Newer boards
 // pair the normal family with 6 magnets, and Y with either 6 or slow 12.
 const list=code==='ec2'?['W']:poles===6?['N','NS','NA','Y']:kv<=11000?['W','Y']:['W'];
 return {program:['Прошивка ESC',list,list.map(k=>k+' · '+profiles[k][0])]};
}
export function escBoard(id,s){
 if(!Object.hasOwn(physical,s?.board))return null;
 const [length,width,grams,thermal]=physical[s.board];
 const [title,ramp,heat]=profiles[s.program];
 const brake={ec15:1.10,ec1:1.06,ec2:1}[s.board];
 const x=id==='prod32'?7:5;
 return {code:s.board,name:boards[s.board],program:s.program,title,ramp,
  length,width,grams,x,delta:grams-1.6,heat:heat*thermal,brake,minV:1.7,maxV:17};
}
export function escLabel(kit){
 const board=kit.board;
 if(!board)return '';
 return 'E-Com '+({ec15:'1,5',ec1:'V2 1-ст.',ec2:'V2 2-ст.'})[board.code]+' · '+board.program;
}
