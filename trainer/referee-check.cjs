// Run electron referee-check.cjs [--out DIR] [--field | --incidents] [--rooms]. No audio device needed.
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
 for(const tone of ['original','low','baritone'])for(const rate of [44100,48000,96000]){
  const m=await js('window.probeVoice('+rate+','+JSON.stringify(tone)+')');
  assert.equal(m.rows.length,111);
  assert.ok(m.bytes<14*1024*1024);
  for(const row of m.rows){
   assert.ok(row.rms>.11&&row.rms<.24&&row.peak<1&&row.length>.38,JSON.stringify(row));
  }
  if(tone!=='original'){
   const changes=m.rows.filter(r=>r.key.startsWith('lane'));
   assert.equal(changes.length,24);
   for(const r of changes){
    if(tone==='low')assert.ok(r.gap>=.055&&r.gap<=.105&&r.number>.14,JSON.stringify(r));
    else assert.ok(r.gap>=.065&&r.gap<=.16&&r.number>.14,JSON.stringify(r));
   }
  }
  assert.ok(m.peak<1&&m.stop.rms>.05&&m.ready.rms>.05);
  assert.ok(Math.abs(m.ready.rms/m.half.rms-2)<.01);
  for(const k of ['tail','mute','pause'])assert.ok(m[k].peak<.0001,k+' '+m[k].peak);
  console.log(tone,rate,m.rows.length,m.peak,m.ready.rms,'opening / all ms',m.opening,m.decoded,'PCM bytes',m.bytes);
 }
 const i=process.argv.indexOf('--out');
 async function save(name,length){
  if(i<0)return;
  const blocks=[];
  for(let n=0;n<length;n+=48000){
   const a=await js('Array.from(window.pcm.subarray('+n+','+(n+48000)+'))');
   blocks.push(Buffer.from(Int16Array.from(a).buffer));
  }
  fs.writeFileSync(path.join(process.argv[i+1],name+'.pcm'),Buffer.concat(blocks));
 }
 if(process.argv.includes('--rooms'))for(const rate of [44100,96000,48000]){
  const rows=await js('window.probeRooms('+rate+')');
  assert.equal(rows.length,rate===48000?40:10);
  const range=key=>{
   const values=rows.map(row=>row[key]);
   return [Math.min(...values),Math.max(...values)];
  };
  console.log('Rooms',rate,rows.length,JSON.stringify(Object.fromEntries(
   ['attack','mono','tail','peak','gain','wet','side'].map(key=>[key,range(key)]))));
  for(const r of rows){
   assert.ok(r.attack<1e-5&&r.mono<1e-5&&r.tail<1e-5&&r.peak<1,JSON.stringify(r));
   assert.ok(Math.abs(r.gain)<2&&r.wet>-35&&r.wet<-9&&r.side>-50,JSON.stringify(r));
  }
  if(rate===48000)await save('halls',rate*4*6);
 }
 const comparison=await js('window.compareTones()');
 for(const {key,original,low,baritone,difference} of comparison){
  assert.ok(difference>.03&&original.peak<1&&low.peak<1,key);
  assert.ok(Math.abs(20*Math.log10(low.rms/original.rms))<1,key);
  const db=20*Math.log10(baritone.rms/low.rms);
  console.log(key,'baritone vs low dB',db.toFixed(2));
  assert.ok(baritone.peak<1&&Math.abs(db)<1.2,key);
 }
 console.log('Three tones, six calls at matched levels OK');
 await save('tones',24*48000);
 const field=await js('window.probeField()');
 console.log('Car, bench and start ratios',JSON.stringify(field));
 for(const [i,n] of [1,.70,.40,1].entries()){
  assert.ok(Math.abs(field.grid[i]-n)<.002);
  assert.ok(Math.abs(field.bench[i]-1)<.002);
 }
 assert.ok(Math.abs(field.signal[1]-1)<.00001);
 const incidents=process.argv.includes('--incidents');
 const fieldRun=incidents||process.argv.includes('--field');
 const mix=await js('window.mixVoice('+fieldRun+','+incidents+')');
 assert.equal(mix.cars,fieldRun?8:1);
 assert.ok(mix.events.every(e=>e.rms>.01));
 console.log(mix);
 assert.equal(mix.laps,incidents?3:2);assert.ok(mix.peak<1);
 if(incidents){
  const remaining=mix.events.at(-1).t-mix.finalSlide;
  assert.ok(remaining>.25&&remaining<.50);
 }
 assert.deepEqual(mix.events.map(e=>e.call),['ready','start',
  ...(incidents?['marshal1','marshals','pile']:['under']),'ready','start','last','finish']);
 await save('race',mix.length);
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
