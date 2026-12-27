// Run with electron menu-smoke.cjs after npm run build.
// An in-memory partition keeps this pilot's saves separate from the player's.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function test(){
 const win=new BrowserWindow({width:1210,height:680,webPreferences:{
  partition:'test-menu',contextIsolation:true,sandbox:true,backgroundThrottling:false
 }});
 const page=win.webContents;
 const js=code=>page.executeJavaScript(code);
 const until=async condition=>{
  for(let i=0;i<225;i++){
   if(await js(condition))return;
   await sleep(100);
  }
  const status=await js("['badge','watchLane','watchPilot','watchTitle'].map(id=>el(id)?.textContent).join(' / ')");
  throw Error('Timed out waiting for '+condition+' · '+status);
 };
 const esc=async()=>{
  win.focus();page.focus();
  for(const type of ['keyDown','keyUp'])page.sendInputEvent({type,keyCode:'Escape'});
  await until("el('modal').open&&visible('raceHome')");
  assert.ok(await js("el('raceHome').getBoundingClientRect().bottom<innerHeight"));
 };
 const home="!el('modal').open&&visible('practice')&&el('botBar').hidden&&!document.body.classList.contains('botHeat')";
 async function loadMenu(){
  await win.loadFile(join(__dirname,'index.html'));
  await js(`window.el=id=>document.getElementById(id);
   window.visible=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();0`);
  await until(home);
 }
 await loadMenu();
 await js("click('display');document.querySelector('[data-quality=low]').click();click('graphicsDone')");
 await until(home);
 assert.equal(await js("document.querySelectorAll('.toolTip,[data-marker]').length"),0);
 const sound="click('display');document.querySelector('[data-page=sound]').click()";
 const mix="Array.from(el('sound').querySelectorAll('input'),e=>e.type==='checkbox'?e.checked:Number(e.value))";
 await js(sound);
 const defaults=await js(mix);
 assert.equal(defaults.length,10);
 const custom=[38,73,56,29,25,48,13,91,0,false];
 await js(`Array.from(el('sound').querySelectorAll('input')).forEach((el,i)=>{
  const v=${JSON.stringify(custom)}[i];
  if(el.type==='checkbox')el.checked=v;else el.value=v;
  el.dispatchEvent(new Event('input'));
 });click('graphicsDone')`);
 await until(home);
 await loadMenu();await js(sound);
 assert.deepEqual(await js(mix),custom);
 await js("click('defaults')");
 assert.deepEqual(await js(mix),defaults);
 await js("click('graphicsDone')");
 await until(home);
 console.log('Mixer, mono with reflections, reload and reset OK');
 await js("click('practice');click('badge');el('options').children[7].click()");
 await until("!el('modal').open&&el('badge').textContent==='8'&&visible('workshop')");
 await js("click('workshop')");
 await until(home);
 for(const [menu,start] of [['bots','botGo'],['cup','tourGo'],['career','seasonGo']]){
  await js("click('"+menu+"')");
  if(menu==='bots')await js("el('botCount').value='7';el('botCount').dispatchEvent(new Event('change'))");
  await until("visible('"+start+"')&&!el('"+start+"').disabled");
  await js("click('"+start+"')");
  // The Russian qualifying call precedes the live heat.
  if(await js("el('dispatch').open"))await js("click('callStart')");
  await until("visible('botBar')&&!el('modal').open&&el('badge').disabled");
  if(menu==='bots'){
   win.focus();page.focus();
   for(const expected of ['Звук выключен','Громкость']){
    for(const type of ['keyDown','keyUp'])page.sendInputEvent({type,keyCode:'F6'});
    await until("el('viewFeedback').textContent.startsWith('"+expected+"')");
   }
   console.log('F6 mute and restore with seven rivals OK');
  }
  await esc();
  if(menu==='bots'){
   await js("click('close')");
   await until("visible('workshop')&&!el('modal').open");
   await js("click('botBar')");
   await until("visible('raceHome')");
  }
  await js("el('modal').scrollTop=el('modal').scrollHeight");
  assert.ok(await js("el('raceHome').getBoundingClientRect().top>=el('modal').getBoundingClientRect().top"));
  await js("click('raceHome')");
  await until(home);
  if(menu!=='bots'){
   await js("click('"+menu+"')");
   await until(menu==='cup'?"visible('tourResume')":"el('seasonGo').textContent==='Продолжить'");
   await js("click('close')");
   await until(home);
  }
  console.log(menu,'→ menu OK');
 }
 // Supply one standard pad to the same polling loop used in a real race.
 win.focus();page.focus();
 await js(`window.padKeys=[];
  window.testPad={id:'Menu test',connected:true,index:0,mapping:'standard',
   axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
  navigator.getGamepads=()=>{
   const down=padKeys.shift();
   testPad.buttons.forEach((b,i)=>b.value=+(Array.isArray(down)?down.includes(i):i===down));
   return [testPad];
  };
  click('bots');click('botGo')`);
 await until("document.hasFocus()&&visible('botBar')&&el('noPad').hidden&&el('padMenus').checked");
 const press=async key=>{
  // Wait for actual input polls even on a software renderer.
  await js('padKeys.push('+JSON.stringify(key)+',-1)');
  await until('!padKeys.length');
 };
 const own=await js("el('badge').textContent");
 // The home chip auto-hides after 2.8 seconds. Observe the actual
 // visible frame, even when a software renderer takes longer to poll.
 await js(`window.seen=[];
  new MutationObserver(()=>{
   if(visible('viewStrip'))seen.push(el('watchLane').textContent);
  }).observe(el('watchLane'),{childList:true})`);
 const watching="seen.length&&seen.at(-1)";
 await press(5);await until(watching+"!==el('badge').textContent");
 assert.equal(await js("el('badge').textContent"),own);
 await press(4);await until(watching+"===el('badge').textContent");
 await press(5);await until(watching+"!==el('badge').textContent");
 await press(11);await until(watching+"===el('badge').textContent");
 const observed=await js("seen");
 assert.deepEqual(observed,[observed[0],own,observed[0],own]);
 assert.notEqual(observed[0],own);
 await press(2);await until("visible('cameraHelp')&&el('viewContext').textContent");
 assert.ok(await js("document.body.classList.contains('driving')"));
 await press(2);await until("!visible('cameraHelp')");
 console.log('RB → LB → RB → R3 → X OK');
 for(const [key,box] of [[14,'liveOrder'],[15,'liveState'],[12,'carTags']]){
  await press(key);await until("visible('"+box+"')");
  await press(key);await until("!visible('"+box+"')");
 }
 console.log('D-pad ← → ↑ OK');
 await press([6,12]);await until("el('bl').textContent==='60%'&&el('carTags').hidden");
 await press([6,13]);await until("el('bl').textContent==='55%'&&el('carTags').hidden");
 console.log('LT + D-pad ↑ ↓ OK');
 await press(9); // Menu
 await until("el('modal').open&&visible('raceHome')");
 await press(8); // View must select, never quit.
 await until("el('modal').open&&document.activeElement===el('raceHome')&&el('raceHome').classList.contains('padFocus')");
 await press(0);
 await until(home);
 console.log('Menu → View → A OK');
}
app.whenReady().then(test).then(()=>app.exit(0),err=>{console.error(err);app.exit(1)});
setTimeout(()=>app.exit(2),420000);
