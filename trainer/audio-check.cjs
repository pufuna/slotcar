// Run from trainer with electron audio-check.cjs. No real-time audio
// device or access to a player profile is needed.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const path=require('node:path');
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
 const code=buildSync({entryPoints:[path.join(__dirname,'audio-check.js')],write:false,bundle:true}).outputFiles[0].text;
 await win.loadURL('about:blank');
 const rows=await win.webContents.executeJavaScript(code+'\nwindow.checkSound()');
 assert.equal(rows.filter(r=>r.key==='grid').length,40);
 console.log(Object.keys(rows[0]).join(','));
 for(const r of rows){
  console.log(Object.values(r).join(','));
  const label=JSON.stringify(r);
  assert.ok(r.peak<1&&r.tail<.0005,label);
  if(['muted','mixOff'].includes(r.key)){assert.equal(r.peak,0,label);continue}
  if(r.key==='signal'){assert.ok(r.signal>.01&&r.rms<.0001,label);continue}
  assert.ok(r.rms>.00001,label);
  if(r.key==='grid')assert.ok(r.signal>.01&&r.stereo>.0001,label);
  if(r.key==='mono')assert.equal(r.stereo,0,label);
  if(['brushed','brushless','road','rivals'].includes(r.key))assert.equal(r.signal,0,label);
 }
 for(const rate of [44100,48000,96000]){
  const level=key=>rows.find(r=>r.key===key&&r.rate===rate).rms;
  assert.notEqual(level('brushed'),level('brushless'));
  assert.notEqual(level('rivals'),level('brushed'));
 }
}).then(()=>app.exit(0),err=>{console.error(err);app.exit(1)});
setTimeout(()=>app.exit(2),150000);
