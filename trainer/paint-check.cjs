// Run with electron paint-check.cjs after npm run build.
// Use an in-memory profile, with no change to the player's workbench or artwork.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1100,height:660,useContentSize:true,frame:false,
  webPreferences:{partition:'paint-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
 const page=win.webContents;
 const js=code=>page.executeJavaScript(code);
 page.on('console-message',event=>{
  if(/Uncaught|CONTEXT_LOST|Shader Error/.test(event.message)){
   console.error(event.message);app.exit(1);
  }
 });
 async function until(code){
  const limit=Date.now()+45000;
  while(Date.now()<limit){
   if(await js('Boolean('+code+')'))return;
   await sleep(120);
  }
  console.error(await js("[document.activeElement.id,document.activeElement.dataset.ink,el('studio').open,el('coatBase').value,el('coatHint').textContent]"));
  throw Error('Timed out waiting for '+code);
 }
 const path=join(__dirname,'index.html');
 await win.loadFile(path);
 await js("Object.assign(localStorage,{course:'orsk',graphicsQuality:'low',model:'prod32'});0");
 await win.loadFile(path);
 win.focus();page.focus();
 await js(`window.el=id=>document.getElementById(id);
  window.click=id=>el(id).click();
  window.pots=()=>[...document.querySelectorAll('button[data-ink]')];
  window.pot=()=>pots().find(b=>!b.hidden&&b.tabIndex===0);
  window.saved=()=>localStorage.getItem('paint-prod32');0`);
 await until("pot()?.style.top");
 const first=await js('pot().dataset.ink');
 assert.equal(first,'#f23421');
 assert.equal(await js('pots().length'),10);
 const key=(keyCode,modifiers=[])=>{
  for(const type of keyCode==='Space'?['keyDown','char','keyUp']:['keyDown','keyUp'])page.sendInputEvent({type,keyCode,modifiers});
 };
 await js('pot().focus();0');
 key('Left');
 await until("document.activeElement===pot()&&pot().dataset.ink==='#fd6512'");
 assert.match(await js('pot().ariaLabel'),/Оранжевая/);
 const tryOrange=await js("saved()");
 key('Space');
 await until("el('studio').open&&el('coatBase').value==='#fd6512'");
 assert.equal(await js('saved()'),tryOrange);
 key('Z',['control']);
 await until("el('coatBase').value!=='#fd6512'");
 await js("click('coatRedo');el('coatTemplates').firstElementChild.click();el('coatInk').focus();0");
 const previous=await js("el('coatInk').value");
 key('Right');
 await until("el('coatInk').value!=="+JSON.stringify(previous));
 assert.equal(await js("el('coatBase').value"),'#fd6512');
 const stencil=await js("el('coatInk').value");
 await js("click('coatApply');0");
 await until("!el('studio').open&&saved()!=="+JSON.stringify(tryOrange));
 const applied=await js('saved()');
 assert.ok(applied);
 console.log('Keyboard, undo, redo, stencil and apply OK');
 await js("document.querySelector('#bodyBar .toDesk').click();0");
 await until('pot()?.style.top');
 // Send one standard gamepad poll per edge, independent of GPU speed.
 win.focus();page.focus();
 await js(`window.padKeys=[];
  window.testPad={id:'Bench Test',connected:true,index:0,mapping:'standard',
   axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
  navigator.getGamepads=()=>{
   const down=padKeys.shift();
   testPad.buttons.forEach((b,i)=>b.value=+(down===i));
   return [testPad];
  };0`);
 await until("document.hasFocus()&&el('noPad').hidden&&el('padMenus').checked");
 async function press(key){
  await js('padKeys.push('+key+',-1)');
  await until('!padKeys.length');
  return js("document.querySelector('.padFocus')?.id");
 }

 // Navigate by visible rows without assuming a fixed pixel position.
 for(let i=0;i<42;i++){
  if(await js("!!document.querySelector('.padFocus[data-ink]')"))break;
  console.log('Navigation',await press(13),await js("document.activeElement.dataset.tool??''"));
 }
 assert.ok(await js("!!document.querySelector('.padFocus[data-ink]')"),'reachable workbench paints');
 const before=await js('pot().dataset.ink');
 await press(5);
 const next=await js('pot().dataset.ink');
 assert.notEqual(before,next);
 await press(4);
 assert.equal(await js('pot().dataset.ink'),before);
 await press(0);
 await until("el('studio').open&&el('coatApply').classList.contains('padFocus')");
 assert.equal(await js("el('coatBase').value"),before);
 await press(5);
 assert.equal(await js("el('coatBase').value"),next);
 assert.equal(await js("el('coatInk').value"),stencil);
 await press(1);
 await until("!el('studio').open");
 assert.equal(await js('saved()'),applied);
 console.log('Controller, preview, stencil and cancellation OK');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),420000);
