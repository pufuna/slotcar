// Run electron outfit-check.cjs [--out DIR] after npm run build.
// Exercise the shipped profile dialog, persistence and F7 shot in a private partition.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict'),fs=require('node:fs');
app.whenReady().then(async()=>{
 const w=new BrowserWindow({width:1066,height:728,frame:false,useContentSize:true,
  webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-outfit'}});
 const wc=w.webContents,js=code=>wc.executeJavaScript(code);
 let error;
 wc.on('console-message',e=>{if(/INVALID_OPERATION|Shader Error|CONTEXT_LOST|Uncaught/.test(e.message))console.error(error=e.message)});
 const at=process.argv.indexOf('--out'),out=at<0?null:process.argv[at+1];
 const page=join(__dirname,'index.html');
 const frame=()=>js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))");
 async function boot(){
  await w.loadFile(page);w.focus();wc.focus();
  await js("window.el=id=>document.getElementById(id);window.hit=id=>el(id).click();window.pick=(k,i)=>document.querySelector('[data-pick='+k+']').children[i].click();window.field=(id,i)=>{el(id).selectedIndex=i;el(id).dispatchEvent(new Event('change'))};0");
  assert.equal(error,undefined);
 }
 async function snap(name,dialog=true){
  await frame();
  assert.equal(error,undefined);
  if(dialog)assert.ok(await js("el('outfit').open&&el('outfit').scrollWidth<=el('outfit').clientWidth+1&&el('outfit').scrollHeight<=el('outfit').clientHeight+1"));
  if(out){
   // Wait for the compositor as well as the WebGL canvas. Under software
   // rendering the first capture can still contain the previous lens.
   await wc.capturePage();
   await frame();
   fs.writeFileSync(join(out,name+'.jpg'),(await wc.capturePage()).toJPEG(97));
  }
  console.log(name,'OK');
 }
 const tap=keyCode=>{for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode})};
 const current=()=>js("localStorage.getItem('slotcar-pilot-outfit-v1')");
 const pixels=()=>js("el('driverPhoto').toDataURL()");
 await boot();
 await js("Object.assign(localStorage,{course:'orsk',lane:3,model:'es24',graphicsQuality:'low',view:'pilot',pilotName:'Вираж'});0");
 // Capture both sides of reset with the same renderer settings.
 await boot();
 await js("hit('homePilot');0");
 const original=await pixels();
 await js("field('chooseCut',5);field('choosePrint',1);hit('chooseGlasses');hit('chooseBeard');pick('kit',4);hit('outfitLeft');0");
 await snap('profile');
 await js("hit('outfitRight');0");
 const chosen=await pixels();
 assert.notEqual(chosen,original);
 await js("hit('outfitSave');0");
 const {packOutfit}=await import('./driver-outfit.js');
 const code=String(packOutfit({cut:5,print:1,kit:4,beard:1,glasses:0}));
 assert.equal(await current(),code);
 await boot();
 await js("hit('homePilot');0");
 assert.equal(await pixels(),chosen);
 await js("hit('outfitLens');0");
 assert.equal(await js("el('outfitLens').ariaPressed"),'true');
 assert.notEqual(await pixels(),chosen);
 await snap('portrait');
 await js("hit('outfitLens');hit('outfitRight');0");
 assert.match(await js("el('driverPhoto').ariaLabel"),/В полный рост/);
 await snap('standing');
 await js("hit('outfitLeft');hit('outfitLens');0");
 assert.equal(await pixels(),chosen);
 await js("hit('outfitReset');0");
 const reset=await pixels();
 if(reset!==original&&out){
  for(const [name,png] of [['original',original],['reset',reset]]){
   fs.writeFileSync(join(out,name+'.png'),Buffer.from(png.split(',')[1],'base64'));
  }
 }
 assert.ok(reset===original,'Reset did not reproduce the original portrait');
 // The hairline used to sample a neighbour outside the root layer.
 // Exercise each cut before comparing the same pose pixel for pixel.
 const cuts=await js("el('chooseCut').options.length");
 const portraits=new Set();
 for(let i=0;i<cuts;i++){
  await js("field('chooseCut',"+i+");0");
  portraits.add(await pixels());
  await js("hit('outfitReset');0");
  assert.equal(await js("el('chooseCut').selectedIndex"),0);
  assert.ok(await pixels()===original,'Hairline changed after resetting cut '+i);
 }
 assert.equal(portraits.size,cuts);
 console.log('All',cuts,'haircuts distinct and reset pixel for pixel');
 tap('Escape');await frame();
 assert.equal(await js("el('outfit').open"),false);
 assert.equal(await current(),code);
 w.setContentSize(816,560);
 await js("hit('career');hit('outfitFromCareer');0");
 assert.equal(await pixels(),chosen);
 await js("field('chooseCut',4);field('choosePrint',3);hit('chooseGlasses');hit('chooseBeard');pick('tone',2);pick('tint',7);pick('kit',8);hit('outfitRight');0");
 await snap('compact');
 await js("hit('outfitLens');hit('outfitLens');hit('outfitRight');0");
 await snap('small-standing');
 await js("hit('outfitCancel');0");
 assert.ok(await js("el('modal').open&&!el('careerPanel').hidden&&!el('outfit').open"));
 await js("el('modal').close();hit('display');hit('outfitFromSettings');0");
 assert.equal(await pixels(),chosen);
 assert.ok(await js("el('outfit').open&&el('modal').open"));
 await js("hit('outfitCancel');el('modal').close();0");
 assert.equal(await current(),code);
 w.setContentSize(1152,720);w.focus();wc.focus();
 await js("hit('bots');hit('botGo');if(el('dispatch').open)hit('callStart');0");
 assert.ok(await js("!el('botBar').hidden&&!el('modal').open"));
 tap('F7');await frame();
 assert.ok(await js("el('watchTitle').textContent.startsWith('Зона пилотов')"));
 await snap('station',false);
 tap('F4');await snap('lineup',false);
 tap('F4');await snap('grip',false);
 tap('F4');await snap('stance',false);
 assert.ok(await js("el('watchTitle').textContent.startsWith('В полный рост')"));
 tap('F4');await frame();
 assert.ok(await js("el('watchTitle').textContent.startsWith('Зона пилотов')"));
 console.log('Appearance saved, cancellation, nested menus, game reload and four views OK');
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
setTimeout(()=>app.exit(2),760000);
