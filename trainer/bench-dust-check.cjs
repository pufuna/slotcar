// Run electron bench-dust-check.cjs [--shots DIRECTORY] [--small].
// The fixture runs ten minutes of fixed physics ticks inside a temporary
// bundle. There is no state injection hook in the game or installer.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs'),{join}=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-clean-'));
 try{
  for(const name of ['index.html','ui.css'])fs.copyFileSync(join(__dirname,name),join(dir,name));
  const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
  const extra=`
   import {impact as sideImpact} from './damage.js';
   window.seedRun=()=>{
    for(let i=0;i<600/dt;i++)game.tick(.16);
    sideImpact(game,8,-.65,1);
    desk.refresh(true);
    return [game.laps.length,game.offs,game.rollTravel];
   };
   window.readModel=()=>JSON.stringify([game.mechanics,game.damage,game.motorTemp,game.tyres,game.s,game.clock,game.v,game.laps.length]);
  `;
  buildSync({stdin:{contents:fs.readFileSync(join(__dirname,'scene.js'),'utf8')+extra,resolveDir:__dirname},
   bundle:true,minify:true,outfile:join(dir,'scene.min.js')});
  const w=new BrowserWindow({width:small?950:1440,height:small?580:870,useContentSize:true,frame:false,
   webPreferences:{partition:'clean-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const page=w.webContents,js=code=>page.executeJavaScript(code);
  let error;
  page.on('console-message',e=>{
   if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message)){
    console.error(e.message);error=e.message;
   }
  });
  async function until(code){
   const timeout=Date.now()+210000;
   while(Date.now()<timeout&&!error){
    if(await js(code))return;
    await sleep(180);
   }
   throw Error(error||'Timeout '+code);
  }
  async function shot(name){
   if(at<0)return;
   await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))");
   fs.writeFileSync(join(process.argv[at+1],(small?'small-':'')+name+'.jpg'),(await page.capturePage()).toJPEG(95));
   console.log(name);
  }
  const file=join(dir,'index.html');
  const blank=join(dir,'init.html');
  fs.writeFileSync(blank,'<!doctype html>');
  await w.loadFile(blank);
  await js("Object.assign(localStorage,{course:'ufa',model:'es32',lane:'3',graphicsQuality:'"+(small?'low':'ultra')+"'});0");
  await w.loadFile(file);
  await js(`window.el=id=>document.getElementById(id);
   window.shown=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.view=k=>document.querySelector('[data-view='+k+']').click();
   window.info=()=>[el('leftFold').textContent,el('rightFold').textContent,el('shellOffset').textContent,
     el('rollBefore').textContent,el('rollAfter').textContent];
   window.clean=()=>{el('cleanCar').scrollIntoView({block:'nearest'});click('cleanCar')};0`);
  await until("shown('practice')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
  console.log('Run',await js('seedRun()'));
  const model=async()=>JSON.parse(await js('readModel()'));
  const before=await model();
  assert.ok(before[0].dustL>.6&&before[0].dustR>.6&&before[1].foldL>0);
  const open=async()=>{
   await js("click('homePair');0");await until("shown('kitRepair')");
   await js("click('kitRepair');0");await until("shown('cleanCar')");
   await js("view('archLeft');el('cleanCar').scrollIntoView({block:'nearest'});0");
  };
  await open();
  const original=await js('info()');
  assert.equal(await js("el('cleanCar').disabled"),false);
  await shot('spray');
  await js('clean();0');
  assert.deepEqual(await js('info()'),original);
  assert.deepEqual(await model(),before);
  await shot('wiped');
  await js("view('repairFrame');0");
  await shot('plate-clean');
  await js('clean();0');
  await shot('plate-used');
  await js("clean();click('tuneCancel');0");await until("!el('modal').open");
  assert.deepEqual(await model(),before);
  await open();
  assert.equal(await js("el('cleanCar').getAttribute('aria-pressed')"),'false');
  await js("click('exampleHit');0");
  assert.equal(await js("shown('cleanCar')"),false);
  await js("click('exampleHit');clean();click('tuneApply');0");await until("!el('modal').open");
  before[0].dustL=before[0].dustR=0;
  assert.deepEqual(await model(),before);
  await open();
  assert.deepEqual(await js('info()'),original);
  assert.equal(await js("el('cleanCar').disabled"),true);
  await js("document.querySelector('#tuneService [data-part=body]').click();0");
  assert.equal(await js("el('shellOffset').textContent"),'По центру');
  await shot('straightened');
  assert.deepEqual(await model(),before);
  assert.equal(error,undefined);
  console.log('Preview, undo, cancel, example, clean alone and separate body repair OK');
 }finally{
  fs.rmSync(dir,{recursive:true,force:true});
 }
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
