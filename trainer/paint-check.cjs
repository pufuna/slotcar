// Run with electron paint-check.cjs after npm run build.
// Add --pots to mouse-test every colour on each preset workbench.
// Use --save-coat then --read-coat with the same test user-data-dir to test
// a full restart. Only these two checks use a persistent test partition.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

// The wooden shelf repeats nine door colours. Keyboard focus intentionally
// visits each colour once, so project all 19 meshes for the mouse test.
async function woodenPots(preset,w,h){
 const T=await import('three');
 const {bench}=await import('./pit-bench.js'),{targets}=await import('./bench-targets.js');
 const {checkDesk}=await import('./pit-parts.js');
 const o=checkDesk(preset),ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const table=bench(o,'Пилот',2,'blue',true);
  table.updateMatrixWorld(true);
  const items=targets({bench:table,main:new T.Group(),spare:new T.Group()},null,o).items;
  const camera=new T.PerspectiveCamera(55,w/h,14,10000),look=new T.Vector3(0,203,0);
  camera.position.setFromSphericalCoords(Math.max(1000,300+1070*h/w)*.91,Math.PI/2-.35,-.22).add(look);
  camera.lookAt(look);camera.updateMatrixWorld();
  const pots=items.filter(a=>a.action.startsWith('ink-'));
  assert.equal(pots.length,19);
  assert.equal(pots.filter(a=>a.lift===5).length,9);
  return pots.map(a=>{
   const p=a.pos.clone().project(camera);
   return {ink:'#'+a.action.slice(4),offset:[(p.x+1)*w/2,(1-p.y)*h/2]};
  });
 }finally{delete globalThis.document}
}
app.whenReady().then(async()=>{
 const write=process.argv.includes('--save-coat'),restart=write||process.argv.includes('--read-coat');
 const win=new BrowserWindow({width:1100,height:660,useContentSize:true,frame:false,
  webPreferences:{partition:restart?'persist:paint-check-restart':'paint-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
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
 if(!restart||write){
  await win.loadFile(path);
  if(write)await js("localStorage.removeItem('paint-prod32');localStorage.removeItem('sketch-prod32-1');0");
  await js("Object.assign(localStorage,{course:'orsk',graphicsQuality:'low',model:'prod32'});0");
 }
 async function loadDesk(){
  await win.loadFile(path);
  win.focus();page.focus();
  await js(`window.el=id=>document.getElementById(id);
   window.click=id=>el(id).click();
   window.pots=()=>[...document.querySelectorAll('button[data-ink]')];
   window.pot=()=>pots().find(b=>!b.hidden&&b.tabIndex===0);
   window.saved=()=>localStorage.getItem('paint-prod32');0`);
  await until("el('practice').getClientRects().length&&document.querySelector('[data-tool]')?.style.top");
 }
 if(restart){
  const cyan='#09d6bb',yellow='#ffcd11';
  await loadDesk();
  const sketch="localStorage.getItem('sketch-prod32-1')";
  if(write){
   await js("document.querySelector('[data-ink=\""+cyan+"\"]').click();0");
   await until("el('studio').open&&el('coatBase').value==='"+cyan+"'");
   await js(`el('coatTemplates').children[2].click();
    el('coatInk').value='${yellow}';el('coatInk').dispatchEvent(new Event('change',{bubbles:true}));
    el('coatSlot').selectedIndex=1;click('coatStore');click('coatApply');0`);
   assert.equal(await js('saved()'),await js(sketch));
   assert.ok(await js(sketch));
   for(const shape of [1,2,0,2]){
    await js("el('shellShape').value='"+shape+"';el('shellShape').dispatchEvent(new Event('change',{bubbles:true}));0");
    assert.equal(await js('saved()'),(shape?'s'+shape+':':'')+await js(sketch));
   }
   page.session.flushStorageData();
   console.log('Applied chevron and changed mould four times');
  }else{
   assert.equal(await js("localStorage.model"),'prod32');
   const original=await js('saved()');
   assert.equal(original,'s2:'+await js(sketch));
   await js("document.querySelector('[data-tool=body]').click();0");
   assert.equal(await js("el('shellShape').value"),'2');
   await js("click('openStudio');0");
   await until("el('studio').open");
   const controls="[el('coatBase').value,el('coatInk').value,el('coatLayers').selectedOptions[0].textContent]";
   assert.deepEqual(await js(controls),[cyan,yellow,'1 · Шеврон']);
   await js("click('coatDelete');el('coatSlot').selectedIndex=1;el('coatSlot').onchange();click('coatLoad');0");
   assert.deepEqual(await js(controls),[cyan,yellow,'1 · Шеврон']);
   await js("click('coatCancel');0");
   assert.equal(await js('saved()'),original);
   console.log('Restart retained the coupe, both colours, stencil and stored sketch');
  }
  app.exit(0);return;
 }
 if(process.argv.includes('--pots')){
  const {presets}=await import('./pit-parts.js');
  for(const [variant,preset] of presets.entries()){
   await js("localStorage.setItem('pit-desk-v1',"+JSON.stringify(JSON.stringify(preset))+");0");
   if(variant===1)win.setContentSize(950,580);
   await loadDesk();
   if(variant===2){
    assert.equal(await js("pots().length"),0);
    await js("document.querySelector('[data-tool=paint]').click();0");
    await until("el('studio').open");
    await js("click('coatCancel');0");
    console.log(variant,'compact drawer OK');continue;
   }
   const colours=await js("pots().map(b=>b.dataset.ink)");
   assert.equal(new Set(colours).size,10);
   assert.equal(await js("pots().filter(b=>b.tabIndex===0).length"),1);
   const before=await js("saved()");
   const checks=variant===1?await woodenPots(preset,...await js("[pot().parentNode.clientWidth,pot().parentNode.clientHeight]")):
    colours.map(ink=>({ink}));
   for(const {ink,offset} of checks){
    await until("pot()?.style.top&&el('bodyBar').hidden");
    await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
    const [x,y,node]=await js(`(()=>{
     const offset=${JSON.stringify(offset)};
     const rect=(offset?pot().parentNode:pots().find(b=>b.dataset.ink==='${ink}')).getBoundingClientRect();
     const [dx,dy]=offset||[rect.width/2,rect.height/2];
     const [x,y]=[rect.x+dx,rect.y+dy].map(Math.round);
     return [x,y,document.elementFromPoint(x,y)?.tagName];
    })()`);
    // Exercise the real mesh picker rather than invoking the keyboard button.
    assert.equal(node,'CANVAS',variant+' '+ink);
    page.sendInputEvent({type:'mouseMove',x,y});
    for(const type of ['mouseDown','mouseUp'])page.sendInputEvent({type,button:'left',clickCount:1,x,y});
    await until("el('studio').open");
    assert.equal(await js("el('coatBase').value"),ink);
    await js("click('coatCancel');0");await until("!el('studio').open");
    if(await js("!el('bodyBar').hidden"))await js("document.querySelector('#bodyBar .toDesk').click();0");
    assert.equal(await js("saved()"),before);
   }
   console.log(variant,checks.length,'mouse picks and cancellations OK');
  }
  app.exit(0);return;
 }
 await loadDesk();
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
setTimeout(()=>app.exit(2),process.argv.includes('--pots')?600000:420000);
