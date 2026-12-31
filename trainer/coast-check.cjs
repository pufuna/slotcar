// Run electron coast-check.cjs [--shots DIRECTORY] [--small]. Seed wear only in a temporary build.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs'),{join}=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-coast-'));
 try{
  for(const name of ['index.html','ui.css'])fs.copyFileSync(join(__dirname,name),join(dir,name));
  fs.cpSync(join(__dirname,'fonts'),join(dir,'fonts'),{recursive:true});
  const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
  const extra=`
   window.used=()=>{
    game.tyres.advance(690,690,.78);
    Object.assign(game.mechanics,{dry:.83,support:.58,bearing:.41,gear:.21,axleTurns:108300,motorTurns:583220});
    game.motorTemp=52;desk.refresh(true);
   };
   window.readModel=()=>JSON.stringify([game.mechanics,game.damage,game.motorTemp,game.tyres,game.s,game.clock,game.v,game.laps.length]);
  `;
  buildSync({stdin:{contents:fs.readFileSync(join(__dirname,'scene.js'),'utf8')+extra,resolveDir:__dirname},
   bundle:true,minify:true,outfile:join(dir,'scene.min.js')});
  const w=new BrowserWindow({width:small?950:1440,height:small?580:870,useContentSize:true,frame:false,
   webPreferences:{partition:'coast-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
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
  await js("Object.assign(localStorage,{course:'orsk',model:'"+(small?'prod24':'es32')+"',lane:'3',graphicsQuality:'"+(small?'low':'ultra')+"'});0");
  await w.loadFile(file);
  await js(`window.el=id=>document.getElementById(id);
   window.shown=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.slide=(id,n)=>{el(id).value=n;el(id).dispatchEvent(new Event('input'))};
   window.read=id=>el(id).textContent;
   window.ready=()=>shown('coastPanel')&&el('rollCoast').ariaPressed==='true';0`);
  await until("shown('practice')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
  const model=async()=>JSON.parse(await js('readModel()'));
  await js('used()');
  const before=await model();
  const key=keyCode=>{
   for(const type of ['keyDown','keyUp'])page.sendInputEvent({type,keyCode});
  };
  await js("click('homeCamera');0");await until("shown('pitRoll')");
  await js("click('pitRoll');click('rollCoast');0");
  await until("ready()");
  const width=await js("['coastPanel','coastBar','rollHead'].map(id=>[id,el(id).scrollWidth-el(id).clientWidth,el(id).scrollHeight-el(id).clientHeight])");
  console.log('Bounds',width);
  const initial=await js("read('coastNow')");
  assert.equal(await js("el('checkAxle').querySelector('span').textContent"),small?'Втулки оси':'Подшипники оси');
  assert.equal(await js("el('coastApply').disabled"),true);
  assert.notEqual(await js("read('coastLeft')"),await js("read('coastRight')"));
  await js("click('checkOil')");
  const oil=await js("read('coastForecast')");
  assert.notEqual(oil,initial);
  await js("click('checkAxle');click('checkMotor')");
  assert.ok(await js("el('checkOil').disabled&&el('checkOil').ariaPressed==='true'"));
  const all=await js("read('coastForecast')");
  console.log({initial,oil,all});
  assert.notEqual(all,oil);
  await shot('coast');
  for(const [,w,h] of width)assert.ok(w<=1&&h<=1);
  assert.deepEqual(await model(),before);
  await js("click('coastClear')");
  assert.equal(await js("read('coastForecast')"),'—');
  await js("click('checkAxle');click('rollGauge')");
  await until("shown('meshPanel')&&!shown('coastPanel')&&!shown('coastBar')");
  key('B');await until('ready()');
  assert.equal(await js("read('coastForecast')"),'—');
  assert.deepEqual(await model(),before);
  await js("click('checkOil');click('coastApply')");
  const lubed=structuredClone(before);lubed[0].dry=0;
  assert.deepEqual(await model(),lubed);
  assert.equal(await js("read('coastNow')"),oil);
  key('Escape');await until("shown('practice')&&!shown('coastPanel')");
  key('V');await until("shown('rollBar')");
  await js("window.pad={connected:true,index:0,id:'Desk',mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};window.ticks=0;navigator.getGamepads=()=>{ticks++;return [pad]};0");
  await until("ticks>6&&el('noPad').hidden&&el('padMenus').checked");
  async function press(n){
   for(const down of [1,0]){
    await js("ticks=0;pad.buttons["+n+"].value="+down);
    await until("ticks>=2");
   }
  }
  await press(10);await until('ready()');
  await press(13);await press(0);
  assert.ok(await js("!el('coastApply').disabled"));
  assert.deepEqual(await model(),lubed);
  await press(4);
  assert.ok(await js("el('coastApply').disabled"));
  await js("click('checkAxle');click('checkMotor')");
  await press(9);
  assert.equal(await js("read('coastNow')"),all);
  lubed[0].bearing=lubed[0].support=0;
  assert.deepEqual(await model(),lubed);
  await press(1);await until("shown('practice')&&!shown('coastPanel')");
  await js("click('homePair')");
  await until("shown('kitWheels')");
  await js("click('kitWheels');el('wheelBed').scrollIntoView({block:'center'})");
  await until("shown('wheelBed')");
  assert.notEqual(await js("read('wheelBedL')"),await js("read('wheelBedR')"));
  await shot('pair');
  await js("slide('wheelTime',20)");
  assert.equal(await js("read('wheelBedGain')"),'+1,20 %');
  assert.deepEqual(await model(),lubed);
  assert.equal(error,undefined);
  console.log('Preview, oil, combined service, gamepad, tyre forecast and state OK');
 }finally{
  fs.rmSync(dir,{recursive:true,force:true});
 }
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
