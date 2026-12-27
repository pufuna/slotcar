// Run with electron room-smoke.cjs after npm run build.
// Two isolated profiles, manual LAN, no signalling service or STUN.
// Use --held-input to check delayed frames, room feedback and blur.
// To test mixed versions pass --old-host or --old-guest followed by
// the trainer directory of a trusted local build from v0.112.0 onwards.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');

const oldHost=process.argv.indexOf('--old-host'),oldGuest=process.argv.indexOf('--old-guest');
async function player(name,guest=false){
 const previous=guest?oldGuest:oldHost;
 const dir=previous>0?process.argv[previous+1]:__dirname;
 const window=new BrowserWindow({width:980,height:638,webPreferences:{
  partition:'test-room-'+name,contextIsolation:true,sandbox:true,backgroundThrottling:false
 }});
 await window.loadFile(join(dir,'index.html'));
 const js=script=>window.webContents.executeJavaScript(script);
 if(guest){
  // Join a different venue, class and lane with a serviced solo car at home.
  await js("Object.assign(localStorage,{course:'orsk',lane:3,model:'prod32',graphicsQuality:'low'});0");
  await window.loadFile(join(dir,'index.html'));
 }
 const until=async (condition,tries=240)=>{
  for(let i=0;i<tries;i++){
   if(await js(condition))return;
   await new Promise(resolve=>setTimeout(resolve,250));
  }
  const state=await js("[el('roomNotice').textContent,el('raceBar').textContent]");
  throw Error(name+' timed out on '+condition+' '+state.join(' / '));
 };
 await js(`window.el=id=>document.getElementById(id);
  window.click=id=>el(id).click();
  click('display');document.querySelector('[data-quality=low]').click();click('graphicsDone');
  window.prefs=()=>['course','model','lane','prod32Tyres'].map(k=>localStorage.getItem(k));
  window.bench=()=>[el('practice').textContent,el('badge').textContent,el('modelName').textContent,el('venueName').textContent,!!document.querySelector('[data-tool=removed]')];0`);
 if(guest){
  await js("click('practice');click('pause');click('wearButton');document.querySelector('[data-tyres=colour]').click();click('backTyres');0");
  await until("!el('modal').open&&bench()[4]");
 }
 const prefs=await js('prefs()'),bench=await js('bench()');
 await js(`click('friends');el('nickname').value='${name}';
  el('connectionMode').value='lan';el('connectionMode').onchange();0`);
 // Previous clients may already support the temperature and trace
 // columns. Always require both from the build under test.
 const legacy=previous>0&&!await js("!!el('bookHeat')");
 const trace=previous<0||await js("!!el('traceLater')");
 return {legacy,trace,js,until,prefs,bench,capture:()=>window.webContents.capturePage()};
}
async function finishRace(players){
 const stockHeat=players.every(p=>!p.legacy);
 // Simulate two foreground keyboards. Keep the 3D view small on CPU-only
 // hosts so the 250 ms stale-input guard does not continually cut power.
 for(const p of players){
  await p.until("el('raceBar').getClientRects().length&&!el('room').open");
  await p.js(`Object.defineProperty(document,'hasFocus',{value:()=>true});
   el('screen').style.cssText+=';width:320px!important;height:180px!important';
   dispatchEvent(new Event('resize'));
   dispatchEvent(new KeyboardEvent('keydown',{code:'KeyZ'}));0`);
 }
 for(const p of players)await p.until("el('room').open&&el('roomTitle').textContent==='Финиш'",720);
 const readings=[],plots=[];
 for(const [index,p] of players.entries()){
  await p.js("dispatchEvent(new KeyboardEvent('keyup',{code:'KeyZ'}));0");
  assert.equal(await p.js("document.querySelectorAll('#standings .pilotTimes').length"),2);
  const rows=[];
  for(const name of ['Вираж','Искра']){
   const button=await p.js(`(()=>{
    const b=[...document.querySelectorAll('#standings button')].find(el=>el.textContent.includes('${name}'));
    const time=b.closest('div').querySelector('b').textContent;
    b.click();return time;
   })()`);
   const r=await p.js(`[el('lapBook').open,el('bookCount').textContent,el('bookRaceTime').textContent,
     el('bookLine').textContent,el('bookGas').textContent,el('bookRows').rows[0].cells[4].textContent,
     el('bookBest').textContent,el('bookTotal').textContent]`);
   console.log(name,r);
   assert.equal(r[0],true);assert.equal(r[1],'5');assert.ok(button.includes(r[2]));
   assert.equal(r[2],r[5]+' с');assert.notEqual(r[3],'—');assert.notEqual(r[4],'—');
   rows.push(r);
   if(!p.legacy){
    const sample=await p.js(`(()=>{
     const chart=el('bookHeat'),times=el('bookTimes');
     const values=[...el('bookRows').rows].map(row=>[row.cells[5].textContent,row.cells[6].textContent]);
     // The virtual display may have parked the mouse over a lap.
     el('bookRows').rows[0].dispatchEvent(new PointerEvent('pointerleave'));
     return [chart.hidden,values,times.scrollWidth-times.clientWidth,
      el('heatLine').getAttribute('points'),el('heatAt').textContent];
    })()`);
    const [hidden,values,overflow,points,final]=sample;
    assert.equal(hidden,!stockHeat);assert.ok(overflow<=1,'timing columns clipped');
    assert.ok(values.every(([temp,gap])=>(!stockHeat?temp==='—':!!temp.match(/^\d+,\d$/))&&gap.match(/^\d+,\d{3}$/)));
    if(stockHeat){
     assert.equal(points.split(' ').length,6);
     assert.equal(final,'Круг 5 · '+values[0][0]+' °C');
     assert.ok(button.endsWith(values[0][0]+' °C'));
     rows.push(values);
    }else assert.ok(!button.includes('°C'));
   }
   if(name==='Вираж'&&!index&&process.argv.includes('--shots')){
    const dir=process.argv[process.argv.indexOf('--shots')+1];
    await p.js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0))))");
    await new Promise(resolve=>setTimeout(resolve,700));
    require('node:fs').writeFileSync(join(dir,'sprint.jpg'),(await p.capture()).toJPEG(94));
   }
   if(p.trace){
    const trace=await p.js(`(()=>{
     if(el('bookTrace').hidden)throw Error('Missing sprint analysis');
     click('bookTrace');
     if(el('analysis').hidden||el('traceLap').options.length!==5)throw Error('Missing sprint laps');
     const lines=[];
     for(let i=0;i<5;i++){
      el('traceLap').selectedIndex=i;el('traceLap').onchange();
      el('tracePosition').value=el('tracePosition').max;el('tracePosition').oninput();
      lines.push([el('traceTime').textContent,el('tracePlot').innerHTML]);
     }
     return lines;
    })()`);
    assert.equal(trace[0][0],await p.js("el('bookRows').rows[0].cells[2].textContent"));
    plots.push(trace);
    if(!index&&name==='Искра'&&process.argv.includes('--shots')){
     const dir=process.argv[process.argv.indexOf('--shots')+1];
     await p.js("if(!el('traceReleases').hidden)click('traceLater');0");
     await new Promise(resolve=>setTimeout(resolve,700));
     require('node:fs').writeFileSync(join(dir,'rival.jpg'),(await p.capture()).toJPEG(94));
    }
    if((index?oldGuest:oldHost)<0||await p.js("!!el('traceCompare')")){
     const [caption,delta,ms,parts,fits]=await p.js(`(()=>{
      const pair=el('traceCompare'),option=pair.querySelector('[data-best]');
      if(!option)throw Error('Missing second driver');
      pair.value=option.value;pair.onchange();
      const ms=s=>Math.round(Number(s.replace(',','.'))*1000);
      const delta=ms(el('traceTime').textContent)-ms(el('otherTime').textContent);
      if(ms(el('traceDelta').textContent)!==delta)throw Error('Wrong finish delta');
      const parts=el('traceMap').querySelectorAll('.tracePart');
      const fits=el('lapBook').scrollWidth<=el('lapBook').clientWidth+1;
      if(!el('traceLoss').hidden)click('traceLoss');
      return [option.text,ms(el('traceDelta').textContent),ms(el('traceTime').textContent)-ms(el('otherTime').textContent),parts.length,fits];
     })()`);
     assert.ok(caption.startsWith(name==='Вираж'?'Искра':'Вираж'));
     assert.equal(delta,ms);assert.equal(parts,24);assert.ok(fits);
     console.log('Matched across lanes',name,caption,delta);
     if(!index&&name==='Вираж'&&process.argv.includes('--shots')){
      const dir=process.argv[process.argv.indexOf('--shots')+1];
      await new Promise(resolve=>setTimeout(resolve,700));
      require('node:fs').writeFileSync(join(dir,'comparison.jpg'),(await p.capture()).toJPEG(94));
     }
    }
    await p.js("click('traceBack');0");
   }
   const wear=await p.js(`(()=>{
    if(el('bookWear').hidden)throw Error('Missing race measurements');
    click('bookWear');
    return [...el('bookCondition').querySelectorAll('tbody tr')].map(row=>Array.from(row.cells,c=>c.textContent))
   })()`);
   assert.equal(wear.length,8);
   if(!stockHeat){
    assert.deepEqual(wear[4].slice(1),['—','—','—']);
    if(!p.legacy)assert.match(await p.js("el('bookNote').textContent"),/совместимости/);
   }else{
    assert.equal(wear[4][1],'22,0');
    assert.ok(parseFloat(wear[4][2].replace(',','.'))>22);
    assert.equal(wear[4][2],rows.at(-1)[0][0]);
    assert.equal(wear[0][2],rows.at(-1)[0][1]);
   }
   assert.ok(parseFloat(wear[0][2].replace(',','.'))<parseFloat(wear[0][1].replace(',','.')));
   rows.push(wear);
   if(name==='Вираж'&&!index&&process.argv.includes('--shots')){
    const dir=process.argv[process.argv.indexOf('--shots')+1];
    await p.js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0))))");
    await new Promise(resolve=>setTimeout(resolve,700));
    require('node:fs').writeFileSync(join(dir,'friends.jpg'),(await p.capture()).toJPEG(94));
   }
   await p.js("click('bookClose');0");
   await p.until("!el('lapBook').open&&el('room').open");
  }
  readings.push(rows);
 }
 assert.deepEqual(readings[0],readings[1]);
 if(players.every(p=>p.trace)){
  assert.equal(plots.length,4);
  assert.ok(JSON.stringify(plots.slice(0,2))===JSON.stringify(plots.slice(2)),'Pilot speed, throttle or lift markers differ');
  console.log('Five telemetry plots for both pilots agree on both computers');
 }
 console.log('Both finish boards and both pilot journals agree');
 const [host,guest]=players;
 await guest.js("document.querySelector('#standings .pilotTimes').click();0");
 const times=await guest.js("el('bookRows').textContent");
 const last=await guest.js("click('bookWear');el('bookCondition').textContent");
 await host.js("click('roomHome');0");
 await host.until("!el('room').open&&!el('desk').hidden");
 await new Promise(resolve=>setTimeout(resolve,1300));
 const retained=await guest.js("[el('roomTitle').textContent,el('lapBook').open,el('bookRows').textContent]");
 console.log('After host left',retained.slice(0,2));
 assert.deepEqual(retained,['Финиш',true,times]);
 assert.equal(await guest.js("el('bookCondition').textContent"),last);
 await guest.js("click('bookClose');click('roomPodium');0");
 await guest.until("el('podium').open");
 await guest.js("click('podiumBack');click('roomHome');0");
 await guest.until("!el('room').open&&!el('desk').hidden");
 for(const p of players){
  assert.deepEqual(await p.js('prefs()'),p.prefs);
  assert.deepEqual(await p.js('bench()'),p.bench);
 }
 console.log('Finish remains available until local exit and both benches restored');
}
// The guest renders at most two frames per second. Intervals still run
// normally, as they do on a slow GPU. Inspect the actual SC54 payloads.
async function heldInput(host,guest){
 await guest.until("el('raceBar').getClientRects().length&&!el('room').open");
 await guest.js(`{
  window.localFocus=true;
  Object.defineProperty(document,'hasFocus',{value:()=>localFocus});
  window.heldTicks=0;window.afterBlur=[];window.zeroTicks=0;
  const raf=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=cb=>{
   const due=performance.now()+500;
   return raf(function wait(t){if(t<due)return raf(wait);cb(t)});
  };
  const sender=RTCDataChannel.prototype.send;
  RTCDataChannel.prototype.send=function(data){
   const packet=JSON.parse(data);
   if(packet.t==='input'){
    const [n,gas]=packet.data;
    if(!localFocus)afterBlur.push([n,gas]);
    else if(gas===.3)heldTicks+=n;
    else if(!gas&&heldTicks)zeroTicks+=n;
   }
   return sender.call(this,data);
  };
  dispatchEvent(new KeyboardEvent('keydown',{code:'KeyZ'}));
 }0`);
 await guest.until("heldTicks>=360");
 const cut=await guest.js("localFocus=false;dispatchEvent(new Event('blur'));zeroTicks");
 await guest.until("afterBlur.reduce((a,p)=>a+p[0],0)>=180");
 assert.ok(await guest.js("afterBlur.every(p=>p[1]===0)"));
 await guest.js("localFocus=true;dispatchEvent(new KeyboardEvent('keyup',{code:'KeyZ'}));click('raceBar');0");
 await guest.until("el('room').open&&el('roomInput').getClientRects().length");
 const message=await guest.js("el('roomInput').innerText");
 assert.match(message,/При удержании газа/);
 assert.ok(message.includes(cut?'на '+Math.round(cut*1000/240)+' мс.':'Удержание учтено.'),message+' vs '+cut);
 assert.ok(await host.js("el('roomInput').hidden"));
 console.log('Held, neutral, release OK',await guest.js('heldTicks'),cut,message);
 if(process.argv.includes('--shots')){
  const dir=process.argv[process.argv.indexOf('--shots')+1];
  await new Promise(resolve=>setTimeout(resolve,1500));
  require('node:fs').writeFileSync(join(dir,'input.jpg'),(await guest.capture()).toJPEG(94));
 }
 await guest.js("click('roomHome');0");
 await guest.until("!el('room').open&&!el('desk').hidden&&el('roomInput').hidden");
}
async function test(){
 const a=await player('Вираж'),b=await player('Искра',true);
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
 // Delay the first clock probe or the final green including all data
 // behind it. Keep the reliable channel's original delivery order.
 const delayed=process.argv.includes('--delay-green')?'start':process.argv.includes('--delay-check')?'clock':'';
 if(delayed)await a.js(`{
  const original=RTCDataChannel.prototype.send;
  const backlog=[];
  window.delivered=false;
  RTCDataChannel.prototype.send=function(data){
   if(delivered||!backlog.length&&JSON.parse(data).t!==${JSON.stringify(delayed)})return original.call(this,data);
   if(!backlog.length)setTimeout(()=>{
    window.delivered=true;
    for(const item of backlog)original.call(this,item);
   },5600);
   backlog.push(data);
  };
 }0`);
 const freeze=process.argv.includes('--freeze');
 if(freeze)await b.js(`{
  const send=RTCDataChannel.prototype.send;
  const raf=window.requestAnimationFrame.bind(window);
  window.resumeAt=0;window.quietTicks=0;
  window.requestAnimationFrame=cb=>raf(function frame(t){
   if(t<resumeAt)return raf(frame);
   cb(t);
  });
  RTCDataChannel.prototype.send=function(data){
   const packet=JSON.parse(data);
   if(packet.t==='ready')return setTimeout(()=>send.call(this,data),6600);
   if(packet.t==='input'){
    // Exclude the initial burst from the count. Only measure samples
    // sent during the pause, well after the first animation callback.
    if(!resumeAt)window.resumeAt=performance.now()+14000;
    const remaining=resumeAt-performance.now();
    if(remaining>0&&remaining<12000&&packet.data[1]===0)window.quietTicks+=packet.data[0];
   }
   return send.call(this,data);
  };
 }0`);
 await a.js("click('launch')");
 if(process.argv.includes('--held-input'))return heldInput(a,b);
 if(process.argv.includes('--finish'))return finishRace([a,b]);
 if(freeze){
  await a.until("el('raceBar').innerText.includes('Готовы')");
  await b.until("window.resumeAt&&performance.now()>resumeAt+1200");
  assert.ok(await b.js('quietTicks>1600'));
  console.log('Neutral ticks during freeze',await b.js('quietTicks'));
 }
 if(delayed){
  await a.until("window.delivered");
  await b.until("!el('raceBar').hidden&&el('raceBar').innerText.includes('из')");
  await a.until("!el('raceBar').classList.contains('lagging')&&!el('room').open");
  // The previous release could briefly show the grid, then disconnect.
  await new Promise(r=>setTimeout(r,4000));
  for(const client of [a,b])assert.ok(await client.js("!el('room').open&&!el('raceBar').hidden&&el('roadSpeed').textContent==='0'"));
  console.log('Delayed',delayed,'OK');
 }
 if(freeze){
  await b.until("document.hasFocus()&&!el('room').open&&el('roadSpeed').textContent==='0'");
  await b.js("dispatchEvent(new KeyboardEvent('keydown',{code:'KeyZ'}));0");
  await b.until("Number(el('roadSpeed').textContent.replace(',','.'))>0");
  await b.js("dispatchEvent(new KeyboardEvent('keyup',{code:'KeyZ'}));0");
  console.log('Guest accelerates after recovery OK');
 }
 for(const client of [a,b]){
  // Preparation alone allows 90 s when two renderers share a software GPU.
  await client.until("!el('raceBar').hidden&&el('raceBar').innerText.includes('из')",440);
  assert.deepEqual(await client.js('prefs()'),client.prefs,'local choices during network race');
  const own=await client.js("el('badge').textContent");
  const rival=client===a?'Искра':'Вираж';
  assert.ok(await client.js("el('liveOrder').hidden&&el('liveState').hidden&&el('carTags').hidden"));
  await client.js("for(const code of ['KeyT','KeyI','KeyN','F5'])dispatchEvent(new KeyboardEvent('keydown',{code}));0");
  await client.until("!el('viewStrip').hidden&&el('watchLane').textContent!==el('badge').textContent");
  assert.ok(await client.js("el('watchPilot').textContent.includes('"+rival+"')"));
  await client.until("document.querySelector('#liveOrder .following')?.textContent.includes('"+rival+"')");
  assert.equal(await client.js("el('liveOrder').querySelectorAll('tbody tr').length"),2);
  assert.equal(await client.js("document.querySelector('#liveOrder .mine .laneChip').textContent"),own);
  assert.equal(await client.js("document.querySelector('#liveState .laneChip').textContent"),own);
  assert.ok(await client.js("!el('carTags').hidden"));
  const up=client===a;
  await client.js("for(const code of ['KeyB','"+(up?'ArrowUp':'ArrowDown')+"'])dispatchEvent(new KeyboardEvent('keydown',{code}));dispatchEvent(new KeyboardEvent('keyup',{code:'KeyB'}));0");
  assert.equal(await client.js("el('bl').textContent"),up?'60%':'50%');
  assert.ok(await client.js("el('viewFeedback').textContent.includes('Дорожка "+own+"')"));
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
 for(const client of [a,b]){
  assert.deepEqual(await client.js('prefs()'),client.prefs);
  assert.deepEqual(await client.js('bench()'),client.bench);
 }
 console.log('Guest and host → original workbench OK');
}
app.whenReady().then(test).then(()=>app.exit(0),err=>{console.error(err);app.exit(1)});
setTimeout(()=>app.exit(2),420000);
