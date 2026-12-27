#include "fight.h"

#include "../gait.h"

namespace fx::animals::quadruped_clips {

namespace {

using A = ClipContext;

/** One that waits to spring does not stand still: it breathes fast and low, trembles with what it holds back, and its tail and ears go. */
void tense(APose& p, double u) {
  p.breathe(u * 3, 0.9);
  p.y += 0.004 * wave(u * 17);
  p.x += 0.006 * wave(u * 2 + 0.1);
  p.head({.left = 1.2 * wave(u + 0.2)});
  p.tail({.left = 5 * wave(u * 3), .wave = 3, .at = u * 3});
  p.ears({.back = 3 * wave(u * 2 + 0.4)});
}
/** The run it comes out of, or goes into, `k` of the way over how it is now. */
void running(APose& p, const A& a, double u, double k) {
  if (k <= 0) return;
  APose q(p.skel);
  a.own("Run", q, u);
  p.toward(q, k);
}
/** The leg that is hurt: the right foreleg, or on two legs the right one. */
const char* LAME(const APose& p) { return p.legs.has("FR") ? "FR" : p.legs.has("R") ? "R" : "HR"; }
/** It does not carry: `k` of the way off the ground, folded under it. */
void spared(APose& p, double k) {
  const char* id = LAME(p);
  if (p.legs.has(id)) p.leg(id, {.flat = 1 - k}), p.shift(id, {.up = 0.3 * k, .ahead = 0.06 * k, .flex = 46 * k});
}
/** Its steps made so much shorter and lower. */
void shorter(APose& p, double much) { for (auto& [id, l] : p.legs) l.ahead *= much, l.up *= 0.35 + 0.65 * much, l.tip *= much * much; }
/** Sideways with the chest and the eyes on whoever it circles: the feet pass each other, and the trunk is bent round that one. */
void aside(APose& p, double u, const A& a, int way) {
  carried(p, a);
  Gait g = a.gaits["walk"];
  g.bend = 1.5;
  stride(p, g, u, {.much = 0.62, .side = double(way)});
  p.y -= 0.07;
  p.spine({.left = -6.0 * way});
  p.neck({.up = -10 - 0.5 * M(a).neck, .left = -8.0 * way}).head({.up = 6, .left = -4.0 * way});
  p.level(0.6);
  p.ears({.back = 12});
  p.tail({.up = 6, .wave = 4, .at = u});
}

// ---- how each winds up, and how it lands --------------------------------------------------------------------------------------------------------
void biteWind(APose& p, double k, const A& a) {
  p.z -= 0.2 * k;
  p.up += 8 * k;
  p.spine({.arch = 6 * k});
  p.neck({.up = 36 * k}).head({.up = (-34 - 0.4 * M(a).head) * k});
  p.jaw(30 * k);
  p.ears({.back = 34 * k});
  p.tail({.up = 12 * k});
  p.shift("F", {.out = 0.05 * k});
}
void biteStrike(APose& p, double t, const A& a) {
  biteWind(p, 1 - ramp(t, 0, 0.1), a);
  const double s = hold(t, 0.02, 0.13, 0.2, 0.7);
  p.z += 0.36 * s;
  p.y -= 0.05 * s;
  p.up -= 5 * s;
  p.spine({.arch = -10 * s});
  p.neck({.up = -(20 + 0.7 * M(a).neck) * s}).head({.up = 20 * s, .tilt = 14 * s});
  p.jaw(34 * hold(t, 0.02, 0.06, 0.09, 0.13) + 7 * hold(t, 0.14, 0.24, 0.4, 0.7));
  p.shift("FL", {.up = 0.1 * hold(t, 0.02, 0.08, 0.08, 0.15), .ahead = 0.34 * s});
  p.shift("H", {.tip = 24 * s});
  p.ears({.back = 30 * hold(t, 0, 0.05, 0.3, 0.7)});
}
void lungeWind(APose& p, double k, const A& a) {
  p.y -= 0.3 * k * frame(p).room;
  p.z -= 0.16 * k;
  p.up += 1 * k;
  p.spine({.arch = 10 * k});
  p.neck({.up = (-44 * M(a).bow - M(a).neck) * k}).head({.up = (38 + 0.5 * M(a).head) * k});
  p.jaw(6 * k);
  p.ears({.back = 26 * k});
  p.tail({.up = (-6 - 0.5 * M(a).tail) * k});
  p.shift("F", {.out = 0.05 * k, .ahead = 0.08 * k, .splay = 8 * k});
  p.shift("H", {.ahead = 0.08 * k});
}
void lungeStrike(APose& p, double t, const A& a) {
  lungeWind(p, 1 - ramp(t, 0, 0.16), a);
  // off the hind legs, down on the forelegs with the teeth in it; too fast to stop, the rump comes round under it, and it gets its feet together
  const double air = hold(t, 0.06, 0.16, 0.28, 0.4), on = hold(t, 0.34, 0.46, 0.62, 1.25), back = hold(t, 0.6, 0.85, 1.05, 1.8), bow = M(a).bow;
  p.y += 0.26 * air - 0.2 * bow * on - 0.1 * back;
  p.z += 0.2 * hold(t, 0.1, 0.3, 0.6, 1.2);
  p.up += keys(t, {{0.04, 0}, {0.18, 12}, {0.4, -8 * bow}, {0.6, -13 * bow}, {1, 3}, {1.9, 0}});
  p.spine({.arch = -16 * air + 18 * on, .left = 9 * back});
  p.neck({.up = -10 * hold(t, 0.1, 0.3, 0.55, 1)}).head({.up = 14 * hold(t, 0.1, 0.36, 0.5, 0.9), .tilt = 14 * hold(t, 0.36, 0.48, 0.6, 1)});
  p.jaw(36 * lerp(0.4, 1, bow) * hold(t, 0.14, 0.34, 0.41, 0.46) + 10 * hold(t, 0.5, 0.7, 1.2, 1.7));
  for (const auto& [id, d] : {std::pair("FL", 0.0), std::pair("FR", 0.03)})
    p.shift(id, {.out = 0.05 * on, .up = 0.46 * hold(t - d, 0.05, 0.16, 0.27, 0.4) + 0.07 * hold(t - d, 0.9, 1.05, 1.1, 1.25), .ahead = keys(t - d, {{0.04, 0}, {0.22, 0.56}, {0.42, 0.42}, {0.7, 0.28}, {1.3, 0}}), .flex = 50 * hold(t - d, 0.05, 0.14, 0.18, 0.32)});
  for (const auto& [id, d] : {std::pair("HL", 0.0), std::pair("HR", 0.07)})
    p.shift(id, {.up = 0.34 * hold(t - d, 0.1, 0.22, 0.36, 0.5) + 0.06 * hold(t - d, 1.05, 1.18, 1.22, 1.35), .ahead = keys(t - d, {{0.02, 0}, {0.16, -0.32}, {0.34, -0.2}, {0.5, 0.3}, {0.95, 0.24}, {1.35, 0}}), .tip = 40 * hold(t - d, 0.04, 0.12, 0.14, 0.24)});
  p.leg("F", {.flat = 1 - hold(t, 0.06, 0.14, 0.3, 0.38)}).leg("H", {.flat = 1 - hold(t, 0.14, 0.24, 0.38, 0.48)});
  p.ears({.back = 34 * hold(t, 0, 0.1, 0.7, 1.4)});
  p.tail({.up = 16 * hold(t, 0.05, 0.3, 0.7, 1.2), .left = 14 * back});
  p.x += 0.05 * back * ring(t - 0.6, 1.1, 1.2);
  p.roll += 5 * back * ring(t - 0.6, 1.1, 1.2);
}
void leapWind(APose& p, double k, const A& a) {
  p.y -= 0.24 * k;
  p.z -= 0.34 * k;
  p.up += 17 * k;
  p.spine({.arch = 20 * k});
  p.hips(12 * k);
  p.neck({.up = (8 - 0.4 * M(a).neck) * k}).head({.up = -10 * k});
  p.jaw(8 * k);
  p.ears({.back = -10 * k});
  p.tail({.up = 16 * k, .curl = 10 * k});
  p.shift("H", {.out = 0.06 * k, .ahead = 0.16 * k, .splay = 10 * k});
  p.shift("F", {.ahead = -0.06 * k});
}
void leapStrike(APose& p, double t, const A& a) {
  leapWind(p, 1 - ramp(t, 0, 0.2), a);
  const double v = clamp((t - 0.12) / 0.54, 0, 1), rise = 4 * v * (1 - v), air = hold(t, 0.1, 0.2, 0.56, 0.66), land = hold(t, 0.62, 0.76, 0.95, 1.6), weary = hold(t, 0.95, 1.25, 1.4, 2.3);
  p.y += 0.85 * rise - 0.3 * land - 0.1 * weary;
  p.up += keys(t, {{0.04, 0}, {0.2, 26}, {0.4, 4}, {0.64, -24}, {0.8, -13}, {1.15, 4}, {1.7, 0}});
  p.spine({.arch = -18 * hold(t, 0.12, 0.24, 0.4, 0.58) + 22 * land});
  p.neck({.up = 6 * hold(t, 0.3, 0.6, 0.9, 1.5) - 10 * weary}).head({.up = 12 * hold(t, 0.3, 0.6, 0.9, 1.5) + 4 * weary});
  p.jaw(24 * hold(t, 0.14, 0.3, 0.7, 1) + 12 * weary);
  for (const auto& [id, d] : {std::pair("FL", 0.0), std::pair("FR", 0.03)})
    p.shift(id, {.out = 0.06 * land, .up = 0.85 * rise + 0.26 * hold(t - d, 0.08, 0.2, 0.4, 0.62), .ahead = keys(t - d, {{0.06, 0}, {0.3, 0.26}, {0.62, 0.38}, {0.9, 0.24}, {1.4, 0}}), .flex = 70 * hold(t - d, 0.1, 0.22, 0.26, 0.42), .splay = 10 * land});
  for (const auto& [id, d] : {std::pair("HL", 0.0), std::pair("HR", 0.05)})
    p.shift(id, {.up = 0.85 * rise + 0.16 * hold(t - d, 0.3, 0.5, 0.64, 0.8), .ahead = keys(t - d, {{0, 0}, {0.2, -0.42}, {0.5, -0.12}, {0.8, 0.3}, {1.1, 0.22}, {1.6, 0}}), .tip = 40 * hold(t - d, 0.02, 0.12, 0.13, 0.22)});
  p.leg("F", {.flat = 1 - hold(t, 0.1, 0.2, 0.56, 0.66), .curl = 40 * air}).leg("H", {.flat = 1 - hold(t, 0.12, 0.22, 0.68, 0.8), .curl = 40 * air});
  p.ears({.back = 34 * hold(t, 0.1, 0.24, 0.8, 1.4)});
  p.tail({.up = 26 * hold(t, 0.2, 0.4, 0.6, 1)});
  p.breathe(t * 2.2, 1.6 * weary);
}
void chargeWind(APose& p, double k, const A& a) {
  p.y -= 0.1 * k;
  p.z -= 0.1 * k;
  p.up -= 13 * k;
  p.spine({.arch = 8 * k});
  p.neck({.up = (-26 - M(a).neck) * k}).head({.up = (-4 - 0.5 * M(a).head) * k});
  p.jaw(5 * k);
  p.ears({.back = 30 * k});
  p.tail({.up = 60 * k});
  p.shift("H", {.out = 0.15 * k, .ahead = -0.14 * k, .tip = 16 * k});
  p.shift("F", {.out = 0.06 * k, .ahead = 0.1 * k});
}
void chargeHeld(APose& p, double u, const A&) {
  // a forefoot scrapes the ground back under it, twice, and the weight goes over to the other
  const double s = mod(u * 2, 1), lift = hold(s, 0.05, 0.3, 0.36, 0.52), pull = keys(s, {{0, 0}, {0.34, 0.22}, {0.52, 0.16}, {0.82, -0.26}, {1, 0}});
  p.shift("FR", {.up = 0.2 * lift + 0.04 * hold(s, 0.8, 0.9, 0.92, 1), .ahead = pull, .tip = 26 * hold(s, 0.5, 0.62, 0.8, 0.96), .flex = 50 * lift});
  p.x += 0.05;
  p.roll -= 2;
  p.head({.up = -4 * hold(s, 0.5, 0.65, 0.75, 0.95), .tilt = 4 * wave(u)});
}
void chargeStrike(APose& p, double T, const A& a, double far) {
  // (it runs for `far` seconds: what comes after is told from there)
  const double t = min(T, max(1.3, T - (far - 1.4)));
  const double on = ramp(t, 0.02, 0.3) * (1 - smoothstep(1.34, 1.5, t)), skid = hold(t, 1.36, 1.52, 1.85, 2.5), turn = hold(t, 2, 2.35, 2.7, 3.35);
  running(p, a, 0.9 + T / a.lasts("Run"), on);
  chargeWind(p, 1 - ramp(t, 0, 0.25), a);
  p.up -= 5 * on;
  p.neck({.up = (-18 - M(a).neck) * hold(t, 0, 0.2, 1.5, 2.1)}).head({.up = (-2 - 0.5 * M(a).head) * hold(t, 0, 0.2, 1.36, 1.6) + 12 * hold(t, 1.4, 1.52, 1.7, 2.1)});
  // all four feet against the way it goes; then it stands there, blown, and has to look for whoever it was after
  p.y -= 0.24 * skid;
  p.z -= 0.16 * skid;
  p.up += 9 * skid;
  p.spine({.arch = 14 * skid, .left = 8 * turn});
  p.shift("F", {.out = 0.08 * skid, .ahead = 0.3 * skid}).shift("H", {.out = 0.08 * skid, .ahead = 0.26 * skid});
  p.neck({.left = 16 * turn}).head({.left = 12 * turn});
  p.jaw(9 * on + 15 * hold(t, 1.4, 1.8, 2.6, 3.3));
  p.ears({.back = 34 * hold(t, 0, 0.1, 1.7, 2.3)});
  p.tail({.up = 14 * on});
  p.breathe(t * 2.4, 1.8 * hold(t, 1.7, 2, 2.9, 3.4));
}
void buttWind(APose& p, double k, const A& a) {
  p.y -= 0.2 * k;
  p.z -= 0.2 * k;
  p.up += 3 * k;
  p.spine({.arch = 14 * k});
  p.neck({.up = (-20 * M(a).bow - 0.7 * M(a).neck) * k}).head({.up = (-38 * M(a).bow - 0.5 * M(a).head) * k});
  p.ears({.back = 24 * k});
  p.tail({.up = -10 * k});
  p.shift("H", {.out = 0.12 * k, .ahead = 0.12 * k}).shift("F", {.out = 0.04 * k, .ahead = -0.05 * k});
}
void buttStrike(APose& p, double t, const A& a) {
  buttWind(p, 1 - ramp(t, 0.16, 0.36), a);
  const double go = hold(t, 0.02, 0.26, 0.34, 0.95), up = hold(t, 0.22, 0.4, 0.5, 1.05), off = hold(t, 0.55, 0.8, 0.95, 1.6);
  p.z += 0.32 * go;
  p.y -= 0.08 * go + 0.03 * up + 0.08 * off;
  p.up += -5 * hold(t, 0.02, 0.2, 0.24, 0.36) + 7 * up;
  p.spine({.arch = -12 * up, .twist = 6 * up});
  p.neck({.up = 26 * up, .left = 8 * up}).head({.up = 20 * up, .tilt = 16 * up});
  p.jaw(8 * hold(t, 0.3, 0.45, 0.8, 1.4));
  p.shift("FL", {.up = 0.16 * hold(t, 0.03, 0.12, 0.13, 0.24), .ahead = 0.34 * go, .flex = 30 * hold(t, 0.03, 0.12, 0.13, 0.24)});
  p.shift("FR", {.up = 0.12 * hold(t, 0.14, 0.2, 0.21, 0.32) + 0.05 * hold(t, 0.9, 1, 1.04, 1.16), .ahead = 0.18 * go});
  p.shift("H", {.tip = 26 * hold(t, 0.06, 0.24, 0.4, 0.8)});
  p.x -= 0.06 * off;
  p.roll += 4 * off;
  p.ears({.back = 30 * hold(t, 0, 0.1, 0.8, 1.4)});
}
void jabWind(APose& p, double k, const A& a) {
  p.z -= 0.08 * k;
  p.y += 0.03 * k;
  p.spine({.left = -13 * k});
  p.neck({.up = (-4 - 0.3 * M(a).neck) * k, .left = -30 * k}).head({.up = -26 * k, .left = -18 * k, .tilt = -14 * k});
  p.ears({.back = 24 * k});
  p.tail({.up = 10 * k});
  p.shift("F", {.out = 0.05 * k});
}
void jabStrike(APose& p, double t, const A& a) {
  jabWind(p, 1 - ramp(t, 0, 0.13), a);
  const double s = hold(t, 0.03, 0.15, 0.22, 0.72);
  p.z += 0.14 * s;
  p.up += 4 * s;
  p.spine({.left = 7 * s});
  p.neck({.up = 14 * s, .left = 16 * s}).head({.up = 12 * s, .left = 8 * s, .tilt = 14 * s});
  p.shift("FL", {.up = 0.08 * hold(t, 0.03, 0.09, 0.09, 0.16), .ahead = 0.14 * s});
  p.ears({.back = 26 * hold(t, 0, 0.05, 0.3, 0.7)});
}
void swipeWind(APose& p, double k, const A& a) {
  p.up += 20 * k;
  p.y -= 0.1 * k;
  p.z -= 0.18 * k;
  p.hips(6 * k);
  p.spine({.left = 14 * k, .twist = 10 * k});
  p.neck({.up = (-10 - 0.5 * M(a).neck) * k, .left = -8 * k}).head({.up = -6 * k});
  p.jaw(12 * k);
  p.ears({.back = 26 * k});
  p.shift("FL", {.out = 0.42 * k, .up = 0.75 * k, .ahead = 0.12 * k, .flex = 24 * k, .splay = 30 * k});
  p.leg("FL", {.flat = 1 - k});
  p.shift("H", {.out = 0.05 * k, .ahead = 0.06 * k});
}
void swipeStrike(APose& p, double t, const A& a) {
  const double w = 1 - ramp(t, 0.04, 0.24), s = hold(t, 0.06, 0.24, 0.36, 1.05), off = hold(t, 0.4, 0.65, 0.85, 1.6);
  swipeWind(p, w, a);
  p.leg("FL", {.flat = ramp(t, 0.3, 0.5)});
  p.up += 5 * s;
  p.y -= 0.16 * off;
  p.z += 0.14 * s;
  p.spine({.left = -18 * s, .twist = -14 * s});
  p.roll += 7 * s;
  p.neck({.left = 12 * s}).head({.left = 8 * s});
  p.shift("FL", {.out = -0.42 * s, .up = 0.42 * hold(t, 0.02, 0.14, 0.24, 0.46), .ahead = 0.36 * hold(t, 0.04, 0.18, 0.3, 0.9)});
  p.x -= 0.1 * off;
  p.jaw(20 * hold(t, 0.02, 0.12, 0.3, 0.9));
  p.ears({.back = 26 * hold(t, 0, 0.1, 0.6, 1.3)});
}
void stampWind(APose& p, double k, const A&) {
  const double high = lerp(50, 62, frame(p).leggy);
  p.up += high * k;
  p.y -= 0.02 * k;
  p.z -= 0.42 * k;
  p.hips(10 * k);
  p.spine({.arch = 6 * k});
  p.neck({.up = -0.35 * high * k}).head({.up = -0.5 * high * k});
  p.jaw(20 * k);
  p.ears({.back = 28 * k});
  p.tail({.up = -0.6 * high * k});
  p.shift("H", {.out = 0.12 * k, .ahead = 0.1 * k, .splay = 12 * k});
  for (const char* id : {"FL", "FR"}) if (p.legs.has(id)) p.leg(id, {.flat = 1 - k}), p.shift(id, {.out = 0.12 * k, .up = 1.25 * k, .ahead = 0.12 * k, .flex = 40 * k});
}
void stampHeld(APose& p, double u, const A&) {
  for (const auto& [id, s] : {std::pair("FL", 1.0), std::pair("FR", -1.0)}) p.shift(id, {.up = 0.09 * s * wave(u * 2), .ahead = 0.05 * s * wave(u * 2 + 0.2)});
  p.x += 0.03 * wave(u);
  p.roll += 2 * wave(u);
}
void stampStrike(APose& p, double t, const A& a) {
  stampWind(p, keys(t, {{0, 1}, {0.08, 1.06}, {0.3, 0}, {2.3, 0}}), a);
  const double s = hold(t, 0.24, 0.36, 0.5, 1.2), off = hold(t, 0.6, 0.9, 1.1, 2.1);
  p.y -= 0.2 * s + 0.08 * off;
  p.up -= 9 * s;
  p.spine({.arch = 12 * s});
  p.shift("F", {.out = 0.1 * s, .ahead = 0.1 * s, .splay = 14 * s});
  p.neck({.up = -16 * s - 8 * off}).head({.up = 10 * s});
  p.jaw(26 * hold(t, 0.1, 0.3, 0.6, 1.2) + 10 * off);
  p.ears({.back = 30 * hold(t, 0, 0.1, 0.8, 1.6)});
  p.y += 0.03 * ring(t - 0.32, 5, 0.4) * ramp(t, 0.32, 0.36);
  p.breathe(t * 2, 1.4 * off);
}
void kickWind(APose& p, double k, const A& a) {
  p.z += 0.14 * k;
  p.y -= 0.07 * k * frame(p).room;
  p.up -= 3 * k;
  p.spine({.arch = 8 * k, .left = 18 * k});
  p.neck({.up = -0.4 * M(a).neck * k, .left = 48 * k}).head({.up = 4 * k, .left = 32 * k, .tilt = -8 * k});
  p.jaw(5 * k);
  p.ears({.back = 34 * k});
  p.tail({.up = 26 * k, .left = -14 * k});
  p.shift("F", {.out = 0.09 * k, .ahead = 0.06 * k, .splay = 8 * k}).shift("H", {.ahead = 0.16 * k});
}
void kickHeld(APose& p, double u, const A&) {
  // (one hind foot and then the other: it feels for its distance)
  const double l = hold(u, 0.1, 0.18, 0.2, 0.3), r = hold(u, 0.55, 0.63, 0.65, 0.75);
  p.shift("HL", {.up = 0.09 * l, .tip = 14 * l, .flex = 22 * l}).shift("HR", {.up = 0.09 * r, .tip = 14 * r, .flex = 22 * r});
  p.x += 0.03 * (r - l);
  p.roll += 1.5 * (l - r);
}
void kickStrike(APose& p, double t, const A& a) {
  kickWind(p, 1 - ramp(t, 0.02, 0.3), a);
  const double up = hold(t, 0.03, 0.22, 0.3, 0.6), out = hold(t, 0.1, 0.24, 0.31, 0.5), sit = hold(t, 0.55, 0.68, 0.85, 1.7);
  p.up -= 17 * up - 3 * sit;
  p.y += 0.05 * up - 0.13 * sit * frame(p).room;
  p.z += 0.06 * up;
  p.spine({.arch = -12 * up + 12 * sit});
  p.neck({.up = 14 * up - 12 * sit}).head({.up = 6 * up + 4 * sit});
  for (const auto& [id, d] : {std::pair{"HL", 0.0}, std::pair{"HR", 0.025}}) {
    const double o = hold(t - d, 0.1, 0.24, 0.31, 0.5), l = hold(t - d, 0.04, 0.16, 0.36, 0.6);
    p.shift(id, {.up = 0.62 * l, .ahead = -0.92 * o + 0.1 * l * (1 - o), .tip = 46 * o, .flex = 20 * l * (1 - o)}).leg(id, {.flat = 1 - l});
  }
  p.jaw(16 * hold(t, 0.08, 0.2, 0.4, 0.9) + 8 * sit);
  p.ears({.back = 36 * hold(t, 0, 0.05, 0.6, 1.3)});
  p.tail({.up = 30 * out});
  p.breathe(t * 2, 1.2 * sit);
}
void sweepWind(APose& p, double k, const A& a) {
  p.x += 0.1 * k;
  p.z -= 0.1 * k;
  p.y -= 0.1 * k * frame(p).room;
  p.up -= 4 * k;
  p.roll += 5 * k;
  p.spine({.left = 26 * k, .twist = 6 * k});
  p.neck({.up = (-10 * M(a).bow - 0.6 * M(a).neck) * k, .left = 54 * k}).head({.up = -0.4 * M(a).head * k, .left = 34 * k, .tilt = 16 * k});
  p.jaw(8 * k);
  p.ears({.back = 30 * k});
  p.tail({.up = 10 * k, .left = -30 * k});
  p.shift("FR", {.out = 0.2 * k, .ahead = 0.16 * k, .splay = 10 * k}).shift("FL", {.out = 0.1 * k, .ahead = -0.04 * k}).shift("H", {.out = 0.08 * k});
}
void sweepStrike(APose& p, double t, const A& a) {
  const double s = keys(t, {{0, 1}, {0.08, 1.05}, {0.42, -0.92}, {0.6, -0.78}, {1.05, -0.62}, {1.9, 0}, {2.3, 0}}), low = hold(t, 0.1, 0.24, 0.34, 0.7), off = hold(t, 0.4, 0.75, 1, 2);
  sweepWind(p, max(0, s), a);
  const double o = max(0, -s);
  p.x -= 0.13 * o;
  p.z += 0.12 * low;
  p.y -= (0.08 * low + 0.1 * off) * frame(p).room;
  p.roll -= 7 * o;
  p.spine({.left = -24 * o, .twist = -8 * o});
  p.neck({.up = -14 * M(a).bow * low - 8 * off, .left = -50 * o}).head({.up = 8 * low, .left = -30 * o, .tilt = -18 * o});
  p.shift("FL", {.out = 0.24 * o, .up = 0.12 * hold(t, 0.24, 0.34, 0.36, 0.48) + 0.08 * hold(t, 1.5, 1.65, 1.67, 1.85), .ahead = 0.12 * o, .splay = 10 * o});
  p.jaw(18 * low + 10 * off);
  p.ears({.back = 30 * hold(t, 0, 0.1, 0.8, 1.6)});
  p.tail({.left = 26 * o});
  p.breathe(t * 2, 1.4 * off);
}
void spitWind(APose& p, double k, const A&) {
  p.z -= 0.18 * k;
  p.up += 9 * k;
  p.spine({.arch = 10 * k});
  p.neck({.up = 34 * k}).head({.up = 8 * k});
  p.ears({.back = 22 * k});
  p.tail({.up = 8 * k});
  p.shift("F", {.out = 0.05 * k});
}
void spitHeld(APose& p, double u, const A&) {
  // (it works in its throat)
  p.head({.up = 5 * wave(u * 3)}).neck({.up = 2 * wave(u * 3 + 0.2)});
  p.jaw(4 + 4 * wave(u * 3 + 0.4));
}
void spitStrike(APose& p, double t, const A& a) {
  spitWind(p, 1 - ramp(t, 0, 0.13), a);
  const double s = hold(t, 0.03, 0.15, 0.28, 1);
  p.z += 0.18 * s;
  p.up -= 5 * s;
  p.neck({.up = -(18 + 0.5 * M(a).neck) * s}).head({.up = 16 * s});
  p.jaw(38 * hold(t, 0.05, 0.12, 0.26, 0.5));
  p.shift("FL", {.up = 0.07 * hold(t, 0.03, 0.09, 0.09, 0.16), .ahead = 0.14 * s});
  p.ears({.back = 24 * hold(t, 0, 0.05, 0.4, 1)});
  p.blink(hold(t, 0.06, 0.12, 0.2, 0.32));
}

}  // namespace

OwnClips attack(const Str& name, const AttackDef& d) {
  const double ready = d.ready;
  const auto wind = d.wind;
  const auto held = d.held;
  const auto strike = d.strike;
  OwnClips out;
  out[name + "Ready"] = clipOf(d.label + ": wound up", "fight", d.ready, false, [=](APose& p, double t, double, const A& a) { carried(p, a), wind(p, ramp(t, 0, ready), a); }, {.tempo = false, .into = name + "Hold"});
  out[name + "Hold"] = clipOf(d.label + ": held", "fight", 2, true, [=](APose& p, double, double u, const A& a) { carried(p, a), wind(p, 1, a), tense(p, u); if (held) held(p, u, a); }, {.tempo = false, .from = name + "Ready"});
  out[name + "Strike"] = clipOf(d.label, "fight", d.length, false, [=](APose& p, double t, double, const A& a) { carried(p, a), strike(p, t, a); },
    {.tempo = false, .speed = d.speed, .speedOf = d.speedOf, .travels = d.travels, .into = "Idle", .from = name + "Hold", .blow = AnimalBlow{.by = d.by, .bone = d.bone, .weight = d.weight, .at = d.marks.front().second, .free = d.free, .reach = d.reach, .arc = d.arc, .to = d.to}, .marks = d.marks});
  return out;
}

AttackDef charge(double far) {
  return {.label = "Charge", .weight = "big", .ready = 0.5, .length = 2 + far, .free = 1.8 + far, .by = "body", .bone = "Head", .reach = 1.6, .arc = 60, .marks = {{"hit", far}}, .travels = far, .speedOf = "Run", .wind = chargeWind, .strike = [far](APose& p, double t, const A& a) { chargeStrike(p, t, a, far); }, .held = chargeHeld};
}

const Named<AttackDef>& ATTACKS() {
  static const Named<AttackDef> all{
    // the quick one: the head is drawn back over the forelegs with the mouth open, and is there
    {"Bite", {.label = "Snap", .weight = "quick", .ready = 0.4, .length = 0.8, .free = 0.45, .by = "teeth", .bone = "Head", .reach = 1.75, .arc = 50, .marks = {{"bite", 0.12}}, .wind = biteWind, .strike = biteStrike}},
    // the heavy one: sunk on all four legs between its shoulders, the head level; two bounds and the teeth, and it overshoots
    {"Lunge", {.label = "Lunge and bite", .weight = "heavy", .ready = 0.5, .length = 1.9, .free = 1.45, .by = "teeth", .bone = "Head", .reach = 1.9, .arc = 40, .marks = {{"bite", 0.44}, {"land", 0.4}}, .speed = 7.5, .travels = 0.44, .wind = lungeWind, .strike = lungeStrike}},
    // a big one: down on the hind legs with the head up at the place it means to land on, and through the air onto it
    {"Leap", {.label = "Leap at somebody", .weight = "big", .ready = 0.5, .length = 2.4, .free = 1.75, .by = "claws", .bone = "LeftHand", .reach = 1.2, .arc = 360, .marks = {{"slam", 0.66}, {"leap", 0.12}}, .speed = 12.0, .travels = 0.66, .wind = leapWind, .strike = leapStrike}},
    {"Charge", charge()},
    // the heavy one of an animal with horns or tusks, or of one that has none and goes in with the skull: the brow to the ground, and up through whoever is there
    {"Butt", {.label = "Butt", .weight = "heavy", .ready = 0.5, .length = 1.7, .free = 1.25, .by = "horn", .bone = "Head", .reach = 1.75, .arc = 60, .marks = {{"hit", 0.3}}, .speed = 3.2, .travels = 0.3, .wind = buttWind, .strike = buttStrike}},
    // the quick one of the same: a jab upward with the head turned
    {"Jab", {.label = "Jab", .weight = "quick", .ready = 0.4, .length = 0.8, .free = 0.45, .by = "horn", .bone = "Head", .reach = 1.65, .arc = 70, .marks = {{"hit", 0.13}}, .wind = jabWind, .strike = jabStrike}},
    // the heavy one of an animal with paws like shovels: up on the hind legs with one of them out to the side, and across
    {"Swipe", {.label = "Swipe with a paw", .weight = "heavy", .ready = 0.55, .length = 1.8, .free = 1.35, .by = "claws", .bone = "LeftHand", .reach = 1.7, .arc = 150, .marks = {{"hit", 0.2}}, .wind = swipeWind, .strike = swipeStrike}},
    // a big one: reared up as high as it goes, and down on both forefeet with all it weighs; the ground shakes round it
    {"Stamp", {.label = "Rear up and stamp", .weight = "big", .ready = 0.7, .length = 2.3, .free = 1.8, .by = "body", .bone = "LeftHand", .reach = 2.2, .arc = 360, .marks = {{"slam", 0.3}}, .wind = stampWind, .strike = stampStrike, .held = stampHeld}},
    // something sent out of the mouth: the head goes up and back with the throat full, and is thrown at whoever it is for
    {"Spit", {.label = "Spit", .weight = "heavy", .ready = 0.5, .length = 1.3, .free = 0.9, .by = "thrown", .bone = "Head", .reach = 0, .arc = 0, .marks = {{"launch", 0.14}}, .wind = spitWind, .strike = spitStrike, .held = spitHeld}},
    // the heavy one for whoever stands behind it: it looks round at them over its shoulder, its weight goes onto the forelegs, and both hind feet are there
    {"Kick", {.label = "Kick out behind", .weight = "heavy", .ready = 0.6, .length = 1.9, .free = 1.4, .by = "hoof", .bone = "LeftToe", .reach = 1.7, .arc = 70, .to = 180, .marks = {{"hit", 0.24}, {"land", 0.6}}, .wind = kickWind, .strike = kickStrike, .held = kickHeld}},
    // a big one: the head turned as far to one side as it goes, and swung across everything before it
    {"Sweep", {.label = "Sweep with the head", .weight = "big", .ready = 0.7, .length = 2.3, .free = 1.75, .by = "horn", .bone = "Head", .reach = 1.9, .arc = 160, .marks = {{"hit", 0.26}}, .wind = sweepWind, .strike = sweepStrike}},
  };
  return all;
}

namespace {
/** At a full run with the head down and everything behind it: over the pose of `Run`. */
void rushing(APose& p, const A& a) {
  p.up -= 2;
  p.y += 0.02;
  p.neck({.up = -18 - M(a).neck}).head({.up = -2 - 0.5 * M(a).head});
  p.jaw(9);
  p.ears({.back = 34});
  p.tail({.up = 14});
}
/** It has been hit on the head by a wall: on its feet, and no more than that. All of it goes round slowly over feet set wide, the head hangs and comes after, and the eyes are on nobody. `u` round the loop. */
void dazed(APose& p, double u, const A& a) {
  const auto f = frame(p);
  const double s = wave(u), c = wave(u + 0.25);
  static constexpr std::pair<const char*, double> catches[] = {{"FL", 0.2}, {"HR", 0.45}, {"FR", 0.7}, {"HL", 0.95}};
  carried(p, a);
  p.y -= (0.12 + 0.03 * c * c) * f.room;
  p.x += 0.13 * s;
  p.z += 0.05 * c;
  p.roll += 7 * s;
  p.up -= 3 + 2 * c;
  p.shift("*", {.out = 0.17, .splay = 12}).shift("F", {.ahead = 0.05}).shift("H", {.ahead = -0.04});
  // (a foot is set down again under it, each time it has gone too far that way)
  for (const auto& [id, at] : catches) {
    const double k = hold(fmod(u - at + 1.5, 1), 0.42, 0.48, 0.5, 0.58);
    p.shift(id, {.out = 0.04 * k, .up = 0.07 * k, .flex = 12 * k});
  }
  p.spine({.arch = 7, .left = 7 * wave(u - 0.06)});
  p.neck({.up = -M(a).neck - 38 * M(a).bow + 5 * wave(u * 2), .left = 17 * wave(u - 0.13)}).head({.up = 9, .left = 9 * wave(u - 0.2), .tilt = 15 * wave(u - 0.22)});
  p.jaw(15 + 4 * wave(u * 2 + 0.1));
  p.ears({.back = 6 + 5 * c, .out = 26});
  p.tail({.up = -20 * M(a).bow - 0.6 * M(a).tail, .left = 9 * wave(u - 0.2)});
  p.look(-22 * wave(u + 0.1), 6 * c);
  p.blink(0.5 + 0.2 * wave(u * 2 + 0.3));
  p.breathe(u * 3, 1.5);
}
void intoWall(APose& p, double t, double, const A& a) {
  // the skull stops and the rest does not: neck and back pushed together, the rump up over it; it is thrown back onto its haunches,
  // gets one foot after the other out under it, and stands there as `Dazed` does
  const double run = 1 - ramp(t, 0, 0.05), jam = hold(t, 0, 0.06, 0.1, 0.34), sit = hold(t, 0.14, 0.42, 0.56, 1.05);
  const auto f = frame(p);
  carried(p, a);
  if (run > 0) running(p, a, 0.25, run), rushing(p, a);
  p.y -= (0.06 * jam + 0.24 * sit) * f.room;
  p.z += 0.16 * jam - 0.3 * sit;
  p.up += -13 * jam + 13 * sit;
  p.spine({.arch = 26 * jam + 8 * sit, .left = -8 * sit});
  p.neck({.up = (-26 - M(a).neck) * jam + 14 * sit, .left = 14 * jam - 10 * sit}).head({.up = 16 * jam + 8 * sit, .left = 7 * wave(t * 3) * hold(t, 0.4, 0.6, 0.9, 1.3), .tilt = 24 * jam - 14 * sit});
  p.jaw(6 * jam + 26 * hold(t, 0.05, 0.14, 0.5, 1));
  p.shift("H", {.out = 0.1 * sit, .up = 0.34 * hold(t, 0.02, 0.09, 0.12, 0.26), .ahead = 0.1 * jam + 0.24 * sit, .flex = 26 * jam}).shift("F", {.out = 0.1 * max(jam, sit), .ahead = 0.2 * jam + 0.12 * sit});
  p.leg("H", {.flat = 1 - hold(t, 0.02, 0.09, 0.12, 0.26)});
  p.roll += 7 * sit;
  p.ears({.back = 40 * hold(t, 0, 0.04, 0.4, 1)});
  p.tail({.up = 40 * jam - 20 * sit});
  p.blink(hold(t, 0, 0.04, 0.4, 0.8));
  const double on = ramp(t, 0.62, 1.55);
  if (on > 0) {
    APose q(p.skel);
    dazed(q, 0, a), p.toward(q, on);
  }
  // (the feet go out to where they stand then, one by one)
  static constexpr std::pair<const char*, double> feet[] = {{"FR", 0.62}, {"HL", 0.8}, {"FL", 0.98}, {"HR", 1.16}};
  for (const auto& [id, at] : feet) p.shift(id, {.up = 0.09 * hold(t, at, at + 0.1, at + 0.12, at + 0.24), .flex = 16 * hold(t, at, at + 0.1, at + 0.12, at + 0.24)});
}
/**
 * A charge of any length, for a game that knows only as it happens how far the run went: after `ChargeHold` comes `ChargeRun` for as long as it
 * wishes, and out of any moment of that `ChargeEnd`, where it has run past, or `ChargeWall`, where something hard stood in the way.
 */
const Clips& CHARGES() {
  static const Clips all = [] {
    Clips c;
    c["ChargeRun"] = clipOf("Charge: on its way", "fight", "gallop", true, [](APose& p, double t, double, const A& a) { a.own("Run", p, t), rushing(p, a); }, {.speed = 1.0, .like = "Run", .from = "ChargeHold"});
    c["ChargeEnd"] = clipOf("Charge: run past", "fight", 2.05, false, [](APose& p, double t, double, const A& a) { carried(p, a), chargeStrike(p, 1.35 + t, a, 1.4); }, {.tempo = false, .speedOf = "Run", .travels = 0.3, .into = "Idle", .from = "ChargeRun"});
    c["ChargeWall"] = clipOf("Charge: into something hard", "fight", 1.7, false, intoWall, {.tempo = false, .into = "Dazed", .from = "ChargeRun", .marks = {{"struck", 0.03}}});
    return c;
  }();
  return all;
}
}  // namespace

OwnClips fights(const List<Str>& names, const Str& by) {
  OwnClips out;
  for (const char* n : {"Bite", "Lunge"}) if (!includes(names, n)) for (const char* part : {"Ready", "Hold", "Strike"}) out[Str(n) + part] = std::nullopt;
  for (const Str& n : names) {
    AttackDef d = *ATTACKS().find(n);
    if (!by.empty() && d.by == "horn") d.by = by;
    for (auto& [k, clip] : attack(n, d)) out[k] = std::move(clip);
    if (n == "Charge") for (const auto& [k, clip] : CHARGES()) out[k] = clip;
  }
  return out;
}

const Clips& FIGHTING() {
  static constexpr auto clip = clipOf;
  static const Clips all = [&] {
    Clips c;
    for (const char* n : {"Bite", "Lunge"}) for (auto& [k, one] : attack(n, *ATTACKS().find(n))) c[k] = *one;
    c["ThreatenHold"] = clip("Threaten, for as long as it takes", "fight", 4.2, true, [](APose& p, double t, double u, const A& a) {
      // stiff on its legs, the head low before the shoulders; now and then a foot is set down harder than it need be
      const double step = hold(t, 2.3, 2.5, 2.52, 2.62), after = ramp(t, 2.3, 2.6) * (1 - ramp(t, 3.4, 4));
      carried(p, a);
      p.y += 0.015;
      p.up -= 5;
      p.z += 0.03 * after;
      p.spine({.arch = 12, .left = 4 * wave(u)});
      p.neck({.up = -M(a).neck - 46 * M(a).bow, .left = 9 * wave(u)}).head({.up = 40 + 0.9 * wave(t * 10), .left = 5 * wave(u + 0.06)});
      p.jaw(15 + 6 * wave(u * 3) + 2 * wave(t * 10));
      p.shift("F", {.out = 0.05}).shift("FL", {.up = 0.12 * step, .ahead = 0.1 * after, .flex = 24 * step});
      p.ears({.back = 38});
      p.tail({.up = 24, .left = 7 * wave(u * 3), .wave = 4, .at = u * 3});
      p.blink(0.22);
      p.breathe(u * 6, 1.2);
    }, {});
    c["Guard"] = clip("Stand over something", "fight", 4, true, [](APose& p, double t, double u, const A& a) {
      // broad and low, the weight between all four, and the head from one side to the other: nobody gets by
      carried(p, a);
      p.y -= 0.26 * frame(p).room;
      p.shift("*", {.out = 0.19, .splay = 12}).shift("F", {.ahead = 0.1}).shift("H", {.ahead = -0.1});
      p.x += 0.05 * wave(u);
      p.roll -= 2 * wave(u);
      p.spine({.arch = 5, .left = 7 * wave(u + 0.04)});
      p.neck({.up = -M(a).neck - 20, .left = 17 * wave(u + 0.04)}).head({.up = 18, .left = 12 * wave(u + 0.08)});
      p.jaw(7 + 5 * hold(t, 1.2, 1.4, 1.9, 2.2));
      p.ears({.back = 14 + 10 * hold(t, 1.1, 1.3, 2, 2.3)});
      p.tail({.up = 6, .left = 8 * wave(u * 2), .wave = 3, .at = u * 2});
      p.breathe(u * 5);
      p.blink(blinks(t, 0.7, 3));
    }, {});
    c["StepLeft"] = clip("Step aside, left", "move", "walk", true, [](APose& p, double, double u, const A& a) { aside(p, u, a, 1); }, {.speed = 0.62, .heading = 90.0});
    c["StepRight"] = clip("Step aside, right", "move", "walk", true, [](APose& p, double, double u, const A& a) { aside(p, u, a, -1); }, {.speed = 0.62, .heading = -90.0});
    c["Flee"] = clip("Run away", "move", "gallop", true, [](APose& p, double t, double u, const A& a) {
      // flat to the ground, the tail between its legs; and once in six strides a look at who is behind
      const double see = hold(t, 0.34, 0.46, 0.56, 0.7);
      a.own("Run", p, 6 * t);
      p.y -= 0.1 * frame(p).room;
      p.up -= 3;
      p.neck({.up = -M(a).neck - 26 + 12 * see, .left = 46 * see}).head({.up = 16 - 6 * see, .left = 34 * see});
      p.spine({.left = 7 * see});
      p.level(0.6);
      p.tail({.up = -46 * M(a).bow - M(a).tailRun, .curl = -34 * M(a).bow, .at = u, .dip = 5});
      p.ears({.back = 48, .out = 10});
      p.look(18 * see);
      p.jaw(12);
    }, {.strides = 6, .like = "Run"});

    c["SpringBack"] = clip("Spring back out of reach", "fight", 0.95, false, [](APose& p, double t, double, const A& a) {
      // down over its forelegs, off them and away, and onto the hind legs first; whatever the trunk does, the face stays on whoever it bit
      const double v = clamp((t - 0.12) / 0.3, 0, 1), rise = 4 * v * (1 - v), sink = hold(t, 0, 0.09, 0.11, 0.2), air = hold(t, 0.11, 0.19, 0.34, 0.43), land = hold(t, 0.38, 0.52, 0.58, 0.92);
      const auto f = frame(p);
      carried(p, a);
      p.y += 0.16 * rise - (0.2 * sink + 0.24 * land) * f.room;
      p.z += 0.12 * sink - 0.16 * air - 0.14 * land;
      p.up += keys(t, {{0, 0}, {0.09, -9}, {0.22, 17}, {0.4, 11}, {0.55, -3}, {0.95, 0}});
      p.spine({.arch = 14 * sink + 12 * air + 14 * land});
      p.neck({.up = -(24 * M(a).bow + 0.5 * M(a).neck) * max(air, 0.8 * land)}).level(1);
      p.jaw(12 * hold(t, 0, 0.1, 0.5, 0.9));
      static constexpr std::pair<const char*, double> fore[] = {{"FL", 0.0}, {"FR", 0.025}}, hind[] = {{"HL", 0.0}, {"HR", 0.03}};
      for (const auto& [id, d] : fore) p.shift(id, {.out = 0.07 * land, .up = 0.16 * rise + 0.34 * hold(t - d, 0.11, 0.24, 0.32, 0.47), .ahead = 0.34 * hold(t - d, 0.08, 0.17, 0.21, 0.36) + 0.2 * hold(t - d, 0.3, 0.46, 0.56, 0.9), .flex = 46 * hold(t - d, 0.15, 0.26, 0.32, 0.46)});
      for (const auto& [id, d] : hind) p.shift(id, {.out = 0.08 * land, .up = 0.16 * rise + 0.13 * hold(t - d, 0.12, 0.2, 0.27, 0.4), .ahead = 0.24 * sink - 0.36 * hold(t - d, 0.14, 0.3, 0.42, 0.85), .flex = 22 * hold(t - d, 0.12, 0.2, 0.26, 0.38)});
      p.leg("*", {.flat = 1 - hold(t, 0.1, 0.16, 0.36, 0.44)});
      p.ears({.back = 24 * hold(t, 0, 0.08, 0.6, 0.95)});
      p.tail({.up = 14 * air - 8 * land});
    }, {.tempo = false, .speed = 8.5, .heading = 180.0, .travels = 0.42, .into = "Idle", .marks = {{"leap", 0.12}, {"land", 0.42}}});
    c["Dazed"] = clip("Stand dazed", "fight", 3.4, true, [](APose& p, double, double u, const A& a) { dazed(p, u, a); }, {.tempo = false});
    c["Stagger"] = clip("Reel from a blow", "fight", 1.15, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // thrown back over its hind legs, a foot out to catch it, the other after; the head comes last
      const double k = keys(t, {{0, 0}, {0.1, 1}, {0.32, 0.8}, {0.62, 0.25}, {0.85, -0.08}, {1.15, 0}}), b = keys(t, {{0, 0}, {0.3, 0}, {0.52, 1}, {0.9, 0.1}, {1.15, 0}});
      p.x -= 0.16 * k - 0.08 * b;
      p.z -= 0.2 * k;
      p.y -= (0.14 * k + 0.1 * b) * frame(p).room;
      p.up += 6 * k;
      p.roll += 12 * k - 7 * b;
      p.spine({.arch = 10 * k, .left = 16 * k - 8 * b});
      p.neck({.up = 16 * k - 14 * b, .left = 20 * k - 12 * b}).head({.up = 6 * k, .left = 8 * wave(t * 3.2) * hold(t, 0.4, 0.55, 0.8, 1.1), .tilt = 18 * k - 12 * b});
      p.jaw(22 * hold(t, 0, 0.08, 0.4, 0.8));
      p.shift("FR", {.out = 0.24 * hold(t, 0.04, 0.2, 0.6, 1.05), .up = 0.14 * hold(t, 0.04, 0.11, 0.12, 0.2) + 0.07 * hold(t, 0.78, 0.88, 0.9, 1.04), .ahead = -0.1 * hold(t, 0.04, 0.2, 0.6, 1.05)});
      p.shift("HR", {.out = 0.2 * hold(t, 0.12, 0.28, 0.6, 1.05), .up = 0.12 * hold(t, 0.12, 0.19, 0.2, 0.29) + 0.06 * hold(t, 0.8, 0.9, 0.92, 1.05), .ahead = -0.2 * hold(t, 0.12, 0.28, 0.6, 1.05)});
      p.shift("FL", {.up = 0.1 * hold(t, 0.3, 0.36, 0.37, 0.45), .ahead = -0.12 * hold(t, 0.3, 0.44, 0.6, 1)});
      p.shift("HL", {.up = 0.1 * hold(t, 0.38, 0.44, 0.45, 0.53), .ahead = -0.14 * hold(t, 0.38, 0.52, 0.6, 1)});
      p.ears({.back = 36 * hold(t, 0, 0.08, 0.6, 1.1)});
      p.tail({.up = -26 * k, .left = 16 * b});
      p.blink(hold(t, 0, 0.05, 0.22, 0.4));
    }, {.into = "Idle", .marks = {{"struck", 0}}});
    c["KnockedDown"] = clip("Knocked off its feet", "fight", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // on its side in under half a second, the legs thrown up; it slides, kicks itself round and has its belly under it: as `Lie`, and `GetUp` from there
      const double k = keys(t, {{0, 0}, {0.12, 0.2}, {0.44, 1.03}, {0.54, 0.98}, {0.8, 1}}), up = 4 * clamp(t / 0.44, 0, 1) * (1 - clamp(t / 0.44, 0, 1)), l = ramp(t, 0.75, 1.45), kick = hold(t, 0.4, 0.5, 0.95, 1.2);
      p.y += 0.14 * up * frame(p).leggy;
      p.x -= 0.2 * ramp(t, 0, 0.35) * (1 - ramp(t, 0.9, 1.6));
      down(p, max(0.0, k));
      // (on the ground from when it comes down, on its side, its back or its belly)
      p.lie = t < 0.46 ? smoothstep(0.06, 0.46, t) : 1;
      // (a leg that is under it holds it off the ground a little as it rolls over)
      p.sink = 0.02 - (0.18 / M(a).bow) * ramp(t, 0.05, 0.34);
      for (const auto& [id, d] : {std::pair("FL", 0.0), std::pair("FR", 0.2), std::pair("HL", 0.45), std::pair("HR", 0.7)})
        if (LegPose* leg = p.legs.find(id)) for (size_t i = 0; i < leg->joints.size(); i++) leg->joints[i] += (i < 2 ? 24 : -12) * wave(t * 2.6 + d) * kick;
      // (the rest is how it lies down anyway, come upon from its side)
      if (l > 0) {
        APose q(p.skel);
        a.own("LieDown", q, lerp(0.92, 0.9999, ramp(t, 0.8, 2)));
        p.toward(q, l);
        p.sink -= lerp(0.04, 0.2, frame(p).leggy) * hold(t, 0.75, 1, 1.15, 1.5);
        // (the legs drawn in under it as it comes over)
        const List<double> fore{40, 60, -70, -40}, hind{40, -80, 60, -30};
        for (const char* id : {"FL", "FR", "HL", "HR"}) if (LegPose* g = p.legs.find(id)) {
          const LegPose& o = q.legs[id];
          const double in = ramp(t, 0.72, 0.98), on = ramp(t, 1.05, 1.45);
          const auto at = [](const List<double>& js, size_t i) { return i < js.size() ? js[i] : 0.0; };
          g->free = lerp(1, o.free, on);
          List<double> js = id[0] == 'F' ? fore : hind;
          for (size_t i = 0; i < js.size(); i++) js[i] = lerp(lerp(at(g->joints, i), js[i], in), o.free > 0 ? at(o.joints, i) : js[i], on);
          g->joints = js;
        }
      }
      p.spine({.arch = 10 * hold(t, 0.7, 1, 1.2, 1.6), .left = -12 * hold(t, 0, 0.15, 0.3, 0.8)});
      p.neck({.up = 18 * hold(t, 0, 0.12, 0.2, 0.4) - 20 * hold(t, 0.28, 0.42, 0.7, 1), .left = 26 * hold(t, 0.6, 0.9, 1.1, 1.5)}).head({.tilt = 16 * hold(t, 0.05, 0.2, 0.3, 0.6)});
      p.jaw(20 * hold(t, 0, 0.1, 0.5, 1));
      p.ears({.back = 34 * hold(t, 0, 0.1, 1, 1.6)});
      p.blink(hold(t, 0.26, 0.34, 0.5, 0.75));
    }, {.into = "Lie", .marks = {{"struck", 0}, {"fall", 0.42}}});
    c["Held"] = clip("Held fast, and pulling", "fight", 2.2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // back on its haunches against what holds it, a jerk to one side and to the other
      const double j = hold(t, 0.1, 0.26, 0.4, 0.7) - hold(t, 1.15, 1.31, 1.45, 1.75), pull = abs(j);
      p.y -= (0.18 + 0.05 * pull) * frame(p).room;
      p.z -= (0.2 + 0.1 * pull) * frame(p).room;
      p.up += (7 - 3 * pull) * frame(p).room;
      p.x += 0.05 * j;
      p.roll -= 5 * j;
      p.spine({.arch = 10, .left = 13 * j});
      p.neck({.up = -M(a).neck - 6 + 8 * pull, .left = 26 * j}).head({.up = 8 - 6 * pull, .left = 10 * j, .tilt = -20 * j});
      p.jaw(12 + 14 * pull);
      p.shift("F", {.out = 0.08, .ahead = 0.24}).shift("H", {.out = 0.07, .ahead = 0.14});
      p.shift("FL", {.up = 0.07 * hold(t, 0.55, 0.68, 0.7, 0.84)}).shift("FR", {.up = 0.07 * hold(t, 1.6, 1.73, 1.75, 1.89)});
      p.ears({.back = 36});
      p.tail({.up = -14, .left = -18 * j});
      p.breathe(u * 4, 1.4);
    }, {});
    c["DieRunning"] = clip("Fall dead out of a run", "fight", 2, false, [](APose& p, double t, double, const A& a) {
      // the forelegs go from under it at full stretch: the chest on the ground, the hind end over and round, and it slides until it lies
      const double run = 1 - ramp(t, 0.1, 0.26), k = keys(t, {{0.26, 0}, {0.62, 1.05}, {0.8, 0.97}, {1, 1}}), chest = hold(t, 0.12, 0.32, 0.38, 0.72);
      carried(p, a);
      running(p, a, t / a.lasts("Run"), run);
      p.y -= 0.42 * chest;
      p.up -= 26 * lerp(0.6, 1, M(a).bow) * chest;
      p.shift("F", {.up = 0.05 * chest, .ahead = -0.6 * chest, .flex = 40 * chest});
      p.leg("F", {.flat = 1 - 0.3 * chest});
      p.shift("H", {.up = lerp(0.62, 0.42, frame(p).leggy) * hold(t, 0.12, 0.3, 0.42, 0.62), .ahead = -0.2 * chest});
      down(p, max(0.0, k));
      // (the chest slides on the ground from when it comes down on it)
      p.lie = smoothstep(0.14, 0.4, t);
      p.sink = 0.02 - (0.22 * hold(t, 0.2, 0.42, 0.6, 0.85) + 0.05 * hold(t, 0.7, 0.9, 1.5, 1.8)) / M(a).bow;
      p.spine({.arch = 16 * chest, .left = -14 * hold(t, 0.4, 0.6, 0.8, 1.3)});
      p.neck({.up = 30 * chest - (M(a).neck + 16) * ramp(t, 0.45, 1), .left = 18 * hold(t, 0.35, 0.55, 0.7, 1.2)}).head({.up = 6 * chest - 10 * ramp(t, 0.6, 1.1), .tilt = 7 * ring(t - 0.75, 2.2, 0.6) * ramp(t, 0.72, 0.78)});
      p.jaw(8 * run + 12 * ramp(t, 0.1, 0.4) * (1 - run));
      p.tail({.up = 22 * chest - M(a).tail * ramp(t, 0.6, 1.2)});
      p.ears({.back = 26 * run + 16 * ramp(t, 0.6, 1.2)});
      p.blink(ramp(t, 0.8, 1.3));
      // (and lies at last as it lies whenever it is dead)
      if (t > 0.7) {
        APose q(p.skel);
        const double d = ramp(t, 0.7, 1.3);
        a.own("Dead", q, 0);
        // (where its legs go another way for that, they go over the ground and not through it)
        double far = 0;
        for (const char* id : {"HL", "HR"}) if (const LegPose* g = p.legs.find(id)) for (size_t i = 0; i < g->joints.size(); i++) {
          const List<double>& js = q.legs[id].joints;
          far = max(far, abs(g->joints[i] - (i < js.size() ? js[i] : 0.0)));
        }
        p.toward(q, d);
        p.sink -= 0.28 * min(1.0, far / 30) * 4 * d * (1 - d);
      }
    }, {.tempo = false, .speedOf = "Run", .travels = 0.75, .into = "Dead", .marks = {{"fall", 0.32}}});

    // how it goes about when it is hurt: played by themselves in place of `Idle`, `Walk` and `Run` once a game says so
    c["IdleHurt"] = clip("Stand, and breathe hard", "stand", 6, true, [](APose& p, double, double u, const A& a) {
      const double n = max(2.0, round(a.length / 0.75));
      a.own("Idle", p, u);
      p.y -= 0.03;
      p.breathe(u * n, 2.6);
      p.shift("F", {.out = 0.05});
      p.neck({.up = -10 - 0.3 * M(a).neck + 2.5 * wave(u * n)}).head({.up = 4 - 1.5 * wave(u * n)});
      p.jaw(11 + 4 * wave(u * n + 0.1));
      p.ears({.back = 18});
      p.tail({.up = -12});
    }, {.like = "Idle"});
    c["IdleBadly"] = clip("Stand, badly hurt", "stand", 6, true, [](APose& p, double, double u, const A& a) {
      // on three legs, low, and not quite steady on them
      const double n = max(2.0, round(a.length / 0.7)), s = u * 6, slip = hold(s, 3.1, 3.3, 3.45, 4), low = frame(p).room;
      a.own("Idle", p, u);
      p.y -= (0.13 + 0.05 * slip) * low;
      p.up -= 3 + 3 * slip;
      p.x += 0.05 + 0.02 * wave(u);
      p.roll -= 3 + 1.4 * wave(u) - 3 * slip;
      p.breathe(u * n, 2.4);
      spared(p, 0.75);
      p.shift("FL", {.out = 0.04}).shift("H", {.out = 0.06, .ahead = 0.1 * low});
      p.spine({.arch = 9});
      p.neck({.up = -24 * M(a).bow - 0.7 * M(a).neck - 8 * slip + 2 * wave(u * n)}).head({.up = 8, .tilt = 3 * wave(u)});
      p.jaw(13 + 4 * wave(u * n + 0.1));
      p.ears({.back = 26, .out = 12});
      p.tail({.up = -26 * M(a).bow - 0.6 * M(a).tail});
      p.blink(0.25);
    }, {.like = "Idle"});
    c["WalkBadly"] = clip("Limp", "move", "walk", true, [](APose& p, double t, double u, const A& a) {
      // the bad foot is down for a moment only, and the head goes up to take the weight off it, and down again with the good one
      const char* id = LAME(p);
      const double* beat = a.gaits["walk"].beats.find(id);
      const double at = mod(u - (beat ? *beat : 0.75) + 2, 1), bad = hold(at, 0, 0.1, 0.22, 0.4) + hold(at - 1, -0.02, 0, 0, 0.1);
      a.own("Walk", p, t);
      shorter(p, 0.62);
      p.shift(id, {.up = 0.13 * (1 - hold(at, -0.02, 0.06, 0.26, 0.42)), .tip = 18, .flex = 34 * (1 - hold(at, -0.02, 0.08, 0.26, 0.44))});
      p.y -= (0.1 + 0.035 * (1 - bad)) * frame(p).room;
      p.up += 5 * bad - 4;
      p.x += 0.035;
      p.roll -= 3 * (1 - bad);
      p.spine({.arch = 9});
      p.neck({.up = -22 * M(a).bow - 0.7 * M(a).neck + 15 * bad}).head({.up = 8 - 4 * bad});
      p.jaw(10);
      p.ears({.back = 24, .out = 10});
      p.tail({.up = -26 - 0.6 * M(a).tail, .wave = 3, .at = u});
      p.blink(0.2);
    }, {.speed = 0.62, .like = "Walk"});
    c["RunBadly"] = clip("Run on three legs", "move", "gallop", true, [](APose& p, double t, double u, const A& a) {
      // (the leg that is hurt is carried, and goes with the shoulder)
      a.own("Run", p, t);
      shorter(p, 0.75);
      if (p.legs.has("FR")) {
        LegPose& l = p.legs[LAME(p)];
        l.ahead *= 0.3, l.up = max(l.up, 0.34 + 0.05 * wave(u)), l.flat = 0, l.tip = 0, l.flex = 62, l.curl = 30;
      }
      p.y -= 0.08 * frame(p).room;
      p.x += 0.05;
      p.roll -= 4;
      const double* beat = a.gaits["gallop"].beats.find("FL");
      p.neck({.up = -8 - 0.5 * M(a).neck + 12 * wave(u - (beat ? *beat : 0.24) + 0.3)}).head({.up = 6});
      p.level(0.4);
      p.jaw(12);
      p.ears({.back = 32});
      p.tail({.up = -6 - 0.5 * M(a).tailRun, .at = u, .dip = 4});
    }, {.speed = 0.75, .like = "Run"});
    return c;
  }();
  return all;
}

}  // namespace fx::animals::quadruped_clips
