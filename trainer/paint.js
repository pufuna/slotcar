// Two-tone body and contrasting decals. A driver's choice is per class.
export const liveries=[
 {id:'scarlet',name:'Алый',base:'#ff2615',accent:'#ffbd08'},
 {id:'azure',name:'Кобальт',base:'#125af1',accent:'#39e4ff'},
 {id:'mint',name:'Бирюза',base:'#00ddce',accent:'#dbff1d'},
 {id:'pink',name:'Фуксия',base:'#fc207f',accent:'#baff33'},
 {id:'sun',name:'Янтарь',base:'#ffcb06',accent:'#ff4c11'},
 {id:'lime',name:'Лайм',base:'#a5fa0e',accent:'#00acca'},
 {id:'violet',name:'Ультрафиолет',base:'#8332e8',accent:'#ff749f'},
 {id:'pearl',name:'Жемчуг',base:'#f6f7fa',accent:'#ff4523'},
 {id:'sky',name:'Лазурь',base:'#46b7ed',accent:'#ff6727'}
];
const defaults={es24:'scarlet',es32:'mint',prod24:'azure',prod32:'pink',f132:'sun'};
export function liveryFor(id,choice){
 if(typeof choice==='string'&&/^#[a-f0-9]{6}#[a-f0-9]{6}$/.test(choice))
  return {id:choice,name:'Своя',base:choice.slice(0,7),accent:choice.slice(7)};
 return liveries.find(p=>p.id===choice)??liveries.find(p=>p.id===defaults[id]);
}
