#include "gait.h"

namespace fx::animals {

Gait& Gait::take(const Gait& o) {
  if (o.time) time = o.time;
  if (o.stride) stride = o.stride;
  if (o.down) down = o.down;
  if (!o.beats.empty()) beats = o.beats;
  if (o.lift) lift = o.lift;
  if (o.ahead) ahead = o.ahead;
  if (o.flex) flex = o.flex;
  if (o.curl) curl = o.curl;
  if (o.tip) tip = o.tip;
  if (o.out) out = o.out;
  if (o.carry) carry = o.carry;
  if (o.bob) bob = o.bob;
  if (o.pitch) pitch = o.pitch;
  if (o.arch) arch = o.arch;
  if (o.sway) sway = o.sway;
  if (o.roll) roll = o.roll;
  if (o.bend) bend = o.bend;
  if (o.nod) nod = o.nod;
  return *this;
}

namespace {
/** Changed only while the library is brought up (`registerGaits`). */
Rec<Gait>& known() {
  static Rec<Gait> all{
    {"walk", {.time = 1.15, .stride = 1.5, .down = 0.64, .beats = {{"HL", 0}, {"FL", 0.25}, {"HR", 0.5}, {"FR", 0.75}, {"L", 0}, {"R", 0.5}}, .lift = {0.15, 0.12}, .flex = {55, 14}, .curl = 40, .tip = 30, .bob = {.much = 0.018, .times = 2, .at = 0.12}, .sway = 0.03, .roll = 2.4, .bend = 5, .nod = {.much = 4, .times = 2, .at = 0.05}}},
    {"trot", {.time = 0.72, .stride = 2.2, .down = 0.42, .beats = {{"HL", 0}, {"FR", 0.01}, {"HR", 0.5}, {"FL", 0.51}, {"L", 0}, {"R", 0.5}}, .lift = {0.26, 0.2}, .flex = {75, 22}, .curl = 60, .tip = 36, .carry = -0.02, .bob = {.much = 0.045, .times = 2, .at = 0.46}, .sway = 0.012, .roll = 1.6, .bend = 3, .nod = {.much = 1.5, .times = 2, .at = 0.4}}},
    {"pace", {.time = 0.8, .stride = 2.1, .down = 0.5, .beats = {{"HL", 0}, {"FL", 0.04}, {"HR", 0.5}, {"FR", 0.54}, {"L", 0}, {"R", 0.5}}, .lift = {0.2, 0.16}, .flex = {55, 18}, .curl = 50, .tip = 32, .bob = {.much = 0.03, .times = 2, .at = 0.4}, .sway = 0.07, .roll = 5, .bend = 2, .nod = {.much = 3, .times = 2, .at = 0.3}}},
    {"canter", {.time = 0.56, .stride = 2.9, .down = 0.34, .beats = {{"HL", 0}, {"HR", 0.2}, {"FL", 0.24}, {"FR", 0.46}, {"L", 0}, {"R", 0.42}}, .lift = {0.3, 0.24}, .flex = {85, 30}, .curl = 60, .tip = 40, .carry = -0.035, .bob = {.much = 0.07, .times = 1, .at = 0.95}, .pitch = {.much = 7, .at = 0.05}, .arch = {.much = 9, .at = 0.0}, .roll = 1.5, .bend = 1.5, .nod = {.much = 6, .times = 1, .at = 0.6}}},
    {"gallop", {.time = 0.42, .stride = 4.2, .down = 0.21, .beats = {{"HL", 0}, {"HR", 0.1}, {"FR", 0.46}, {"FL", 0.56}, {"L", 0}, {"R", 0.4}}, .lift = {0.42, 0.34}, .ahead = {0.04, 0.1}, .flex = {70, 40}, .curl = 70, .tip = 45, .carry = -0.055, .bob = {.much = 0.075, .times = 1, .at = 0.88}, .pitch = {.much = 7, .at = 0.14}, .arch = {.much = 26, .at = 0.93}, .roll = 1, .nod = {.much = 9, .times = 1, .at = 0.66}}},
    {"bound", {.time = 0.5, .stride = 3.4, .down = 0.24, .beats = {{"HL", 0}, {"HR", 0.02}, {"FL", 0.48}, {"FR", 0.55}, {"L", 0}, {"R", 0}}, .lift = {0.34, 0.3}, .ahead = {0.05, 0.12}, .flex = {80, 30}, .curl = 60, .tip = 45, .bob = {.much = 0.14, .times = 1, .at = 0.36}, .pitch = {.much = 13, .at = 0.16}, .arch = {.much = 34, .at = 0.9}, .nod = {.much = 8, .times = 1, .at = 0.6}}},
    {"stalk", {.time = 2.2, .stride = 1.15, .down = 0.74, .beats = {{"HL", 0}, {"FL", 0.25}, {"HR", 0.5}, {"FR", 0.75}, {"L", 0}, {"R", 0.5}}, .lift = {0.17, 0.12}, .flex = {50, 10}, .curl = 35, .tip = 16, .carry = -0.24, .bob = {.much = 0.01, .times = 2, .at = 0.1}, .sway = 0.03, .roll = 4, .bend = 8, .nod = {.much = 1, .times = 2, .at = 0}}},
    // three legs at a time, as an insect goes; and one after the other along each side, as a spider's and a centipede's do
    // lower than a stalk and nearly as fast as a trot: long flat steps one foot after the other, never all four off the ground, and the trunk rides level over them
    {"slink", {.time = 0.66, .stride = 1.9, .down = 0.54, .beats = {{"HL", 0}, {"FL", 0.2}, {"HR", 0.5}, {"FR", 0.7}, {"L", 0}, {"R", 0.5}}, .lift = {0.15, 0.13}, .ahead = {0.05, 0.03}, .flex = {62, 16}, .curl = 50, .tip = 26, .carry = -0.42, .bob = {.much = 0.008, .times = 2, .at = 0.1}, .sway = 0.015, .roll = 2.5, .bend = 5, .nod = {.much = 0.8, .times = 2, .at = 0}}},
    {"tripod", {.time = 0.5, .stride = 1.1, .down = 0.54, .beats = {{"L1", 0}, {"R2", 0}, {"L3", 0}, {"R1", 0.5}, {"L2", 0.5}, {"R3", 0.5}}, .lift = 0.16, .curl = 10, .tip = 0, .bob = {.much = 0.012, .times = 2, .at = 0.25}, .roll = 1.2, .bend = 1}},
    {"ripple", {.time = 0.6, .stride = 1, .down = 0.62, .beats = {{"L1", 0}, {"R2", 0.06}, {"L3", 0.12}, {"R4", 0.18}, {"R1", 0.5}, {"L2", 0.56}, {"R3", 0.62}, {"L4", 0.68}}, .lift = 0.18, .curl = 8, .tip = 0, .bob = {.much = 0.012, .times = 2, .at = 0.25}, .roll = 0.8, .bend = 0.8}},
  };
  return all;
}
}  // namespace

const Rec<Gait>& GAITS() { return known(); }
void registerGaits(const Named<Gait>& more) { known().take(more); }

namespace {
double fr(double x) { return x - floor(x); }
double cosAt(double u, double times, double at) { return cos(TAU * times * (u - at)); }
}  // namespace

void stride(APose& p, const Gait& g, double u, const StrideWay& o) {
  const double much = o.much, d = g.down, half = (g.stride * d * much) / 2, sgn = o.back ? -1 : 1;
  const auto beat = [&](std::string_view id) -> const double* { return g.beats.find(id); };
  p.y += orElse(g.carry, 0);
  if (g.bob) p.y += g.bob.much * much * cosAt(u, g.bob.times, g.bob.at);
  if (g.pitch) p.up += g.pitch.much * much * cosAt(u, 1, g.pitch.at);
  if (g.arch) p.spine({.arch = g.arch.much * much * cosAt(u, 1, g.arch.at)});
  // (over the hind foot that is down: hips and shoulders go from side to side with the walk)
  const double hl = beat("HL") ? *beat("HL") : 0, s = sin(TAU * (u - (beat("HL") ? hl : beat("L") ? *beat("L") : 0) + 0.02)) * much;
  p.x += orElse(g.sway, 0) * s;
  p.roll += -orElse(g.roll, 0) * s;
  p.spine({.left = orElse(g.bend, 0) * cos(TAU * (u - hl)) * much});
  if (g.nod) p.neck({.up = g.nod.much * much * cosAt(u, g.nod.times, g.nod.at)});
  const Skel& skel = p.skel;
  for (size_t i = 0; i < skel.legs.size(); i++) {
    const LegDef& l = skel.legs[i];
    const int fore = l.kind == "fore" ? 0 : 1;
    const double* b = beat(l.id);
    const double at = fr(u - (b ? *b : l.side > 0 ? 0 : 0.5)), lift = g.lift[fore] * (0.35 + 0.65 * much), mid = g.ahead ? g.ahead[fore] : 0, flex = g.flex ? g.flex[fore] : 0;
    // where on its way the foot is, from 1 (as far ahead as it comes) to -1
    double way, up = 0, flat = 1, tip = 0, bend = 0, curl = 0;
    if (at < d) {
      way = 1 - (2 * at) / d;
      tip = orElse(g.tip, 0) * smoothstep(0.62, 1, at / d);
    } else {
      // through the air: it leaves and comes down as fast as the ground goes
      const double v = (at - d) / (1 - d), v2 = v * v, v3 = v2 * v, m = (-2 / d) * (1 - d);
      way = -(2 * v3 - 3 * v2 + 1) + (v3 - 2 * v2 + v) * m + (-2 * v3 + 3 * v2) + (v3 - v2) * m;
      up = lift * pow(sin(PI * pow(v, 0.8)), 1.25);
      flat = 1 - smoothstep(0, 0.3, v) * (1 - smoothstep(0.72, 1, v));
      tip = orElse(g.tip, 0) * (1 - smoothstep(0, 0.35, v));
      bend = flex * sin(PI * pow(v, 0.75));
      curl = orElse(g.curl, 0) * sin(PI * pow(v, 0.7));
    }
    const double go = way * half * sgn;
    LegPose& leg = p.legs.data()[i].second;
    const Vec3 &rest = skel.at[skel.index[l.toe]], &root = skel.at[0];
    // (round on the spot, a foot goes along a circle about the root)
    const double turn = o.turn, rx = rest.x - root.x, rz = rest.z - root.z, r = either(hypot(rx, rz), 1);
    if (turn != 0) leg.ahead += (way * half * turn * -rx) / r, leg.out += (way * half * turn * rz * l.side) / r;
    else leg.ahead += go * (1 - abs(o.side)) + mid * much, leg.out += way * half * o.side * l.side;
    leg.out += orElse(g.out, 0);
    leg.up += up;
    leg.flat = min(leg.flat, flat);
    leg.tip += tip * (o.back ? 0.4 : 1);
    leg.flex += bend;
    leg.curl += curl;
  }
}

Gait between(const Gait& a, const Gait& b, double k) {
  const auto n = [&](double x, double y) { return lerp(x, y, k); };
  const auto o = [&](const Opt<double>& x, const Opt<double>& y) { return lerp(orElse(x, 0), orElse(y, 0), k); };
  const auto two = [&](const Two& x, const Two& y) { return Two(n(x ? x.a : 0, y ? y.a : 0), n(x ? x.b : 0, y ? y.b : 0)); };
  Gait g = k < 0.5 ? a : b;
  g.time = n(a.time, b.time);
  g.stride = n(a.stride, b.stride);
  g.down = n(a.down, b.down);
  g.lift = two(a.lift, b.lift);
  g.ahead = two(a.ahead, b.ahead);
  g.flex = two(a.flex, b.flex);
  g.curl = o(a.curl, b.curl);
  g.tip = o(a.tip, b.tip);
  g.out = o(a.out, b.out);
  g.carry = o(a.carry, b.carry);
  g.sway = o(a.sway, b.sway);
  g.roll = o(a.roll, b.roll);
  g.bend = o(a.bend, b.bend);
  return g;
}
double gaitSpeed(const Gait& g, double leg) { return (g.stride * leg) / gaitTime(g, leg); }
double gaitTime(const Gait& g, double leg) { return g.time * sqrt(leg); }

}  // namespace fx::animals
