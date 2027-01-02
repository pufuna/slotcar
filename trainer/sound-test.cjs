// Run electron sound-test.cjs [--out DIR] under trainer.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
app.whenReady().then(async()=>{
 const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
 const code=buildSync({entryPoints:[path.join(__dirname,'sound-test.js')],write:false,bundle:true}).outputFiles[0].text;
 await w.loadURL('about:blank');
 const js=code=>w.webContents.executeJavaScript(code);
 await js(code+';0');
 for(const rate of [44100,48000,96000]){
  const rows=await js('window.signalTest('+rate+')');
  console.log(rate,JSON.stringify(rows));
  const baseline=rows[0];
  for(const [i,r] of rows.entries()){
   assert.ok(Math.abs(r.attack-baseline.attack)<1e-5&&r.end<1e-6);
   assert.ok(Math.abs(r.count-baseline.count)<1e-5);
   const ratio=r.body/baseline.body;
   if(i>=1&&i<=3)assert.ok(ratio>.23&&ratio<.28);
   else assert.ok(Math.abs(1-ratio)<1e-5);
  }
  assert.equal(rows[4].voice,0);
  assert.ok(Math.abs(baseline.voice-rows[3].voice)<.00001);
 }
 const mix=await js('window.listenTest()');
 console.log('Mix',JSON.stringify(mix));
 assert.deepEqual(mix.events.map(x=>x[1]),['ready','start','ready','start','last','last','last','last','ready','start']);
 const {solo,all,back,rivals}=mix.comparison;
 assert.ok(solo<1e-5&&all<1e-5&&back<1e-5&&rivals>.001);
 const {before,during,released,after,attack,green}=mix.sliders;
 assert.ok(before<1e-5&&attack<1e-5&&after<1e-4);
 assert.ok(during>.001&&released>.001&&green>.001);
 assert.equal(mix.loops,mix.stops);assert.ok(mix.loops>200);
 assert.ok(mix.diff<.00001&&mix.peak<1&&mix.tail<.00001);
 assert.ok(mix.speech>.01&&mix.drive>.001&&mix.motor>.001&&mix.mix>.01);
 assert.deepEqual(mix.game,[0,-.24,0]);
 const i=process.argv.indexOf('--out');
 if(i>0){
  const blocks=[];
  for(let n=0;n<mix.length;n+=48000){
   const a=await js('Array.from(window.pcm.subarray('+n+','+(n+48000)+'))');
   blocks.push(Buffer.from(Int16Array.from(a).buffer));
  }
  fs.writeFileSync(path.join(process.argv[i+1],'start.pcm'),Buffer.concat(blocks));
 }
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
