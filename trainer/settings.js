const defaults={
 frameCap:0,showFrameTime:false,renderScale:100,shadowSize:-1,filterLevel:0,lens:true,mirrors:true,shellMotion:true,marshals:'auto',drivers:'auto',
 startGain:80,judgeTone:'baritone',judgeGain:72,judgeDuck:30,softStart:true,judgeMode:'race',motorGain:100,gearGain:100,brushWhine:65,rivalGain:70,roadGain:100,impacts:100,reverb:100,widthStereo:100,muteBackground:true,
 roadFov:64,chaseGap:29,chaseHeight:84,pilotScale:100,eyeHeight:102,followRate:100,anticipate:100,orbitRate:100,invertY:false,
 miniMap:true,marker:true,showMeters:true,showCaution:true,showOrder:false,showCondition:false,showNames:false,helpKeys:true,dashStyle:'full',dashTransparency:0,
 gasResume:true,deadZone:2.5,triggerCurve:'linear'
};
export const prefs={...defaults};
const $=id=>document.getElementById(id);
export function displayProfile(base,settings=prefs){
 return {...base,scale:base.scale*settings.renderScale/100,
  shadow:settings.shadowSize<0?base.shadow:settings.shadowSize,
  filter:settings.filterLevel||base.filter};
}
export function restoreInput(input,value){
 input.value=value;
 input.dispatchEvent(new Event('input'));
}
export function settings(ui){
 let current,activeSync;
 function update(id,value){
  const el=$(id);
  if(el.type==='checkbox')el.checked=value;
  else el.value=value;
  if(el.tagName==='SELECT'&&el.selectedIndex<0)el.value=defaults[id];
  prefs[id]=el.type==='checkbox'?el.checked:typeof defaults[id]==='number'?Number(el.value):el.value;
  if(el.type==='range')el.nextElementSibling.textContent=el.value+({eyeHeight:' см',roadFov:'°',chaseGap:' см',chaseHeight:' мм'}[id]??'%');
 }
 function interfaceStyle(){
  const b=document.body;
  b.classList.toggle('noTips',!prefs.helpKeys);
  b.classList.toggle('noMiniMap',!prefs.miniMap);
  b.classList.toggle('noMarker',!prefs.marker);
  b.dataset.dash=prefs.dashStyle;
  b.style.setProperty('--hudAlpha',1-prefs.dashTransparency/100);
 }
 for(const [id,value] of Object.entries(defaults)){
  const el=$(id);
  // The old slider controlled both channels. Honour a previous mute.
  const stored=localStorage.getItem('prefs-'+id);
  if(id==='gearGain'&&stored===null){
   update(id,prefs.motorGain);
   localStorage.setItem('prefs-gearGain',prefs.gearGain);
  }else update(id,stored===null?value:typeof value==='boolean'?stored==='true':stored);
  el.oninput=()=>{
   update(id,el.type==='checkbox'?el.checked:el.value);
   localStorage.setItem('prefs-'+id,prefs[id]);
   if(id==='pilotScale')ui.zoom(prefs.pilotScale/100);
   if(el.closest('#interfacePage'))interfaceStyle();
   if(['renderScale','filterLevel','shadowSize'].includes(id))ui.graphics();
   ui.redraw();
  };
 }
 interfaceStyle();
 $('cameraMode').oninput=()=>ui.camera($('cameraMode').value);
 function page(id){
  current=id;
  for(const tab of $('tabs').children){
   const selected=id===tab.dataset.page;
   if(selected)$('optionTitle').textContent=tab.textContent;
   tab.setAttribute('aria-pressed',selected);$(tab.dataset.page).hidden=!selected;
  }
  $('settingsPage').scrollTop=0;
  $('defaults').disabled=id==='devicesPage'||id==='stationPage';
  ui.station(id==='stationPage');
  $('cameraMode').value=ui.view();
  update('pilotScale',Math.round(ui.zoom()*100));
 }
 for(const tab of $('tabs').children)tab.onclick=()=>page(tab.dataset.page);
 $('defaults').onclick=()=>{
  for(const [id,v] of Object.entries(defaults))if($(current).contains($(id))){
   update(id,v);$(id).dispatchEvent(new Event('input'));
  }
  if(current==='graphics'){
   $('quality').querySelector('[data-quality=high]').click();
   $('fpsToggle').checked=false;$('fpsToggle').dispatchEvent(new Event('change'));
   $('syncMode').value='on';$('syncMode').dispatchEvent(new Event('input'));
   $('windowMode').value='window';$('windowMode').dispatchEvent(new Event('input'));
  }
  if(current==='cameraPage')ui.camera('pilot');
  if(current==='controls')ui.resetCurve();
  for(const [id,v] of Object.entries({maxGas:100,keyGas0:30,keyGas1:55,keyGas2:80,keyRise:0,sensitivity:50,brake:55,choke:0,volume:65})){
   if(id==='brake'&&$('curveSettings').hidden)continue;
   if($(current).contains($(id)))restoreInput($(id),v);
  }
  page(current);
 };
 const native=window.displayOptions;
 $('restartBox').hidden=true;
 $('restartApp').onclick=()=>native?.restart();
 function syncInfo(){
  $('restartBox').hidden=!native||!activeSync||activeSync===$('syncMode').value;
  $('syncHelp').textContent=!native?'Синхронизация и полноэкранный режим доступны в приложении.':
   $('syncMode').value==='on'?'Синхронизация ограничивает частоту кадров частотой экрана.':
   'При отключении возможны разрывы изображения и повышенная нагрузка на видеокарту. Драйвер может ограничивать FPS.';
 }
 $('syncMode').disabled=$('windowMode').disabled=!native;
 $('syncMode').oninput=async()=>{
  syncInfo();
  if(!native)return;
  $('restartApp').disabled=true;
  try{await native.set('sync',$('syncMode').value==='on')}
  catch{$('syncHelp').textContent='Не удалось сохранить режим синхронизации.'}
  finally{$('restartApp').disabled=false}
 };
 $('windowMode').oninput=()=>native?.set('fullscreen',$('windowMode').value==='full');
 syncInfo();
 native?.read().then(v=>{
  activeSync=v.active?'on':'off';
  $('syncMode').value=v.sync?'on':'off';
  $('windowMode').value=v.fullscreen?'full':'window';
  syncInfo();
 });
 return page;
}

// Keep time independent of the FPS cap. Skip only the graphics pass, carry
// fractional frame intervals, and never replay a queue after a long stall.
export function frameGate(){
 let due=0,previous;
 return (now,cap)=>{
  if(!cap||cap!==previous){due=now;previous=cap}
  if(now+.15<due)return false;
  const interval=cap?1000/cap:0;
  due=Math.max(now-interval,due)+interval;
  if(due<=now)due=now+interval;
  return true;
 };
}
