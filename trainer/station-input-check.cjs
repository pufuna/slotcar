// Run after npm run build. This exercises the shipped UI with native keys.
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
app.whenReady().then(async()=>{
 const w=new BrowserWindow({width:1060,height:656,frame:false,useContentSize:true,
  webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-lenses'}});
 const wc=w.webContents,js=s=>wc.executeJavaScript(s);
 const at=process.argv.indexOf('--out'),page=path.join(__dirname,'index.html');
 let error;
 wc.on('console-message',e=>{if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message))error=e.message});
 const ready=async code=>{
  for(let i=0;i<180;i++){
   assert.equal(error,undefined);
   if(await js('Boolean('+code+')'))return;
   await new Promise(resolve=>setTimeout(resolve,150));
  }
  throw Error('Timed out waiting for '+code);
 };
 async function tap(keyCode,condition){
  for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode});
  await ready(condition);
  assert.equal(await js("document.body.classList.contains('driving')&&!el('modal').open"),true);
  assert.equal(await js('localStorage.view'),'pilot');
  console.log(keyCode,await js("el('watchTitle').textContent"));
 }
 async function snap(name){
  if(at<0)return;
  // Wait for the compositor too. The DOM changes before the previous
  // software-rendered WebGL frame has reached capturePage.
  await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))");
  fs.writeFileSync(path.join(process.argv[at+1],name+'.jpg'),(await wc.capturePage()).toJPEG(97));
 }
 await w.loadFile(page);
 await js("Object.assign(localStorage,{course:'orsk',lane:3,model:'es24',graphicsQuality:'low',view:'pilot'});0");
 await w.loadFile(page);
 await js(`window.el=id=>document.getElementById(id);
  window.titleIs=name=>el('watchTitle').textContent.startsWith(name);
  el('bots').click();el('botGo').click();
  if(el('dispatch').open)el('callStart').click();0`);
 await ready("!el('botBar').hidden&&!el('modal').open");
 await tap('F4',"titleIs('С места пилота · Другой масштаб')");
 await tap('F7',"titleIs('Зона пилотов')&&el('target').hidden");
 await tap('F4',"titleIs('Весь ряд')");
 await tap('N',"document.querySelectorAll('.pilotTag:not([hidden])').length>=2");
 await snap('race-row');
 await tap('T',"!el('liveOrder').hidden");
 await tap('I',"!el('liveState').hidden");
 await tap('T',"el('liveOrder').hidden");
 await tap('I',"el('liveState').hidden");
 await tap('N',"el('carTags').hidden");
 await tap('F4',"titleIs('Пульт крупно')");
 await snap('race-trigger');
 await tap('F1',"!el('cameraHelp').hidden&&el('keyRows').textContent.includes('В полный рост')");
 await tap('F1',"el('cameraHelp').hidden");
 await tap('F4',"titleIs('В полный рост')");
 await snap('race-stance');
 const own=await js("el('watchLane').textContent");
 await tap('F5',"el('watchLane').textContent!=="+JSON.stringify(own));
 await tap('Home',"el('watchLane').textContent==="+JSON.stringify(own));
 await tap('F1',"!el('cameraHelp').hidden&&el('keyRows').textContent.includes('F7')");
 assert.ok(await js("el('cameraHelp').getBoundingClientRect().bottom<=innerHeight&&el('cameraHelp').getBoundingClientRect().top>=0"));
 await snap('race-keys');
 await tap('F1',"el('cameraHelp').hidden");
 await tap('F4',"titleIs('Зона пилотов')");
 await tap('F7',"titleIs('С места пилота · Другой масштаб')");
 await tap('F7',"titleIs('Зона пилотов')");
 await tap('C',"titleIs('С места пилота · Другой масштаб')");
 assert.equal(error,undefined);
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
