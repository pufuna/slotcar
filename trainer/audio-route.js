// Match replay rendering. The motor bank is limited to 11 kHz and
// speech is recorded at 24 kHz. A 96/192 kHz device does not need
// a second or fourth pass through each voice, filter and reflection.
// Web Audio handles conversion to the system output format.
export function raceAudioContext(Context=AudioContext){
 try{return new Context({latencyHint:'interactive',sampleRate:48000})}
 catch(error){
  if(error.name!=='NotSupportedError')throw error;
  return new Context({latencyHint:'interactive'});
 }
}

// Leave time for the gain ramp, impacts and the short room tail. Once
// idle, remove the connection so the audio renderer stops pulling the
// upstream graph. A quick unpause must keep its existing connection.
// Offline contexts queue the entire run before rendering. Disconnecting
// a node in that case would erase earlier sound from the recording.
export function audioRoute(context,from,to){
 if(typeof context.startRendering==='function'){
  from.connect(to);
  return ()=>true;
 }
 let connected=false,timer;
 return active=>{
  if(active){
   if(timer!=null){clearTimeout(timer);timer=null}
   if(!connected){from.connect(to);connected=true}
  }else if(connected&&timer==null){
   timer=setTimeout(()=>{
    from.disconnect(to);
    connected=false;timer=null;
   },240);
  }
  return connected;
 };
}
