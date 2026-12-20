// Run with electron room-smoke.cjs after npm run build.
// Two isolated profiles, manual LAN, no signalling service or STUN.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');

async function player(name){
 const window=new BrowserWindow({width:980,height:638,webPreferences:{
  partition:'test-room-'+name,contextIsolation:true,sandbox:true,backgroundThrottling:false
 }});
 await window.loadFile(join(__dirname,'index.html'));
 const js=script=>window.webContents.executeJavaScript(script);
 const until=async condition=>{
  for(let i=0;i<240;i++){
   if(await js(condition))return;
   await new Promise(resolve=>setTimeout(resolve,250));
  }
  throw Error(name+' timed out on '+condition);
 };
 await js(`window.el=id=>document.getElementById(id);
  window.click=id=>el(id).click();
  click('display');document.querySelector('[data-quality=low]').click();click('graphicsDone');
  click('friends');el('nickname').value='${name}';
  el('connectionMode').value='lan';el('connectionMode').onchange();0`);
 return {js,until};
}
async function test(){
 const a=await player('Вираж'),b=await player('Искра');
 await a.js("el('raceLength').value=5;click('host')");
 // Lose the first greeting. Deliver the second twice. Both pilots should
 // have exactly two seats and be able to race and leave normally.
 await b.js(`window.attempts=0;
  const send=RTCDataChannel.prototype.send;
  RTCDataChannel.prototype.send=function(data){
   if(JSON.parse(data).t==='hello'){
    if(++attempts===1)return;
    if(attempts===2)send.call(this,data);
   }
   return send.call(this,data);
  };
  click('asGuest');click('join')`);
 for(const [from,to] of [[a,b],[b,a]]){
  await from.until("!!el('invite').value");
  const code=await from.js("el('invite').value");
  await to.js("el('reply').value="+JSON.stringify(code)+";click('linkUp')");
 }
 await a.until("!el('launch').hidden&&!el('launch').disabled");
 await b.until("el('standings').children.length===2");
 assert.ok(await b.js('attempts>=2'));
 for(const client of [a,b]){
  assert.ok(await client.js("el('standings').children.length===2&&el('standings').innerText.includes('Искра')"));
 }
 console.log('Recovered greeting, two seats OK');
 await a.js("click('launch')");
 for(const client of [a,b]){
  await client.until("!el('raceBar').hidden&&el('raceBar').innerText.includes('из')");
  const own=await client.js("el('badge').textContent");
  const rival=client===a?'Искра':'Вираж';
  await client.js("dispatchEvent(new KeyboardEvent('keydown',{code:'F5'}));0");
  await client.until("!el('viewStrip').hidden&&el('watchLane').textContent!==el('badge').textContent");
  assert.ok(await client.js("el('watchPilot').textContent.includes('"+rival+"')"));
  assert.equal(await client.js("el('badge').textContent"),own);
  await client.js("dispatchEvent(new KeyboardEvent('keydown',{code:'Home'}));0");
  await client.until("el('watchLane').textContent===el('badge').textContent");
  console.log('Watch '+rival+' and return OK');
  await client.js("click('raceBar')");
  await client.until("el('room').open&&el('roomHome').getClientRects().length");
 }
 await b.js("click('roomHome')");
 await b.until("!el('room').open&&!el('desk').hidden");
 await a.until("el('room').open&&!el('netIntro').hidden");
 await a.js("click('leave')");
 await a.until("!el('room').open&&!el('desk').hidden");
 console.log('Guest and host → menu OK');
}
app.whenReady().then(test).then(()=>app.exit(0),err=>{console.error(err);app.exit(1)});
setTimeout(()=>app.exit(2),420000);
