import {liveryFor,finishId} from './paint.js';
import {canonicalMould,decodeMould,nz,points} from './mould-profile.js';
import {formGrid,readObj,scanObj,pressTool,writeObj,maxBytes} from './obj-mould.js';
import {drives} from './drive.js';

const $=id=>document.getElementById(id);
const slot=(id,n)=>'mould-'+id+'-'+n;
export function savedMould(id,n){
 const code=localStorage.getItem(slot(id,n));
 return canonicalMould(id,code)?code:null;
}
export function shapeOptions(id,shape){
 const library=[];
 for(let n=1;n<=3;n++){
  const code=savedMould(id,n);
  if(code)library.push([code,'Форма '+n]);
 }
 if(canonicalMould(id,shape)&&!library.some(([code])=>code===shape))library.unshift([shape,'Своя форма']);
 return library;
}

export function editMould(entry,pits,exit){
 const {id,name}=entry.profile,scheme=liveryFor(id,entry.paint),f=id==='f132',prod=id.startsWith('prod');
 const dialog=$('mould'),source=$('formSource'),axis=$('formAxis'),slotSelect=$('formSlot');
 const grid=formGrid(id),mm=drives[id].scale*1000;
 let base,scan,file,revision=0,invalid=false,compare=false,timer,code,last;
 const controls={};
 $('formClass').textContent=name;
 $('formTitle').textContent=f?'Обтекатель Формулы':'Форма кузова';
 $('formExplain').textContent=(f?'Меняется верх носового обтекателя. ':'Меняется верх кузова. Арки и крепления сохраняются. ')+
  'Для Blender скачайте шаблон в мм. Нос вдоль +X, верх +Y. При импорте OBJ игра подгоняет профиль под шасси. Цвет задаётся в покраске.';
 function message(text,error=false){
  $('formMessage').textContent=text;$('formMessage').classList.toggle('warn',error);
 }
 function slotLabel(){
  $('formSave').textContent=savedMould(id,slotSelect.value)?'Заменить':'Сохранить';
 }
 slotSelect.onchange=slotLabel;
 function library(current){
  let free=0;
  const options=[new Option('Штатный профиль','stock')];
  if(canonicalMould(id,scheme.shape))options.unshift(new Option('На модели','current'));
  slotSelect.replaceChildren();
  for(let n=1;n<=3;n++){
   const saved=savedMould(id,n);
   if(!saved&&!free)free=n;
   if(saved)options.push(new Option('Форма '+n,n));
   slotSelect.add(new Option('№ '+n+' · '+(saved?'занято':'свободно'),n));
  }
  slotSelect.value=String(free||1);slotLabel();
  if(file)options.push(new Option('Из OBJ','file'));
  source.replaceChildren(...options);
  if(current)source.value=current;
 }
 function plot(h){
  const start=grid[0][0],width=grid.at(-1)[0]-start;
  const path=[];
  for(let i=(nz-1)/2;i<points;i+=nz){
   const [x,y]=grid[i];
   path.push((i<nz?'M':'L')+(5+(x-start)/width*350).toFixed(1)+' '+(78-(y+h[i]*mm)*(f?3.9:1.97)).toFixed(2));
  }
  return path.join(' ');
 }
 $('formBase').setAttribute('d',plot(decodeMould(id)));
 function preview(){
  clearTimeout(timer);
  if(!dialog.open)return;
  const paint=compare?entry.paint:finishId(scheme,code);
  if(paint===last)return;
  pits.atTable({...entry,paint,desk:true,preview:true,bare:false,fitting:true},false,last==null);
  last=paint;
 }
 function compareTo(value){
  compare=value;$('formCompare').setAttribute('aria-pressed',String(value));
  $('formCompare').textContent=value?'Вернуться к правкам':'Показать исходный';
 }
 function render(later=false){
  compareTo(false);
  const knobs={};
  for(const [key,input] of Object.entries(controls)){
   const n=+input.value;
   knobs[key]=key==='gain'?n/100:n;
   input.previousElementSibling.textContent=key==='gain'?n+' %':(n>0?'+':'')+n.toFixed(1).replace('.',',')+' мм';
  }
  code=pressTool(id,base,knobs);
  $('formLine').setAttribute('d',plot(decodeMould(id,code)));
  clearTimeout(timer);
  if(later)timer=setTimeout(preview,140);else preview();
 }
 function enable(enabled){
  invalid=!enabled;
  for(const k of ['formApply','formSave','formExport','formCompare','formZero'])$(k).disabled=invalid;
  for(const input of Object.values(controls))input.disabled=invalid;
 }
 function load(reset=true){
  message('');enable(true);
  const imported=source.value==='file';
  $('formImported').hidden=!imported;
  $('formStats').textContent='';
  if(imported){
   try{
    scan=scanObj(id,file,axis.value);
    base=scan.heights;
    $('formStats').textContent=file.faces.length.toLocaleString('ru')+' треуг. · '+Math.round(100*scan.count/points)+'% формы покрыто';
   }catch(e){enable(false);message(e.message,true);return}
  }else base=decodeMould(id,source.value==='current'?scheme.shape:savedMould(id,source.value));
  controls.gain.parentElement.hidden=source.value==='stock';
  if(reset)for(const [key,input] of Object.entries(controls))input.value=key==='gain'?100:0;
  render();
 }
 $('formSliders').replaceChildren();
 for(const [key,text] of [['gain','Влияние формы'],['front',f?'Кончик носа':'Передняя часть'],
  ['middle',f?'Верх обтекателя':prod?'Крыша':'Центральная часть'],
  ['sides',f?'Боковые скаты':'Крылья'],['back',f?'У кокпита':'Задняя часть']]){
  const label=document.createElement('label'),input=document.createElement('input');
  const scale=key==='gain';
  Object.assign(input,{type:'range',id:'form-'+key,min:scale?0:f?-1.4:-2,max:scale?150:f?2.8:4,step:scale?5:.2});
  input.oninput=()=>{message('');render(true)};
  input.onchange=()=>render();
  label.append(text,document.createElement('output'),input);
  $('formSliders').append(label);controls[key]=input;
 }
 $('formOpen').onclick=()=>$('formFile').click();
 $('formFile').onchange=async e=>{
  const item=e.target.files[0];e.target.value='';if(!item)return;
  const token=++revision;
  try{
   if(item.size>maxBytes)throw Error('Максимальный размер файла OBJ — 4 МБ.');
   const text=await item.text();
   if(!dialog.open||token!==revision)return;
   file=readObj(text);
   $('formFilename').textContent=item.name;
   axis.value='y+x';library('file');load();
  }catch(err){
   if(dialog.open&&token===revision)message(err.message+' Предыдущая форма сохранена.',true);
  }
 };
 $('formZero').onclick=()=>load();
 axis.onchange=()=>load(false);
 source.onchange=()=>{revision++;load()};
 $('formCompare').onclick=()=>{compareTo(!compare);preview()};
 $('formSave').onclick=()=>{
  const n=slotSelect.value;
  try{localStorage.setItem(slot(id,n),code)}
  catch{message('Нет места для сохранения. Скачайте форму в OBJ.',true);return}
  library(n);load();message('Форма '+n+' сохранена для '+name+'.');
 };
 function save(blank){
  const a=document.createElement('a');
  a.download='Slotcar-'+id+(blank?'-template':'-custom')+'.obj';
  a.href=URL.createObjectURL(new Blob([writeObj(id,blank?null:code)],{type:'text/plain'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 $('formExport').onclick=()=>save(false);
 $('formBlank').onclick=()=>save(true);
 $('formCancel').onclick=()=>dialog.close('cancel');
 $('formApply').onclick=()=>dialog.close('apply');
 dialog.onclose=()=>{
  clearTimeout(timer);revision++;
  exit(dialog.returnValue==='apply'&&!invalid?code:null);
 };
 dialog.returnValue='';dialog.showModal();
 library();load();
}
