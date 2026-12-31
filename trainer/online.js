import {validOutfit} from './driver-outfit.js';
import {nickname} from './heat.js';

// A temporary address for a live room, not authentication. Never use a
// nickname as a password. The host approves each pilot before joining.
const protocol='slotcar-54';
export async function roomAddress(name){
 const label=nickname(name).toLowerCase();
 if(!label)throw Error('name');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(protocol+'/'+label));
 return protocol+'-'+Array.from(new Uint8Array(digest,0,16),n=>n.toString(16).padStart(2,'0')).join('');
}
const messages={
 'unavailable-id':'Комната с таким ником уже открыта. Выбери другой ник.',
 'peer-unavailable':'Комната не найдена. Проверь ник хозяина и версии игры. Хозяин должен открыть комнату первым.',
 'network':'Нет связи с PeerJS. Проверь интернет или выбери прямое соединение.',
 'socket-error':'Нет связи с PeerJS. Проверь интернет или выбери прямое соединение.',
 'webrtc':'Не удалось установить игровой канал. Проверь доступность WebRTC и повтори вход.'
};
export function online({host,mine,owner,outfit},ui,load=()=>import('peerjs')){
 let server,closed=false,opened=false;
 const peers=new Set();
 const fail=msg=>{if(!closed)ui.fail(msg)};
 const timer=setTimeout(()=>fail(messages.network),15000);
 function wire(channel){
  if(closed||peers.size>=7||channel.serialization!=='raw'||channel.label!==protocol){
   channel.close();return;
  }
  let timeout,joined=false,request=false;
  const pipe={
   send(packet){
    if(!peers.has(pipe))return;
    if(!channel.open||channel.dataChannel.bufferedAmount>131072)return lost();
    try{channel.send(JSON.stringify(packet))}catch{lost()}
   },
   close(notify=false){
    if(!peers.delete(pipe))return;
    clearTimeout(timeout);
    if(request)ui.cancel(pipe);
    if(notify&&joined&&channel.open){
     try{channel.send(JSON.stringify({t:'leave'}));return true}catch{}
    }
    channel.close();
   }
  };
  peers.add(pipe);
  function lost(msg){
   if(!peers.has(pipe))return;
   pipe.close();
   if(!host)fail(msg||'Связь с комнатой потеряна. Попробуй войти снова.');
   else if(joined)ui.left(pipe);
  }
  function decide(accept){
   if(!peers.has(pipe)||!request)return;
   clearTimeout(timeout);request=false;ui.cancel(pipe);
   if(accept&&ui.canJoin()){
    joined=true;ui.admit(pipe,pipe.name);
   }else{
    pipe.send({t:'declined'});pipe.close();
   }
  }
  timeout=setTimeout(()=>lost(messages.webrtc),25000);
  channel.on('error',()=>lost(joined?undefined:messages.webrtc));
  channel.on('close',()=>lost());
  channel.on('open',()=>{
   if(!peers.has(pipe)||host)return;
   clearTimeout(timeout);
   timeout=setTimeout(()=>lost('Хозяин не ответил на запрос. Повтори вход.'),70000);
   ui.waiting();pipe.send({t:'knock',name:mine,outfit:validOutfit(outfit)});
  });
  channel.on('data',data=>{
   if(!peers.has(pipe))return;
   try{
    if(typeof data!=='string'||data.length>32768)throw Error('size');
    const packet=JSON.parse(data);
    if(!joined){
     if(host){
      if(request||packet.t!=='knock'||!nickname(packet.name))throw Error('request');
      pipe.name=nickname(packet.name);pipe.outfit=validOutfit(packet.outfit);
      clearTimeout(timeout);request=true;
      if(!ui.canJoin())return decide(false);
      timeout=setTimeout(()=>decide(false),60000);
      return ui.ask(pipe,decide);
     }
     if(packet.t==='declined')return lost('Вход отклонён. Возможно, комната заполнена или заезд уже идёт.');
     if(packet.t!=='lobby')throw Error('lobby');
     clearTimeout(timeout);joined=true;ui.admit(pipe);
    }
    ui.receive(pipe,packet);
   }catch{lost('Ошибка данных. Проверьте версии игры у обоих пилотов.')}
  });
 }
 async function register(){
  // Bundle the official client locally. Use its standard STUN and TURN
  // configuration. Contact the signalling service only on an explicit join.
  const [{Peer},address]=await Promise.all([load(),roomAddress(owner)]);
  if(closed)return;
  server=new Peer(host?address:protocol+'-guest-'+crypto.randomUUID(),{secure:true,token:crypto.randomUUID()});
  server.on('call',call=>call.close());
  server.on('connection',channel=>{
   if(!host||closed||!ui.canJoin())channel.close();
   else wire(channel);
  });
  server.on('open',()=>{
   if(closed||opened)return;
   opened=true;clearTimeout(timer);
   if(host)return ui.ready();
   ui.connecting();
   wire(server.connect(address,{label:protocol,reliable:true,serialization:'raw'}));
  });
  server.on('error',e=>{
   if(opened&&host&&e.type==='peer-unavailable')return;
   if(opened&&peers.size&&['network','socket-error','socket-closed'].includes(e.type))return;
   fail(messages[e.type]||'Ошибка подключения к комнате. Проверьте сеть и обновите игру.');
  });
  // An established WebRTC channel can outlive the signalling connection.
  server.on('disconnected',()=>{
   if(closed)return;
   if(!opened||!peers.size)return fail(messages.network);
   if(host)ui.offline();
  });
 }
 register().catch(()=>fail(messages.network));
 return {close(notify=false){
  if(closed)return;
  closed=true;clearTimeout(timer);
  let flushing=false;
  for(const p of peers)if(p.close(notify))flushing=true;
  if(flushing){
   // Release the nickname now. PeerJS keeps live data channels open
   // after disconnect until destroy closes them.
   server.disconnect();
   setTimeout(()=>server.destroy(),500);
  }else server?.destroy();
 }};
}
