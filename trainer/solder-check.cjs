// Run electron solder-check.cjs [--shots DIRECTORY] [--small] [--formula] [--low]. Seed wear only in a temporary build.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs'),{join}=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-iron-'));
 try{
  for(const name of ['index.html','ui.css'])fs.copyFileSync(join(__dirname,name),join(dir,name));
  fs.cpSync(join(__dirname,'fonts'),join(dir,'fonts'),{recursive:true});
  const formula=process.argv.includes('--formula');
  const small=formula||process.argv.includes('--small'),at=process.argv.indexOf('--shots');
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
   webPreferences:{partition:'solder-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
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
   fs.writeFileSync(join(process.argv[at+1],(formula?'formula-':small?'small-':'')+name+'.jpg'),(await page.capturePage()).toJPEG(95));
   console.log(name);
  }
  const file=join(dir,'index.html');
  const blank=join(dir,'init.html');
  fs.writeFileSync(blank,'<!doctype html>');
  await w.loadFile(blank);
  await js("Object.assign(localStorage,{course:'orsk',model:'"+(formula?'f132':small?'prod32':'es32')+"',prod32Tyres:'colour',lane:'3',graphicsQuality:'"+(small||process.argv.includes('--low')?'low':'ultra')+"'});0");
  await w.loadFile(file);
  await js(`window.el=id=>document.getElementById(id);
   window.shown=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.slide=(id,n)=>{el(id).value=n;el(id).dispatchEvent(new Event('input'))};
   window.read=id=>el(id).textContent;
   window.ready=()=>shown('ironPanel')&&el('rollIron').ariaPressed==='true';0`);
  await until("shown('practice')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
  const model=async()=>JSON.parse(await js('readModel()'));
  await js('used()');
  const before=await model();
  const key=keyCode=>{
   for(const type of ['keyDown','keyUp'])page.sendInputEvent({type,keyCode});
  };
  if(formula){
   key('S');await until("shown('meshPanel')");
   assert.equal(await js("shown('rollIron')"),false);
   assert.deepEqual(await model(),before);
  }else{
   if(small)key('S');
   else await js("document.querySelector('[data-tool=iron]').click();0");
   await until("ready()&&!el('modal').open");
   await shot('iron');
   const bounds=await js("['ironPanel','ironBar','rollHead'].map(id=>[id,el(id).scrollWidth-el(id).clientWidth,el(id).scrollHeight-el(id).clientHeight])");
   console.log(bounds);
   for(const [,w,h] of bounds)assert.ok(w<=1&&h<=1);
   await js("slide('ironSeat',3);0");
   if(small)await js("click('ironTouch');click('ironFeed');0");
   else{
    // The panel is ready before the first full preview in the new camera.
    if(at<0)await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
    // Native mouse hits on the actual ES-32 at the fixed 1440 × 870 viewport.
    const point=(x,y)=>{
     for(const type of ['mouseDown','mouseUp'])page.sendInputEvent({type,x,y,button:'left',clickCount:1});
    };
    point(1058,414);await until("el('ironRight').ariaPressed==='true'");
    point(743,408);await until("el('ironLeft').ariaPressed==='true'");
    point(513,365);await until("!el('ironFeed').disabled");
    await js("click('ironFeed')");
   }
   assert.ok(await js("el('ironSeat').disabled&&el('ironRight').disabled&&el('ironFit').disabled"));
   await js("window.dispatchEvent(new Event('blur'));0");
   assert.ok(await js("!el('ironClean').disabled&&el('ironFeed').disabled"));
   key('Escape');await until("shown('practice')");
   assert.deepEqual(await model(),before);
   key('V');await until("shown('rollBar')");
   key('M');await until("shown('meshPanel')");
   await js("slide('meshSet',-2)");
   if(small){
    w.focus();page.focus();
    await js(`window.padKeys=[];
     window.pad={connected:true,index:0,id:'Bench',mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0}))};
     navigator.getGamepads=()=>{
      const k=padKeys.shift();pad.buttons.forEach((b,i)=>b.value=+(k===i));return [pad];
     };0`);
    await until("document.hasFocus()&&el('noPad').hidden&&el('padMenus').checked");
    await js("padKeys.push(3,-1)");
   }else key('S');
   await until("ready()&&+el('ironSeat').value===-2");
   for(const [side,button] of ['ironLeft','ironRight'].entries()){
    if(side){
     if(small)await js("padKeys.push(15,-1)");else key('Right');
     await until("el('ironRight').ariaPressed==='true'");
    }
    if(small)await js("padKeys.push(0,-1)");else key('Space');
    await until("!el('ironFeed').disabled&&parseInt(el('"+button+"').querySelector('b').textContent)>185");
    if(!side)await shot('contact');
    if(small)await js("padKeys.push(2,-1)");else key('X');
    await until("read('"+button+"').includes('Растёкся')");
    if(side)await shot('molten');
    if(small)await js("padKeys.push(0,-1)");else await js("click('ironTouch')");
    await until("read('"+button+"').includes('Готово')");
    assert.deepEqual(await model(),before);
   }
   await until("!el('ironFit').disabled");
   await shot('soldered');
   if(small)await js("padKeys.push(9,-1)");else await js("click('ironFit')");
   await until("shown('meshPanel')&&!shown('ironPanel')");
   const after=await model();
   assert.equal(after[0].motorSeat,-.02);assert.ok(after[2]>before[2]);
   assert.equal(await js("read('meshShift')"),'-0,02 мм');
   console.log('Seat',after[0].motorSeat,'motor temperature',after[2]);
   after[0].motorSeat=before[0].motorSeat;after[2]=before[2];
   assert.deepEqual(after,before);
   await shot('seat');
  }
  assert.equal(error,undefined);
  console.log('Solder bench OK');
 }finally{
  fs.rmSync(dir,{recursive:true,force:true});
 }
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
