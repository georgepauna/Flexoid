#include "callings.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "bottoms.h"
#include "capes.h"
#include "casual.h"
#include "everyday.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "modern.h"
#include "tops.h"
#include "worlds.h"

// What people put on to be somebody for the day: a bride, a judge, the one who leads the prayer, a constable, a guard on
// a train, a butcher, a vet, somebody who must not shed a hair, somebody who must not be seen at all.

namespace fx::parts {

using back::ribbon, back::torsoSkin, bottoms::legLines, bottoms::outer, gear::on, hats::gapOf, tops::Fit;

namespace {

constexpr Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);

/** The gap of a piece that lies on another, `up` over it: for a loft, and for a line. */
Off raised(const Fit& fit, double up = 0) { return [=](double, double th, double t) { return fit(th, t) + up; }; }
Over above(const Fit& fit, double up) { return [=](double th, double t) { return fit(th, t) + up; }; }

/** What a garment hides, in one list. */
template <class... L> List<Cover> all(const Cover& one, const L&... more) {
  List<Cover> l{one};
  (l.insert(l.end(), more.begin(), more.end()), ...);
  return l;
}

/** The points of a line, one for each of `at`. */
template <class F> List<Vec3> points(const List<double>& at, F&& f) {
  List<Vec3> pts;
  for (const double a : at) pts.push_back(f(a));
  return pts;
}

/** Two angles, the smaller first. */
V2 between(double a, double b) { return {min(a, b), max(a, b)}; }

ChannelDef inkOf(const char* color) {
  ChannelDef ink = INK;
  ink.color = color;
  return ink;
}

/** The three pieces of the overall that lets nothing off its wearer. */
Named<ChannelDef> clean() {
  return {{"main", {.label = "Fabric", .color = "#eef3f6", .kind = "plastic"}}, {"trim", {.label = "Cuffs & binding", .color = "#8fb8cc"}}, {"zip", {.label = "Zip", .color = "#b9c0c6", .kind = "metal"}}, {"ink", inkOf("#5d6a74")}};
}

Named<ChannelDef> ghillie() {
  return {{"main", {.label = "Netting", .color = "#5a5f3c", .kind = "camo"}}, {"leaf", {.label = "Rags", .color = "#6f7a43"}}, {"grass", {.label = "Dry grass", .color = "#a5985c", .kind = "straw"}}, {"dark", {.label = "Dark rags", .color = "#3b4229"}}};
}

/** Draws one strip of rag: its channel, the way it hangs, how wide it is, and the surface under it. */
using Put = Fn<void(const char* channel, const List<Vec3>& pts, double w, const Skin& s, const Vec3& n)>;

/** A strip of rag or grass, hung from a place on a surface: what breaks up an outline. */
void shag(const Put& put, const Stitch& a, int i, double len, const Fn<double(int i)>& rand) {
  const char* const kinds[] = {"leaf", "grass", "dark", "leaf"};
  const Vec3 side = Vec3().crossVectors(Y, a.n).normalize();
  const double k = (rand(i) - 0.5) * 0.05, l = len * (0.7 + 0.6 * rand(i + 71)), out = 0.012 + 0.016 * rand(i + 33);
  put(kinds[i % 4], {
    a.p.clone().addScaledVector(a.n, -0.002),
    a.p.clone().addScaledVector(a.n, out).addScaledVector(side, k * 0.5).add(Vec3(0, -l * 0.42, 0)),
    a.p.clone().addScaledVector(a.n, out * 0.7).addScaledVector(side, k * 1.2).add(Vec3(0, -l, 0)),
  }, 0.006 + 0.006 * rand(i + 9), a.s, a.n);
}

void bring() {
  registerPart({
    .id = "weddingdress",
    .slot = "top",
    .filed = filed("machine-modern europe | modern"),
    .label = "Wedding dress",
    .about = "A dress for one day: a close bodice with lace over the shoulders and the arms, a sash, and a skirt that takes eleven metres of satin and ends in a train behind her which somebody small has been told to carry.",
    .walks = {"townsfolk", "gentry", "performer"},
    .frame = "feminine",
    .tags = {"skirted", "longsleeve", "fitted"},
    .channels = {{"main", {.label = "Satin", .color = "#f6f1e7", .kind = "felt"}}, {"lace", {.label = "Lace", .color = "#fffdf6"}}, {"sash", {.label = "Sash", .color = "#e3d6c0"}}, {"pearl", {.label = "Pearls", .color = "#fff9ec", .kind = "plastic"}}, {"ink", inkOf("#8d8474")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.001, waist = t.m("waist", -0.02);
      const Fit fit = [=] { return O; };
      underBriefs(c, "main");
      const Line neck = [&t](double th) { return t.m("chest", 0.05 + 0.016 * pow(abs(sin(th)), 2) * (sin(th) > 0 ? 1 : 0.4) - 0.02 * near(th, FRONT, 0.22) - 0.02 * near(th, BACK, 1.2)); };
      // lace from the bodice up to the throat, and down the arms
      const Line top = [&t](double th) { return t.m("neckBase", 0.012 - 0.012 * near(th, FRONT, 0.6)); };
      bodice(c, "lace", t.m("chest", -0.01), top, 0.0062);
      bodice(c, "main", waist, neck, O);
      c.loft("lace", t, {.from = [=](double th) { return neck(th) - 0.012 / L; }, .to = [=](double th) { return neck(th) + 0.012 / L + (0.007 * abs(sin(th * 14))) / L; }, .rows = 4, .cols = 112, .offset = [=](double k) { return O + 0.0012 + 0.0016 * sin(PI * k); }, .tear = false});
      piping(c, "lace", t, [&](double f) { return V2{top(f * TAU), f * TAU}; }, 0.0072, 0.0026, 48, 5);
      if (!c.torn()) for (int i = 0; i < 26; i++) {
        const double a = (i / 26.0) * TAU, y = top(a) - 0.006 / L;
        const Pt q = on(t, y, a, 0.0098);
        ball(c.m("pearl"), facing(q.p, q.n, 0.0036), skinAt(t, y), {.rows = 4, .cols = 6});
      }
      bustLines(c, "ink", fit, {.under = false});
      torsoStrokes(c, "ink", fit, {{waist + 0.01 / L, t.m("chest", -0.03), 0.3, 0.5}}, {.width = 0.0012, .taper = false});
      // a row of little buttons down the spine
      rivets(c, "pearl", t, waist + 0.02 / L, {BACK}, O + 0.0014, 0.004);
      for (int i = 0; i < 6; i++) rivets(c, "pearl", t, lerp(waist + 0.03 / L, neck(BACK) - 0.01 / L, i / 5.0), {BACK}, O + 0.0014, 0.004);
      // the skirt, and the train: longer the nearer to the spine
      const SkirtOpts shape{
        .top = t.sOf(waist), .hem = c.torn() ? 0.12 : 0.014, .offset = O + 0.004, .flare = 0.62, .pleats = 14, .pleatDepth = 0.012,
        .hemFn = c.ragged() ? HemFn([](double th) { return -0.02 * abs(sin(th * 5)); }) : HemFn(), .rows = 20, .cols = 64, .stiff = 0.12, .bloom = 0.02,
        .over = [=, &c](double th, double y) { return O + 0.004 + (c.torn() ? 0 : 0.3) * pow(near(th, BACK, 1.2), 1.4) * pow(smoothstep(0.62, 0.0, y), 1.8); }, .clear = 0.05,
      };
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, pleatLines(shape, 2), {0.05, 0.86}, 0.006);
      skirt(c, "lace", shape.with({.range = V2{0.93, 1}, .extra = 0.003, .lip = 0.002}));
      band(c, "sash", t, waist - 0.02 / L, waist + 0.018 / L, O + 0.0018, 0.003);
      // the bow behind, and its ends down the skirt
      const auto bow = [&](const Sewn& at) {
        if (c.ragged()) return;
        const Stitch b = at(BACK, 0.02, 0.014);
        for (const double e : {1, -1}) {
          ball(c.m("sash"), facing(b.p.clone().add(Vec3(e * 0.044, 0.006, 0)), b.n, {0.042, 0.027, 0.012}, e * 0.25), b.s, {.rows = 5, .cols = 10});
          sweep(c.m("sash"), points({0, 0.33, 0.66, 1}, [&](double f) { return at(BACK + e * 0.12 * f, 0.02 + 0.42 * f, 0.012 + 0.006 * f).p; }), Girth(0.018, 0.0022), b.s, {.cols = 6, .caps = true, .up = b.n});
        }
        ball(c.m("sash"), facing(b.p.clone().addScaledVector(b.n, 0.005), b.n, {0.014, 0.017, 0.011}), b.s, {.rows = 5, .cols = 8});
      };
      skirt(c, "main", shape.with({.sewn = bow, .unseen = true}));
      // sleeves of lace to a point over the hand
      const Fit sl = fitted(c, 0.0052, {.tight = 0.0008, .slack = 0.0014});
      fittedSleeves(c, "lace", arm.m("wrist", 0.0), sl, {.lip = 0.002, .neck = top});
      c.sides([&](Side side, double, SideBone) {
        for (int r = 0; r < 5; r++) piping(c, "lace", c.tube("arm", side), [&](double f) { return V2{lerp(arm.m("bicep", -0.02), arm.m("wrist", -0.05), r / 4.0) + (0.006 * abs(sin(f * TAU * 4))) / AL, f * TAU}; }, above(sl, 0.0008), 0.0021, 44, 4);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("neckBase", -0.004)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", 0.0))); },
  });

  registerPart({
    .id = "weddingveil",
    .slot = "hat",
    .filed = filed("steam-modern europe | modern"),
    .label = "Bridal veil",
    .about = "A cloud of fine net from a comb of white flowers at the back of the head down to the elbows, thrown back from the face by now, and in every photograph.",
    .walks = {"townsfolk", "gentry", "performer"},
    .frame = "feminine",
    .tags = {"hood-up"},
    .channels = {{"main", {.label = "Net", .color = "#fffdf8", .kind = "glass", .opacity = 0.55}}, {"flower", {.label = "Flowers", .color = "#fdf6ea"}}, {"heart", {.label = "Hearts", .color = "#e3c26a", .kind = "plastic"}}, {"leaf", {.label = "Leaves", .color = "#7f9a6a"}}},
    .hat = HatDef{.hair = "keep"},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const double hs = d.hs, y1 = c.torn() ? d.chestY - 0.05 : t.sOf(t.m("waist", 0.0));
      const Skin& hd = c.rigid(Head);
      const auto by = [&](const Vec3& p) { return hangSkin(c, p.y); };
      // two layers, the upper to the shoulders
      for (const V3& layer : List<V3>{{y1, 0.0, 1}, {d.shoulderY - 0.1, 0.016, 0.86}}) {
        const double low = layer[0], out = layer[1], wide = layer[2];
        const auto net = [&](double u, double v, Vec3& q) {
          const double a = (u * 2 - 1) * wide;
          const Pt r0 = onHead(c, lerp(0.95, 0.86, a * a), BACK + a * 1.25, 0.03 + out);
          const double y = lerp(r0.p.y, low, v), k = smoothstep(0, 0.35, v);
          const Vec3 back = on(t, min(t.m("neckBase"), t.tOf(min(y, d.shoulderY - 0.02))), BACK + a * 1.05, topGap(c) + 0.05 + out + 0.02 * v + 0.008 * sin(a * 13) * v).p;
          const Vec3 headBack = onHead(c, max(0.52, lerp(0.9, 0.12, min(1, (r0.p.y - y) / max(1e-4, r0.p.y - d.shoulderY)))), BACK + a * 1.2, 0.042 + out + 0.004 * sin(a * 13)).p;
          const double m = smoothstep(d.shoulderY + 0.1 * hs, d.shoulderY - 0.06, y);
          q.set(lerp(lerp(r0.p.x, headBack.x, k), back.x, m), y, lerp(lerp(r0.p.z, headBack.z - 0.012, k), back.z, m));
        };
        sheet(c.m("main"), 14, 26, net, by, Vec3(0, 0, -1));
      }
      // the comb of flowers
      const int n = 7;
      for (int i = 0; i < n; i++) {
        if (c.ragged() && i % 4 == 1) continue;
        const double a = lerp(-1.3, 1.3, i / (n - 1.0)), r = 0.022 * hs * (1 - 0.16 * abs(a));
        const Pt q = onHead(c, 0.998 - 0.2 * pow(abs(a) / 1.3, 2), a < 0 ? 0 : PI, 0.03);
        const Mat4 m = facing(q.p, q.n, 1);
        for (int k = 0; k < 5; k++) {
          const double b = (k / 5.0) * TAU + i;
          ball(c.m("flower"), facing(Vec3(cos(b) * r * 0.66, sin(b) * r * 0.66, 0).applyMatrix4(m), q.n, {r * 0.62, r * 0.62, r * 0.34}), hd, {.rows = 4, .cols = 7});
        }
        ball(c.m("heart"), facing(q.p.clone().addScaledVector(q.n, r * 0.3), q.n, {r * 0.3, r * 0.3, r * 0.24}), hd, {.rows = 4, .cols = 6});
        if (i % 2) ball(c.m("leaf"), facing(q.p.clone().add(Vec3(0, -r * 0.9, 0)), q.n, {r * 0.42, r * 0.95, r * 0.16}, a), hd, {.rows = 4, .cols = 6});
      }
    },
  });

  registerPart({
    .id = "custodianhelmet",
    .slot = "hat",
    .filed = filed("steam-modern europe"),
    .label = "Tall felt helmet",
    .about = "A helmet of cork under dark felt, tall and rounded with a small ball on its crown, a short brim that dips before and behind, a plate on the front and a strap that is worn under the lip and never under the chin. Children ask it the way.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Felt", .color = "#1c2233", .kind = "felt"}}, {"trim", {.label = "Band & brim edge", .color = "#11141d", .kind = "leather"}}, {"badge", {.label = "Plate & ball", .color = "#cfd3d8", .kind = "metal"}}, {"ink", INK}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = lineOf(c) - 0.03, H = 0.185;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, gapOf(c, t0), {.tilt = -3});
      Warp dent;
      if (c.torn()) dent = [](Vec3& p) { if (p.y > 0.08 && p.x < 0) p.x *= 0.82; };
      lathe(c.m("main"), {{1.012, -0.003}, {1.03, 0.004}, {1.035, 0.04}, {1.01, 0.085}, {0.92, 0.125}, {0.73, 0.156}, {0.46, 0.175}, {0.18, H}, {0, H + 0.001}}, m, hd, {.cols = 38, .warp = dent});
      const auto dip = [](Vec3& p) {
        const double r = hypot(p.x, p.z), k = max(0, r - 1) / 0.24, f = abs(p.z / r);
        p.y -= 0.017 * k * f * f;
        p.x *= 1 - 0.06 * k;
        p.z *= 1 + 0.04 * k;
      };
      brim(c, m, {.r1 = 1.24, .y = [](double r) { return 0.002 - 0.05 * (r - 1); }, .n = 5, .warp = dip, .sweat = "trim", .cols = 40});
      lathe(c.m("trim"), {{1.036, 0.008}, {1.05, 0.011}, {1.05, 0.026}, {1.037, 0.03}}, m, hd, {.cols = 38, .warp = dent});
      // a raised seam from front to back over the crown
      const auto at = [&](double a, double r, double y) { return Vec3(cos(a) * r, y, sin(a) * r).applyMatrix4(m); };
      for (const double a : {FRONT, BACK}) {
        List<Vec3> seam;
        for (const auto& [r, y] : List<V2>{{1.03, 0.035}, {1.01, 0.085}, {0.92, 0.125}, {0.73, 0.156}, {0.46, 0.175}, {0.2, H}}) seam.push_back(at(a, r + 0.008, y + 0.001));
        sweep(c.m("trim"), seam, 0.003 * hs, hd, {.cols = 5});
      }
      if (!c.torn()) {
        ball(c.m("badge"), xf(at(FRONT, 0, H + 0.011).toArray(), {0, 0, 0}, 0.011 * hs), hd, {.rows = 7, .cols = 10});
        lathe(c.m("badge"), {{0.17, H - 0.004}, {0.18, H + 0.001}, {0.06, H + 0.005}, {0, H + 0.005}}, m, hd, {.cols = 14});
      }
      // the plate: a star of eight, a disc on it
      const Vec3 p = at(FRONT, 1.052, 0.078), n = Vec3(0, 0.12, 1).normalize();
      if (!c.ragged()) {
        const auto star = [](Vec3& q) {
          const double a = atan2(q.y, q.x), f = 0.72 + 0.28 * pow(abs(cos(a * 4)), 1.4);
          q.x *= f;
          q.y *= f;
        };
        ball(c.m("badge"), facing(p, n, {0.031 * hs, 0.036 * hs, 0.0055 * hs}), hd, {.rows = 4, .cols = 32, .warp = star});
        ball(c.m("main"), facing(p.clone().addScaledVector(n, 0.004 * hs), n, {0.0145 * hs, 0.0145 * hs, 0.004 * hs}), hd, {.rows = 4, .cols = 14});
      }
      // the strap, to under the lower lip
      const auto strap = [&](double a) { return onHead(c, lerp(0.115, t0, pow(abs(a) / 1.42, 1.5)), FRONT + a, 0.012 + 0.004 * near(a, 0, 0.5)).p; };
      if (!c.torn()) sweep(c.m("trim"), points({-1.42, -1.2, -0.9, -0.5, 0, 0.5, 0.9, 1.2, 1.42}, strap), Girth(0.0016 * hs, 0.0062 * hs), hd, {.cols = 6, .up = Y});
    },
  });

  registerPart({
    .id = "traincoat",
    .slot = "top",
    .filed = filed("machine-modern europe | modern"),
    .label = "Train guard's coat",
    .about = "A dark double-breasted uniform coat to the thigh with piping at the edges, a watch chain across it, a whistle on a cord, a ticket punch in a loop at the breast. Whoever wears it is the reason the train has not left, and then the reason that it has.",
    .walks = {"labourer", "guard", "townsfolk"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {
      {"main", {.label = "Cloth", .color = "#27304a", .kind = "felt"}},
      {"trim", {.label = "Piping", .color = "#b8372f"}},
      {"buttons", {.label = "Buttons & chain", .color = "#cfa648", .kind = "metal"}},
      {"shirt", {.label = "Shirt", .color = "#eef0ee"}},
      {"tie", {.label = "Tie & cord", .color = "#7d1f28"}},
      {"metal", {.label = "Whistle & punch", .color = "#cdd2d6", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer;
      const Line neck = [&t](double th) { return t.m("neckBase", -0.004 - 0.085 * pow(near(th, FRONT, 0.44), 1.1)); };
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.16 : 0.2, .flare = 0.1, .neck = neck, .O = O});
      const SkirtOpts& shape = coat.shape;
      const double waist = coat.waist;
      // shirt and tie in the opening
      c.loft("shirt", t, {.from = [=](double th) { return neck(th) - 0.03 / L; }, .to = t.m("neckBase", 0.012), .rows = 9, .cols = 14, .theta = V2{FRONT - 0.7, FRONT + 0.7}, .offset = LAYER.top - 0.001, .tear = false});
      c.loft("shirt", t, {.from = t.m("neckBase", -0.02), .to = t.m("neckBase", 0.022), .steps = 5, .theta = V2{FRONT + 0.1, FRONT + TAU - 0.1}, .offset = [](double k, double th) { return LAYER.top + (0.009 + 0.008 * near(th, FRONT, 0.9)) * pow(1 - k, 1.4) + 0.002 * k; }, .lipStart = 0.004, .tear = false});
      if (!c.ragged()) {
        const double k0 = t.m("neckBase", -0.006);
        const Pt q = on(t, k0, FRONT, LAYER.top + 0.006);
        ball(c.m("tie"), facing(q.p, q.n, {0.0135, 0.0145, 0.009}), skinAt(t, k0), {.rows = 5, .cols = 8, .warp = [](Vec3& p) { p.x *= 1 + 0.28 * p.y; }});
        c.loft("tie", t, {.from = neck(FRONT) - 0.02 / L, .to = k0 - 0.004 / L, .rows = 8, .cols = 4, .theta = V2{-1, 1}, .warp = [&t](Vec3& p, double, double u, double tt) { p = on(t, tt, FRONT + u * 0.105, LAYER.top + 0.004 + 0.0016 * (1 - u * u)).p; }, .tear = false});
      }
      turnCollar(c, "main", O + 0.001, {.gap = 0.2, .leaf = 0.045, .point = 0.05, .roll = 0.014, .spread = 0.9});
      const double e = FRONT - 0.36, eTop = neck(e) - 0.006 / L;
      ridge(c, "main", t, waist, eTop, e, 0.04, raised(coat.fit), 0.003, 40);
      skirt(c, "main", shape.with({.theta = V2{e - 0.04, e + 0.04}, .cols = 2, .range = V2{0, 0.98}, .extra = 0.003, .lip = 0}));
      piping(c, "trim", t, [&](double f) { return V2{lerp(waist, eTop, f), e - 0.035}; }, O + 0.003, 0.0026, 18, 5);
      skirt(c, "trim", shape.with({.theta = V2{e - 0.055, e - 0.03}, .cols = 2, .range = V2{0, 0.97}, .extra = 0.0046, .lip = 0}));
      for (const double s : {1, -1}) buttonRow(c, "buttons", waist, t.m("chest", -0.02), c.ragged() ? 3 : 4, FRONT + s * 0.25, O + 0.0036, 0.0074, s + 7);
      bodyLines(c, "ink", coat.fit, waist + 0.02 / L, {.front = 0});
      skirtLines(c, "ink", shape, {BACK, FRONT + 1.5, FRONT - 1.5}, {0.05, 0.95});
      // the chain, slung between two buttons; the whistle on its cord into the breast pocket; the punch in its loop
      const auto chain = [&](double f) { return on(t, t.m("waist", 0.045) - (0.03 * sin(PI * f)) / L, FRONT + lerp(0.25, 0.86, f), O + 0.007 - 0.001).p; };
      if (!c.torn()) sweep(c.m("buttons"), points(spread(0, 1, 15), chain), [](double f) { return 0.0022 + 0.0011 * abs(sin(f * 40)); }, skinAt(t, t.m("waist", 0.04)), {.cols = 5, .caps = true});
      const double wy = t.m("chest", -0.02);
      const Vec3 w = on(t, wy, FRONT + 0.6, O + 0.009).p;
      const Skin sk = skinAt(t, wy);
      sweep(c.m("tie"), {on(t, t.m("shoulder", -0.02), FRONT + 0.72, O + 0.004).p, on(t, t.m("chest", 0.07), FRONT + 0.62, O + 0.005).p, w}, 0.0026, sk, {.cols = 5});
      sweep(c.m("metal"), {w.clone().add(Vec3(-0.012, -0.004, 0.004)), w.clone().add(Vec3(0.013, -0.004, 0.004))}, 0.0066, sk, {.cols = 8, .caps = true});
      ball(c.m("metal"), facing(w.clone().add(Vec3(0.009, -0.009, 0.004)), X, 0.0102), sk, {.rows = 6, .cols = 10});
      const Vec3 punch = on(t, t.m("chest", 0.0), FRONT - 0.72, O + 0.008).p;
      band(c, "main", t, t.m("chest", -0.002), t.m("chest", 0.012), O + 0.0045, 0.002, {.cols = 5, .theta = V2{FRONT - 0.86, FRONT - 0.58}, .tear = false});
      for (const double s : {1, -1}) sweep(c.m("metal"), {punch.clone().add(Vec3(s * 0.006, 0.02, 0)), punch.clone().add(Vec3(s * 0.009, -0.01, 0.002)), punch.clone().add(Vec3(s * 0.003, -0.05, 0.003))}, 0.0038, skinAt(t, t.m("chest", -0.01)), {.cols = 6, .caps = true});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double end = arm.m("wrist", -0.012), at = coat.sl(0, end);
        for (const double y : {0.05, 0.066}) if (!(c.ragged() && y > 0.06)) band(c, "trim", tube, end - y / AL, end - (y - 0.007) / AL, at + 0.0006, 0.0022);
        rivets(c, "buttons", tube, end - 0.025 / AL, {200 * DEG, 228 * DEG}, at + 0.001, 0.0048);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "judgerobe",
    .slot = "top",
    .filed = filed("renaissance-modern europe | modern"),
    .label = "Judge's robe",
    .about = "A full scarlet robe with wide sleeves, deep cuffs and a broad facing of pale fur down the front, two white bands at the throat. It takes a while to sit down in and it is meant to: nobody is to think that what comes next was said in a hurry.",
    .walks = {"learned", "gentry"},
    .tags = {"outer", "skirted", "longsleeve"},
    .channels = {{"main", {.label = "Cloth", .color = "#9c1f28", .kind = "felt"}}, {"fur", {.label = "Facings & cuffs", .color = "#efe8da", .kind = "fur"}}, {"bands", {.label = "Bands", .color = "#ffffff"}}, {"sash", {.label = "Scarf", .color = "#17161b", .kind = "felt"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.002, waist = t.m("waist", -0.03);
      const Line neck = [&t](double th) { return t.m("neckBase", -0.02 * near(th, FRONT, 0.5)); };
      const Fit fit = [=] { return O; };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      const SkirtOpts shape{
        .top = t.sOf(waist), .hem = c.torn() ? 0.24 : 0.06, .offset = O, .flare = 0.22, .pleats = 9, .pleatDepth = 0.02,
        .hemFn = c.ragged() ? HemFn([](double th) { return 0.02 * abs(sin(th * 4)); }) : HemFn(), .rows = 18, .cols = 60, .bloom = 0.01, .clear = 0.036, .seat = 0.09,
      };
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, pleatLines(shape), {0.05, 0.95});
      // the facing: two broad strips from the neck to the hem
      for (const double s : {1, -1}) {
        const V2 strip = between(FRONT + s * 0.02, FRONT + s * 0.36);
        c.loft("fur", t, {.from = waist - 0.002 / L, .to = [=](double th) { return neck(th) + 0.012 / L; }, .rows = 20, .cols = 7, .theta = strip, .offset = [=](double, double th) { return O + 0.003 + 0.005 * sqrt(max(0, near(th, FRONT + s * 0.19, 0.19))); }, .lipEnd = 0.004, .tear = false});
        skirt(c, "fur", shape.with({.theta = strip, .cols = 6, .range = V2{0, 0.99}, .extra = 0.0055, .lip = 0.004}));
      }
      c.loft("fur", t, {.from = [=](double th) { return neck(th) - 0.03 / L; }, .to = [=](double th) { return neck(th) + 0.018 / L; }, .cols = 40, .steps = 5, .theta = V2{FRONT + 0.3, FRONT + TAU - 0.3}, .offset = [=](double k) { return O + 0.003 + 0.007 * sqrt(max(0, sin(PI * k))); }, .tear = false});
      strokes(c, "ink", t, fit, {{t.m("shoulder", -0.08), waist, BACK, BACK}}, {.width = 0.0014, .taper = false});
      bustLines(c, "ink", fit);
      // the bands: two white tabs at the throat; the scarf from the left shoulder
      for (const double s : {1, -1}) {
        const double low = t.m("chest", 0.06);
        ribbon(c.m("bands"), {on(t, t.m("neckBase", -0.004), FRONT + s * 0.09, O + 0.011), on(t, t.m("collar", -0.02), FRONT + s * 0.1, O + 0.0125), on(t, low, FRONT + s * 0.12, O + 0.0125)}, [](double f) { return 0.011 + 0.005 * f; }, 0.0024, skinAt(t, low));
      }
      if (!c.torn()) {
        List<Pt> scarf;
        for (const double f : spread(0, 1, 16)) scarf.push_back(on(t, lerp(t.m("collar", -0.006), t.m("belt", 0.05), f), lerp(FRONT + 0.8, FRONT - 0.95, smoothstep(0, 1, f)), O + 0.011 - 0.003 * smoothstep(0.5, 1, f)));
        ribbon(c.m("sash"), scarf, 0.034, 0.003, torsoSkin(c));
      }
      band(c, "sash", t, t.m("waist", -0.045), t.m("waist", 0.0), O + 0.0095, 0.003);
      // wide sleeves with a deep cuff of the fur
      const double w = arm.m("wrist", 0.004), el = arm.m("elbow");
      const Fit sl = [=](double th, double tt) { return O - 0.002 + 0.004 * smoothstep(0, el, tt) + 0.03 * smoothstep(el - 0.05 / AL, w, tt) * (0.45 + 0.9 * near(th, 270 * DEG, 1.5)); };
      fittedSleeves(c, "main", w, sl, {.lip = 0.005, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        c.loft("fur", tube, {.from = w - 0.1 / AL, .to = w + 0.003 / AL, .cols = 28, .steps = 6, .offset = raised(sl, 0.005), .lipStart = 0.004, .lipEnd = 0.008, .tear = false});
        strokes(c, "ink", tube, sl, {{el - 0.02 / AL, w - 0.11 / AL, 230 * DEG, 246 * DEG}, {el, w - 0.11 / AL, 300 * DEG, 292 * DEG}}, {.width = 0.0026});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.04)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "judgewig",
    .slot = "hat",
    .filed = filed("renaissance-modern europe | modern"),
    .label = "Full-bottomed wig",
    .about = "A wig of white horsehair in tight rolled curls, parted in the middle and hanging in two long lappets on the breast: older than anybody in the room, itchy, and borrowed for the day of the ceremony. It goes over the hair, as a hat does.",
    .walks = {"learned", "gentry", "performer"},
    .channels = {{"main", {.label = "Horsehair", .color = "#e4ddcc", .kind = "hair"}}, {"ink", inkOf("#6a6250")}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, b = c.t.head.m("hatLine") + 0.03, g = 0.013 * hs;
      const Skin& hd = c.rigid(Head);
      const Tube& t = c.t.torso;
      dome(c, "main", [=](double th) { return lerp(0.1, b, pow(hair::near(th, FRONT, 1.35), 0.42)); }, [=](double k, double th) { return g + 0.006 * hs * hair::near(th, BACK, 2) * (1 - k) + 0.003 * hs * sin(k * 26) * (1 - k * 0.8); }, {}, 44, 26);
      // the parting, to a little behind the crown
      List<double> parting = spread(0, 1, 12);
      parting.resize(7);
      sweep(c.m("ink"), points(parting, [&](double f) {
        const Pt q = onHead(c, lerp(b + 0.02, 1, min(1, f * 2)), f < 0.5 ? FRONT : BACK, 0.0);
        return q.p.clone().addScaledVector(q.n, g * 1.25);
      }), 0.0017 * hs, hd, {.cols = 4});
      // rows of rolls: round the back of the head and down both sides, each a little cylinder lying across
      const double G = topGap(c) + 0.01;
      const auto roll = [&](const Vec3& p, const Vec3& dir, double w, double r) {
        sweep(c.m("main"), {p.clone().addScaledVector(dir, -w), p, p.clone().addScaledVector(dir, w)}, [=](double f) { return r * (0.86 + 0.14 * sin(PI * f)); }, hangSkin(c, p.y), {.cols = 9, .caps = true});
      };
      for (int row = 0; row < 6; row++) for (int i = 0; i < 9; i++) {
        if (c.ragged() && c.rand(row * 9 + i) < 0.14) continue;
        const double u = (i / 8.0) * 2 - 1;
        const Pt q = onHead(c, lerp(0.74, 0.08, row / 5.0), BACK + u * 1.55, 0);
        roll(q.p.clone().addScaledVector(q.n, g + 0.007 * hs), Vec3(-q.n.z, 0, q.n.x).normalize(), 0.021 * hs, 0.0118 * hs);
      }
      // the two lappets: from beside the face over the collarbones to the breast
      for (const double s : {1, -1}) {
        const int n = c.torn() && s < 0 ? 5 : 9;
        const Pt top = onHead(c, 0.42, FRONT + s * 1.42, 0);
        const Vec3 low = on(t, t.m("chest", 0.0), FRONT + s * 0.62, G + 0.004).p, mid = on(t, t.m("collar", -0.02), FRONT + s * 0.95, G + 0.012).p;
        const auto P = [&](double f) {
          const double u = 1 - f;
          Vec3 a = top.p.clone().addScaledVector(top.n, g + 0.006 * hs);
          return a.multiplyScalar(u * u).addScaledVector(mid.clone().add(Vec3(s * 0.006, 0.05 * hs, 0.012)), 2 * u * f).addScaledVector(low, f * f);
        };
        sheet(c.m("main"), 12, 4, [&](double u, double v, Vec3& q) { q = P(v * ((n - 0.5) / 9)).add(Vec3((u - 0.5) * 0.074 * hs, 0, -0.004)); }, [&](const Vec3& p) { return hangSkin(c, p.y); }, Z);
        for (int i = 0; i < n; i++) for (const double e : {-1, 1}) roll(P((i + 0.2) / 9).add(Vec3(e * 0.0185 * hs, 0, 0.004)), X, 0.0185 * hs, 0.0125 * hs);
      }
    },
  });

  registerPart({
    .id = "prayershawl",
    .slot = "cape",
    .filed = filed("ancient-modern mideast | modern"),
    .label = "Striped prayer shawl",
    .about = "A large white shawl of wool with dark stripes across its ends and a knotted fringe at each corner, laid over the shoulders and falling down in front on both sides: put on for prayer, handed down, and folded away along the same lines every time.",
    .walks = {"learned", "townsfolk", "gentry"},
    .channels = {{"main", {.label = "Wool", .color = "#f3eee1", .kind = "knit"}}, {"stripe", {.label = "Stripes", .color = "#26324f", .kind = "knit"}}, {"fringe", {.label = "Fringe", .color = "#f7f3e8"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Cloak k = cloak(c, "main", "main", {.hemY = c.d.hipY + (c.torn() ? 0.16 : 0.02), .hemW = 0.25, .folds = 3, .foldDepth = 0.012, .lean = 0.05, .ink = "ink"});
      const auto skin = capeSkin(c);
      const double G = topGap(c) + 0.012;
      for (const V2& s : List<V2>{{0.72, 0.79}, {0.82, 0.84}, {0.87, 0.94}}) sheet(c.m("stripe"), 2, c.n(40), [&](double u, double v, Vec3& q) { q = k.point(u * 1.98 - 0.99, lerp(s[0], s[1], v), -0.0024); }, [&](const Vec3& p) { return skin(p.y); }, Vec3(0, 0, -1));
      // the two ends in front: a broad strip each, from the yoke down over the breast
      const double y1 = t.m("belt", c.torn() ? 0.09 : 0.0);
      const Skin low = skinAt(t, y1);
      const auto body = torsoSkin(c);
      const Vec3 front(0, 0.1, 1);
      for (const double side : {1, -1}) {
        const auto at = [&](double u, double f, double up) {
          const double th = FRONT + side * lerp(lerp(0.52, 0.3, smoothstep(0, 0.5, f)), lerp(1.12, 0.86, smoothstep(0, 0.6, f)), u);
          return on(t, lerp(k.edge(th) + 0.03 / L, y1, f), th, G - 0.004 + up + 0.0022 * sin(u * 9) + 0.008 * smoothstep(0.7, 1, f)).p;
        };
        sheet(c.m("main"), 22, 9, [&](double u, double v, Vec3& q) { q = at(u, v, 0); }, body, front);
        for (const V2& s : List<V2>{{0.68, 0.76}, {0.79, 0.815}, {0.85, 0.93}}) sheet(c.m("stripe"), 2, 9, [&](double u, double v, Vec3& q) { q = at(lerp(0.01, 0.99, u), lerp(s[0], s[1], v), 0.0022); }, body, front);
        // the fringe, with a long knotted cord at each corner
        for (int i = 0; i < 12; i++) {
          if (c.ragged() && i % 4 == 2) continue;
          const bool corner = i == 0 || i == 11;
          const Vec3 p = at((i + 0.5) / 12, 1, 0.001);
          const double len = corner ? 0.1 : 0.032;
          sweep(c.m("fringe"), {p, p.clone().add(Vec3(0, -len * 0.5, 0.002)), p.clone().add(Vec3(0.001, -len, 0))}, [](double f) { return 0.0032 * (1 - 0.4 * f); }, low, {.cols = 5, .caps = true});
          if (corner) for (int j = 0; j < 4; j++) ball(c.m("fringe"), xf(p.clone().add(Vec3(0, -0.012 - j * 0.014, 0.0015)).toArray(), {0, 0, 0}, 0.0047), low, {.rows = 4, .cols = 6});
        }
      }
    },
  });

  registerPart({
    .id = "openrobe",
    .slot = "top",
    .filed = filed("ancient-modern mideast africa southasia | modern"),
    .label = "Preacher's open robe",
    .about = "A long loose robe of dark wool with wide sleeves, worn open over a plain white one that reaches the ankle and is buttoned to the throat: for the one who leads the prayer or teaches under a pillar, in many places and for a very long time.",
    .walks = {"learned", "gentry", "townsfolk"},
    .tags = {"outer", "skirted", "longsleeve", "thicksleeves"},
    .channels = {{"main", {.label = "Robe", .color = "#4a4038", .kind = "felt"}}, {"edge", {.label = "Edging", .color = "#b8964e"}}, {"inner", {.label = "White robe", .color = "#f2eee4"}}, {"buttons", {.label = "Buttons", .color = "#d9d2c0", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer, I = LAYER.top - 0.002, waist = t.m("waist", -0.03), nk = t.m("neckBase", 0.006);
      underBriefs(c, "inner");
      bodice(c, "inner", waist, [=] { return nk; }, I, V2{FRONT - 0.95, FRONT + 0.95}, 24, 14);
      c.loft("inner", t, {.from = nk - 0.004 / L, .to = nk + 0.024 / L, .cols = 32, .steps = 3, .theta = V2{FRONT + 0.05, FRONT + TAU - 0.05}, .offset = [=](double k) { return I - 0.001 - 0.002 * k; }, .lipEnd = 0.003, .tear = false});
      buttonRow(c, "buttons", t.m("chest", -0.03), nk - 0.012 / L, 5, FRONT, I + 0.0015, 0.0045, 5);
      const SkirtOpts under{.top = t.sOf(waist), .hem = c.torn() ? 0.3 : 0.05, .offset = I, .flare = 0.1, .pleats = 4, .pleatDepth = 0.01, .rows = 16, .cols = 44, .clear = 0.03, .seat = 0.09};
      skirt(c, "inner", under);
      skirtLines(c, "ink", under, {FRONT + 0.06, FRONT - 0.3}, {0.05, 0.95}, 0.007);
      // the robe, open by `g` on each side of the middle
      const double g = 0.4;
      const V2 round{FRONT + g, FRONT + TAU - g};
      const Line neck = [at = t.m("neckBase", -0.006)] { return at; };
      bodice(c, "main", waist, neck, O, round);
      const SkirtOpts shape = under.with({.hem = c.torn() ? 0.36 : 0.09, .offset = O, .flare = 0.2, .pleats = 6, .pleatDepth = 0.014, .theta = round, .cols = 52, .lip = 0.007, .clear = 0.042, .sweep = 0.5});
      skirt(c, "main", shape);
      for (const double s : {1, -1}) {
        c.loft("edge", t, {.from = waist, .to = [=](double th) { return neck(th) + 0.004 / L; }, .rows = 18, .cols = 3, .theta = between(FRONT + s * g, FRONT + s * (g + 0.09)), .offset = [=] { return O + 0.002; }, .tear = false});
        skirt(c, "edge", shape.with({.theta = s > 0 ? V2{FRONT + g, FRONT + g + 0.09} : V2{FRONT + TAU - g - 0.09, FRONT + TAU - g}, .cols = 2, .extra = 0.002, .lip = 0}));
      }
      c.loft("edge", t, {.from = [=](double th) { return neck(th) - 0.01 / L; }, .to = [=](double th) { return neck(th) + 0.012 / L; }, .cols = 36, .steps = 4, .theta = round, .offset = [=](double k) { return O + 0.001 + 0.0026 * sin(PI * k); }, .tear = false});
      skirtLines(c, "ink", shape, {BACK, BACK + 0.9, BACK - 0.9, FRONT + 1.2, FRONT - 1.2 + TAU}, {0.05, 0.94});
      bodyLines(c, "ink", [=] { return O; }, waist + 0.02 / L, {.front = g + 0.12});
      const double w = arm.m("wrist", -0.012), el = arm.m("elbow");
      const Fit sl = [=](double th, double tt) { return O - 0.001 + 0.004 * smoothstep(0, el, tt) + 0.026 * smoothstep(el - 0.05 / AL, w, tt) * (0.4 + near(th, 270 * DEG, 1.6)); };
      fittedSleeves(c, "main", w, sl, {.lip = 0.005, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        c.loft("edge", tube, {.from = w - 0.014 / AL, .to = w + 0.002 / AL, .cols = 28, .steps = 2, .offset = raised(sl, 0.0018), .tear = false});
        c.loft("inner", tube, {.from = arm.m("elbow", 0.06), .to = arm.m("wrist", 0.004), .rows = 8, .cols = 18, .offset = 0.0062, .lipEnd = 0.003, .tear = false});
        strokes(c, "ink", tube, sl, {{el - 0.02 / AL, w - 0.03 / AL, 232 * DEG, 248 * DEG}, {el, w - 0.03 / AL, 300 * DEG, 292 * DEG}}, {.width = 0.0026});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "woundcap",
    .slot = "hat",
    .filed = filed("ancient-modern mideast africa southasia | modern"),
    .label = "Cap with a white cloth wound round",
    .about = "A red felt cap with a flat top and a long strip of white muslin wound close and even round it, the end tucked away: the sign of somebody who has studied, given by a teacher and put on every morning for sixty years in the same nine turns.",
    .walks = {"learned", "gentry"},
    .tags = {"wound"},
    .channels = {{"main", {.label = "Cloth", .color = "#f4f0e6"}}, {"cap", {.label = "Felt cap", .color = "#8e2a2c", .kind = "felt"}}, {"tassel", {.label = "Tassel", .color = "#1c1b20"}}, {"ink", inkOf("#8d8474")}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = lineOf(c) - 0.035, H = 0.096;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, gapOf(c, t0), {.tilt = -5});
      lathe(c.m("cap"), {{1.0, -0.002}, {1.02, 0.01}, {0.98, 0.05}, {0.93, H - 0.004}, {0.91, H}, {0.5, H + 0.003}, {0, H + 0.003}}, m, hd, {.cols = 36});
      const auto P = [&](double a, double r, double y) { return Vec3(cos(a) * r, y, sin(a) * r).applyMatrix4(m); };
      lathe(c.m("main"), {{1.02, -0.004}, {1.075, 0.004}, {1.1, 0.026}, {1.075, 0.05}, {1.0, 0.062}}, m, hd, {.cols = 40});
      // each turn rises to one side as it goes round, by turns to the left and to the right
      const int n = c.torn() ? 4 : 6;
      List<double> round = spread(0, TAU, 41);
      round.pop_back();
      for (int i = 0; i < n; i++) {
        const double e = i % 2 ? 1 : -1, f = i / (n - 1.0), y = 0.006 + f * 0.044;
        sweep(c.m("main"), points(round, [&](double a) { return P(a, 1.105 - 0.02 * abs(f - 0.4), y + 0.012 * e * sin(a + 0.3 * i)); }), Girth(0.0046 * hs, 0.0105 * hs), hd, {.closed = true, .cols = 7, .up = Y});
      }
      if (c.ragged()) return;
      const Vec3 k = P(0, 0, H + 0.005);
      sweep(c.m("tassel"), {k, k.clone().add(Vec3(0.02 * hs, 0.004 * hs, -0.03 * hs)), P(BACK + 0.5, 0.96, H - 0.002)}, 0.0022 * hs, hd, {.cols = 5, .caps = true});
    },
  });

  registerPart({
    .id = "stripedapron",
    .slot = "harness",
    .filed = filed("steam-modern europe | modern"),
    .label = "Butcher's striped apron",
    .about = "A long bib apron in dark cloth with white stripes, on a tape round the neck and tied in front: so many stripes to the inch for the shop and so many for the slaughterhouse, once, and still what makes a man behind a counter a butcher.",
    .walks = {"labourer", "townsfolk"},
    .tags = {"apron"},
    .channels = {{"main", {.label = "Striped cloth", .color = "#33466e", .kind = "stripe"}}, {"tie", {.label = "Tapes", .color = "#e7e4da"}}, {"pocket", {.label = "Pocket", .color = "#33466e", .kind = "stripe"}}, {"ink", INK}},
    .build = [](Ctx& c) { apron(c, {.bib = true, .len = 0.5, .wrap = 1.12, .pocket = false}); },
  });

  registerPart({
    .id = "bodywarmer",
    .slot = "harness",
    .filed = filed("modern scifi wasteland"),
    .label = "Quilted bodywarmer",
    .about = "A padded waistcoat with a zip and a stand-up collar over whatever is worn for work, its pockets full of string, sweets and a thermometer: the vet, the groom, the man who sells hay, and since then everybody at the school gate.",
    .walks = {"labourer", "learned", "townsfolk", "traveller"},
    .channels = {{"main", {.label = "Quilting", .color = "#3f5a42", .kind = "plastic"}}, {"trim", {.label = "Collar & binding", .color = "#2a3a2e", .kind = "felt"}}, {"zip", {.label = "Zip", .color = "#c9ccd0", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, G = topGap(c) + 0.005, hem = t.m("hips", 0.035), pitch = 0.058, open = 0.05;
      const Ease ease = topEase(c);
      const Line line = [&t](double th) { return t.m("collar", 0.012 - 0.115 * (near(th, 0, 1.0) + near(th, PI, 1.0)) - 0.014 * near(th, FRONT, 0.5)); };
      // it swells between the lines of its stitching, and stands off at the armholes
      const auto puff = [=](double tt) { return 0.0056 * pow(abs(sin((PI * (tt - hem) * L) / pitch)), 0.6); };
      const auto snug = [=](double th, double tt) { return G + ease(th, tt); };
      const Fit fit = [=, c0 = t.m("chest", -0.02), c1 = t.m("chest", 0.05)](double th, double tt) { return snug(th, tt) + puff(tt) + 0.007 * (near(th, 0, 1.25) + near(th, PI, 1.25)) * smoothstep(c0, c1, tt); };
      const V2 round{FRONT + open, FRONT + TAU - open};
      c.loft("main", t, {.from = hem, .to = line, .rows = 70, .cols = 52, .theta = round, .offset = raised(fit), .lipStart = 0.006, .lipEnd = 0.006});
      for (double y = hem + pitch / L; y < t.m("chest", 0.1); y += pitch / L) {
        const auto stitched = [&](double f) {
          const double th = lerp(round[0], round[1], f);
          return V2{min(y, line(th) - 0.004 / L), th};
        };
        piping(c, "ink", t, stitched, above(fit, -0.0002), [&](double f) { return y < line(lerp(round[0], round[1], f)) - 0.006 / L ? 0.0014 : 0.0001; }, 60, 3);
      }
      // bound at the arms and the hem, a collar, the zip
      c.loft("trim", t, {.from = [=](double th) { return line(th) - 0.01 / L; }, .to = [=](double th) { return line(th) + 0.004 / L; }, .cols = 56, .steps = 3, .theta = round, .offset = [=](double k, double th, double tt) { return fit(th, tt) - puff(tt) * 0.5 + 0.002 + 0.0022 * sin(PI * k); }, .tear = false});
      band(c, "trim", t, hem - 0.002 / L, hem + 0.014 / L, 0, 0, {.steps = 3, .theta = round, .offset = [=](double k, double th, double tt) { return snug(th, tt) + 0.003 + 0.002 * sin(PI * k); }, .tear = false});
      c.loft("trim", t, {.from = t.m("collar", -0.004), .to = t.m("neckBase", 0.036), .cols = 40, .steps = 6, .theta = V2{FRONT + 0.09, FRONT + TAU - 0.09}, .offset = [=](double k) { return G + 0.002 + 0.003 * sin(PI * k); }, .lipEnd = 0.006, .tear = false});
      ridge(c, "zip", t, hem + 0.004 / L, line(FRONT) - (c.ragged() ? 0.12 : 0.01) / L, FRONT, 0.035, raised(snug, 0.001), 0.003, 40);
      for (const double s : {1, -1}) {
        if (c.torn() && s > 0) continue;
        piping(c, "trim", t, [&, y = t.m("belt", 0.05)](double f) { return V2{y + (0.075 * (f - 0.5)) / L, FRONT + s * (0.56 + 0.2 * f)}; }, above(fit, 0.001), 0.0052, 7, 5);
      }
      patch(c, "trim", t, t.m("chest", -0.03), t.m("chest", 0.03), FRONT + 0.36, FRONT + 0.72, [=](double, double th, double tt) { return fit(th, tt) - puff(tt) * 0.4 + 0.001; }, 0.003, 5);
      button(c, "zip", t.m("chest", 0.018), FRONT + 0.54, fit(FRONT + 0.54, t.m("chest", 0.018)) + 0.0036, 0.006);
    },
  });

  registerPart({
    .id = "cleansuit",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Clean-room suit, top",
    .about = "The upper half of a smooth white overall that lets nothing off its wearer into the air: elastic at the wrists, a zip up to the chin, no pocket anywhere, for in here it is the person who is the dirt. The trousers and the hood of the same name go with it.",
    .walks = {"learned", "labourer"},
    .tags = {"ease", "sleeves", "onepiece"},
    .channels = clean(),
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.002, hem = t.m("hips", 0.012);
      const Ease ease = torsoEase(c, 0.45);
      const Fit fit = [=, c0 = t.m("chest", -0.01), c1 = t.m("chest", -0.1)](double th, double tt) { return O + ease(th, tt) + 0.005 * smoothstep(c0, c1, tt); };
      const Line neck = [at = t.m("neckBase", 0.0)] { return at; };
      bodice(c, "main", hem, neck, raised(fit));
      c.loft("main", t, {.from = t.m("neckBase", -0.01), .to = t.m("neckMid", 0.01), .cols = 36, .steps = 6, .offset = [=](double k) { return lerp(O, 0.007, k); }, .lipEnd = 0.003, .tear = false});
      // the zip runs up the middle and slants to one side of the chin, over the collar
      const double z1 = t.m("neckMid", c.torn() ? -0.12 : 0.006), n0 = t.m("neckBase", -0.005), n1 = t.m("neckMid", 0.0);
      const auto zip = [&](double f) {
        const double tt = lerp(hem + 0.004 / L, z1, f);
        return V2{tt, FRONT - 0.24 * smoothstep(t.m("chest", 0.03), t.m("neckBase", 0.0), tt)};
      };
      const Fit collared = [=](double th, double tt) { return lerp(fit(th, tt), 0.0068, smoothstep(n0, n1, tt)); };
      piping(c, "trim", t, zip, above(collared, 0.0004), 0.0052, 30, 5);
      piping(c, "zip", t, zip, above(collared, 0.004), 0.0021, 30, 4);
      bodyLines(c, "ink", fit, hem, {.front = 0});
      const double w = arm.m("wrist", 0.0);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.002, .slack = 0.009, .folds = 0.005});
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), w - 0.03 / AL, w + 0.004 / AL, sl(0, w) - 0.003, 0.004); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.012), c.t.torso.m("neckBase", -0.004)), armCover(c.t.armL.m("wrist", -0.004))); },
  });

  registerPart({
    .id = "cleansuit",
    .slot = "bottom",
    .filed = filed("modern scifi"),
    .label = "Clean-room suit, legs",
    .about = "The lower half of the white overall, close at the ankle where the overboot begins.",
    .walks = {"learned", "labourer"},
    .tags = {"trousers", "onepiece"},
    .channels = clean(),
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double B = LAYER.bottom + 0.001, L = leg.length, end = leg.m("ankle", -0.03), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.004);
      seat(c, "main", B + 0.002);
      const Fit off = [=](double th, double t) { return B + 0.006 * smoothstep(0, 0.3, t) + (t > 0 ? fold(th, t) : 0) - 0.003 * smoothstep(end - 0.06 / L, end, t); };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.005, finer(leg, knee, 26, 0.14));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        legLines(c, "ink", tube, sgn, off, end, {.stack = true});
        ridge(c, "main", tube, leg.m("hip", 0.03), end, outer(sgn), 0.05, raised(off), 0.0014, 22);
        band(c, "trim", tube, end - 0.03 / L, end + 0.003 / L, off(0, end) - 0.001, 0.0032);
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.03))); },
  });

  registerPart({
    .id = "cleanhood",
    .slot = "hat",
    .filed = filed("modern scifi"),
    .label = "Clean-room hood",
    .about = "A smooth white hood that covers the hair, the ears and the neck and leaves an oval for the face; with a surgical mask and safety glasses there is nothing of a person left but the voice.",
    .walks = {"learned", "labourer"},
    .channels = {{"main", {.label = "Fabric", .color = "#eef3f6", .kind = "plastic"}}, {"trim", {.label = "Binding", .color = "#8fb8cc"}}, {"ink", inkOf("#5d6a74")}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double hs = c.d.hs, b = c.t.head.m("brow") + 0.075, g = 0.0085 * hs, G = topGap(c);
      dome(c, "main", [=](double th) { return lerp(0, b, pow(hair::near(th, FRONT, 1.1), 0.55)); }, [=](double k, double th) { return g + 0.004 * hs * hair::near(th, BACK, 1.6) * (1 - k); }, {}, 42, 18);
      c.loft("main", "head", {.from = 0, .to = [](double th) { return 0.075 + 0.08 * (1 - hair::near(th, FRONT, 1.0)); }, .rows = 6, .cols = 18, .theta = V2{FRONT - 1.1, FRONT + 1.1}, .offset = g, .lipEnd = 0.004, .tear = false});
      const auto oval = [&](double f) {
        const double a = f * TAU;
        return V2{lerp(0.09, b, 0.5 + 0.5 * sin(a - PI / 2 + PI)), FRONT + 1.02 * sin(a) * (0.86 + 0.14 * abs(cos(a)))};
      };
      piping(c, "trim", "head", oval, g + 0.0016, 0.0044 * hs, 44, 5);
      c.loft("main", t, {.from = t.m("neckBase", -0.075), .to = 1, .rows = 12, .cols = 44, .offset = [=](double k, double th) { return lerp(G + 0.004, 0.012 + 0.012 * hair::near(th, BACK, 1.5) * smoothstep(0.6, 1, k), min(1, k * 1.9)); }, .lipStart = 0.004, .tear = false});
      piping(c, "trim", t, [&](double f) { return V2{t.m("neckBase", -0.073), f * TAU}; }, G + 0.005, 0.0026, 44, 4);
      piping(c, "ink", "head", [&](double f) { return f < 0.5 ? V2{lerp(b + 0.01, 0.995, f * 2), FRONT} : V2{lerp(0.995, 0.2, f * 2 - 1), BACK}; }, g + 0.004 * hs, 0.0009 * hs, 26, 3);
    },
  });

  registerPart({
    .id = "ghilliesuit",
    .slot = "top",
    .filed = filed("machine-modern europe | modern scifi wasteland"),
    .label = "Suit of rags and grass",
    .about = "A long smock of netting with hundreds of strips of sacking and dry grass tied into it, back, arms and all, so that who lies down in it is a bit of hedge: a gamekeeper's trick first, then a marksman's, then a wildlife photographer's. Hot, wet, and it takes a month to make.",
    .walks = {"guard", "rogue", "traveller", "labourer"},
    .tags = {"outer", "skirted", "thicksleeves", "ease"},
    .channels = ghillie(),
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, O = LAYER.outer, waist = t.m("waist", -0.03);
      const Line neck = [&t](double th) { return t.m("neckBase", 0.004 - 0.014 * near(th, FRONT, 0.5)); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      const SkirtOpts shape{.top = t.sOf(waist), .hem = c.d.hipY - 0.26, .offset = O, .flare = 0.1, .pleats = 3, .pleatDepth = 0.008, .cols = 44, .blend = V2{0.04, -0.06}, .clear = 0.03, .seat = 0.06, .split = 0.045, .crease = 0.01};
      skirt(c, "main", shape);
      const Put put = [&](const char* channel, const List<Vec3>& pts, double w, const Skin& s, const Vec3& n) { sweep(c.m(channel), pts, [=](double f) { return Girth(w * (1 - 0.6 * f), 0.0022); }, s, {.cols = 5, .caps = true, .up = n}); };
      const auto rnd = [&](int i) { return c.rand(i); };
      const double full = c.torn() ? 0.55 : c.ragged() ? 0.8 : 1;
      // every strip has its number, and that says whether it is still there
      int i = 0;
      const auto gone = [&] { return rnd(++i + 500) > full; };
      for (int r = 0; r < 9; r++) for (int j = 0; j < 19; j++) {
        if (gone()) continue;
        const double y = lerp(t.m("neckBase", -0.02), waist, r / 8.0), th = ((j + (r % 2) / 2.0 + 0.3 * rnd(i + 200)) / 19) * TAU;
        if (abs(cos(th)) > 0.8 && y > t.m("chest", 0.0)) continue;
        const Pt q = on(t, min(y, neck(th) - 0.006 / L), th, O + 0.001);
        shag(put, {q.p, q.n, skinAt(t, y)}, i, 0.075, rnd);
      }
      const auto tail = [&](const Sewn& at) {
        for (int r = 0; r < 4; r++) for (int j = 0; j < 22; j++) if (!gone()) shag(put, at(((j + (r % 2) / 2.0) / 22) * TAU, 0.06 + r * 0.3, 0.002), i, 0.085, rnd);
      };
      skirt(c, "main", shape.with({.sewn = tail, .unseen = true}));
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.004, .slack = 0.008, .folds = 0.003});
      fittedSleeves(c, "main", arm.m("wrist", -0.006), sl, {.neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        for (int r = 0; r < 9; r++) for (int j = 0; j < 7; j++) {
          if (gone()) continue;
          const double y = lerp(arm.m("shoulder", 0.0), arm.m("wrist", -0.05), r / 8.0), th = lerp(-0.5, PI + 0.5, (j + (r % 2) / 2.0) / 6.5);
          const Pt q = on(tube, y, th, sl(th, y));
          shag(put, {q.p, q.n, skinAt(tube, y)}, i, 0.06, rnd);
        }
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "ghilliehood",
    .slot = "hat",
    .filed = filed("machine-modern europe | modern scifi wasteland"),
    .label = "Hood of rags and grass",
    .about = "A hood of the same netting, hung so thick that there is only a shadow where the face is: it goes with the suit of rags and grass, or by itself on somebody who is up to something in a wood.",
    .walks = {"guard", "rogue", "traveller", "labourer"},
    .channels = ghillie(),
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, b = c.t.head.m("brow") + 0.1, g = 0.014 * hs;
      const Skin& hd = c.rigid(Head);
      const Line edge = [=](double th) { return lerp(0.05, b, pow(hair::near(th, FRONT, 1.15), 0.5)); };
      dome(c, "main", edge, [=](double k, double th) { return g + 0.012 * hs * hair::near(th, BACK, 1.7) * (1 - k); }, {}, 40, 18);
      curtain(c, "main", {.a0 = 66, .top = 0.3, .bottom = [low = c.d.shoulderY - 0.02] { return low; }, .gap = [=](double a) { return (g + 0.01 * hs + 0.02 * smoothstep(80, 165, a)) / hs; }, .thick = 0.005, .hang = 0.3, .rows = 8, .cols = 30});
      const Put put = [&](const char* channel, const List<Vec3>& pts, double w, const Skin& s, const Vec3& n) { sweep(c.m(channel), pts, [=](double f) { return Girth(w * (1 - 0.6 * f) * hs, 0.0022 * hs); }, s, {.cols = 5, .caps = true, .up = n}); };
      const auto rnd = [&](int i) { return c.rand(i + 900); };
      const double full = c.torn() ? 0.5 : c.ragged() ? 0.8 : 1;
      int i = 0;
      for (int r = 0; r < 6; r++) for (int j = 0, n = 6 + r * 3; j < n; j++) {
        if (rnd(++i + 500) > full) continue;
        const double tt = lerp(0.97, 0.16, r / 5.0), th = ((j + (r % 2) / 2.0) / n) * TAU;
        if (tt < edge(th) + 0.03) continue;
        const Pt q = onHead(c, tt, th, 0);
        shag(put, {q.p.clone().addScaledVector(q.n, g + 0.01 * hs * hair::near(th, BACK, 1.7)), q.n, hd}, i, 0.075 * hs, rnd);
      }
      // and over the brow, where they hang into the eyes
      for (int j = 0; j < 9; j++) {
        const double th = FRONT + lerp(-0.95, 0.95, j / 8.0);
        const Pt q = onHead(c, edge(th) + 0.02, th, 0);
        shag(put, {q.p.clone().addScaledVector(q.n, g + 0.004 * hs), q.n, hd}, ++i, 0.04 * hs, rnd);
      }
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& CALLINGS_PRESETS() {
  static const Named<FlexoidConfig> all{
    // has read half of everything on the list
    {"Undergraduate", {
      .age = "adult", .build = "slight", .features = "lean",
      .colors = {{"skin", "#ecc0a0"}, {"hair", "#8a5a34"}, {"eyes", "#4a6b52"}},
      .parts = {{"hair", "curls"}, {"glasses", "round"}, {"top", "dufflecoat"}, {"bottom", "bellbottoms"}, {"boots", "loafers"}, {"neck", "scarf"}, {"back", "satchel"}},
    }},
    // scored once, four years ago, and has kept the jacket
    {"Oldchampion", {
      .age = "adult", .build = "athletic", .features = "square",
      .colors = {{"skin", "#c98e63"}, {"hair", "#2a1a12"}, {"eyes", "#4b3625"}},
      .parts = {{"hair", "flattop"}, {"top", "varsityjacket"}, {"bottom", "jeans"}, {"boots", "sneakers"}},
    }},
    // three chords, and not always all of them
    {"Punk", {
      .age = "adult", .build = "slight", .features = "fine",
      .colors = {{"skin", "#edc4aa"}, {"hair", "#3fae5a"}, {"eyes", "#5a6a7a"}},
      .parts = {{"hair", "mohawk"}, {"top", dyed("tank", {{"main", "#1d1c20"}})}, {"bottom", "tartantrousers"}, {"boots", "combat"}, {"harness", dyed("battlevest", {{"main", "#1c1b20"}})}, {"neck", "chain"}, {"arms", "spiked"}, {"ears", "hoop"}},
    }},
    // will take that to the board, with the shoulders to prove it
    {"Powerbroker", {
      .age = "adult", .build = "average", .frame = "feminine", .features = "hawk",
      .colors = {{"skin", "#e2ac86"}, {"hair", "#5b3521"}, {"eyes", "#4c5a48"}, {"mouth", "#b32f4a"}},
      .parts = {{"hair", "curls"}, {"top", "powersuit"}, {"bottom", dyed("pencilskirt", {{"main", "#2f6f78"}, {"band", "#275e66"}})}, {"boots", "heels"}, {"ears", "hoop"}},
    }},
    // has been awake since four, and has never been so happy
    {"Bride", {
      .age = "adult", .build = "slight", .frame = "feminine", .features = "heart",
      .colors = {{"skin", "#c98d66"}, {"hair", "#2a1a14"}, {"eyes", "#4a3020"}, {"mouth", "#b04a50"}},
      .parts = {{"hair", "chignon"}, {"hat", "weddingveil"}, {"top", "weddingdress"}, {"bottom", "briefs"}, {"boots", "heels"}, {"ears", "drop"}},
    }},
    // goes round the same nine streets all night, and tries the doors
    {"Nightbeat", {
      .age = "adult", .build = "heavy", .features = "broad",
      .colors = {{"skin", "#e6ad8d"}, {"hair", "#6b4a30"}, {"eyes", "#50657a"}},
      .parts = {
        {"hair", "short"}, {"beard", "chops"}, {"hat", "custodianhelmet"}, {"top", dyed("greatcoat", {{"main", "#1c2438"}})}, {"bottom", dyed("trousers", {{"main", "#1c2438"}})},
        {"boots", dyed("workboots", {{"main", "#1f1c1d"}, {"cap", "#141213"}})}, {"gloves", "short"}, {"hip", "lantern"},
      },
    }},
    // looks at the watch, at the platform, and at the watch
    {"Trainguard", {
      .age = "adult", .build = "average", .features = "long",
      .colors = {{"skin", "#d9a07c"}, {"hair", "#4a3a2c"}, {"eyes", "#54606a"}},
      .parts = {{"hair", "sidepart"}, {"beard", "moustache"}, {"hat", "kepi"}, {"top", "traincoat"}, {"bottom", dyed("trousers", {{"main", "#27304a"}})}, {"boots", "oxfords"}, {"back", "satchel"}},
    }},
    // has heard that one before
    {"Judge", {
      .age = "elder", .build = "average", .features = "heavy",
      .colors = {{"skin", "#e4b195"}, {"hair", "#b9b2a6"}, {"eyes", "#55646e"}},
      .parts = {{"hair", "short"}, {"hat", "judgewig"}, {"glasses", "round"}, {"top", "judgerobe"}, {"bottom", "slacks"}, {"boots", "oxfords"}},
    }},
    // answers a question with a better one
    {"Rabbi", {
      .age = "elder", .build = "average", .features = "even",
      .colors = {{"skin", "#e5b797"}, {"hair", "#7d7266"}, {"eyes", "#5a5344"}},
      .parts = {{"hair", "short"}, {"beard", "full"}, {"hat", "fedora"}, {"glasses", "round"}, {"top", dyed("suit", {{"main", "#1d1d22"}})}, {"bottom", dyed("slacks", {{"main", "#1d1d22"}})}, {"boots", "oxfords"}, {"cape", "prayershawl"}},
    }},
    // calls the street to prayer, and the boys down off the wall
    {"Imam", {
      .age = "adult", .build = "average", .features = "fine",
      .colors = {{"skin", "#b67d54"}, {"hair", "#1d1612"}, {"eyes", "#3a2a1c"}},
      .parts = {{"hair", "short"}, {"beard", "full"}, {"hat", "woundcap"}, {"top", "openrobe"}, {"bottom", "briefs"}, {"boots", "sandals"}},
    }},
    // asks how thick, and is already cutting
    {"Butcher", {
      .age = "adult", .build = "heavy", .features = "round",
      .colors = {{"skin", "#ecae93"}, {"hair", "#5e3d2a"}, {"eyes", "#4f6276"}},
      .parts = {{"hair", "short"}, {"beard", "moustache"}, {"hat", "straw"}, {"top", "shirt"}, {"bottom", dyed("slacks", {{"main", "#3a3c42"}})}, {"boots", "wellies"}, {"neck", "tie"}, {"harness", "stripedapron"}},
    }},
    // has one arm in a cow, and the telephone is ringing
    {"Vet", {
      .age = "adult", .build = "athletic", .frame = "feminine", .features = "lean",
      .colors = {{"skin", "#e3b08c"}, {"hair", "#8a5030"}, {"eyes", "#4d6e58"}},
      .parts = {{"hair", "ponytail"}, {"top", "scrubs"}, {"bottom", dyed("cargo", {{"main", "#55614a"}})}, {"boots", "wellies"}, {"neck", "stethoscope"}, {"harness", "bodywarmer"}},
    }},
    // makes what is in everything, and must not breathe on it
    {"Chipmaker", {
      .age = "adult", .build = "slight", .features = "fine",
      .colors = {{"skin", "#e8c09a"}, {"hair", "#17120f"}, {"eyes", "#2c2018"}},
      .parts = {{"hair", "short"}, {"hat", "cleanhood"}, {"glasses", "safety"}, {"top", "cleansuit"}, {"bottom", "cleansuit"}, {"boots", "slippers"}, {"gloves", "latex"}, {"mask", "surgical"}},
    }},
    // has been a bush since Tuesday
    {"Hedgewatcher", {
      .age = "adult", .build = "athletic", .features = "even",
      .colors = {{"skin", "#c99570"}, {"hair", "#3a2a1c"}, {"eyes", "#5a5a3c"}},
      .parts = {{"hair", "buzz"}, {"hat", "ghilliehood"}, {"top", "ghilliesuit"}, {"bottom", "camotrousers"}, {"boots", "combat"}, {"gloves", "tactical"}},
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx { void bring_parts_callings() { parts::bring(); } }
