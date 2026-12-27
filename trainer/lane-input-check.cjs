// Run after npm run build with: electron lane-input-check.cjs
// Native input matters here: dispatchEvent does not reproduce Chromium's
// synthetic button click on releasing a held Space key.
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const path=require('node:path');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1060,height:656,frame:false,useContentSize:true,
  webPreferences:{backgroundThrottling:false,partition:'lane-check',sandbox:true,contextIsolation:true}});
 const wc=win.webContents;
 const js=source=>wc.executeJavaScript(source);
 async function until(condition,limit=25000){
  const deadline=Date.now()+limit;
  while(Date.now()<deadline){
   if(await js('Boolean('+condition+')'))return;
   await wait(100);
  }
  throw Error('Timed out waiting for '+condition);
 }
 async function mouse(selector){
  const [x,y]=await js(`(()=>{
   const r=document.querySelector('${selector}').getBoundingClientRect();
   return [Math.floor(r.x+r.width/2),Math.floor(r.y+r.height/2)]
  })()`);
  wc.sendInputEvent({type:'mouseMove',x,y});
  for(const type of ['mouseDown','mouseUp'])wc.sendInputEvent({type,x,y,button:'left',clickCount:1});
 }
 function press(keyCode,held=false){
  wc.sendInputEvent({type:'keyDown',keyCode});
  if(held)for(let i=0;i<5;i++){
   for(const type of ['keyDown','char'])wc.sendInputEvent({type,keyCode,modifiers:['isAutoRepeat']});
  }
  wc.sendInputEvent({type:'keyUp',keyCode});
 }
 const page=path.join(__dirname,'index.html');
 await win.loadFile(page);
 await js(`Object.assign(localStorage,{course:'ufa',model:'prod24',graphicsQuality:'low',view:'pilot',
  'key-gas-ufa-3':'[24,55,80,0]'});0`);
 await win.loadFile(page);
 await js(`window.el=id=>document.getElementById(id);
  window.opens=0;window.repeats=0;
  new MutationObserver(()=>{if(el('modal').open&&!el('lanes').hidden)opens++})
    .observe(el('modal'),{attributes:true,attributeFilter:['open']});
  window.addEventListener('keydown',e=>{if(e.code==='Space'&&e.repeat&&e.defaultPrevented)repeats++});
  el('practice').click();0`);
 const racing="document.body.classList.contains('driving')&&!el('modal').open";
 const picker="el('modal').open&&!el('lanes').hidden";
 await until(racing);
 await mouse('#badge');await until(picker);
 await mouse('#options button:nth-child(3)');
 await until("!el('modal').open&&el('badge').textContent==='3'");
 press('Space',true);
 await until('repeats===5');
 assert.equal(await js('opens'),1);
 await until(racing);
 // With focus on another dashboard button, repeats must still be consumed.
 await js("el('badge').focus();0");
 press('Space',true);
 await until('repeats===10');
 assert.equal(await js('opens'),1);
 wc.sendInputEvent({type:'keyDown',keyCode:'Z'});
 for(const lap of [2,3]){
  await until("Number(el('lap').textContent)>="+lap+"||el('modal').open",85000);
  assert.equal(await js('opens'),1);
  press('Space',true);
  await until('repeats==='+5*(lap+1));
  assert.equal(await js('opens'),1);
  assert.equal(await js(racing),true);
 }
 wc.sendInputEvent({type:'keyUp',keyCode:'Z'});
 console.log('Two laps after mouse lane change and held throttle');
 // Pausing while still on full throttle moves focus to a dialog button.
 // Auto-repeat must not arm that button, even on the first frame open.
 async function holdThrough(keyCode,open){
  const before=await js('repeats');
  wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
  press(keyCode);await until(open);
  for(let n=0;n<3;n++)for(const type of ['keyDown','char']){
   wc.sendInputEvent({type,keyCode:'Space',modifiers:['isAutoRepeat']});
  }
  wc.sendInputEvent({type:'keyUp',keyCode:'Space'});
  await until('repeats==='+String(before+3));
  assert.equal(await js(open),true);
 }
 await holdThrough('J',"el('lapBook').open");
 // A deliberate new press still activates the focused Close button.
 await js("el('bookClose').focus();0");
 for(const type of ['keyDown','char','keyUp'])wc.sendInputEvent({type,keyCode:'Space'});
 await until("!el('lapBook').open");
 await holdThrough('L',picker);
 console.log('Held Space does not act on a newly focused dialog');
 press('4');await until("!el('modal').open&&el('badge').textContent==='4'");
 assert.equal(await js('opens'),2);
 await js(`window.pad={index:0,connected:true,id:'QA',mapping:'standard',axes:[0,0,0,0],
   buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  window.button=(i,v)=>{pad.buttons[i]={value:v,pressed:v>.5}};
  window.framesDone=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))));
  framesDone()`);
 async function button(i){
  await js('button('+i+',1);framesDone()');
  await js('button('+i+',0);framesDone()');
 }
 await button(8);await until(picker);
 await button(15);await button(0);
 await until("!el('modal').open&&el('badge').textContent!=='4'");
 await js('button(7,.35);framesDone()');
 await until(racing);
 await js('button(7,0);framesDone()');
 assert.equal(await js('opens'),3);
 console.log('Keyboard, gamepad View, D-pad, A and trigger passed');
 // A fresh lane has no chart. Reopen the previous lane and inspect the
 // two recorded laps without leaving practice or restarting the clock.
 await button(10);await until("el('lapBook').open&&el('bookTrace').hidden");
 const laneCount=await js("el('bookLanes').children.length");
 for(let i=1;i<laneCount&&await js("el('bookTrace').hidden");i++)await button(4);
 assert.equal(await js("el('bookTrace').hidden"),false);
 await button(2);await until("!el('analysis').hidden");
 assert.equal(await js("el('traceLane').textContent"),'Дорожка 3');
 assert.equal(await js("el('traceLap').selectedIndex"),0);
 await button(5);
 assert.equal(await js("el('traceLap').selectedIndex"),1);
 const end=await js("Number(el('tracePosition').max)");
 await button(14);
 assert.equal(await js("Number(el('tracePosition').value)"),end-1);
 await button(8);
 assert.equal(await js("document.activeElement.id"),'traceCompare');
 await button(5);
 assert.equal(await js("el('traceCompare').value"),'none');
 await button(5);
 assert.equal(await js("document.querySelectorAll('#traceMap .tracePart').length"),24);
 assert.equal(await js("el('traceLap').selectedIndex"),1);
 await button(0);
 assert.equal(await js("document.activeElement.id"),'tracePosition');
 if(await js("!el('traceLoss').hidden")){
  await button(10);assert.equal(await js("+el('tracePosition').value%16"),0);
 }
 await button(1);await until("el('analysis').hidden&&el('lapBook').open");
 await mouse('#bookTrace');await until("!el('analysis').hidden");
 press('Escape');await until("el('analysis').hidden&&el('lapBook').open");
 press('J');await until("!el('lapBook').open");
 assert.equal(await js(racing),false);
 assert.equal(await js('opens'),3);
 console.log('Practice charts, previous lane, gamepad, mouse and keyboard passed');
 console.log('PASS');
}).then(()=>app.quit(),err=>{console.error(err);app.exit(1)});
setTimeout(()=>app.exit(2),270000);
