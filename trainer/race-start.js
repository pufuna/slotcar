// All timestamps stay on the computer that measured them. Only the probe
// number and the interval from its midpoint to green cross the wire.
// A client with an old SC54 host still receives an ordinary 'start'.
const countdown=3000;
const samples=3;
const maxRoundTrip=3000;
const attempts=5;

export class RaceStart{
 constructor(host,local,lanes){
  this.host=host;this.local=local;
  this.lanes=lanes;
  this.ready=new Set();
  this.clocks=new Map();
  this.received=[];
  // SC54 exchanges inputs, so even one older peer must switch the
  // entire heat to the last common model for each physical effect.
  this.archDrag=host;
  this.roundShoulder=host;
  this.splitHeat=host;
  this.stockHeat=host;
  this.splitBed=host;
  this.axleScrub=host;
  this.preciseGate=host;
  this.orderedHits=host;
  this.dynamicLift=host;
  this.triggerSteps=host;
  this.green=0;
  this.late=0;
 }
 // Until the handshake completes there is no clock to announce.
 secondsLeft(now){
  return this.green?Math.max(0,Math.ceil((this.green-now)/1000)):null;
 }
 get checking(){return this.host?this.ready.size===this.lanes.length:this.received.length>0}
 get waiting(){return this.lanes.find(lane=>!this.ready.has(lane))}
 get synced(){
  return this.lanes.filter(lane=>!this.clocks.has(lane)||this.clocks.get(lane).done).length;
 }
 // Return [recipient lane, packet] pairs. A guest has only one peer.
 loaded(now){
  if(this.ready.has(this.local))throw Error('already loaded');
  this.ready.add(this.local);
  if(!this.host)return [[this.lanes[0],{t:'ready',sync:1,arch:1,shoulder:1,heat:1,stockHeat:1,bed:1,scrub:1,gate:1,hits:1,lift:1,steps:1}]];
  return this.begin(now);
 }
 begin(now){
  if(!this.checking)return [];
  if(!this.clocks.size)return this.launch(now);
  return [...this.clocks].map(([lane,clock])=>this.probe(lane,clock,now));
 }
 probe(lane,clock,now){
  clock.sent=now;
  return [lane,{t:'clock',seq:++clock.seq}];
 }
 receive(lane,packet,now){
  if(this.green)throw Error('race started');
  if(!this.host)return this.fromHost(packet,now);
  if(lane===this.local||!this.lanes.includes(lane))throw Error('seat');
  if(packet.t==='ready'){
   if(this.ready.has(lane))return [];
   this.ready.add(lane);
   if(packet.arch!==1)this.archDrag=false;
   if(packet.shoulder!==1||!this.archDrag)this.roundShoulder=false;
   if(packet.heat!==1)this.splitHeat=false;
   if(packet.stockHeat!==1)this.stockHeat=false;
   if(packet.bed!==1)this.splitBed=false;
   if(packet.scrub!==1)this.axleScrub=false;
   if(packet.gate!==1)this.preciseGate=false;
   if(packet.hits!==1)this.orderedHits=false;
   if(packet.lift!==1)this.dynamicLift=false;
   if(packet.steps!==1)this.triggerSteps=false;
   // Older guests do not advertise support. Do not send them probes.
   if(packet.sync===1)this.clocks.set(lane,{seq:0,best:Infinity,done:false});
   return this.begin(now);
  }
  const clock=this.clocks.get(lane);
  if(packet.t!=='echo'||!this.checking||!clock||clock.done||packet.seq!==clock.seq)throw Error('echo');
  const rtt=now-clock.sent;
  if(rtt<clock.best){
   clock.best=rtt;
   clock.mid=clock.sent+rtt/2;
   clock.sample=clock.seq;
  }
  // Prefer the least queued trip. A very slow first render or packet
  // does not move every other driver's start by half the stall.
  if(clock.seq<samples||clock.best>maxRoundTrip&&clock.seq<attempts)return [this.probe(lane,clock,now)];
  if(clock.best>maxRoundTrip)throw Error('clock timeout');
  clock.done=true;
  return this.synced===this.lanes.length?this.launch(now):[];
 }
 launch(now){
  this.green=now+countdown;
  return this.lanes.filter(lane=>lane!==this.local).map(lane=>{
   const clock=this.clocks.get(lane);
   const packet={t:'start'};
   if(this.archDrag)packet.arch=1;
   if(this.roundShoulder)packet.shoulder=1;
   if(this.splitHeat)packet.heat=1;
   if(this.stockHeat)packet.stockHeat=1;
   if(this.splitBed)packet.bed=1;
   if(this.axleScrub)packet.scrub=1;
   if(this.preciseGate)packet.gate=1;
   if(this.orderedHits)packet.hits=1;
   if(this.dynamicLift)packet.lift=1;
   if(this.triggerSteps)packet.steps=1;
   if(clock){
    packet.seq=clock.sample;
    packet.delay=this.green-clock.mid;
   }
   return [lane,packet];
  });
 }
 fromHost(packet,now){
  if(!this.ready.has(this.local))throw Error('not loaded');
  if(packet.t==='clock'){
   if(packet.seq!==this.received.length+1||packet.seq>attempts)throw Error('probe');
   this.received.push(now);
   return [[this.lanes[0],{t:'echo',seq:packet.seq}]];
  }
  if(packet.t!=='start')throw Error('start');
  if(!this.received.length&&packet.seq===undefined&&packet.delay===undefined){
   this.green=now+countdown;
   return [];
  }
  const {seq,delay}=packet;
  if(!Number.isInteger(seq)||seq<1||seq>this.received.length||
     !Number.isFinite(delay)||delay<countdown)throw Error('sample');
  const green=this.received[seq-1]+delay;
  // Validate before accepting a remote schedule. The race input queue
  // still enforces its own duration and lead limits independently.
  if(green>now+countdown+maxRoundTrip/2||green<now-9000)throw Error('clock timeout');
  this.archDrag=packet.arch===1;
  this.roundShoulder=this.archDrag&&packet.shoulder===1;
  this.splitHeat=packet.heat===1;
  this.stockHeat=packet.stockHeat===1;
  this.splitBed=packet.bed===1;
  this.axleScrub=packet.scrub===1;
  this.preciseGate=packet.gate===1;
  this.orderedHits=packet.hits===1;
  this.dynamicLift=packet.lift===1;
  this.triggerSteps=packet.steps===1;
  this.green=green;
  this.late=Math.max(0,(now-green)/1000);
  return [];
 }
}
