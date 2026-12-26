// Run with electron pair-check.cjs after npm run build. A fresh partition
// prevents the test's paint, tyres and times from reaching a player's desk.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1450,height:850,useContentSize:true,frame:false,
  webPreferences:{partition:'pair-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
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
  throw Error('Timed out waiting for '+code);
 }
 const path=join(__dirname,'index.html');
 await win.loadFile(path);
 await js("Object.assign(localStorage,{course:'orsk',graphicsQuality:'low',model:'prod32','setup-es32':JSON.stringify({frame:'horky',rotor:'z25',shunts:'braid'})});0");
 await win.loadFile(path);
 await js(`window.el=id=>document.getElementById(id);
  window.click=id=>el(id).click();
  window.tray=()=>document.querySelector('[data-tool=removed]');
  window.fit=()=>el('setSpare').ariaPressed==='true';
  window.choose=color=>document.querySelector('[data-tyres='+color+']').click();0`);
 await until("el('practice').getClientRects().length");
 assert.equal(await js('!!tray()'),false);
 await js("click('benchStatus');0");
 const panel="el('modal').open&&!el('tyrePanel').hidden";
 await until(panel);
 assert.equal(await js("el('setSpare').disabled&&el('changeSet').disabled"),true);
 await js("choose('colour');click('backTyres');0");
 await until("!el('modal').open&&tray()&&!tray().hidden&&tray().style.top");
 const original=await js("localStorage.prod32Tyres");
 assert.equal(original,'colour');
 // Take a second car out of the case. Its wheels and the first model's
 // detached pair must belong to separate practice sessions.
 const pick=id=>"document.querySelector('[data-take="+id+"]').click();0";
 const onTable=id=>"!el('modal').open&&localStorage.model==='"+id+"'&&el('practice').getClientRects().length";
 const rack="el('rackList').getClientRects().length";
 const workshop="el('modal').open&&!el('tunePanel').hidden";
 await js("click('modelCard');0");await until(rack);
 await js(pick('es32'));await until(workshop);
 const frame=id=>js("document.querySelector('#frameCards [data-frame="+id+"]').click();0");
 await frame('dubick');await frame('horky');
 await js("click('tuneApply');0");await until(onTable('es32'));
 assert.equal(await js("JSON.parse(localStorage['setup-es32']).rotor"),'z25');
 console.log('Horky armature after Dubick preview OK');
 assert.equal(await js("!!tray()"),false);
 await js("click('modelCard');0");await until(rack);
 await until("document.querySelector('[data-take=prod32]').classList.contains('stored')");
 assert.match(await js("document.querySelector('[data-take=prod32]').title"),/Снятая пара/);
 await js(pick('prod32'));await until(workshop);
 assert.match(await js("el('refitSummary').innerText"),/Из ящика/);
 await js("click('tuneCancel');0");await until(rack+"&&!el('modal').open");
 assert.equal(await js("localStorage.model"),'es32');
 await js(pick('prod32'));await until(workshop);
 await js("click('tuneApply');0");await until(onTable('prod32'));
 await until("tray()&&!tray().hidden&&tray().style.top");
 assert.equal(await js("localStorage.prod32Tyres"),original);
 console.log('Switch, preview, cancel, bring back the same spare pair OK');
 // Hit the rendered object via the canvas, with the overlay hidden.
 const [x,y]=await js("(()=>{const r=tray().getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]})()");
 console.log('Tray at',x,y);
 for(const type of ['mouseMove','mouseDown','mouseUp'])page.sendInputEvent({type,x,y,button:'left',clickCount:1});
 await until(panel+'&&fit()');
 assert.ok(await js("el('setLabel').textContent.includes('Чёрная')&&el('tyreSwitch').hidden"));
 await js("click('backTyres');0");
 await until("!el('modal').open&&tray()");
 assert.equal(await js("localStorage.prod32Tyres"),original);
 // The focusable equivalent must work for keyboard and controller menus.
 await js("tray().click();click('changeSet');0");
 await until(panel+"&&!fit()&&localStorage.prod32Tyres==='black'");
 win.setContentSize(920,560);
 await until('innerHeight===560');
 assert.ok(await js("el('tyrePanel').scrollHeight<=el('tyrePanel').clientHeight+1&&el('changeSet').getBoundingClientRect().bottom<=innerHeight"));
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
 assert.equal(await press(15),'setSpare');
 await press(0);
 assert.ok(await js("fit()&&el('setLabel').textContent.includes('Цветная')"));
 assert.equal(await press(13),'changeSet');
 await press(0);
 await until("!fit()&&localStorage.prod32Tyres==='colour'");
 await press(1);
 await until("!el('modal').open&&tray()");
 await press(9);
 await until("document.body.classList.contains('driving')");
 await press(9);
 await until("!document.body.classList.contains('driving')&&!el('modal').open");
 await js("click('wearButton');0");
 await until(panel);
 assert.equal(await js("el('setSpare').disabled"),false);
 await js("click('backTyres');0");
 await until("!el('modal').open&&tray()");
 await win.loadFile(path);
 assert.equal(await js("localStorage.prod32Tyres"),'colour');
 assert.equal(await js("!!document.querySelector('[data-tool=removed]')"),false);
 console.log('Spare rear pair, preview, mouse and gamepad, compact layout and new session OK');
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
setTimeout(()=>app.exit(2),260000);
