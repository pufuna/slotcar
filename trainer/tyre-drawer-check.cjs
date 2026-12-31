// electron tyre-drawer-check.cjs [--small] [--shots DIRECTORY]. Seed a private training session.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs'),{join}=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-wheel-case-'));
 try{
  for(const name of ['index.html','ui.css'])fs.copyFileSync(join(__dirname,name),join(dir,name));
  fs.cpSync(join(__dirname,'fonts'),join(dir,'fonts'),{recursive:true});
  const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
  const extra=`
   window.used=()=>{
    for(let i=0;i<8;i++){
     const dose=[1200,810,90,1800,680,320,960,270][i];
     game.tyres.advance(dose,dose,i%2?.64:-.37);
     game.wheelTravel=8*dose;
     const profile=tunedProfile('prod32',i%2?'colour':'black',{...game.car.setup,
      compound:['soft','hard','stock'][i%3],treatment:i%2?'sticky':'normal',
      clearance:[.8,1,.95,.85][i%4]});
     game=refitPractice(game,profile);
    }
    game.motorTemp=52;game.clock=5102;
    installPair(game);
   };
   window.readModel=()=>JSON.stringify([game.pairNumber,game.motorTemp,game.clock,game.tyres,game.sparePair,game.olderPairs]);
   window.openCase=()=>desk.tool('tyres');
  `;
  buildSync({stdin:{contents:fs.readFileSync(join(__dirname,'scene.js'),'utf8')+extra,resolveDir:__dirname},
   bundle:true,minify:true,outfile:join(dir,'scene.min.js')});
  const w=new BrowserWindow({width:small?920:1440,height:small?560:870,useContentSize:true,frame:false,
   webPreferences:{partition:'tyre-drawer-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const page=w.webContents,js=code=>page.executeJavaScript(code);
  let error;
  page.on('console-message',e=>{
   if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message)){
    console.error(e.message);error=e.message;
   }
  });
  async function until(code){
   if(!code.includes('padKeys'))console.log('Wait',code);
   const timeout=Date.now()+300000;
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
  await js("Object.assign(localStorage,{course:'orsk',model:'prod32',prod32Tyres:'colour',lane:'3',graphicsQuality:'"+(small?'low':'ultra')+"'});0");
  await w.loadFile(file);
  await js(`window.el=id=>document.getElementById(id);
   window.shown=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.read=id=>el(id).textContent;
   window.ready=()=>shown('boxSort')&&el('setBox').ariaPressed==='true';0`);
  await until("shown('practice')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
  const model=async()=>JSON.parse(await js('readModel()'));
  await js('used()');
  const before=await model();
  assert.equal(before[0],9);
  await js('openCase();0');
  await until("ready()&&read('boxIndex').startsWith('№8 ')");
  const bounds=()=>js("['tyrePanel','fitMain','boxSort','boxFoot','setTabs'].map(id=>[id,el(id).scrollWidth-el(id).clientWidth,el(id).scrollHeight-el(id).clientHeight])");
  await shot('drawer');
  const limits=await bounds();console.log(limits);
  const position=await js("(()=>{const r=el('pitCanvas').getBoundingClientRect();return [Math.round(r.left+r.width*.5),Math.round(r.top+r.height*.33)]})()");
  console.log('Pick',position);
  for(const type of ['mouseMove','mouseDown','mouseUp']){
   page.sendInputEvent({type,x:position[0],y:position[1],button:'left',clickCount:1});
  }
  await until("read('boxIndex').startsWith('№7 ')");
  await js("document.querySelector('[data-order=diameter]').click();0");
  console.log('By diameter',await js("read('boxIndex')"));
  assert.ok(await js("read('boxIndex').startsWith('№7 ')"));
  assert.ok(await js("shown('pairCompare')&&read('pairFrom').endsWith('№9')&&read('pairTo').endsWith('№7')&&read('deltaGap').startsWith('−')"));
  for(const name of ['Gap','Travel']){
   const values=await js("['current','preview','delta'].map(k=>read(k+'"+name+"'))");
   const [before,after,delta]=values.map(s=>Math.round(Number(s.replace(',','.').replace('−','-'))*1000));
   assert.equal(after-before,delta);
  }
  await shot('diameter');
  for(const [,width,height] of await bounds())assert.ok(width<=1&&height<=1);
  const key=keyCode=>{
   for(const type of ['keyDown','keyUp'])page.sendInputEvent({type,keyCode});
  };
  key('Right');await until("read('boxIndex').includes('7 из 8')");
  key('Left');await until("read('boxIndex').includes('6 из 8')");
  key('PageDown');await until("read('boxIndex').includes('7 из 8')");
  key('PageUp');await until("read('boxIndex').includes('1 из 8')");
  await js("click('boxPage');0");
  assert.ok(await js("read('boxIndex').includes('7 из 8')"));
  await shot('page-two');
  await js("document.querySelector('[data-order=wear]').click();0");
  await js("document.querySelector('[data-order=compound]').click();0");
  await js("document.querySelector('[data-order=recent]').click();0");
  await js("click('boxNext');0");
  assert.ok(await js("read('boxIndex').startsWith('№7 ')"));
  await js("click('setSpare');0");
  await until("shown('fitFoot')&&!ready()&&el('setSpare').ariaPressed==='true'");
  await shot('preview');
  assert.deepEqual(await model(),before);
  await js("click('setBox');0");
  await until("ready()");
  w.focus();page.focus();
  await js(`window.padKeys=[];
   window.pad={connected:true,index:0,id:'Bench',mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({value:0}))};
   navigator.getGamepads=()=>{
    const k=padKeys.shift();pad.buttons.forEach((b,i)=>b.value=+(k===i));return [pad];
   };0`);
  await until("document.hasFocus()&&el('noPad').hidden&&el('padMenus').checked");
  const first=await js("read('boxIndex')");
  await js("padKeys.push(5,-1)");
  await until('!padKeys.length');
  assert.notEqual(await js("read('boxIndex')"),first);
  await js("padKeys.push(4,-1)");
  await until('!padKeys.length');
  assert.equal(await js("read('boxIndex')"),first);
  await js("click('backTyres');0");
  await until("!el('modal').open");
  assert.deepEqual(await model(),before);
  await js("openCase();0");
  await until("ready()");
  await js("click('boxNext');click('changeSet');0");
  await until("el('setMounted').ariaPressed==='true'&&shown('fitFoot')");
  const after=await model();
  assert.equal(after[0],7);
  assert.equal(after[3].seconds,960);
  assert.equal(after[4].number,9);
  assert.equal(after[5].length,7);
  assert.ok(!after[5].some(p=>p.number===7));
  assert.deepEqual(after.slice(1,3),before.slice(1,3));
  await shot('mounted');
  for(const [,width,height] of limits)assert.ok(width<=1&&height<=1);
  assert.equal(error,undefined);
  console.log('Drawer, sorting, paging, mouse, gamepad, preview, cancel and swap OK');
 }finally{
  fs.rmSync(dir,{recursive:true,force:true});
 }
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
