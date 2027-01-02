// Run from trainer with electron audio-check.cjs. No real-time audio
// device or access to a player profile is needed. Optional --samples
// writes interleaved stereo PCM (48 kHz, s16le) to a fresh temp directory.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const path=require('node:path');
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
 const code=buildSync({entryPoints:[path.join(__dirname,'audio-check.js')],write:false,bundle:true}).outputFiles[0].text;
 await win.loadURL('about:blank');
 await win.webContents.executeJavaScript(code+';0');
 const live=await win.webContents.executeJavaScript('window.checkRoutes()');
 console.log('Live',JSON.stringify(live));
 assert.equal(live.rate,48000);
 assert.deepEqual(live.report.map(x=>x.channels),[8,8,1,1,0,8]);
 for(const x of live.report)assert.ok(x.key==='pause'?x.peak<.00001:x.peak>.001,JSON.stringify(x));
 assert.ok(live.smooth&&live.delays===40&&live.tones===40);
 assert.ok(live.bands>20&&live.bands<40);
 if(process.argv.includes('--routes'))return;
 for(const rate of [44100,48000,96000]){
  const probes=await win.webContents.executeJavaScript('window.probeWalls('+rate+')');
  assert.equal(probes.length,10);
  for(const p of probes){
   assert.ok(p.side>.0001&&Math.abs(p.arrival-rate*p.first)<2,JSON.stringify(p));
  }
  console.log('Room probes',rate,probes.map(p=>p.arrival));
 }
 const rows=await win.webContents.executeJavaScript('window.checkSound()');
 assert.equal(rows.filter(r=>r.key==='grid').length,40);
 console.log(Object.keys(rows[0]).join(','));
 for(const r of rows){
  console.log(Object.values(r).join(','));
 }
 for(const r of rows){
  const label=JSON.stringify(r);
  assert.ok(r.peak<1&&r.tail<.0005,label);
  if(['truerMuted','truerOff','muted','mixOff','ownPit','ownFinish','noRivals','locked'].includes(r.key)){assert.equal(r.peak,0,label);continue}
  if(r.key==='signal'){assert.ok(r.signal>.01&&r.rms<.0001,label);continue}
  assert.ok(r.rms>.00001,label);
  if(r.key==='grid')assert.ok(r.signal>.01&&r.stereo>.0001,label);
  if(r.key==='mono'||r.key==='monoDry')assert.equal(r.stereo,0,label);
  if(['brushed','brushless','road','rivals'].includes(r.key))assert.equal(r.signal,0,label);
 }
 for(const rate of [44100,48000,96000]){
  const level=key=>rows.find(r=>r.key===key&&r.rate===rate).rms;
  assert.ok(level('oneTyre')>level('spindle')&&level('twoTyres')>level('oneTyre'));
  assert.ok(level('wornPair')>1.3*level('pair'));
  assert.ok(level('rivalWornPair')>1.3*level('rivalPair'));
  // Float32 processing and convolution can round differently across
  // offline contexts. Compare the RMS well below one PCM quantisation step.
  assert.ok(Math.abs(level('motorOnlyWornPair')/level('motor')-1)<1e-6);
  assert.ok(level('wornCommutator')>level('motor'));
  assert.ok(level('lowCar')>level('highCar'));
  assert.notEqual(level('brushed'),level('brushless'));
  assert.ok(level('rivals')>level('one'));
  for(const key of ['parked','service','finished']){
   assert.ok(Math.abs(level(key)/level('one')-1)<.00001,key+' '+rate);
  }
  assert.notEqual(level('mono'),level('monoDry'));
  const stereo=key=>rows.find(r=>r.key===key&&r.rate===rate).stereo;
  assert.ok(stereo('half')>0&&stereo('half')<stereo('wide'));
  assert.ok(level('lostContact')<.9*level('brushed'));
  assert.ok(level('loose')<.4*level('brushed'));
 }
 const fs=require('node:fs');
 const out=process.argv.includes('--samples')&&fs.mkdtempSync(path.join(require('node:os').tmpdir(),'slotcar-motors-'));
 if(out)console.log('Audio directory',out);
 let reference;
 for(const key of ['dc','bldc','off','grid','gear','worn']){
  const {pcm,...r}=await win.webContents.executeJavaScript(`window.checkDrive('${key}',${!!out})`);
  console.log('Drive',JSON.stringify(r));
  assert.equal(r.drive,key==='bldc'?'bldc':'dc');
  assert.equal(r.opponents,key==='grid'?7:0);
  if(key==='gear')reference=r;
  if(key==='worn'){
   assert.equal(r.peakRpm,reference.peakRpm);
   assert.equal(r.max,reference.max);
   assert.ok(r.peak>reference.peak);
  }
  assert.ok(r.peak<1&&r.back>.01&&r.tail<.0005);
  if(key==='off'){
   assert.equal(r.offs,1);
   assert.ok(r.first>0&&r.first<1&&r.coast>0&&r.quiet<.0005);
  }else assert.ok(!r.offs&&r.laps>0);
  if(out)fs.writeFileSync(path.join(out,key+'.pcm'),Buffer.from(pcm,'base64'));
 }
}).then(()=>app.exit(0),err=>{console.error(err);app.exit(1)});
setTimeout(()=>app.exit(2),240000);
