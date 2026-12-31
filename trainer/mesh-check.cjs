// Run electron mesh-check.cjs [--shots DIRECTORY] [--small]. Only this temporary build can bend the axle.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs'),{join}=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-mesh-'));
 try{
  for(const name of ['index.html','ui.css'])fs.copyFileSync(join(__dirname,name),join(dir,name));
  fs.cpSync(join(__dirname,'fonts'),join(dir,'fonts'),{recursive:true});
  const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
  const extra=`
   window.bend=()=>{game.damage.axle=.85;game.mechanics.gear=.55;desk.refresh(true)};
   window.readModel=()=>JSON.stringify([game.mechanics,game.damage,game.motorTemp,game.tyres,game.s,game.clock,game.v,game.laps.length]);
  `;
  buildSync({stdin:{contents:fs.readFileSync(join(__dirname,'scene.js'),'utf8')+extra,resolveDir:__dirname},
   bundle:true,minify:true,outfile:join(dir,'scene.min.js')});
  const w=new BrowserWindow({width:small?950:1440,height:small?580:870,useContentSize:true,frame:false,
   webPreferences:{partition:'mesh-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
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
   // On software WebGL the compositor may still present the old desk
   // several frames after the panel has reached its final size.
   const frames=()=>js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
   await frames();await frames();await frames();
   fs.writeFileSync(join(process.argv[at+1],(small?'small-':'')+name+'.jpg'),(await page.capturePage()).toJPEG(95));
   console.log(name);
  }
  const file=join(dir,'index.html');
  const blank=join(dir,'init.html');
  fs.writeFileSync(blank,'<!doctype html>');
  await w.loadFile(blank);
  await js("Object.assign(localStorage,{course:'orsk',model:'es32',lane:'3',graphicsQuality:'"+(small?'low':'ultra')+"'});0");
  await w.loadFile(file);
  await js(`window.el=id=>document.getElementById(id);
   window.shown=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.slide=(id,n)=>{el(id).value=n;el(id).dispatchEvent(new Event('input'))};
   window.gauge=()=>[el('meshGap').textContent,el('meshArc').textContent,el('rollPath').textContent];
   window.ready=()=>shown('meshPanel')&&el('rollGauge').ariaPressed==='true';0`);
  await until("shown('practice')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
  const model=async()=>JSON.parse(await js('readModel()'));
  const before=await model();
  const key=keyCode=>{
   for(const type of ['keyDown','keyUp'])page.sendInputEvent({type,keyCode});
  };
  await js("click('homeCamera');0");await until("shown('pitRoll')");
  await js("click('pitRoll');click('rollGauge');0");
  await until("ready()");
  const start=await js('gauge()');
  await shot('mesh');
  const box=await js("['meshPanel','rollHead','rollBar'].map(id=>[id,el(id).scrollHeight-el(id).clientHeight,el(id).scrollWidth-el(id).clientWidth])");
  console.log(start,box);
  for(const [,h,w] of box)assert.ok(h<=1&&w<=1);
  assert.equal(await js("el('meshStatus').textContent"),'В норме');
  await js("slide('rollAngle',180);click('meshRock')");
  assert.equal(await js("el('meshRock').ariaPressed"),'true');
  assert.notDeepEqual(await js('gauge()'),start);
  await js("slide('rollAngle',360)");
  assert.deepEqual(await js('gauge()'),start);
  await js("slide('meshSet',-6)");
  assert.ok(await js("el('meshApply').disabled&&el('meshStatus').textContent==='Зажато'"));
  await js("slide('meshSet',8);slide('rollAngle',125)");
  assert.ok(await js("!el('meshApply').disabled&&el('meshStatus').textContent==='Люфт'"));
  await shot('loose');
  assert.deepEqual(await model(),before);
  key('Escape');
  await until("shown('practice')&&!shown('meshPanel')");
  console.log('Cancel OK');key('V');await until("shown('rollBar')");
  key('M');await until("ready()");
  assert.deepEqual(await js('gauge()'),start);
  assert.deepEqual(await model(),before);
  await js("slide('meshSet',8);click('meshApply')");
  const applied=structuredClone(before);
  applied[0].motorSeat=.08;
  assert.deepEqual(await model(),applied);
  await js("click('rollRear')");
  assert.ok(await js("!shown('meshPanel')&&shown('rollBody')&&el('rollAngleText').textContent==='Вал мотора'"));
  await js("click('rollGauge');click('meshZero')");
  assert.deepEqual(await model(),applied);
  await js("click('meshApply')");
  assert.deepEqual(await model(),before);
  console.log('Commit and reset OK');
  await js("bend();slide('rollAngle',180)");
  assert.ok(await js("el('meshStatus').textContent==='Люфт'"));
  await shot('bent');
  await js("click('rollHome');click('rollPlay')");
  console.log('Rotating');
  await until("el('rollAngle').value==='360'&&el('rollPlay').textContent==='Повторить'");
  await js("window.pad={connected:true,index:0,id:'Desk',mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};window.ticks=0;navigator.getGamepads=()=>{ticks++;return [pad]};0");
  await until("ticks>6&&el('noPad').hidden&&el('padMenus').checked");
  async function press(n){
   for(const down of [1,0]){
    await js("ticks=0;pad.buttons["+n+"].value="+down);
    await until("ticks>=2");
   }
  }
  await press(8);await until("!ready()");
  await press(8);await until("ready()");
  await press(2);assert.equal(await js("el('meshRock').ariaPressed"),'true');
  await press(12);
  const shift=+await js("el('meshSet').value");
  assert.ok(shift>0); // A held D-pad may repeat on a slow rendering device.
  await press(9);assert.equal((await model())[0].motorSeat,shift/100);
  await press(1);await until("shown('practice')&&!shown('meshPanel')");
  assert.equal(error,undefined);
  console.log('Roll, readings, interference, cancel, apply, reset, bent axle and gamepad OK');
 }finally{
  fs.rmSync(dir,{recursive:true,force:true});
 }
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
