// Run electron referee-check.cjs [--out DIR]. No audio device needed.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
app.whenReady().then(async()=>{
 const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
 const code=buildSync({entryPoints:[path.join(__dirname,'referee-check.js')],write:false,bundle:true}).outputFiles[0].text;
 await w.loadURL('about:blank');
 const js=code=>w.webContents.executeJavaScript(code);
 await js(code+';0');
 for(const rate of [44100,48000,96000]){
  const m=await js('window.probeVoice('+rate+')');
  assert.equal(m.rows.length,36);
  for(const row of m.rows){
   assert.ok(row.rms>.11&&row.rms<.24&&row.peak<1&&row.length>.38,JSON.stringify(row));
  }
  assert.ok(m.peak<1&&m.stop.rms>.05&&m.ready.rms>.05);
  assert.ok(Math.abs(m.ready.rms/m.half.rms-2)<.01);
  for(const k of ['tail','mute','pause'])assert.ok(m[k].peak<.0001,k+' '+m[k].peak);
  console.log(rate,m.rows.length,m.peak,m.ready.rms);
 }
 const mix=await js('window.mixVoice()');
 console.log(mix);
 assert.equal(mix.laps,2);assert.ok(mix.peak<1);
 assert.deepEqual(mix.events.map(e=>e.call),['ready','start','under','ready','start','last','finish']);
 const i=process.argv.indexOf('--out');
 if(i>0){
  const blocks=[];
  for(let n=0;n<mix.length;n+=48000){
   const a=await js('Array.from(window.pcm.subarray('+n+','+(n+48000)+'))');
   blocks.push(Buffer.from(Int16Array.from(a).buffer));
  }
  fs.writeFileSync(path.join(process.argv[i+1],'race.pcm'),Buffer.concat(blocks));
 }
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
