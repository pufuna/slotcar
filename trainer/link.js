// Invitations contain only a single WebRTC data channel description. No
// accounts, shared signalling endpoint, open listener or media permissions.
// Input-only replication requires both pilots to use the same tyre and guide physics.
const prefix='SC53-';
export async function encodeLink(description){
 const bytes=new TextEncoder().encode(description.sdp);
 const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
 const payload=new Uint8Array(await new Response(stream).arrayBuffer());
 return prefix+(description.type==='offer'?'A':'B')+btoa(String.fromCharCode(...payload)).replaceAll('+','-').replaceAll('/','_');
}
export async function decodeLink(text,type){
 const code=text.trim().replace(/\s/g,'');
 if(code.length>16000||!code.startsWith(prefix+(type==='offer'?'A':'B')))throw Error('code');
 const buf=Uint8Array.from(atob(code.slice(prefix.length+1).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 const reader=new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
 let sdp='';
 for(;;){
  const {done,value}=await reader.read();
  if(done)break;
  if(sdp.length+value.length>24000){await reader.cancel();throw Error('size')}
  sdp+=new TextDecoder().decode(value);
 }
 if(!sdp.startsWith('v=0')||!/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(sdp)||
  sdp.match(/^m=/gm)?.length!==1||!sdp.includes('a=fingerprint:sha-256 '))throw Error('sdp');
 return {type,sdp};
}
export function connection(internet,receive,open,fail){
 const pc=new RTCPeerConnection({iceServers:internet?[{urls:'stun:stun.l.google.com:19302'}]:[]});
 let closed=false,channel,timer;
 const error=()=>{if(!closed)fail()};
 function wire(ch){
  if(channel||ch.label!=='slotcar-53'){ch.close();return}
  channel=ch;
  ch.onopen=()=>{if(!closed)open()};
  ch.onclose=ch.onerror=error;
  ch.onmessage=e=>{
   if(closed)return;
   try{
    if(typeof e.data!=='string'||e.data.length>32768)throw Error('data');
    receive(JSON.parse(e.data));
   }catch{error()}
  };
 }
 pc.onconnectionstatechange=()=>{
  clearTimeout(timer);
  if(pc.connectionState==='failed')error();
  if(pc.connectionState==='disconnected')timer=setTimeout(error,8000);
 };
 async function local(){
  await pc.setLocalDescription();
  if(pc.iceGatheringState!=='complete'){
   await new Promise(resolve=>{
    const timeout=setTimeout(resolve,5600);
    pc.onicegatheringstatechange=()=>{
     if(pc.iceGatheringState==='complete'){clearTimeout(timeout);resolve()}
    };
   });
  }
  if(closed||!pc.localDescription.sdp.includes('a=candidate:'))throw Error('ice');
  return encodeLink(pc.localDescription);
 }
 return {
  get addressStatus(){
   if(!internet)return 'Режим локальной сети.';
   return / typ srflx /.test(pc.localDescription?.sdp||'')
    ?'Внешний адрес найден. Доступность подтвердит подключение друга.'
    :'STUN не вернул внешний адрес. Прямое соединение через интернет может не получиться.';
  },
  async offer(){wire(pc.createDataChannel('slotcar-53'));return local()},
  async answer(code){pc.ondatachannel=e=>wire(e.channel);await pc.setRemoteDescription(await decodeLink(code,'offer'));return local()},
  async accept(code){await pc.setRemoteDescription(await decodeLink(code,'answer'))},
  send(packet){
   if(channel?.readyState!=='open'||channel.bufferedAmount>131072)return error();
   try{channel.send(JSON.stringify(packet))}catch(e){console.warn('Room message rejected',e.message);error()}
  },
  close(notify=false){
   if(closed)return;
   closed=true;clearTimeout(timer);
   const finish=()=>{channel?.close();pc.close()};
   // Closing the peer connection immediately aborts even a reliable SCTP
   // channel. Detach first, then allow the final message to leave the queue.
   if(notify&&channel?.readyState==='open'){
    try{channel.send(JSON.stringify({t:'leave'}));setTimeout(finish,500);return}catch{}
   }
   finish();
  }
 };
}
