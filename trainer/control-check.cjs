// Run electron control-check.cjs [--shots DIRECTORY] [--small] [--archive]. Isolated profile, real competition panels.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs'),{join}=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// The archive path intentionally exercises both sides of the format change
// and a rejected entry on a separate, deterministic gamepad clock.
const fixtures=`
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {tunedProfile} from './setup.js';
import {technicalChecks} from './technical.js';
import {TyreSet} from './wear.js';
import {checkView} from './check-view.js';
import {padUI} from './pad-ui.js';
import {liveries} from './model.js';
const renderer=new T.WebGLRenderer({antialias:true});
const env=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment());
const desk=checkView(renderer,{environment:env.texture});
const input=padUI({running:()=>false,inspect:()=>false,desk:{active:false}});
let now=0;
window.press=n=>{
 for(const k of [-1,n,-1])input({id:'control',index:0,mapping:'standard',axes:[],
  buttons:Array.from({length:17},(_,i)=>({value:Number(i===k)}))},'b7',now+=50,.05);
};
const car=tunedProfile('prod32','colour');
const {id,kit,setup,wheels,wind,tyres,shell}=car;
const records=['Пилот','Архив'].map((name,i)=>{
 const pair=new TyreSet(id,setup);
 pair.advance(1300,1400,.62);
 const {clearance,diameter,leftLoss,rightLoss,exposure}=pair;
 const checks=technicalChecks(id,setup,kit,wheels,wind,true);
 return {id:i,name,entry:i+1,overall:i+1,child:null,dsq:false,checks,setup,tyres,shell,
  lane:2+i,paint:liveries[2+i].id,clearance,diameter,...(i?{}:{leftLoss,rightLoss,exposure})};
});
window.openArchive=()=>desk.verifyFinish({course:'orsk',children:0,records});
window.rejectEntry=()=>desk.admission(null,tunedProfile('prod32','black',{clearance:.6}),
 liveries[1].id,8,null,()=>{}, {send(){throw Error('rejected entry')}});
window.cleanEntry=()=>desk.admission(null,car,liveries[2].id,3,null,()=>{});
`;

app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-control-'));
 try{
  for(const name of ['index.html','ui.css'])fs.copyFileSync(join(__dirname,name),join(dir,name));
  fs.cpSync(join(__dirname,'fonts'),join(dir,'fonts'),{recursive:true});
  const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
  const archive=process.argv.includes('--archive');
  const input=archive?{stdin:{contents:fixtures,resolveDir:__dirname}}:{entryPoints:[join(__dirname,'scene.js')]};
  buildSync({...input,bundle:true,minify:true,outfile:join(dir,'scene.min.js')});
  const w=new BrowserWindow({width:small?950:1440,height:small?580:870,useContentSize:true,frame:false,
   webPreferences:{partition:'control-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const page=w.webContents,js=code=>page.executeJavaScript(code);
  let error;
  page.on('console-message',e=>{
   if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message)){
    console.error(e.message);error=e.message;
   }
  });
  async function until(code){
   console.log('Wait',code);
   const timeout=Date.now()+90000;
   while(Date.now()<timeout&&!error){
    if(await js(code))return;
    await sleep(180);
   }
   throw Error(error||'Timeout '+code);
  }
  async function shot(name){
   if(at<0)return;
   // On software WebGL the compositor may still present the old desk
   // several frames after the panel has reached its final size.
   const frames=()=>js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
   await frames();await frames();
   fs.writeFileSync(join(process.argv[at+1],(small?'small-':'')+name+'.jpg'),(await page.capturePage()).toJPEG(95));
   console.log(name);
  }
  const file=join(dir,'index.html');
  const blank=join(dir,'init.html');
  fs.writeFileSync(blank,'<!doctype html>');
  await w.loadFile(blank);
  await js("Object.assign(localStorage,{course:'orsk',view:'all',model:'"+(small?'prod32':'es32')+"',prod32Tyres:'colour',lane:'3',graphicsQuality:'low'});0");
  await w.loadFile(file);
  await js(`window.el=id=>document.getElementById(id);
   window.shown=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.slide=(id,n)=>{el(id).value=n;el(id).dispatchEvent(new Event('input'))};
   window.read=id=>el(id).textContent;
   window.tab=()=>document.querySelector('[data-page=graphics]').click();0`);
  if(archive){
   w.focus();page.focus();await until("document.hasFocus()");
   await js("openArchive();0");
   assert.ok(await js("shown('tcSheet')&&!shown('tcSubmit')&&read('tcFar')!==read('tcNear')"));
   await js("press(8);press(3);0");
   assert.match(await js("read('tcReading')"),/не проходит/);
   assert.equal(await js("read('tcState')"),'Техком пройден');
   await shot('worn');
   await js("press(2);0");assert.match(await js("read('tcReading')"),/отведён/);
   await js("press(3);0");assert.ok(await js("read('tcReading').includes(read('tcNear'))"));
   await js("press(3);press(5);0");
   assert.ok(await js("read('tcNote').includes('средний диаметр')&&!shown('tcFar')&&!shown('tcSubmit')"));
   await shot('archive');
   await js("press(1);0");await until("!el('scrutineering').open");
   await js("rejectEntry();0");assert.equal(await js("shown('tcSubmit')||shown('tcSpare')"),false);
   assert.equal(await js("read('tcState')"),'Нет допуска');
   await js("press(5);0");
   assert.match(await js("read('tcReading')"),/не проходит/);
   await shot('rejected');
   await js("press(1);0");await until("!el('scrutineering').open");
   await js("cleanEntry();press(5);0");
   assert.match(await js("read('tcReading')"),/0,80 мм проходит/);
   await js("press(4);press(8);0");
   assert.ok(await js("shown('tcPhotos')&&!shown('tcSubmit')"));
   await js("press(1);0");
   assert.equal(error,undefined);
   console.log('PASS archive and gamepad');
   return;
  }
  await until("shown('practice')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
  w.focus();page.focus();

  await js("click('cup');0");await until("shown('tourFormat')");
  await js("el('tourFormat').value='ru';el('tourFormat').dispatchEvent(new Event('change'));0");
  await until("shown('checkEntry')");
  await js("el('tourNumber').value='7';el('tourNumber').dispatchEvent(new Event('change'));click('checkEntry');0");
  await until("el('scrutineering').open");
  const station=name=>js("document.querySelector('#tcTools [data-control-tool="+name+"]').click();0");
  async function check(name){
   const bounds=await js("['scrutineering','dispatch'].map(el).filter(d=>d.open).map(d=>[d.id,d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight])");
   console.log(name,bounds);
   for(const [,width] of bounds)assert.ok(width<=1);
   await shot(name);
  }
  assert.match(await js("read('tcTitle')"),/№ 7/);
  assert.equal(await js("read('tcState')"),'Модель допущена');
  await check('admission');
  await station('frame');
  assert.match(await js("read('tcReading')"),/0,80 мм проходит/);
  await js("click('tcSeat');click('tcSeat');0");
  await check('gap');
  await station('left');
  assert.ok(await js("read('tcReading').includes(read('tcNear'))"));
  await check('tyre');
  await js("click('tcSeat');0");
  assert.match(await js("read('tcReading')"),/нет контакта/);
  await station('right');
  assert.ok(await js("read('tcReading').includes(read('tcFar'))"));
  await js("click('tcLeft');click('tcRight');click('tcMarks');0");
  await check('marks');
  await js("click('tcToggle');0");await until("shown('tcSheet')");
  await check('sheet');
  await js("click('tcSpare');0");
  assert.match(await js("read('checkEntry')"),/два кузова/);
  await js("click('tcSubmit');0");await until("el('dispatch').open");
  assert.equal(await js("read('callEntry')"),'№ 7');
  assert.match(await js("read('callKit')"),/Два кузова/);
  await check('call');
  await js("window.savedCup=localStorage['club-cup-v1'];click('callBack');0");
  await until("shown('practice')&&!el('modal').open");
  await js("click('cup');click('checkEntry');0");
  await until("el('scrutineering').open");
  assert.match(await js("read('tcSubmit')"),/подтверждению/);
  await js("click('tcSubmit');0");
  assert.equal(await js("el('dispatch').open"),false);
  assert.ok(await js("!!window.savedCup&&window.savedCup===localStorage['club-cup-v1']"));
  assert.match(await js("read('tourGo')"),/Заменить/);
  await js("click('tourResume');0");await until("el('dispatch').open");
  assert.equal(await js("read('callEntry')"),'№ 7');
  await js("click('callStart');0");await until("!el('dispatch').open&&!el('modal').open");
  assert.equal(error,undefined);
  console.log('PASS');
 }finally{
  fs.rmSync(dir,{recursive:true,force:true});
 }
}).then(()=>app.exit(0)).catch(err=>{console.error(err);app.exit(1)});
