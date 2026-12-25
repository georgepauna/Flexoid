#include "kindred.h"

#include "../config.h"
#include "../core/prims.h"
#include "boots.h"
#include "ears.h"
#include "gear.h"
#include "gloves.h"
#include "hair.h"
#include "hats.h"
#include "util.h"

/**
 * How a head is done and what is on it where that says whose child one is, whose warrior, whose subject; and those who are
 * made otherwise: three fingers and a thumb, a heel that stands half-way up the leg, and what has grown on people since.
 */
namespace fx::parts {

using boots::X, boots::Y, boots::Z, gear::on;

namespace {

/** Hair, and what it is tied with. */
Named<ChannelDef> hairAnd(ChannelDef band) {
  Named<ChannelDef> l = HAIR_BAND;
  l["band"] = std::move(band);
  return l;
}

void bringHair() {
  hairPart(
    "sidelock",
    "Lock of childhood",
    // (nothing grows but over the right ear, and that patch is drawn with the lock)
    [] { return Scalp{.line = [] { return 0.997; }, .thick = [] { return -0.004; }, .inner = 1, .cols = 96, .fringe = 0, .top = [] { return 0.9972; }, .bare = 178}; },
    [](Ctx& c) {
      // the head shaved but for one patch over the right ear: that is combed down to a clasp, plaited, and curls at its end
      constexpr double LOCK = 186 * DEG;
      const double hs = c.d.hs, t0 = min(0.74, c.hatLine().value_or(1) - 0.08);
      if (c.hoodUp()) return;
      const auto wide = [=](double th) { return sqrt(max(0, 1 - pow((th - LOCK) / 0.5, 2))); };
      c.loft("main", c.t.head, {.from = [=](double th) { return t0 - 0.03 - 0.135 * wide(th); }, .to = [=](double th) { return t0 - 0.03 + 0.12 * wide(th); }, .rows = 11, .cols = 16, .theta = V2{LOCK - 0.47, LOCK + 0.47}, .offset = [](double k) { return 0.0045 * sqrt(sin(PI * min(1, max(0, k)))); }, .tear = false});
      const Pt q = onHead(c, 0.56, LOCK, 0.013);
      const double r = 0.0165 * hs * (0.5 + 0.5 * tune(c, "volume")), length = 0.17 * hs * tune(c, "length"), yS = c.d.shoulderY + 0.035;
      const Vec3 a = q.p, out = Vec3(q.n.x, 0, q.n.z).normalize();
      List<Vec3> pts{a.clone().add(Vec3(0, 0.006, 0)), a.clone().addScaledVector(out, 0.012 * hs).add(Vec3(0, -0.022 * hs, 0))};
      const double yE = max(yS + 0.02, a.y - length);
      for (int i = 1; i <= 5; i++) pts.push_back(Vec3(a.x + out.x * (0.014 + 0.006 * sin((i / 5.0) * PI)) * hs, lerp(a.y - 0.022 * hs, yE, i / 5.0), a.z + 0.004 * hs * i * 0.6));
      const Vec3 e = pts.back();
      for (const auto& [dy, dz] : {V2{-0.012, 0.012}, V2{-0.006, 0.026}, V2{0.008, 0.026}}) pts.push_back(e.clone().add(Vec3(0, dy * hs, dz * hs)));
      const Skin& head = c.rigid(Head);
      plait(c, pts, r, Z, head, false);
      ball(c.m("band"), facing(pts[1].clone().add(Vec3(0, 0.004 * hs, 0)), Y, {r * 1.16, r * 1.16, 0.0075 * hs}), head, {.rows = 6, .cols = 14});
    },
    hairAnd({.label = "Clasp", .color = "#d9b04a", .kind = "metal"}),
    {},
    {.filed = filed("ancient nile"), .about = "A shaved head with one lock left on the right side, held in a gold clasp and plaited to a curl on the shoulder: worn by every child on the river until the day it is cut, and by a few priests who still count as somebody's son.", .walks = {"townsfolk", "gentry", "learned"}});

  hairPart(
    "queue",
    "Queue",
    [](Ctx& c) {
      Scalp s = tiedScalp(c);
      s.line = hairline(c, {.front = 0.93, .temple = 0.865, .burn = 0.6, .ear = 0.6, .behind = 0.37, .nape = 0.24});
      return s;
    },
    [](Ctx& c, const Scalp& s) {
      // the front shaved up to the crown, the rest combed straight back to the nape, and a plait to the belt
      const Dims& d = c.d;
      const Tube& torso = c.t.torso;
      const double hs = d.hs;
      const V2 tie{min(0.4, c.hatLine().value_or(1) - 0.2), BACK};
      List<V2> roots;
      for (const double u : spread(-1, 1, 30)) {
        const double th = FRONT + u * PI * 0.985;
        roots.push_back({s.line(th) + 0.012, th});
      }
      comb(c, s, roots, tie, 0.005);
      if (c.hoodUp()) return;
      const Vec3 p = onHead(c, tie[0], BACK, 0.012).p;
      const double r = 0.0165 * hs * (0.5 + 0.5 * tune(c, "volume")), yEnd = max(d.hipY + 0.02, p.y - (p.y - d.hipY - 0.1) * tune(c, "length"));
      List<Vec3> pts{p.clone().add(Vec3(0, 0.004, 0.01 * hs)), p.clone().add(Vec3(0, -0.012 * hs, -0.01 * hs))};
      const double y0 = pts[1].y;
      double z = pts[1].z;
      for (int i = 1; i <= 10; i++) {
        const double y = lerp(y0, yEnd, i / 10.0);
        if (y < d.shoulderY + 0.03) {
          Vec3 q, n;
          torso.surf(torso.tOf(y), BACK, q, n);
          z = min(z, q.z - wornOver(c) - r * 0.6);
        }
        pts.push_back(Vec3(0.004 * hs * sin(i * 1.1), y, z));
      }
      const auto hangs = tailSkin(c, pts[1]);
      plait(c, pts, r, X, hangs, false);
      const Vec3 e = pts.back();
      lathe(c.m("band"), {{0, -0.045}, {0.011, -0.045}, {0.0085, -0.01}, {0.0065, 0}, {0.007, 0.012}, {0, 0.014}}, xf({e.x, e.y - 0.006, e.z}), hangs(e), {.cols = 9});
    },
    hairAnd({.label = "Cord & tassel", .color = "#1f1d22", .kind = "braid"}),
    {},
    {.filed = filed("sail-machine eastasia"), .about = "The front of the head shaved to the crown and all the rest in one plait down the back to the belt, with a black silk cord braided into its end: the law for two and a half centuries, and then, from one winter to the next, something one was laughed at for.", .walks = {"townsfolk", "labourer", "gentry", "learned", "guard", "rogue", "performer"}});
}

/** What the two beasts of the helmet are drawn with: its size, places by the brow in front of it, and lumps laid there. */
struct BeastHead {
  Ctx& c;
  /** Head t of its rim. */
  double line;
  /** How far it stands off the head. */
  double g;
  double hs = c.d.hs;
  const Skin& hd = c.rigid(Head);
  Vec3 O = onHead(c, line + 0.05, FRONT, g).p;
  Vec3 P(double x, double y, double z) const { return Vec3(O.x + x * hs, O.y + y * hs, O.z + z * hs); }
  /** The rim, by the angle round the head: high over the face. */
  double edge(double th) const { return lerp(0.06, line - 0.02, pow(hair::near(th, FRONT, 1.42), 0.42)); }
  void blob(const Str& channel, const Vec3& p, Vec3 n, const V3& r, const BallOpts& o = {.rows = 9, .cols = 16}, double spin = 0) const { ball(c.m(channel), facing(p, n.normalize(), {r[0] * hs, r[1] * hs, r[2] * hs}, spin), hd, o); }
};

/** The great cat: its upper jaw out over the brow, the lower under the chin. */
void catHead(const BeastHead& b) {
  Ctx& c = b.c;
  const double hs = b.hs, g = b.g;
  const Skin& hd = b.hd;
  // the upper jaw out over the brow, the nose, its teeth; the lower jaw under the chin
  b.blob("main", b.P(0, 0.028, -0.01), Vec3(0, 0.25, 1), {0.072, 0.045, 0.062});
  b.blob("pale", b.P(0, 0.004, 0.046), Vec3(0, 0.1, 1), {0.052, 0.029, 0.048});
  b.blob("dark", b.P(0, 0.024, 0.086), Vec3(0, 0.6, 1), {0.018, 0.011, 0.011});
  for (const double s : {1, -1}) {
    b.blob("main", b.P(s * 0.036, 0.058, 0), Vec3(s * 0.5, 0.4, 1), {0.023, 0.016, 0.019});
    b.blob("tooth", b.P(s * 0.041, 0.047, 0.028), Vec3(s * 0.62, 0.22, 1), {0.0145, 0.0125, 0.008});
    b.blob("dark", b.P(s * 0.0425, 0.0465, 0.0345), Vec3(s * 0.62, 0.22, 1), {0.0055, 0.0085, 0.0045});
  }
  sheet(c.m("red"), 12, 6, [&](double u, double v, Vec3& q) {
    const double a = lerp(-1.25, 1.25, u), r = lerp(0.03, 1, v);
    q = b.P(0.05 * sin(a) * r, -0.018 - 0.004 * r, 0.036 + (cos(a) * 0.05 - 0.05) * r);
  }, [&] { return hd; }, Vec3(0, -1, 0));
  for (const double s : {1, -1}) for (const auto& [x, z, l, w] : {V4{0.026, 0.08, 0.034, 0.0068}, V4{0.0085, 0.089, 0.012, 0.0042}, V4{0.041, 0.056, 0.014, 0.0052}, V4{0.047, 0.03, 0.0125, 0.005}, V4{0.05, 0.006, 0.0105, 0.005}}) {
    if (c.torn() && s > 0 && x > 0.04) continue;
    const Vec3 a = b.P(s * x, -0.012, z);
    sweep(c.m("tooth"), {a, a.clone().add(Vec3(0, -l * 0.6 * hs, 0.002 * hs)), a.clone().add(Vec3(0, -l * hs, -0.004 * hs))}, [&, w = w](double f) { return w * hs * (1 - 0.88 * f); }, hd, {.cols = 7, .caps = true});
  }
  List<Vec3> jaw;
  for (const double a : spread(-1.5, 1.5, 22)) jaw.push_back(onHead(c, 0.12 - 0.09 * cos(a), FRONT + a, 0.018).p.add(Vec3(0, -0.006 * hs - 0.012 * hs * cos(a), 0.022 * hs * max(0, cos(a)))));
  sweep(c.m("main"), jaw, Girth(0.0145 * hs, 0.012 * hs), hd, {.cols = 9, .caps = true});
  for (int i = 4; i < 18; i++) {
    if (c.ragged() && i == 10) continue;
    const double l = i == 7 || i == 14 ? 0.024 : 0.011;
    const Vec3 a = jaw[i].clone().add(Vec3(0, 0.008 * hs, 0.003 * hs));
    sweep(c.m("tooth"), {a, a.clone().add(Vec3(0, l * hs, 0))}, [&](double f) { return 0.0052 * hs * (1 - 0.86 * f); }, hd, {.cols = 6, .caps = true});
  }
  for (const double s : {1, -1}) {
    const Pt e = onHead(c, 0.84, FRONT + s * 1.05, g + 0.004);
    const Vec3 n = e.n.clone().multiplyScalar(0.6).add(Vec3(0, 0.75, 0.15)).normalize();
    b.blob("main", e.p.clone().addScaledVector(n, 0.012 * hs), Vec3(s * 0.25, 0.1, 1), {0.027, 0.033, 0.013});
    b.blob("red", e.p.clone().addScaledVector(n, 0.014 * hs).add(Vec3(0, 0, 0.0085 * hs)), Vec3(s * 0.25, 0.1, 1), {0.016, 0.021, 0.006});
  }
  // spots: broken rings, dense on the crown
  for (int i = 0; i < 46; i++) {
    const double f = (i + 0.5) / 46, tt = lerp(0.97, 0.2, pow(f, 0.8)), th = i * 2.399, a = fromFront(th);
    if (tt < b.edge(th) + 0.05 || (a < 48 && tt < b.line + 0.17)) continue;
    const Pt q = onHead(c, tt, th, g + 0.0062 * hs);
    const double r = 0.0085 + 0.003 * sin(i * 1.7);
    const Vec3 u = Vec3().crossVectors(Y, q.n).normalize(), w = Vec3().crossVectors(q.n, u);
    for (int k = 0; k < 3; k++) {
      const double turn = (k / 3.0) * TAU + i;
      b.blob("dark", q.p.clone().addScaledVector(u, r * hs * cos(turn)).addScaledVector(w, r * hs * sin(turn)), q.n, {0.0056, 0.0044, 0.0018}, {.rows = 4, .cols = 7}, turn);
    }
  }
}

/** The eagle: a hooked beak, the upper half over the brow; eyes; rows of feathers from the crown down. */
void eagleHead(const BeastHead& b) {
  Ctx& c = b.c;
  const double hs = b.hs, g = b.g;
  const Skin& hd = b.hd;
  sweep(c.m("pale"), {b.P(0, 0.04, -0.012), b.P(0, 0.043, 0.035), b.P(0, 0.03, 0.078), b.P(0, 0.004, 0.103), b.P(0, -0.026, 0.099)}, [&](double f) { return Girth(lerp(0.034, 0.004, pow(f, 0.8)) * hs, lerp(0.031, 0.005, pow(f, 0.9)) * hs); }, hd, {.cols = 12, .caps = true, .up = Y});
  for (const double s : {1, -1}) sweep(c.m("dark"), {b.P(s * 0.029, 0.022, 0), b.P(s * 0.025, 0.02, 0.045), b.P(0, 0.009, 0.0785)}, 0.0024 * hs, hd, {.cols = 5});
  for (const double s : {1, -1}) {
    const Vec3 out(s * 0.85, 0.15, 0.6);
    b.blob("dark", b.P(s * 0.052, 0.05, -0.006), out, {0.021, 0.0185, 0.009});
    b.blob("tooth", b.P(s * 0.0555, 0.05, 0), out, {0.0155, 0.0135, 0.0085});
    b.blob("dark", b.P(s * 0.0605, 0.0495, 0.0045), out, {0.0068, 0.0076, 0.005});
    sweep(c.m("main"), {b.P(s * 0.026, 0.066, 0.012), b.P(s * 0.05, 0.071, 0.004), b.P(s * 0.072, 0.063, -0.022)}, 0.0088 * hs, hd, {.cols = 7, .caps = true});
    List<Vec3> jaw;
    for (const double f : spread(0, 1, 9)) jaw.push_back(onHead(c, lerp(0.34, 0.05, f), FRONT + s * lerp(1.32, 0.12, pow(f, 1.4)), 0.016).p.add(Vec3(0, -0.012 * hs * f, 0.012 * hs * f)));
    sweep(c.m("pale"), jaw, [&](double f) { return Girth(0.0125 * hs * (1 - 0.4 * f), 0.008 * hs); }, hd, {.cols = 8, .caps = true});
  }
  for (int row = 0; row < 7; row++) {
    const int n = 13 + row % 2;
    for (int i = 0; i < n; i++) {
      const double th = BACK + ((double(i) / (n - 1)) * 2 - 1) * 2.35, tt = lerp(0.95, 0.16, row / 6.0);
      if (tt - 0.06 < b.edge(th) - 0.04 || (c.ragged() && c.rand(row * 20 + i) < 0.12)) continue;
      const Pt root = onHead(c, min(0.985, tt + 0.03), th, g + 0.0085 * hs), tip = onHead(c, tt - 0.075, th, g + 0.0125 * hs);
      const Vec3 m = root.p.clone().lerp(tip.p, 0.5).addScaledVector(root.n, 0.003 * hs);
      sweep(c.m((row + i) % 3 ? "main" : "dark"), {root.p, m, tip.p}, [&](double f) { return Girth(0.0145 * hs * pow(sin(PI * (0.22 + 0.7 * f)), 0.7), 0.0026 * hs); }, hd, {.cols = 6, .caps = true, .up = root.n});
    }
  }
}

void bringHeads() {
  registerPart({
    .id = "beasthelm",
    .slot = "hat",
    .filed = filed("ancient medieval americas | fantasy"),
    .label = "Beast helmet",
    .about = "A helmet of wood and quilting made as the head of a great cat, spotted, its jaws wide open and the warrior's own face looking out between the teeth; or as that of an eagle, the hooked beak over the brow, in rows of feathers. It is given for prisoners taken, four of them.",
    .walks = {"guard", "performer"},
    .tags = {"rigid"},
    .variants = {{"eagle", {.label = "The eagle"}}},
    .channels = {
      {"main", {.label = "Hide or feathers", .color = "#d9a54a", .kind = "fur"}},
      {"dark", {.label = "Spots & quills", .color = "#2a1d18", .kind = "felt"}},
      {"pale", {.label = "Muzzle or beak", .color = "#efe3c4", .kind = "plastic"}},
      {"red", {.label = "Mouth & crest", .color = "#a8322a", .kind = "felt"}},
      {"tooth", {.label = "Teeth & eyes", .color = "#f4efe0", .kind = "plastic"}},
      {"green", {.label = "Plumes", .color = "#2f8a5a", .kind = "felt"}},
    },
    .hat = HatDef{.line = 0.72, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double line = lineOf(c), g = hats::gapOf(c, line - 0.03) + 0.01, hs = c.d.hs;
      const BeastHead b{c, line, g};
      const Skin& hd = b.hd;
      dome(c, "main", [=](double th) { return b.edge(th); }, [=](double k, double th) { return g + 0.004 * hs * (1 - k) + 0.0016 * hs * sin(th * 12 + k * 20); }, {}, 60, 26);
      if (c.variant == "eagle") eagleHead(b);
      else catHead(b);
      // plumes from the crown, back and up
      const int n = c.torn() ? 3 : 7;
      for (int i = 0; i < n; i++) {
        const double x = (i / 6.0) * 2 - 1, L = (0.24 - 0.05 * x * x) * hs;
        const Vec3 root = onHead(c, 0.93, BACK + x * 0.75, g + 0.004).p, way = Vec3(x * 0.55, 1, -0.55 - 0.1 * (1 - x * x)).normalize();
        sweep(c.m("green"), {root, root.clone().addScaledVector(way, L * 0.55), root.clone().addScaledVector(way, L).add(Vec3(x * 0.03 * hs, -0.03 * hs, -0.075 * hs))}, [&](double f) { return Girth(0.025 * hs * pow(sin(PI * (0.12 + 0.84 * f)), 0.7), 0.0032 * hs); }, hd, {.cols = 6, .caps = true, .up = Vec3(0, 0.4, 1)});
      }
      List<Vec3> crest;
      for (const double x : spread(-1, 1, 11)) crest.push_back(onHead(c, 0.9, BACK + x * 0.85, g + 0.007).p);
      sweep(c.m("red"), crest, 0.0088 * hs, hd, {.cols = 7, .caps = true});
    },
  });

  registerPart({
    .id = "earspools",
    .slot = "ears",
    .filed = filed("ancient medieval americas"),
    .label = "Ear spools",
    .about = "Two discs of polished green stone as big as an eye, each on a tube through a lobe that has been stretched for it since childhood, a gold bead in the middle and a rim of gold: one hears a little worse and is listened to a great deal better.",
    .walks = {"gentry", "learned", "guard"},
    .tags = {"jewel"},
    .variants = ONE_EAR,
    .channels = {{"main", {.label = "Rim & bead", .color = "#d9b04a", .kind = "metal"}}, {"stone", {.label = "Stone", .color = "#3f8f6c", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Skin& hd = c.rigid(Head);
      for (const Lobe& e : lobes(c)) {
        const double s = e.U, R = 0.0168 * s;
        const Vec3 C = e.front.clone().addScaledVector(e.up, -0.006 * s), n = e.out.clone().add(Vec3(0, 0, 0.45)).normalize();
        const Mat4 T = facing(C.clone().addScaledVector(n, 0.003 * s), n, 1).multiply(xf({0, 0, 0}, {90 * DEG, 0, 0}));
        jewel(c.m("stone"), 2 * R, [&] { lathe(c.m("stone"), {{0, -0.012 * s}, {0.0085 * s, -0.012 * s}, {0.0078 * s, -0.003 * s}, {R * 0.93, 0}, {R * 0.95, 0.003 * s}, {0.0075 * s, 0.0046 * s}, {0, 0.003 * s}}, T, hd, {.cols = 18}); }, {3, 4}, {0, 3, 6, 9, 12, 15});
        jewel(c.m("main"), 2 * R, [&] { lathe(c.m("main"), {{R * 0.9, 0.0002 * s}, {R * 1.04, 0.0006 * s}, {R * 1.04, 0.0034 * s}, {R * 0.88, 0.0042 * s}}, T, hd, {.cols = 18}); }, {1, 2}, {0, 3, 6, 9, 12, 15});
        if (!c.torn()) jewel(c.m("main"), 0.009 * s, [&] { ball(c.m("main"), facing(C.clone().addScaledVector(n, 0.0082 * s), n, {0.0045 * s, 0.0045 * s, 0.003 * s}), hd, {.rows = 4, .cols = 9}); }, {2}, {0, 3, 6});
      }
    },
  });
}

const BootSpec PATTEN{.off = 0.006, .top = 0.012, .shaftOff = LAYER.boot + 0.003, .throat = 0.03, .sole = 0.052, .margin = 0.004, .crisp = 0.3};

void bringPattens() {
  registerPart({
    .id = "pattens",
    .slot = "boots",
    .filed = filed("medieval-steam europe"),
    .label = "Pattens",
    .about = "A plain leather shoe strapped to a wooden sole that stands on an iron ring, four centimetres over the mud: one hears the maid come across the yard, and may not wear them in church.",
    .walks = {"townsfolk", "labourer", "gentry"},
    .channels = {
      {"main", {.label = "Shoe", .color = "#3a2a22", .kind = "leather"}},
      {"wood", {.label = "Wooden sole", .color = "#b08a5a", .kind = "plastic"}},
      {"strap", {.label = "Straps", .color = "#6b4a2f", .kind = "leather"}},
      {"iron", {.label = "Iron ring", .color = "#565c62", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, PATTEN);
        const Skin& hb = c.rigid(sh.footBone);
        const double k = sh.ft, X0 = c.d.hipX * sgn;
        upper(sh, "main", 26);
        shaft(sh, "main");
        collar(sh, "main", 0.0026);
        sole(sh, "wood", {0.62, 1});
        // the ring on the ground, and what it is held by
        const auto ring = [&](double a) { return Vec3(X0 + 0.043 * k * cos(a), 0.0055, (0.04 + 0.088 * sin(a)) * k); };
        const List<double> round = spread(0, TAU, 33);
        List<Vec3> pts;
        for (int i = 0; i < 32; i++) pts.push_back(ring(round[i]));
        sweep(c.m("iron"), pts, Girth(0.0055, 0.0055), hb, {.closed = true, .cols = 6});
        for (const double a : {40, 140, 220, 320}) {
          if (c.torn() && a == 220) continue;
          const Vec3 p = ring(a * DEG);
          sweep(c.m("iron"), {p, Vec3(lerp(p.x, X0, 0.28), 0.0215, p.z), Vec3(lerp(p.x, X0, 0.36), 0.036, p.z)}, Girth(0.0068, 0.0038), hb, {.cols = 6, .caps = true});
        }
        const Tube& foot = c.tube("foot", side);
        Vec3 p, n;
        const auto strap = [&](double z) {
          List<Vec3> over;
          for (const double a : spread(-14, 194, 15)) {
            foot.surf(sh.fz(z), a * DEG, p, n);
            over.push_back(p.clone().addScaledVector(n, PATTEN.off + 0.0035));
          }
          boots::strap(c.m("strap"), over, hb, 0.0115 * k, 0.0022, Z);
        };
        if (!(c.ragged() && sgn > 0)) strap(0.03);
        strap(0.095);
        foot.surf(sh.fz(0.095), 62 * DEG, p, n);
        ball(c.m("iron"), facing(p.clone().addScaledVector(n, PATTEN.off + 0.0065), n, {0.0085, 0.0085, 0.0022}), hb, {.rows = 3, .cols = 8});
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, PATTEN); },
  });
}

// ------------------------------------------------------------------------------------------------ made otherwise

/** Weights part of the way from one to another. */
Skin between(const Skin& a, const Skin& b, double k) {
  Skin out;
  for (int i = 0; i < BONE_COUNT; i++) out[i] = static_cast<float>(lerp(a[i], b[i], k));
  return out;
}

void bringOthers() {
  registerPart({
    .id = "growths",
    .slot = "marks",
    .filed = filed("wasteland | horror scifi"),
    .label = "Growths",
    .about = "What the rain did: a cluster of lumps on one side of the neck and up behind the jaw, knobs along the brow and one forearm, the skin over them tight and a little too pink, two of them with something horny in the middle. It does not hurt. One stops counting.",
    .walks = {"rogue", "traveller", "labourer", "guard", "townsfolk", "performer", "learned", "gentry"},
    .channels = {
      {"main", {.label = "Skin", .color = "@skin", .kind = "skin"}},
      {"sore", {.label = "Tight skin", .color = "#c26a5a", .kind = "skin"}},
      {"horn", {.label = "Horn", .color = "#8f7a5a", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& t = c.t.torso;
      const auto bump = [&](const Pt& at, double r, const Skin& sk, bool sore, bool horn) {
        const auto& [p, n] = at;
        ball(c.m("main"), facing(p.clone().addScaledVector(n, -r * 0.25), n, {r, r * 0.94, r * 0.86}), sk, {.rows = 9, .cols = 14, .warp = [](Vec3& q) { q.multiplyScalar(1 + 0.05 * sin(q.x * 7 + q.y * 5)); }});
        if (sore) ball(c.m("sore"), facing(p.clone().addScaledVector(n, r * 0.4), n, {r * 0.64, r * 0.58, r * 0.32}), sk, {.rows = 5, .cols = 12});
        if (!horn) return;
        const Vec3 a = p.clone().addScaledVector(n, r * 0.5);
        sweep(c.m("horn"), {a, a.clone().addScaledVector(n, r * 0.6), a.clone().addScaledVector(n, r * 1.05).addScaledVector(Vec3(0, 0.6, 0.2), r * 0.5)}, [&](double f) { return r * 0.34 * (1 - 0.86 * f); }, sk, {.cols = 7, .caps = true});
      };
      const auto head = [&](double tt, double th, double r, bool sore = false, bool horn = false) { bump(onHead(c, tt, th), r * hs, c.rigid(Head), sore, horn); };
      head(0.17, FRONT + 1.08, 0.028, true);
      head(0.06, FRONT + 1.32, 0.034, true);
      head(0.25, FRONT + 1.44, 0.024);
      head(0.33, FRONT + 1.02, 0.0135);
      head(0.02, FRONT + 0.92, 0.02);
      head(0.64, FRONT + 0.5, 0.0165, false, true);
      head(0.68, FRONT + 0.2, 0.0125);
      head(0.6, FRONT + 0.84, 0.019, true);
      head(0.36, FRONT - 0.92, 0.0125);
      const auto trunk = [&](double tt, double th, double r, bool sore = false) { bump(on(t, tt, th, 0), r, skinAt(t, tt), sore, false); };
      trunk(t.m("neckMid", -0.012), FRONT + 0.95, 0.026, true);
      trunk(t.m("neckMid", 0.012), FRONT + 1.55, 0.025);
      trunk(t.m("neckBase", 0.012), FRONT + 1.3, 0.031, true);
      if (!c.has("top")) {
        trunk(t.m("collar", -0.01), FRONT + 1.1, 0.029, true);
        trunk(t.m("chest", 0.05), FRONT + 0.95, 0.02);
        trunk(t.m("shoulder", -0.02), BACK - 0.7, 0.036, true);
        trunk(t.m("chest", 0.02), BACK - 0.45, 0.025);
      }
      if (c.has("top", "sleeves") || c.has("top", "thicksleeves")) return;
      const Tube& arm = c.t.armL;
      const auto fore = [&](double y, double a, double r, bool sore, bool horn) {
        const double tt = arm.m("elbow", y);
        bump(on(arm, tt, a * DEG, 0), r, skinAt(arm, tt), sore, horn);
      };
      fore(0.03, 60, 0.016, true, false);
      fore(0.06, 110, 0.012, false, false);
      fore(0.085, 75, 0.0185, true, true);
      fore(0.115, 125, 0.0105, false, false);
      fore(0.135, 60, 0.012, true, false);
    },
  });

  registerPart({
    .id = "fourfingers",
    .slot = "gloves",
    .filed = filed("scifi | fantasy horror"),
    .label = "Hands of three fingers and a thumb",
    .about = "The hands of somebody whose people count in eights: a broad palm, three long thick fingers with round ends and a thumb to match, all of their own skin, a little darker at the tips. They hold what anybody's hands hold, and shake them politely.",
    .walks = {"learned", "guard", "labourer", "traveller", "rogue", "gentry", "townsfolk", "performer"},
    .tags = {"skin"},
    .channels = {{"main", {.label = "Skin", .color = "@skin", .kind = "skin"}}, {"pad", {.label = "Fingertips", .color = "#6a4a58", .kind = "skin"}}},
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      c.sides([&](Side side, double sgn, SideBone) {
        c.loft("main", c.tube("hand", side), {.from = 0, .to = 1, .rows = 24, .offset = [](double, double th, double t) { return 0.0016 + 0.002 * smoothstep(0.3, 0.8, t) * abs(cos(th)); }});
        cuff(c, "main", side, 0.026, [](double k) { return 0.0006 + 0.001 * k; }, 0.001, 0.0016);
        // a finger of the hand's own, set `dz` along the knuckles, so much fatter and longer
        const auto finger = [&](Finger name, double dz, double fat, double longer) {
          const Digit dg = digit(c, name, sgn);
          const Vec3 dir = dg.dir, O = dg.on(0, 0, 0).addScaledVector(dg.nrm, -dg.radius(0) * 1.04).add(Vec3(0, 0, dz * hs));
          const double total = dg.total * longer, r0 = dg.r0 * fat;
          const auto at = [&](double f) { return lerp(-0.022 * hs, total, f); };
          List<Vec3> pts;
          for (const double f : spread(0, 1, 22)) pts.push_back(O.clone().addScaledVector(dir, at(f)));
          const auto R = [&](double f) {
            const double s = at(f), tip = total - r0, end = s > tip ? sqrt(max(0.0004, 1 - pow((s - tip) / r0, 2))) : 1;
            const auto joint = [&](double l) { return 0.07 * exp(-pow((s - l) / (0.006 * hs), 2)); };
            return r0 * (1.06 - 0.12 * clamp(s / total, 0, 1) + joint(dg.len[0] * longer) + joint((dg.len[0] + dg.len[1]) * longer) + 0.12 * smoothstep(total * 0.72, total * 0.86, s)) * end;
          };
          const auto sk = [&](const Vec3& p) { return dg.skin(p.clone().sub(O).dot(dir) / longer); };
          sweep(c.m("main"), pts, [&](double f) { return Girth(R(f), R(f) * 0.95); }, sk, {.cols = 14, .caps = true});
          const Vec3 T = O.clone().addScaledVector(dir, total - r0 * 0.82).addScaledVector(dg.nrm, r0 * 0.12);
          ball(c.m("pad"), facing(T, dir, {r0 * 1.06, r0 * 1.04, r0 * 0.98}), sk(T), {.rows = 8, .cols = 14, .warp = [](Vec3& q) { if (q.z < 0) q.z *= 0.35; }});
        };
        finger(Finger::Index, 0.0045, 1.42, 1.06);
        finger(Finger::Middle, -0.0035, 1.5, 1.05);
        finger(Finger::Ring, -0.0125, 1.44, 1.05);
        finger(Finger::Thumb, 0, 1.24, 1.08);
      });
    },
    .covers = [](Ctx& c) { return gloveCovers(c, 0); },
  });

  registerPart({
    .id = "digilegs",
    .slot = "boots",
    .filed = filed("scifi | fantasy horror"),
    .label = "Legs that stand on their toes",
    .about = "The lower legs of somebody whose heel is half-way to the knee: a calf that slants back to a high bent hock, a long shank forward and down from it, and three broad toes with claws that take all the weight. Stairs are no trouble; shoes are.",
    .walks = {"guard", "traveller", "labourer", "rogue", "townsfolk", "performer", "learned", "gentry"},
    .tags = {"bare"},
    .channels = {
      {"main", {.label = "Skin", .color = "@skin", .kind = "skin"}},
      {"plate", {.label = "Scutes", .color = "#5a4a52", .kind = "skin"}},
      {"claw", {.label = "Claws", .color = "#2a2422", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double k = c.d.footLen / 0.272, lift = c.d.legL;
      c.sides([&](Side side, double sgn, SideBone bone) {
        const Tube& tube = c.tube("leg", side);
        const Skin &low = c.rigid(bone("LowerLeg")), &foot = c.rigid(bone("Foot")), &toe = c.rigid(bone("Toes")), &thigh = c.rigid(bone("UpperLeg"));
        const double X0 = c.d.hipX * sgn, tA = leg.m("knee", 0.035);
        const Vec3 f0 = on(tube, tA, FRONT, 0).p, b0 = on(tube, tA, BACK, 0).p, s0 = on(tube, tA, 0, 0).p, s1 = on(tube, tA, PI, 0).p;
        // from the knee to the hock, and from that to the ball of the foot
        const Vec3 A = f0.clone().add(b0).multiplyScalar(0.5), H(X0, 0.062 + lift * 0.52, -0.112 * k), P(X0, 0.036 * k, 0.05 * k);
        const double rz = f0.distanceTo(b0) / 2, rx = s0.distanceTo(s1) / 2;
        const auto shank = [&](double y) { return between(low, foot, smoothstep(H.y - 0.035, H.y - 0.13, y)); };
        // the calf, slanting back; its muscle behind; down to the hock
        const List<Vec3> calf{A.clone().add(Vec3(0, 0.03, 0)), A, A.clone().lerp(H, 0.32).add(Vec3(0, 0, -0.008)), A.clone().lerp(H, 0.66).add(Vec3(0, 0, -0.006)), H.clone().add(Vec3(0, 0.02, 0.004)), H.clone().add(Vec3(0, -0.012, 0.006))};
        sweep(c.m("main"), calf, [&](double f) {
          const double m = sin(PI * clamp((f - 0.1) / 0.62, 0, 1)), o = lerp(0.72, 1.035, smoothstep(0, 0.1, f));
          return Girth(lerp(rx * o, 0.0285 * k, smoothstep(0.22, 0.86, f)) + 0.007 * m, lerp(rz * o, 0.0315 * k, smoothstep(0.25, 0.86, f)) + 0.011 * m);
        }, [&](const Vec3& p) { return between(shank(p.y), thigh, smoothstep(c.d.ankleY + lift - 0.012, c.d.ankleY + lift + 0.03, p.y)); }, {.cols = 16, .caps = true, .up = X});
        // the hock, the shank, the foot
        ball(c.m("main"), xf({H.x, H.y, H.z - 0.004}, {0.3, 0, 0}, {0.0285 * k, 0.037 * k, 0.0345 * k}), low, {.rows = 10, .cols = 14});
        ball(c.m("plate"), xf({H.x, H.y + 0.004, H.z - 0.022 * k}, {0.3, 0, 0}, {0.019 * k, 0.029 * k, 0.0195 * k}), low, {.rows = 8, .cols = 12});
        sweep(c.m("main"), {H.clone().add(Vec3(0, 0.008, 0)), H.clone().lerp(P, 0.35).add(Vec3(0, 0, -0.004)), H.clone().lerp(P, 0.7), P.clone().add(Vec3(0, 0.012, 0)), P.clone().add(Vec3(0, 0, 0.02))}, [&](double f) { return Girth(lerp(0.0265, 0.0375, smoothstep(0.35, 1, f)) * k, 0.03 * k); }, [&](const Vec3& p) { return shank(p.y); }, {.cols = 14, .caps = true, .up = X});
        for (int i = 0; i < (c.ragged() ? 5 : 7); i++) {
          const double f = 0.16 + i * 0.105;
          const Vec3 d = P.clone().sub(H).normalize();
          Vec3 n = Vec3(0, -d.z, d.y).multiplyScalar(-1).normalize();
          if (n.z < 0) n.negate();
          const Vec3 q = H.clone().lerp(P, f).addScaledVector(n, 0.0245 * k);
          ball(c.m("plate"), facing(q, n, {lerp(0.019, 0.026, f) * k, 0.0145 * k, 0.0066 * k}), shank(q.y), {.rows = 5, .cols = 12});
        }
        for (const auto& [dx, yaw, len] : {V3{-0.027, -0.3, 0.098}, V3{0, 0, 0.118}, V3{0.027, 0.3, 0.098}}) {
          const Vec3 d(sin(yaw + sgn * 0.08), 0, cos(yaw + sgn * 0.08)), a = P.clone().add(Vec3(dx * k, -0.004 * k, 0.006 * k));
          const auto q = [&, len = len](double f, double y) { return a.clone().addScaledVector(d, len * f * k).setY(y * k); };
          sweep(c.m("main"), {a, q(0.35, 0.031), q(0.68, 0.034), q(1, 0.0235)}, [&](double f) { return Girth((0.0215 - 0.003 * f) * k, min(0.0225, 0.0235 - 0.001 * f) * k); }, [&](const Vec3& p) { return between(foot, toe, smoothstep(c.d.toesZ - 0.012, c.d.toesZ + 0.014, p.z)); }, {.cols = 12, .caps = true, .up = X});
          sweep(c.m("claw"), {q(0.97, 0.032), q(1.22, 0.031), q(1.4, 0.006)}, [&](double f) { return 0.0118 * k * (1 - 0.86 * f); }, toe, {.cols = 8, .caps = true});
          ball(c.m("plate"), xf(q(0.62, 0.05).toArray(), {0, yaw, 0}, {0.0145 * k, 0.0062 * k, 0.026 * k}), toe, {.rows = 5, .cols = 10});
        }
        // a dewclaw inside
        const Vec3 D = H.clone().lerp(P, 0.55).add(Vec3(-sgn * 0.03 * k, 0, 0.006));
        sweep(c.m("claw"), {D, D.clone().add(Vec3(-sgn * 0.012 * k, -0.012 * k, 0.012 * k)), D.clone().add(Vec3(-sgn * 0.01 * k, -0.034 * k, 0.018 * k))}, [&](double f) { return 0.0075 * k * (1 - 0.85 * f); }, shank(D.y), {.cols = 7, .caps = true});
      });
    },
    .covers = [](Ctx& c) {
      const double from = c.t.legL.m("knee", 0.055);
      return List<Cover>{{"footL", 0, 1}, {"footR", 0, 1}, {"legL", from, 1}, {"legR", from, 1}};
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& KINDRED_PRESETS() {
  static const Named<FlexoidConfig> all{
    // carries the god's water, and has not spilled any this year
    {"Templechild", {
      .age = "child",
      .build = "slight",
      .features = "fine",
      .colors = {{"skin", "#a9744a"}, {"hair", "#15100d"}, {"eyes", "#3a2616"}},
      .parts = {{"hair", "sidelock"}, {"bottom", "shendyt"}, {"boots", "reedsandals"}, {"neck", "usekh"}, {"arms", "armlets"}},
    }},
    // four prisoners, and the fifth was a poet
    {"Jaguarwarrior", {
      .age = "adult",
      .build = "athletic",
      .features = "broad",
      .colors = {{"skin", "#a5683f"}, {"hair", "#120d0a"}, {"eyes", "#2c1a10"}},
      .parts = {
        {"hair", "long"},
        {"hat", "beasthelm"},
        {"ears", "earspools"},
        {"top", dyed("cottonarmour", {{"main", "#d9a54a"}})},
        {"bottom", "hipcloth"},
        {"boots", "cordsandals"},
        {"arms", "armlets"},
      },
    }},
    // takes nobody from behind; says so, too
    {"Eaglewarrior", {
      .age = "adult",
      .build = "athletic",
      .features = "hawk",
      .colors = {{"skin", "#9a5f3a"}, {"hair", "#120d0a"}, {"eyes", "#2c1a10"}},
      .parts = {
        {"hair", "long"},
        {"hat", PartSelection{.id = "beasthelm", .variant = "eagle", .colors = {{"main", "#6a4a30"}, {"dark", "#2a1d18"}, {"pale", "#e0a83a"}}}},
        {"ears", "earspools"},
        {"top", "cottonarmour"},
        {"bottom", "hipcloth"},
        {"boots", "cordsandals"},
        {"cape", "knottedcape"},
      },
    }},
    // is heard before being seen, and hears first
    {"Yardmaid", {
      .age = "adult",
      .build = "average",
      .frame = "feminine",
      .features = "heart",
      .colors = {{"skin", "#eebfa2"}, {"hair", "#a5693a"}, {"eyes", "#5a7a62"}},
      .parts = {
        {"hair", "crownbraid"},
        {"hat", "kerchief"},
        {"top", dyed("kirtle", {{"main", "#7a5a3a"}})},
        {"bottom", "briefs"},
        {"boots", "pattens"},
        {"harness", "apron"},
      },
    }},
    // has the best leaf, and it is under the counter
    {"Teaporter", {
      .age = "adult",
      .build = "average",
      .features = "lean",
      .colors = {{"skin", "#dba878"}, {"hair", "#17110e"}, {"eyes", "#2e1f14"}},
      .parts = {{"hair", "queue"}, {"top", dyed("knotjacket", {{"main", "#3a4a6a"}})}, {"bottom", "trousers"}, {"boots", "clothshoes"}},
    }},
    // drank from the river, before one knew
    {"Rainchild", {
      .age = "adult",
      .build = "heavy",
      .features = "heavy",
      .body = {{"shoulders", 1.25}},
      .colors = {{"skin", "#b99a72"}, {"hair", "#5a4a34"}, {"eyes", "#9a8a3a"}},
      .parts = {
        {"hair", "balding"},
        {"marks", "growths"},
        {"top", "tank"},
        {"bottom", "cargo"},
        {"boots", "workboots"},
        {"shoulders", "tire"},
        {"arms", "wraps"},
      },
    }},
    // sixteen is a round number where they come from
    {"Eightcounter", {
      .age = "adult",
      .build = "slight",
      .features = "fine",
      .colors = {{"skin", "#6f9aa0"}, {"hair", "#2a3a42"}, {"eyes", "#e0b23a"}, {"mouth", "#4a6a78"}},
      .parts = {
        {"hair", nullptr},
        {"hat", "fincrest"},
        {"top", "envoyrobe"},
        {"bottom", "briefs"},
        {"gloves", "fourfingers"},
        {"boots", "digilegs"},
      },
    }},
    // can hear the ship cool, and jump to the gantry
    {"Toewalker", {
      .age = "adult",
      .build = "athletic",
      .features = "hawk",
      .colors = {{"skin", "#a5806a"}, {"hair", "#1c1614"}, {"eyes", "#d8c24a"}, {"mouth", "#6a4038"}},
      .parts = {
        {"hair", "mohawk"},
        {"top", "mercrig"},
        {"bottom", dyed("shorts", {{"main", "#2e3238"}})},
        {"gloves", "fourfingers"},
        {"boots", "digilegs"},
        {"back", "tail"},
      },
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_kindred() {
  parts::bringHair();
  parts::bringHeads();
  parts::bringPattens();
  parts::bringOthers();
}
}  // namespace fx
