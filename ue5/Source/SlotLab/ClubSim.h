#pragma once
#include <array>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>

// Independent of frame rate, Unreal units and render geometry.
// Production-24, positive travel on the eight SYuT lanes.
namespace UfaSim {
constexpr double Dt = 1.0 / 240;
constexpr int Samples = 2400;
constexpr int Rows = 512;
constexpr int Cols = 32;
struct Point { double x=0, h=0, y=0, uv=0; };
struct Pose { Point p; double yaw=0, slope=0, k=0; };
struct Body { double x=0, y=0, h=0, yaw=0, pitch=0; };
struct Lane {
    double length = 0;
    int index = 0;
    std::array<Point,Samples> points{};
    std::array<double,1800> target{};
    Point at(double s) const;
    Pose pose(double s) const;
    void plan();
};
struct Circuit {
    std::array<Lane,8> lanes;
    bool load(const unsigned char* data, std::size_t size);
};
struct Roll {
    Body body, rest;
    double vx=0, vy=0, omega=0, distance=0;
    bool returning=false;
};
struct Run {
    const Lane* path=nullptr;
    double s=-.24, v=0, time=0, start=0, best=0, last=0;
    double wheel=0, wheelSpeed=0, slide=0, drift=0, turn=0, overload=0, out=0;
    double pedal=0;
    int laps=0, offs=0, step=0;
    bool started=false, valid=true, lastClean=false;
    Roll loose;
    std::array<float,Rows*Cols> film{};
    void tick(double raw, double response=.5, double brake=.55);
    void automatic();
    Body location() const;
private:
    void coast();
};
}
