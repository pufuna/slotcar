import {moveCell,moveCondition,moveDelay,nextGasMode} from './corner-sheet.js';
import {stepTrace} from './corner-trace.js';
import {adjacentPot,changePigment} from './pigments.js';

// Web Gamepad standard mapping. Copy values because Chromium can reuse pad objects.
export function stick(value=0){
 const n=Math.max(0,Math.abs(value)-.18)/.82;
 return Math.sign(value)*Math.min(1,n*n);
}
export function padReader(){
 let device,previous=[],held='',repeat=0;
 return (pad,channel,now)=>{
  const id=pad&&[pad.index,pad.id].join(':');
  const buttons=pad?.buttons.map((b,i)=>channel==='b'+i?0:b.value)||[];
  const axes=pad?.axes.map((a,i)=>channel==='a'+i?0:a)||[];
  const pressed=i=>buttons[i]>.55;
  const horizontal=pressed(15)?1:pressed(14)?-1:axes[0]||0;
  const vertical=pressed(13)?1:pressed(12)?-1:axes[1]||0;
  const direction=Math.max(Math.abs(horizontal),Math.abs(vertical))<.56?'':Math.abs(horizontal)>Math.abs(vertical)?
   (horizontal>0?'right':'left'):(vertical>0?'down':'up');
  const edge=i=>pressed(i)&&!(previous[i]>.55);
  const keys=['accept','back','inspect','camera','prev','next','','','view','start','chassis','rear'];
  const button=keys.find((key,i)=>key&&edge(i));
  let action=button;
  if(device!==id){
   // Require a release after focus, reconnect or switching devices.
   action='';held=direction;repeat=Infinity;
  }else if(direction!==held||now>=repeat){
   if(direction&&!action)action=direction;
   repeat=now+(direction===held?115:380);
   held=direction;
  }
  // Only physical button edges. Do not toggle on stick travel, D-pad
  // auto-repeat, a reconnect or a button already assigned to throttle.
  let panel;
  if(device===id&&pad?.mapping==='standard'){
   if(pressed(6)&&button==='camera')panel='stations';
   else if(pressed(6)&&button==='inspect')panel='lens';
   else if(!button)panel=pressed(6)&&(edge(12)||edge(13))?(edge(12)?'brakeUp':'brakeDown')
    :pressed(6)&&(edge(14)||edge(15))?(edge(15)?'chokeUp':'chokeDown')
    :edge(14)?'showOrder':edge(15)?'showCondition':edge(12)?'showNames':undefined;
  }
  previous=buttons;device=id;
  return {action,panel,lt:pad?.mapping==='standard'&&pressed(6),x:stick(axes[2]),y:stick(axes[3]),zoom:stick((buttons[7]||0)-(buttons[6]||0))};
 };
}

const $=id=>document.getElementById(id);
const available=el=>el&&!el.disabled&&el.getClientRects().length;
const dialog=()=>$('outfit').open?$('outfit'):$('lapBook').open?$('lapBook'):$('dispatch').open?$('dispatch'):$('scrutineering').open?$('scrutineering'):$('layoutView').open?$('layoutView'):$('podium').open?$('podium'):$('modal').open?$('modal'):document.querySelector('dialog[open]');
const editing=el=>el.matches('select,input[type=range]');
const items=root=>[...root.querySelectorAll('button,input,select,#reply')].filter(available);
function initial(root){
 if(root===$('outfit'))return $('chooseCut');
 if(root===$('lapBook')&&available($('cornerRun')))return $('cornerRun');
 if(root===$('lapBook')&&available($('filmCursor')))return $('filmCursor');
 if(root===$('lapBook')&&available($('limitRange')))return $('limitRange');
 if(root===$('lapBook')&&available($('exitPosition')))return $('exitPosition');
 if(root===$('lapBook'))return available($('tracePosition'))?$('tracePosition'):$('bookLanes').querySelector('[aria-pressed=true]')||$('bookBack');
 if(root===$('dispatch'))return $('callStart');
 if(root===$('modal')&&!$('tyrePanel').hidden)return $('setTabs').querySelector('[aria-pressed=true]');
 if(root===$('modal')&&!$('statsPanel').hidden)return $('statsVenue');
 if(root===$('modal')&&available($('pitCancel')))return $('pitCancel');
 if(root===$('modal')&&available($('pitLocal')))return $('pitKind').querySelector('[aria-pressed=true]');
 if(root===$('scrutineering'))return $('tcClose');
 if(root===$('layoutView'))return $('layoutReturn');
 if(root===$('podium'))return $('podiumBack');
 if(root===$('studio'))return $('coatApply');
 if(root===$('mould'))return $('formSource');
 if(root===$('modal')&&!$('lanes').hidden)return $('options').querySelector('[aria-pressed=true]');
 if(root===$('modal')&&!$('settings').hidden){
  const page=$('settingsPage').querySelector('section:not([hidden])');
  return page.querySelector('[aria-pressed=true]')||items(page)[0]||$('graphicsDone');
 }
 if(root===$('modal')&&!$('raceNav').hidden){
  for(const id of ['botGo','tourGo'])if(available($(id)))return $(id);
 }
 if(root===$('modal'))return root.querySelector('section:not([hidden]) [aria-pressed=true]')||items(root).find(el=>el.id!=='close'&&el.id!=='raceHome')||$('raceHome');
 if(root===$('room'))return available($('backRace'))?$('backRace'):items(root)[0];
 if(!$('desk').hidden){
  if(!$('ironPanel').hidden)return $('rollIron');
  if(!$('truerPanel').hidden)return $('rollTruer');
  if(!$('measurePanel').hidden)return $('rollMeasure');
  if(!$('coastPanel').hidden)return $('rollCoast');
  if(!$('rollBar').hidden)return $('rollPlay');
  if(!$('caseBar').hidden)return $('rackList').querySelector('[aria-pressed=true]');
  if(!$('bodyBar').hidden)return $('shellShape');
  return $('practice');
 }
 if(!$('garage').hidden)return $('garage').querySelector('[aria-pressed=true]')??$('chassis');
 return $('run');
}
function navigate(root,from,dir){
 const rows=[],footer=[];
 for(const el of items(root)){
  if(el.id==='close'||el.id==='pause'||el.closest('#tabs'))continue;
  const box=el.getBoundingClientRect();
  const x=box.left+box.width/2,y=box.top+box.height/2;
  if(el.closest('#prefsFoot')){
   footer.push({el,x});
   continue;
  }
  let row=rows.find(r=>Math.abs(r.y-y)<14);
  if(!row){row={y,cells:[]};rows.push(row)}
  row.cells.push({el,x});
 }
 rows.sort((a,b)=>a.y-b.y);
 if(footer.length)rows.push({cells:footer});
 const i=rows.findIndex(r=>r.cells.some(c=>c.el===from));
 if(i<0)return initial(root);
 const cells=rows[i].cells.sort((a,b)=>a.x-b.x);
 const j=cells.findIndex(c=>c.el===from);
 if(dir==='left'||dir==='right')return cells[(j+(dir==='left'?-1:1)+cells.length)%cells.length].el;
 const dest=rows[(i+(dir==='up'?-1:1)+rows.length)%rows.length].cells;
 return dest.sort((a,b)=>Math.abs(a.x-cells[j].x)-Math.abs(b.x-cells[j].x))[0].el;
}
function adjust(el,sign){
 if(el.tagName==='SELECT'){
  let i=el.selectedIndex+sign;
  while(el.options[i]?.disabled)i+=sign;
  if(i>=0&&i<el.options.length){el.selectedIndex=i;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'))}
 }else{
  el.stepUp(sign*(el.id==='previewPosition'?5:1));
  el.dispatchEvent(new Event('input'));
 }
}
let typing;
function nameKeys(input){
 typing=input;
 const board=$('nameKeys');
 let latin=false;
 function fill(){
  board.replaceChildren();
  const add=(name,action)=>{
   const key=document.createElement('button');
   key.textContent=name;key.onclick=action;board.append(key);
  };
  for(const letter of '1234567890'+(latin?'ABCDEFGHIJKLMNOPQRSTUVWXYZ_.-':'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ_.-')){
   add(letter,()=>{if(typing.value.length<16)typing.value+=letter});
  }
  add(latin?'РУС':'ABC',()=>{latin=!latin;fill()});
  add('⌫',()=>{typing.value=typing.value.slice(0,-1)});
  add('␣',()=>{if(typing.value.length<16)typing.value+=' '});
  add('✓',()=>{board.hidden=true});
 }
 fill();board.hidden=false;
}
export function padUI(ui){
 const read=padReader();
 let focus,using=false,present=false,deskTrigger;
 function mark(el){
  focus?.classList.remove('padFocus');
  focus=available(el)?el:null;
  if(!focus)return;
  focus.classList.add('padFocus');
  focus.focus({preventScroll:true});
  if(dialog())focus.scrollIntoView({block:'nearest'});
 }
 function hints(on){
  if(using===on)return;
  using=on;
  document.body.classList.toggle('gamepad',on);
  if(!on)mark(null);
 }
 for(const event of ['pointerdown','keydown','blur'])window.addEventListener(event,()=>hints(false));
 // A complete blur/focus cycle can happen between polls.
 window.addEventListener('blur',()=>{deskTrigger=null;read(null,null,0)});
 $('room').addEventListener('close',()=>{$('nameKeys').hidden=true});
 function activate(el){
  if(el===$('nickname')||el===$('owner')){
   nameKeys(el);mark($('nameKeys').children[10]);return;
  }
  if(el===$('reply')){
   el.focus();el.select();window.trainerPaste?.();return;
  }
  if(editing(el))return;
  el.click();
  const root=dialog()||document;
  if(ui.running()&&!dialog())mark(null);
  else if(el.closest('#nameKeys')&&$('nameKeys').hidden)mark(typing);
  else if(!available(el)||!root.contains(el))mark(initial(root));
  else mark(el);
 }
 return (pad,channel,now,delta)=>{
  const ready=!!pad&&document.hasFocus();
  if(present&&!ready)hints(false);
  present=ready;
  if(!ready){deskTrigger=null;read(null,null,now);return}
  const menu=dialog(),inspecting=ui.inspect();
  // Never carry held throttle into the workbench on return from a run.
  // Only release the standard RT binding here, not a custom USB channel.
  const deskPad=!menu&&ui.desk?.active&&pad.mapping==='standard'&&channel==='b7';
  if(!deskPad)deskTrigger=null;
  else if(pad.buttons[7]?.value<=.18)deskTrigger=pad.index+':'+pad.id;
  const freeRT=deskPad&&deskTrigger===pad.index+':'+pad.id;
  const {action,panel,lt,x,y,zoom}=read(pad,freeRT||inspecting&&!menu&&channel==='b7'?'':channel,now);
  if(menu===$('layoutView')&&(x||y||zoom))ui.layoutViewer.move(x,y,zoom,Math.min(delta,.06));
  if((menu===$('studio')||menu===$('mould')||menu===$('modal')&&(!$('tunePanel').hidden||menu.classList.contains('serviceDesk')))&&(x||y||zoom))ui.desk.orbit(x,y,zoom,Math.min(delta,.06));
  if(!menu){
   if(ui.desk.active&&(x||y||zoom)){hints(true);ui.desk.orbit(x,y,zoom,Math.min(delta,.06))}
   else if(inspecting&&(x||y||zoom)){hints(true);ui.orbit(x,y,zoom,delta)}
   else if(!inspecting&&y)ui.zoom(-y,delta);
  }
  if(panel&&!menu&&!inspecting&&!ui.desk.active&&ui.running()){ui.viewAction(panel,now,pad.timestamp);return}
  if(!action)return;
  hints(true);
  if(menu){
   if(menu===$('studio')){
    const input=focus?.type==='color'&&menu.contains(focus)?focus:null;
    if(action==='prev'||action==='next'||(action==='accept'&&input)){
     const field=input??$('coatBase');
     changePigment(field,action==='prev'?-1:1);
     if(!input)mark($('coatApply'));
     return;
    }
   }
   // In the grid several selects share a row. D-pad left/right edit
   // values, so the shoulders must also reach the neighbouring controls.
   if(menu===$('modal')&&(action==='prev'||action==='next')){
    if(available($('boxSort'))){
     $(action==='prev'?'boxPrev':'boxNext').click();
     return;
    }
    const form=available($('tunePanel'))?$('fitSide'):available($('statsVenue'))?$('statsPanel'):
     available($('botCars'))?$('botOptions'):available($('tourCars'))?$('tourConfig'):null;
    if(form){
     const fields=items(form).filter(el=>!el.closest('#kitTabs')),i=fields.indexOf(focus);
     if(!fields.length)return;
     const next=action==='next';
     mark(fields[i<0?(next?0:fields.length-1):(i+(next?1:-1)+fields.length)%fields.length]);
     return;
    }
   }
   if(menu===$('lapBook')){
    if(available($('cornerRun'))){
     if(available($('gasSheet'))){
      if(['left','right','up','down'].includes(action))moveCell(action);
      else if(action==='back'||action==='camera')$('gasBack').click();
      else if(action==='prev'||action==='next')(lt?moveDelay:moveCondition)(action==='next'?1:-1);
      else if(action==='view')nextGasMode();
      else if(action==='inspect')$('gasNormal').click();
      else if(action==='accept'&&$('gasSheet').contains(document.activeElement))document.activeElement.click();
      mark(available($('gasSheet'))?document.activeElement:initial(menu));return;
     }
     if(action==='prev'&&available($('cornerHelp'))){$('cornerHelp').click();return}
     if(action==='rear'&&available($('cornerSlipPeak'))){$('cornerSlipPeak').click();return}
     if(lt&&available($('cornerTrace'))){
      if(action==='inspect'&&available($('cornerSlipStart'))){$('cornerSlipStart').click();return}
      if(action==='camera'){$('cornerReview').click();return}
      if(action==='left'||action==='right'){stepTrace(action==='left'?-1:1);return}
     }
     const key={camera:'cornerTune',accept:'cornerRetry',back:'cornerBack',inspect:'cornerCoast',view:'cornerAngle',start:'cornerRetry',next:'cornerManual'}[action];
     if(key){if(available($(key)))$(key).click()}
     else if(action==='up'||action==='down'){
      if(available($('cornerRate')))adjust($('cornerRate'),action==='up'?1:-1);
     }else if(action==='left'||action==='right'){
      if(available($('cornerStart')))adjust($('cornerStart'),action==='right'?1:-1);
     }
     mark(available($('gasSheet'))?document.activeElement:initial(menu));return;
    }
    if(available($('filmCursor'))){
     // Same LT+X / LT+Y edges used for the camera and stations on track.
     const key=lt&&action==='back'&&available($('filmBrake'))?'filmBrake':
      lt&&action==='accept'&&!$('filmPair').hidden?'filmPair':
      panel==='lens'?(available($('brakeJump'))?'brakeJump':'filmLimit'):panel==='stations'?'filmPeak':
      {accept:'filmToggle',back:'filmBack',camera:'filmExit',inspect:'filmPress',view:'filmAngle',start:'filmToggle',rear:'filmSound',chassis:available($('filmTune'))?'filmTune':'filmRail'}[action];
     // In comparison mode the action moves to the 100 / 200 ms selector.
     if(key){if(key==='filmPair'||available($(key)))$(key).click()}
     else if(action==='up'||action==='down')adjust($('filmRate'),action==='up'?1:-1);
     else{
      const amount={left:-1,right:1,prev:-12,next:12}[action];
      if(amount){
       const cursor=$('filmCursor');
       cursor.stepUp(amount);cursor.dispatchEvent(new Event('input'));
      }
     }
     mark(initial(menu));return;
    }
    if(available($('limitRange'))){
     const input=$('limitRange');
     if(action==='back'){activate($('limitBack'));return}
     if(action==='left'||action==='right')adjust(input,action==='right'?1:-1);
     if(action==='prev'||action==='next')adjust(input,action==='next'?5:-5);
     if(action==='camera')activate($('limitExport'));
     mark(input);return;
    }
    if(lt&&action==='camera'&&available($('exitLimit'))){activate($('exitLimit'));return}
    if(action==='camera'&&available($('bookExit'))){activate($('bookExit'));return}
    if(available($('exitPosition'))){
     if(action==='rear'&&available($('spinPeak'))){
      $('spinPeak').click();mark($('exitPosition'));return;
     }
     if(action==='chassis'&&available($('exitDrive'))){activate($('exitDrive'));return}
     if(action==='accept'&&available($('exitMovie'))&&(focus===$('exitPosition')||focus===$('exitMovie')||focus===$('exitCompare'))){
      activate($('exitMovie'));return;
     }
     if(action==='inspect'&&available($('exitPress'))){
      $('exitPress').click();mark($('exitPosition'));return;
     }
     if(action==='view'&&available($('exitCompare'))){
      mark(focus===$('exitCompare')?$('exitPosition'):$('exitCompare'));return;
     }
     if(action==='back'){activate($('exitBack'));return}
     if(action==='prev'||action==='next'||action==='camera'){
      const key=$(action==='camera'?'exitEnd':action==='prev'?'exitPrev':'exitNext');
      if(available(key))key.click();
      mark($('exitPosition'));return;
     }
    }
    if(available($('bookBuild'))){
     if(action==='view'){mark($('bookBuild'));return}
     if(action==='accept'&&focus===$('bookBuild')){mark(initial(menu));return}
    }
    if(available($('bookPilot'))){
     if(action==='view'){mark($('bookPilot'));return}
     if(action==='accept'&&focus===$('bookPilot')){mark($('bookStage'));return}
     if(action==='accept'&&focus===$('bookStage')){mark(initial(menu));return}
    }
    if(action==='inspect'&&available($('bookWear'))){activate($('bookWear'));return}
    if((action==='inspect'||action==='camera')&&available($('bookTrace'))){activate($('bookTrace'));return}
    if(available($('tracePosition'))){
     if(action==='view'&&available($('traceCompare'))){
      mark(focus===$('traceCompare')?$('tracePosition'):$('traceCompare'));return;
     }
     if(action==='accept'&&focus===$('traceCompare')){mark($('tracePosition'));return}
     if(action==='chassis'&&available($('traceLoss'))){
      activate($('traceLoss'));mark($('tracePosition'));return;
     }
     if((action==='inspect'||action==='camera')&&available($('traceLater'))){
      activate($(action==='inspect'?'traceEarlier':'traceLater'));return;
     }
     if(action==='back'){activate($('traceBack'));return}
     if(action==='prev'||action==='next'){adjust(focus===$('traceCompare')?focus:$('traceLap'),action==='next'?1:-1);return}
    }
    if(action==='back'||action==='start'){
     menu.close();
     const active=document.activeElement;
     mark(active!==document.body&&available(active)?active:initial(dialog()||document));return;
    }
    if(action==='prev'||action==='next'){
     const list=Array.from($('bookLanes').children);
     const i=list.findIndex(b=>b.getAttribute('aria-pressed')==='true');
     activate(list[(i+(action==='next'?1:-1)+list.length)%list.length]);return;
    }
   }
   if(menu===$('layoutView')){
    if(action==='back'||action==='start'){menu.close();mark($('layoutInspect'));return}
    if(action==='prev'||action==='next'){ui.layoutViewer.cycle(action==='next'?1:-1);return}
   }
   if(menu===$('dispatch')){
    if(action==='back'){activate($('callBack'));return}
    if(action==='start'){activate($('callStart'));return}
    if((action==='prev'||action==='next')&&available($('callLane'))){adjust($('callLane'),action==='next'?1:-1);return}
   }
   if(menu===$('scrutineering')){
    if(action==='view'){
     const tabs=[$('tcBench'),$('tcMarks'),$('tcToggle')];
     const next=tabs[(tabs.findIndex(b=>b.ariaPressed==='true')+1)%tabs.length];
     activate(next);return;
    }
    if(action==='back'||action==='start'){menu.close();mark(available(document.activeElement)?document.activeElement:initial(dialog()||document));return}
    if(action==='inspect'&&available($('tcSeat'))){activate($('tcSeat'));return}
    const step=action==='next'||action==='prev';
    if(step&&available($('tcPick'))){adjust($('tcPick'),action==='next'?1:-1);return}
    if(step||action==='camera'){
     const keys=[...$('tcTools').children].filter(available);
     const n=keys.findIndex(b=>b.ariaPressed==='true');
     activate(keys[(n+keys.length+(action==='prev'?-1:1))%keys.length]);
     return;
    }
   }
   if(menu===$('outfit')){
    // Keep the two selectors reachable without having to leave their row.
    // Left/right adjusts an option, A switches to the other selector.
    if(action==='accept'&&(focus===$('chooseCut')||focus===$('choosePrint'))){
     mark(focus===$('chooseCut')?$('choosePrint'):$('chooseCut'));return;
    }
    if(action==='back'||action==='start'){
     activate($(action==='start'?'outfitSave':'outfitCancel'));return;
    }
    if(action==='prev'||action==='next'||action==='camera'){
     $(action==='camera'?'outfitLens':action==='prev'?'outfitLeft':'outfitRight').click();return;
    }
   }
   if(menu===$('podium')){
    if(action==='back'||action==='start'){menu.close();mark(initial(dialog()||document));return}
    if(action==='prev'||action==='next'){ui.turnPodium(action==='next'?1:-1);return}
    if(action==='camera'||action==='inspect'){
     activate($('podiumFocus').children[action==='camera'?0:1]);return;
    }
   }
   // View selects the way out. Only an explicit A press ends a race.
   if(action==='view'){
    const home=menu.querySelector('.raceNav button');
    if(available(home)){mark(home);return}
   }
   if(menu===$('modal')&&!$('settings').hidden&&(action==='prev'||action==='next')){
    const tabs=[...$('tabs').children],index=tabs.findIndex(t=>t.ariaPressed==='true');
    tabs[(index+(action==='next'?1:-1)+tabs.length)%tabs.length].click();
    mark(initial(menu));return;
   }
   if(action==='back'){
    if(available($('pitCancel'))){activate($('pitCancel'));return}
    if(available($('pitLocal'))){activate($('driveBack'));return}
    if(!$('nameKeys').hidden){$('nameKeys').hidden=true;mark(typing);return}
    if(menu===$('studio'))$('coatCancel').click();
    else if(menu===$('modal')||menu===$('mould'))menu.close();
    else if(available($('backRace')))$('backRace').click();
    else if(available($('netIntro')))$('leave').click();
    else {mark(available($('roomHome'))?$('roomHome'):$('leave'));return}
    mark(ui.running()?null:initial(document));return;
   }
   if(action==='start'&&menu===$('modal')){menu.close();mark(initial(document));return}
  }else{
   if(ui.desk.active){
    if(ui.desk.rolling){
     ui.desk.rollPad(action);
     if(!ui.desk.rolling)mark(initial(document));
     return;
    }
    // The D-pad must be able to cross a row of paint pots to reach
    // adjacent drawers and bottles. Bumpers cycle just the colours.
    if(focus?.dataset.ink&&available(focus)&&(action==='prev'||action==='next')){
     mark(adjacentPot(focus,action==='prev'?-1:1));return;
    }
    if(action==='view'){ui.desk.tool('motor');mark(initial(dialog()||document));return}
    if(action==='back'){ui.desk.back();mark(initial(document));return}
    if(action==='start'){activate($('practice'));return}
    if(action==='camera'){ui.desk.camera();return}
    if(action==='inspect'){ui.desk.tool('case');mark(initial(document));return}
    if(action==='chassis'){ui.desk.tool('body');mark(initial(document));return}
    if(action==='rear'){ui.desk.tool('inspect');mark(initial(document));return}
   }
   if(action==='start'||(action==='back'&&ui.running())){
    ui.pause();mark(ui.running()?null:$('run'));return;
   }
   if(action==='camera'){ui.camera();mark(null);return}
   if(action==='chassis'&&!inspecting&&available($('lapJournal'))){activate($('lapJournal'));return}
   if(action==='view'&&!inspecting&&available($('badge'))){activate($('badge'));return}
   if(ui.running()){
    if(action==='prev'||action==='next')ui.viewAction(action);
    if(action==='rear')ui.viewAction('home');
    if(action==='inspect')ui.viewAction('help');
    return;
   }
   if(action==='inspect'||(action==='back'&&inspecting)){
    $('inspect').click();mark(initial(document));return;
   }
   if(action==='back'){mark($('run'));return}
   if(inspecting){
    if(action==='view'){
     if(available($('pickupTurn'))){
      $($('pickupAbove').ariaPressed==='true'?'pickupBelow':'pickupAbove').click();
      mark($('pickupTurn'));
     }else if(available($('previewPlay')))$('previewPlay').click();
     return;
    }
    if(action==='accept'&&focus===$('pickupTurn')&&available(focus)){
     $('pickupReset').click();return;
    }
    if(action==='chassis'||action==='rear'){activate($(action==='rear'?'rearView':'chassis'));return}
    if(action==='prev'||action==='next'){
     $('tuneFromView').click();ui.desk.tool('case');mark(initial(document));return;
    }
   }else if(['prev','next','view'].includes(action)){
    // A shoulder button must not abandon a paused race.
    if(action==='next'&&available($('botBar'))){activate($('botBar'));return}
    activate($(action==='prev'?'location':action==='next'?'workshop':'pad'));return;
   }
  }
  const root=menu||document;
  if(!available(focus)||focus.closest('dialog')!==menu)mark(initial(root));
  if(!focus)return;
  if(action==='accept'||action==='start'){activate(focus);return}
  if(!['left','right','up','down'].includes(action))return;
  if(editing(focus)&&(action==='left'||action==='right')){
   const id=focus.id;
   adjust(focus,action==='left'?-1:1);
   // Motor and gear choices may rebuild the complete set of controls.
   if(id&&available($('tunePanel'))&&!available(focus)&&available($(id)))mark($(id));
  }else mark(navigate(root,focus,action));
 };
}
