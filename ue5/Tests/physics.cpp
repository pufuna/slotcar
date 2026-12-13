#include "ClubSim.h"
#include <fstream>
#include <cassert>
#include <iostream>
#include <memory>
#include <iomanip>
using namespace UfaSim;

int main(){
    std::ifstream file("Content/Stage/Track.bin",std::ios::binary);
    const std::vector<unsigned char> data(std::istreambuf_iterator<char>(file),{});
    const auto track=std::make_unique<Circuit>();
    assert(!track->load(data.data(),data.size()-1));
    assert(track->load(data.data(),data.size()));
    std::cout<<std::setprecision(16);
    for(auto& line:track->lanes){
        Run r;
        r.path=&line;
        for(int i=0;i<240*130 && r.laps<25;++i){
            r.automatic();
            if(r.laps<2)std::cout<<line.index<<" "<<r.pedal<<" "<<r.s<<" "<<r.v<<" "<<r.drift<<" "<<r.wheel<<" "<<r.offs<<"\n";
        }
        std::cerr<<line.index+1<<" : "<<line.length<<" m, "<<r.laps<<" laps, "<<r.offs<<" offs, best "<<r.best<<"\n";
        assert(r.laps==25&&r.offs==0&&r.best>3.5&&r.best<5.0);
        Run crash;
        crash.path=&line;
        for(int i=0;i<240*5;++i){
            crash.tick(1);
            const Body b=crash.location();
            assert(std::isfinite(b.x+b.h+b.y+b.yaw));
            std::cout<<line.index+8<<" 1 "<<crash.s<<" "<<crash.v<<" "<<crash.drift<<" "<<crash.wheel<<" "<<crash.offs<<"\n";
        }
        assert(crash.offs>0 && !crash.valid);
    }
}
