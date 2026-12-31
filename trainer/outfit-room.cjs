// Run electron outfit-room.cjs for an isolated two-player WebRTC race over LAN.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {buildSync}=require('esbuild');

app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-outfits-'));
 try{
  const path=join(dir,'index.html');
  const html=fs.readFileSync(join(__dirname,'index.html'),'utf8');
  fs.writeFileSync(path,'<!doctype html><meta charset="utf-8"><base href="'+pathToFileURL(__dirname+'/').href+'">'+html.slice(html.indexOf('<link rel="stylesheet"'),html.indexOf('<script src="scene.min.js"'))+'</body>');
  const code=buildSync({entryPoints:[join(__dirname,'outfit-room.js')],bundle:true,write:false}).outputFiles[0].text;
  async function client(index,look){
   const w=new BrowserWindow({width:560,height:420,show:false,webPreferences:{
    backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-friends-'+index}});
   const wc=w.webContents,js=script=>wc.executeJavaScript(script);
   let error;
   wc.on('console-message',e=>{if(/Uncaught/.test(e.message))console.error(error=e.message)});
   await w.loadFile(path);
   const id=await js(code+';runRoom('+JSON.stringify(look)+','+(index?.21:.19)+')');
   async function wait(condition,seconds=25){
    for(let i=0;i<seconds*5;i++){
     assert.equal(error,undefined);
     if(await js('Boolean('+condition+')'))return;
     await new Promise(resolve=>setTimeout(resolve,200));
    }
    throw Error(condition+' '+await js("[el('roomNotice').textContent,el('raceBar').textContent]"));
   }
   return {id,js,wait};
  }
  const a=await client(0,{cut:5,kit:4,print:1,beard:1,glasses:0}),b=await client(1,{kit:8,print:3,tint:5,cut:3});
  assert.notEqual(a.id,b.id);
  await a.js("el('raceLength').value=5;click('host')");
  await b.js("click('asGuest');click('join')");
  for(const [from,to] of [[a,b],[b,a]]){
   await from.wait("el('invite').value");
   const token=await from.js("el('invite').value");
   await to.js("el('reply').value="+JSON.stringify(token)+";click('linkUp')");
  }
  await a.wait("!el('launch').hidden&&!el('launch').disabled");
  await a.js("click('launch')");
  await b.wait("net.active");
  const grid=await a.js('roster()');
  assert.deepEqual(await b.js('roster()'),grid);
  assert.deepEqual(grid.map(row=>row[2]),[a.id,b.id]);
  assert.equal(grid[0][1],grid[1][1]);
  console.log('Same start list over WebRTC',grid);
  for(const p of [a,b]){
   await p.wait("!el('roomPodium').hidden",160);
   const frames=await p.js("startFrames");
   assert.ok(frames.length>1&&frames[0][0]<frames.at(-1)[0]);
   assert.ok(frames.every(([offset,remaining,time],i)=>
    offset<0&&Math.ceil(-offset)===remaining&&time===0&&(!i||offset>=frames[i-1][0])));
   assert.equal(await p.js("net.startOffset"),0);
   console.log('Continuous start pose frames before green',frames.length);
   await p.js("click('roomPodium')");
  }
  const winners=await a.js("result");
  assert.deepEqual(await b.js("result"),winners);
  assert.deepEqual(winners.map(d=>d.outfit).sort(),[a.id,b.id].sort());
  assert.ok(winners.every(d=>d.laps===5));
  console.log('Two matching results',winners);
  const copy=await a.js('snapshot()');
  await a.js("click('roomHome')");
  // The guest owns their result even after the host closes the room.
  assert.ok(await b.js("net.active&&!el('roomPodium').hidden"));
  const guest=await b.js('snapshot()');
  const at=process.argv.indexOf('--out');
  if(at>0){
   const save=(file,data)=>fs.writeFileSync(join(process.argv[at+1],file),Buffer.from(data.split(',')[1],'base64'));
   save('room.png',copy);
   save('room-guest.png',guest);
  }
  assert.ok(guest===copy,'Both peers should have identical podium images');
  console.log('Identical PNG on the guest after the host left');
  await b.js("click('roomHome')");
  await b.wait('!net.active');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
setTimeout(()=>app.exit(2),245000);
