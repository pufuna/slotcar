// Coordinates in decimetres, simulation time in seconds.
class Circuit {
  constructor(points, inside = false) {
    this.points = points.map(([x, y], i) => {
      const [x0,y0] = points[(i+points.length-1)%points.length];
      const [x1,y1] = points[(i+1)%points.length];
      const angle = Math.atan2(y1-y0,x1-x0);
      const offset = inside ? 1.06 : 0;
      return {x:x-offset*Math.sin(angle), y:y+offset*Math.cos(angle), angle};
    });
    let d = 0;
    this.points.forEach((p,i) => {
      const next = this.points[(i+1)%points.length];
      p.s = d;
      p.ds = Math.hypot(next.x-p.x,next.y-p.y);
      d += p.ds;
      const da = next.angle-p.angle;
      p.turn = Math.atan2(Math.sin(da),Math.cos(da));
      p.k = p.turn/p.ds;
    });
    this.length = d;
    this.line = this.points.find(p=>p.x>=-3.72).s;
  }
  at(distance) {
    const s = ((distance+this.line)%this.length+this.length)%this.length;
    let low=0, high=this.points.length;
    while(high-low>1) {
      const mid=(low+high)>>1;
      if(this.points[mid].s<=s) low=mid;
      else high=mid;
    }
    const p=this.points[low], q=this.points[(low+1)%this.points.length];
    const f=(s-p.s)/p.ds;
    return {x:p.x+(q.x-p.x)*f,y:p.y+(q.y-p.y)*f,angle:p.angle+p.turn*f,k:p.k};
  }
}
class Racer {
  constructor(track, bot=false) {
    this.track=track;
    this.distance=bot?-2.8:-1.33;
    this.speed=this.elapsed=this.lapStart=this.slip=this.recovery=this.crashes=0;
    this.times=[];
  }
  drive(dt,gas,brake,grip) {
    this.elapsed+=dt;
    if(this.recovery>0) {
      this.recovery=Math.max(0,this.recovery-dt);
      return;
    }
    const k=this.track.at(this.distance).k;
    const acceleration=14*gas-.72*this.speed-brake*(1-gas)**2;
    this.speed=Math.max(0,this.speed+dt*acceleration);
    const load=this.speed**2*k/grip;
    this.slip+=(load-this.slip)*Math.min(1,dt*15);
    if(Math.abs(this.slip)>1) {
      this.recovery=1.6;
      this.crashes++;
      this.speed=this.slip=0;
      return;
    }
    this.distance+=dt*this.speed;
    const finish=(this.times.length+1)*this.track.length;
    if(this.distance>=finish) {
      const crossing=this.elapsed-(this.distance-finish)/this.speed;
      this.times.push(crossing-this.lapStart);
      this.lapStart=crossing;
    }
  }
  automatic(dt) {
    let target=12;
    for(let i=0;i<6;i+=.3) {
      const k=Math.abs(this.track.at(this.distance+i).k);
      target=Math.min(target,Math.sqrt(12/(k+.001)+20*i));
    }
    this.drive(dt,Math.max(0,Math.min(1,.66+(target-this.speed)*.45)),14,32);
  }
}
if(typeof module!=='undefined') module.exports={Circuit,Racer};
