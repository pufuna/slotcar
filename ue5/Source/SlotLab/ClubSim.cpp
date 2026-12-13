#include "ClubSim.h"

namespace UfaSim {
static double grip(double v) { return 80+.142*v*v; }
static double wrap(double u) { return std::fmod(std::fmod(u,1.)+1.,1.); }
static double slip(double slide,double drift) {
    return std::clamp(drift+.034*slide+.235*slide*slide*slide*std::abs(slide),-.42,.42);
}
Point Lane::at(double s) const {
    const double u=wrap(s/length)*Samples;
    const int i=static_cast<int>(u)%Samples;
    const double f=u-std::floor(u);
    const auto &a=points[i], &b=points[(i+1)%Samples];
    return {a.x+f*(b.x-a.x),a.h+f*(b.h-a.h),a.y+f*(b.y-a.y),
        a.uv+f*((i==Samples-1?1.:b.uv)-a.uv)};
}
Pose Lane::pose(double s) const {
    const auto p=at(s), a=at(s-.04), b=at(s+.04);
    const double yaw=std::atan2(b.y-a.y,b.x-a.x);
    return {p,yaw,(b.h-a.h)/.08,2*(std::sin(yaw)*(p.x-a.x)-std::cos(yaw)*(p.y-a.y))/.0016};
}
bool Circuit::load(const unsigned char* data,std::size_t size) {
    if(!data || size!=sizeof(double)*8*(1+4*Samples))return false;
    auto read=[&](){double d;std::memcpy(&d,data,sizeof(d));data+=sizeof(d);return d;};
    for(auto& line:lanes){
        line.length=read();
        if(!(line.length>36 && line.length<37))return false;
    }
    int number=0;
    for(auto& line:lanes){
        line.index=number++;
        double last=-1;
        for(auto& p:line.points){
            p={read(),read(),read(),read()};
            if(!(std::abs(p.x)<6 && std::abs(p.y)<3 && std::abs(p.h)<.22 && p.uv>last && p.uv<1))return false;
            last=p.uv;
        }
        line.plan();
    }
    return true;
}
// Brake backwards from the next corner. Demo uses the same throttle API
// as the player, with no speed or position correction.
void Lane::plan(){
    const int n=static_cast<int>(target.size());
    const double dx=length/n;
    std::vector<double> grades(n);
    for(int i=0;i<n;++i){
        auto frame=pose(i*dx);
        grades[i]=frame.slope;
        target[i]=std::sqrt(80/std::max(.01,std::abs(frame.k)/(.94*.94)-.142));
    }
    for(int j=2*n-1;j>=0;--j){
        const int i=j%n;
        const double v=target[(i+1)%n],decel=v*(.35+5.36*.55)+.027*v*v+.6+9.81*grades[i];
        target[i]=std::min(target[i],std::sqrt(v*v+2*.92*dx*decel));
    }
}
void Run::automatic(){
    if(step%4==0){
        constexpr double interval=4*Dt;
        const int n=static_cast<int>(path->target.size());
        const int i=static_cast<int>(std::round((s+v*interval+.5*36.4*interval*interval)/(path->length/n)));
        const double loss=2.58*v+.027*v*v+.6+9.81*path->pose(s).slope;
        pedal=std::clamp(((path->target[(i+n)%n]-v)/interval+loss)/36.4,0.,1.);
    }
    tick(pedal);
}
Body Run::location() const {
    if(out>0)return loose.body;
    const auto a=path->pose(s);
    const double yaw=a.yaw+slip(slide,drift);
    return {a.p.x+.056*(std::cos(a.yaw)-std::cos(yaw)),a.p.y+.056*(std::sin(a.yaw)-std::sin(yaw)),
        a.p.h,yaw,std::atan(a.slope)};
}
void Run::coast(){
    auto& b=loose.body;
    if(out<.19){
        if(!loose.returning){loose.rest=b;loose.returning=true;}
        const double u=1-out/.19,t=u*u*(3-2*u);
        const auto a=path->pose(s);
        const auto& r=loose.rest;
        b={r.x+(a.p.x-r.x)*t,r.y+(a.p.y-r.y)*t,r.h+(a.p.h-r.h)*t+.012*std::sin(t*3.141592653589793),
           r.yaw+t*std::atan2(std::sin(a.yaw-r.yaw),std::cos(a.yaw-r.yaw)),r.pitch+(std::atan(a.slope)-r.pitch)*t};
        return;
    }
    auto &vx=loose.vx, &vy=loose.vy;
    const double speed=std::hypot(vx,vy),sideways=std::abs(vy*std::cos(b.yaw)-vx*std::sin(b.yaw));
    const double loss=std::max(0.,1-(16+2.6*speed+4.8*sideways)*Dt/std::max(.001,speed));
    vx*=loss;vy*=loss;b.x+=vx*Dt;b.y+=vy*Dt;b.yaw+=loose.omega*Dt;loose.omega*=std::exp(-8*Dt)*loss;
    Pose frame;
    for(int j=0;j<3;j++){
        frame=path->pose(loose.distance);
        const double along=(b.x-frame.p.x)*std::cos(frame.yaw)+(b.y-frame.p.y)*std::sin(frame.yaw);
        if(std::abs(along)<.0001)break;
        loose.distance+=std::clamp(along,-.12,.12);
    }
    const double nx=-std::sin(frame.yaw),ny=std::cos(frame.yaw),angle=b.yaw-frame.yaw;
    const double offset=(b.x-frame.p.x)*nx+(b.y-frame.p.y)*ny+(path->index-3.5)*.12;
    const double excess=std::abs(offset)+.041*std::abs(std::cos(angle))+.085*std::abs(std::sin(angle))-.53;
    if(excess>0){
        const double sign=offset<0?-1.:1.,normal=vx*nx+vy*ny;
        b.x-=sign*excess*nx;b.y-=sign*excess*ny;
        if(normal*sign>0){
            const double retain=.76-.36*std::min(1.,std::abs(normal)/std::max(.001,speed));
            vx=(vx-normal*nx)*retain-.08*normal*nx;vy=(vy-normal*ny)*retain-.08*normal*ny;
            loose.omega=.32*loose.omega+sign*std::min(6.,std::abs(normal)*.95);
        }
    }
    b.h=frame.p.h;b.pitch=std::atan(frame.slope)*std::cos(angle);
}

void Run::tick(double raw,double response,double brake){
    ++step;time+=Dt;
    const double x=std::clamp(raw,0.,1.);
    pedal=x+(response-.5)*1.8*x*(1-x);
    if(out>0){
        out=std::max(0.,out-Dt);
        if(out>0){
            coast();
            const auto& b=loose.body;
            wheelSpeed=std::min(std::abs(loose.vx*std::cos(b.yaw)+loose.vy*std::sin(b.yaw)),wheelSpeed*std::exp(-5*Dt));
            wheel+=wheelSpeed*Dt;
        }else wheelSpeed=0;
        return;
    }
    const auto a=path->pose(s);
    // Contact patches share longitudinal road UVs, not world-space pixels at the crossing.
    const double angle=slip(slide,drift),shift=-(.107*std::sin(angle)+a.k*.051*.051*.5);
    const double axle=s-.051+.107*(1-std::cos(angle)),from=path->at(axle).uv*Rows;
    const int row=static_cast<int>(std::floor(from-.5));
    const double blend=from-.5-row;
    std::array<float,Cols> weights;
    double filmGrip=0,total=0;
    for(int j=0;j<Cols;j++){
        const double d=std::abs(std::abs((j+.5-16)*.00375-shift)-.0298);
        const double w=std::clamp((.0099-d)/.00375+.5,0.,1.);
        weights[j]=static_cast<float>(w);
        filmGrip+=w*(film[(row+Rows)%Rows*Cols+j]*(1-blend)+film[(row+1)%Rows*Cols+j]*blend);
        total+=w;
    }
    const double bonus=1+.04*filmGrip/std::max(total,.001),available=grip(v)*bonus;
    const double demand=pedal>0?36.4*pedal-2.58*v:-v*(.35+5.36*brake);
    const double corner=std::min(.92,std::abs(slide)*.84);
    const double limit=available*(.51+.29*std::min(1.,v/6))*std::sqrt(1-corner*corner);
    const double drive=std::clamp(demand,-limit,limit),spin=std::clamp((demand-drive)*.092,0.,1.8);
    const double previous=v,prevWheel=wheelSpeed;
    v=std::max(0.,v+(drive-.027*v*v-.6-9.81*a.slope)*Dt);
    wheelSpeed=v+spin*(1-std::exp(-v*3));wheel+=(wheelSpeed+prevWheel)*.5*Dt;
    const double q=drive/available,load=v*v*a.k/(grip(v)*bonus*std::sqrt(1-.48*q*q));
    slide+=(load-slide)*(1-std::exp(-Dt*(std::abs(load)>std::abs(slide)?25:38)));
    turn+=(slide-turn)*(1-std::exp(-Dt*((std::abs(slide)>std::abs(turn)||turn*slide<0)?35:9)));
    const double target=turn*std::clamp(.58*drive/(grip(v)*bonus),0.,.27)*std::min(1.,v/3);
    drift+=(target-drift)*(1-std::exp(-Dt*(drive>0?24:35)));
    const double excess=std::abs(slide)-1;
    overload=std::max(0.,overload+Dt*excess*(excess>0?1:2));
    if(overload>.0045){
        loose={location(),{},v*std::cos(a.yaw),v*std::sin(a.yaw),std::clamp(a.k*v+(slide>0?2:-2),-18.,18.),s,false};
        out=1.5;++offs;valid=false;v=slide=drift=turn=overload=0;
        return;
    }
    const double advance=(previous+v)*.5*Dt;
    double delta=path->at(axle+advance).uv*Rows-from;
    if(delta<-Rows*.5)delta+=Rows;
    for(double p=from;p<from+delta;){
        const int bin=static_cast<int>(p);
        const double next=std::min(from+delta,bin+1.);
        const double dose=(.027+.029*std::min(1.,std::abs(slide))+.014*std::min(1.,spin))*(next-p);
        for(int j=0;j<Cols;j++)if(weights[j]>0){
            auto& cell=film[bin%Rows*Cols+j];
            cell=static_cast<float>(cell+(1.-cell)*(-std::expm1(-dose*weights[j])));
        }
        p=next;
    }
    s+=advance;
    if(!started&&s>=0){started=true;start=time-s/v;valid=true;}
    if(s>=path->length){
        s-=path->length;
        const double crossing=time-s/v;
        last=crossing-start;lastClean=valid;++laps;
        if(valid && (best==0||best>last))best=last;
        start=crossing;valid=true;
    }
}
}
