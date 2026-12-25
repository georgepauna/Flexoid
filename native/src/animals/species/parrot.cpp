#include <algorithm>

#include "../../core/prims.h"
#include "../birds.h"
#include "../clips/bird.h"
#include "../paint.h"
#include "../perchers.h"

namespace fx::animals {

namespace {

using namespace birds;
using namespace bird_clips;
using namespace perchers;

// ---- two builds: a hooked bill to climb with, and a bill as long as the rest of it ---------------------------------------------------------------------
Named<V2> TOES4(double l) { return {{"In", {l * 0.78, -16}}, {"Mid", {l, 15}}, {"Out", {l * 0.88, 153}}, {"Back", {l * 0.66, 206}}}; }
const Build& HOOKBILL() {
  static const Build build{
    .joints = {
      .body = {0.46, -0.03}, .hips = {0.36, -0.11}, .chest = {0.555, 0.048}, .neck = {{0.65, 0.08}, {0.7, 0.096}}, .head = {0.75, 0.104}, .jaw = {0.785, 0.2}, .beak = {0.71, 0.34}, .eye = {0.103, 0.828, 0.178},
      .tail = {{0.31, -0.165}, {0.2, -0.42}},
      .leg = {.x = 0.074, .foot = 0.088, .hip = {0.31, -0.01}, .knee = {0.235, 0.06}, .hock = {0.115, -0.022}, .ball = {0.026, 0.026}}, .toes = TOES4(0.128),
      .wing = {.x = {0.122, 0.182, 0.18, 0.138}, .shoulder = {0.632, 0.058}, .elbow = {0.45, -0.1}, .wrist = {0.578, 0.098}, .tip = {0.4, -0.066}, .lie = Five{-46, -45, -44, -46, -48}},
    },
    .ways = {.bob = 0, .waddle = 2.6, .legs = "behind", .neck = 0.35, .open = {.arm = -12, .fore = 26, .hand = -22, .quills = {-98, -94, -84, -54, -24}}, .beat = {.up = 54, .down = 46, .fold = 0.55, .rate = 4}, .fan = 16},
    .trunk = {{0.2, 0.01, 0.1, 0.09, 0.098}, {0.11, 0, 0.152, 0.122, 0.148}, {-0.02, -0.008, 0.166, 0.118, 0.156}, {-0.14, 0, 0.122, 0.086, 0.12}}, .stern = {0.056, 0.042},
    .breast = {0.1, 0.05, 0.138, 0.12, 0.135}, .belly = {-0.03, 0.055, 0.135, 0.104, 0.155},
    .neck = {0.136, 0.118, 0.106}, .skull = {0.084, 0.026, 0.128, 0.126, 0.134}, .cheek = {0.056, 0.024, 0.052, 0.076, 0.072, 0.08},
    .thigh = {0.052, 0.058}, .shank = 0.0185, .toe = 0.0152, .wing = {0.23, 0.27, 0.29, 0.34, 0.34},
  };
  return build;
}
const Build& BIGBILL() {
  static const Build build = [] {
    Build b = HOOKBILL();
    b.joints.jaw = {0.79, 0.2}, b.joints.beak = {0.745, 0.6}, b.joints.eye = {0.1, 0.826, 0.165};
    b.joints.leg.hip = {0.31, -0.005}, b.joints.leg.ball = {0.024, 0.04};
    b.joints.toes = TOES4(0.122);
    b.ways.waddle = 1, b.ways.fan = 22;
    b.ways.beat = {.up = 52, .down = 42, .fold = 0.7, .rate = 4};
    b.breast = {0.1, 0.045, 0.132, 0.115, 0.13}, b.skull = {0.082, 0.03, 0.118, 0.116, 0.134}, b.cheek = {0.054, 0.03, 0.045, 0.07, 0.064, 0.078};
    b.thigh = {0.05, 0.054}, b.shank = 0.0165, b.toe = 0.0135, b.wing = {0.22, 0.25, 0.26, 0.28, 0.24};
    return b;
  }();
  return build;
}
bool bigbill(const Rec<Str>& options) { return options["form"] == "bigbill"; }
const Build& buildOf(const Traits& t) { return bigbill(t.options) ? BIGBILL() : HOOKBILL(); }
double headOf(const Traits& t) { return t.body["head"] * (1 + 0.16 * t.toon); }

// ---- the bills: from the root on the forehead, in heads: [up, ahead] -----------------------------------------------------------------------------------
const Arched& billOf(const Str& name) {
  static const Named<Arched> all{
    {"hook", {
      .back = {{{0.062, -0.01}, {0.09, 0.066}, {0.05, 0.142}, {-0.106, 0.112}}}, .edge = {{{-0.014, -0.012}, {-0.022, 0.036}, {-0.018, 0.084}, {-0.106, 0.112}}}, .chin = {{{-0.07, -0.02}, {-0.108, 0.012}, {-0.1, 0.054}, {-0.044, 0.074}}},
      .lower = 0.64, .wide = [](double f) { return 0.05 * (1 - 0.22 * f) * pow(max(0.0, 1 - pow(f, 2.6)), 0.62); }, .square = 0.8,
    }},
    {"toucan", {
      .back = {{{0.066, -0.01}, {0.1, 0.13}, {0.105, 0.31}, {-0.05, 0.42}}}, .edge = {{{-0.012, -0.012}, {-0.006, 0.12}, {-0.002, 0.27}, {-0.05, 0.42}}}, .chin = {{{-0.066, -0.015}, {-0.082, 0.11}, {-0.07, 0.25}, {-0.044, 0.37}}},
      .lower = 0.92, .wide = [](double f) { return 0.05 * (1 - 0.35 * f) * pow(max(0.0, 1 - pow(f, 4)), 0.6); }, .square = 0.7,
    }},
    {"hornbill", {
      .back = {{{0.05, -0.01}, {0.072, 0.13}, {0.03, 0.29}, {-0.125, 0.4}}}, .edge = {{{-0.012, -0.012}, {0.006, 0.11}, {-0.03, 0.25}, {-0.125, 0.4}}}, .chin = {{{-0.06, -0.015}, {-0.062, 0.1}, {-0.09, 0.23}, {-0.12, 0.36}}},
      .lower = 0.94, .wide = [](double f) { return 0.044 * (1 - 0.5 * f) * pow(max(0.0, 1 - pow(f, 5)), 0.6); }, .square = 0.75,
    }},
    // the second one on top of the hornbill's
    {"casque", {
      .back = {{{0.075, -0.13}, {0.21, -0.04}, {0.19, 0.13}, {0.13, 0.235}}}, .edge = {{{0.0, -0.09}, {0.03, 0.02}, {0.04, 0.12}, {0.036, 0.2}}},
      .wide = [](double f) { return 0.046 * pow(max(0.0, 1 - pow(abs(2 * f - 0.9), 3.2)), 0.55); }, .square = 0.72,
    }},
  };
  return all.at(name);
}
/** How big a bill is along it and across it, and where its root is on the head. */
struct Size { double l, d; };
Size sizeOf(const Traits& t) { const double hs = headOf(t); return {t.body["beak"] * hs, t.body["beak"] * t.body["deep"] * hs}; }
YZ rootOf(const Traits& t) { const Five& s = buildOf(t).skull; return {s[0] - 0.022, s[1] + s[4] * 0.8}; }
Arched scaled(const Arched& bill, const Size& s) {
  Arched b = bill;
  for (Bow* bow : {&b.back, &b.edge, &b.chin}) for (YZ& q : *bow) q = {q[0] * s.d, q[1] * s.l};
  b.wide = [wide = bill.wide, d = s.d](double f) { return wide(f) * d; };
  return b;
}
bool longTail(const Traits& t) { return t.options["tail"] == "long"; }
/** How long the tail feathers are, by how far out they are. */
Fn<double(double m)> tailOf(const Traits& t) {
  const double l = t.body["tail"];
  const Str& kind = t.options["tail"];
  if (kind == "long") return [=](double m) { return 0.76 * l * (1.04 - 0.74 * pow(m, 0.8)); };
  if (kind == "round") return [=](double m) { return 0.3 * l * (1.03 - 0.22 * m * m); };
  return [=](double) { return 0.27 * l; };
}
BirdJoints joints(const Traits& t) {
  const double hs = headOf(t);
  BirdJoints j = jointsOf(buildOf(t), t, hs);
  const auto [l, d] = sizeOf(t);
  const auto [ry, rz] = rootOf(t);
  const YZ tip = billOf(t.options["bill"]).edge[3];
  const double y = j.head[0] + ry * hs, z = j.head[1] + rz * hs;
  // (the longer the tail, the more level it is carried, to stay off the ground; the bill is measured from its root)
  const auto [ty, tz] = j.tail[0];
  const double a = min(0.8, asin(clamp((ty - 0.075) / tailOf(t)(0), 0, 1)));
  j.jaw = {y - 0.034 * d, z - 0.012 * l};
  j.beak = {y + tip[0] * d, z + tip[1] * l};
  j.tail = {{ty, tz}, {ty - sin(a) * 0.25, tz - cos(a) * 0.25}};
  return j;
}
Loc& loc(const Traits& t) { return locs(t, [&] { return Loc(joints(t), headOf(t)); }); }

// ---- the coats -------------------------------------------------------------------------------------------------------------------------------------
using Coat = void (*)(Spot& p, const Cs& c, const Loc& l, const Barb* b);
bool is(const Barb* b, std::string_view kind) { return b && b->kind == kind; }
/** Not a feather of the wing or the tail. */
bool small(const Barb* b) { return !big(b) && !is(b, "tail"); }
/** Bare skin about the eye, and over it a few rows of tiny feathers like lines of writing. */
void bare(Spot& p, const Cs& c, const Loc& l, double d, double rows) {
  const double k = inside(d, 0.005);
  if (k == 0) return;
  p.mix(c["patch"], k);
  if (k > 0.5) p.on = "skin";
  if (rows == 0) return;
  const double v = l.y * rows + 1.1 * sin((l.z - 0.04) * 16) + 0.5, f = abs(v - round(v)), dash = sin(l.z * 300 + round(v) * 2.1);
  p.mix(c["line"], 0.9 * k * inside(d - 0.006) * (1 - edge(f, 0.13, 0.08)) * edge(dash, -0.45, 0.25) * edge(hypot(l.ey, l.ez), 0.036, 0.006));
}
namespace coats {
void plain(Spot& p, const Cs& c, const Loc& l, const Barb* b) {
  p.set(c["coat"]).mix(c["breast"], inside(l.over(-1, (l.fore - 6) / 400, (6 - l.round) / 500), 0.004)).mix(c["belly"], inside(l.over(-1, -1, min((-14 - l.round) / 500, 0.02 - l.along)), 0.004));
  if (l.high > 0.45 && !big(b)) p.mix(c["crown"], inside(l.over(1, (l.high - 0.62) * 0.2 + (l.fore - 10) / 900, -1), 0.02));
  if (!b) return;
  if (b->kind == "primary") p.set(c["wing"]);
  if (b->kind == "secondary") p.set(c["wing"]).mix(c["cover"], 0.35 * outer(*b));
  if (b->kind == "tertial" || b->kind == "covert") p.set(c["cover"]);
  if (b->kind == "lesser") p.set(c["shoulder"]);
  if (b->kind == "under") p.set(c["lining"]);
  if (b->kind == "tail") p.set(c["tail"]).mix(c["tailTip"], TIP(*b, 0.8));
  if (b->kind == "uppertail") p.set(c["rump"]);
  if (b->kind == "undertail") p.set(c["vent"]);
  if (b->kind == "crest") p.set(c["crest"]);
}
void scarlet(Spot& p, const Cs& c, const Loc& l, const Barb* b) {
  // a red bird with a yellow shoulder, blue hands and a sky-blue rump
  plain(p, c, l, b);
  if (l.high > 0.4 && !b) bare(p, c, l, max(oval(l, 0.068, 0.092, 0.05, 0.064, 10), oval(l, 0.03, 0.09, 0.05, 0.05)), 62);
  if (!b) return;
  if (b->kind == "covert") p.set(c["band"]).mix(c["mark"], 0.95 * TIP(*b, 0.8) * (b->i > 0.2 ? 1 : 0.4));
  if (b->kind == "tertial") p.set(c["mark"]).mix(c["wing"], 0.6 * outer(*b));
  if (b->kind == "tail") p.set(c["tail"]).mix(c["tailTip"], max(edge(b->i, 0.45, 0.2), 0.9 * TIP(*b, 0.86)));
}
void bluegold(Spot& p, const Cs& c, const Loc& l, const Barb* b) {
  plain(p, c, l, b);
  if (l.high > 0.2 && !big(b)) {
    // gold up the side of the neck, a green forehead, a black band under the chin
    const double gold = l.over(min(-0.012 - l.y + 0.3 * l.z, l.z + 0.09), (l.fore + 26) / 400, (18 - l.round) / 400);
    p.mix(c["breast"], inside(gold)).mix(c["mark"], inside(l.over(min(l.y - 0.13, l.z - 0.06), -1, -1), 0.05));
    const double chin = max(oval(l, 0.07, 0.09, 0.052, 0.068, 8), oval(l, 0.022, 0.086, 0.056, 0.056));
    if (!b) bare(p, c, l, chin, 60);
    if (l.y < 0.03 && !b) p.mix(c["dark"], inside(min(chin + 0.017, -0.001 - chin, 0.012 - l.y, l.z - 0.045), 0.004));
  }
  if (is(b, "under")) p.set(c["lining"]);
}
void ash(Spot& p, const Cs& c, const Loc& l, const Barb* b) {
  // every feather with a pale edge, and a tail nobody expects
  plain(p, c, l, b);
  if (small(b)) {
    if (b) p.mix(c["light"], (l.high > 0.1 ? 0.62 : 0.42) * rimOf(*b));
    else if (l.high > 0.4) {
      const double u = l.z * 62 + 0.6 * sin(l.y * 40), row = floor(u), v = l.y * 58 + mod(row, 2) * 0.5, f = hypot(u - row - 0.5, (v - floor(v) - 0.5) * 0.9);
      p.mix(c["light"], 0.55 * edge(f, 0.4, 0.12));
    }
    if (l.high > 0.4 && !b) bare(p, c, l, max(oval(l, 0.074, 0.085, 0.05, 0.07, 12), oval(l, 0.04, 0.1, 0.04, 0.045)), 0);
  }
  if (is(b, "primary") || is(b, "secondary")) p.mix(c["dark"], 0.35 * outer(*b));
  if (is(b, "tail") || is(b, "undertail") || is(b, "uppertail")) p.set(b->kind == "uppertail" ? c["rump"] : c["tail"]);
}
void snow(Spot& p, const Cs& c, const Loc& l, const Barb* b) {
  plain(p, c, l, b);
  if (small(b)) {
    p.mix(c["mark"], 0.5 * inside(oval(l, 0.028, -0.004, 0.04, 0.045), 0.02));
    if (!b) bare(p, c, l, 0.03 - hypot(l.ey, l.ez), 0);
  }
  if (is(b, "crest")) p.set(c["crest"]).mix(c["coat"], b->i < 0.16 ? 0.8 : 0);
  if (is(b, "under") || is(b, "undertail")) p.set(c["lining"]);
}
void rouge(Spot& p, const Cs& c, const Loc& l, const Barb* b) {
  // grey, a yellow face, and orange cheeks as if it had been running
  plain(p, c, l, b);
  if (l.high > 0.3 && !big(b)) {
    p.mix(c["cheek"], inside(l.over(min(l.z - 0.012 + 0.3 * (l.y - 0.05), 1.0), (l.fore - 40) / 400, -1), 0.014));
    p.mix(c["mark"], inside(0.034 - hypot(l.y - 0.04, l.z - 0.014), 0.007));
  }
  if (is(b, "covert") || (is(b, "secondary") && b->v < 0.5)) p.set(c["light"]);
  if (is(b, "crest")) p.set(c["crest"]).mix(c["coat"], 0.75 * edge(b->v, 0.5, 0.3) * edge(b->i, 0.3, 0.2));
}
void barred(Spot& p, const Cs& c, const Loc& l, const Barb* b) {
  // ruled with fine lines from the eyes to the wings; a yellow face with spots on its throat and a blue cheek
  plain(p, c, l, b);
  if (small(b)) {
    const double nape = l.over(0.046 - l.z - 0.32 * max(0.0, l.y - 0.09) - 0.4 * max(0.0, 0.04 - l.y), (2 - l.fore) / 400, (l.round - 14) / 400);
    if (l.high > 0.25) p.mix(c["cheek"], inside(l.over(1, (l.fore - 8) / 400, -1), 0.01));
    if (!b) {
      const double v = l.y * 46 + 0.32 * sin(l.z * 90 + l.x * 40) + 0.7 * l.z * 20, f = abs(v - round(v)) * 2;
      p.mix(c["cheek"], inside(nape)).mix(c["dark"], inside(nape) * (1 - edge(f, 0.46, 0.16)));
    } else if (nape > 0) p.set(c["cheek"]).mix(c["dark"], 0.95 * ladder(b->v, l.high > 0 ? 2.6 : 2.2, 0.42));
    // three spots on either side, the last one hidden under the cheek
    if (l.high > 0.2) {
      const double s = min(hypot(l.x - 0.02, l.y + 0.012), hypot(l.x - 0.058, l.y + 0.002));
      if (l.z > 0.02) p.mix(c["dark"], inside(0.0125 - s, 0.004));
      p.mix(c["mark"], inside(oval(l, 0.018, 0.062, 0.03, 0.022, -24), 0.005) * (l.x > 0.05 ? 1 : 0));
    }
  }
  if (!b) return;
  if (b->kind == "covert" || b->kind == "lesser") p.set(c["dark"]).mix(c["cheek"], max(rimOf(*b), b->v > 0.76 ? 1.0 : 0.0));
  if (b->kind == "tertial" || b->kind == "secondary") p.set(c["wing"]).mix(c["cheek"], 0.9 * rimOf(*b));
  if (b->kind == "primary") p.set(c["wing"]).mix(c["cheek"], 0.7 * edge(b->u, 0.7, 0.1));
}
void blush(Spot& p, const Cs& c, const Loc& l, const Barb* b) {
  // a green bird that has put its face into a peach
  plain(p, c, l, b);
  if (is(b, "tail")) p.set(c["tail"]).mix(c["mark"], span(b->v, 0.45, 0.66)).mix(c["dark"], span(b->v, 0.68, 0.76));
  if (!small(b)) return;
  const double d = l.over(l.z + 0.012 + 0.2 * (l.y - 0.05), (l.fore - 12) / 500, min(l.along - 0.12, (-l.round - 6) / 500));
  p.mix(c["cheek"], inside(d, 0.03)).mix(c["mark"], inside(l.over(l.z - 0.075 + 0.5 * (l.y - 0.1), -1, -1), 0.04));
  if (!b) p.mix(c["patch"], inside(0.034 - hypot(l.ey, l.ez), 0.004));
}
void moss(Spot& p, const Cs& c, const Loc& l, const Barb* b) {
  // it is a piece of the forest floor: bars and flecks of brown and straw on green, and a face like an owl's
  plain(p, c, l, b);
  if (b && b->kind != "crest") {
    const bool q = b->kind == "primary" || b->kind == "secondary" || b->kind == "tertial" || b->kind.ends_with("tail");
    const double n = noise(p.x, p.y, p.z, 0.05, 4);
    p.mix(c["dark"], 0.75 * ladder(b->v + 0.12 * abs(b->u), q ? 7 : 2.4, q ? 0.44 : 0.36) * (0.55 + 0.6 * n)).mix(c["light"], 0.75 * (1 - edge(abs(b->u), 0.2, 0.12)) * edge(b->v, 0.3, 0.1) * (1 - edge(b->v, 0.86, 0.05)));
  } else if (!b) {
    const double disc = max(oval(l, 0.052, 0.07, 0.086, 0.09), oval(l, 0.02, 0.1, 0.07, 0.07)), a = atan2(l.y - 0.05, l.z - 0.14);
    p.mix(c["dark"], 0.5 * edge(sin(l.z * 120 + 2 * sin(l.y * 60)) * sin(l.y * 110), 0.2, 0.2));
    p.mix(c["dark"], 0.6 * inside(disc + 0.014)).mix(c["cheek"], inside(disc)).mix(c["dark"], 0.34 * inside(disc) * edge(sin(a * 46 + 2 * noise(p.x, p.y, p.z, 0.05, 2)), 0.35, 0.3));
  }
}
void toco(Spot& p, const Cs& c, const Loc& l, const Barb* b) {
  // black, with a white shirt front and a face made of two rings
  plain(p, c, l, b);
  if (!small(b)) return;
  const double bib = l.over(min(0.03 - l.y + 0.5 * max(0.0, l.z - 0.06), l.z + 0.02), (l.fore - 14) / 400, min(l.along - 0.12, (-26 - l.round) / 400));
  p.mix(c["mark"], inside(bib + 0.018)).mix(c["throat"], inside(bib));
  if (l.high > 0.4 && !b) {
    const double r = hypot(l.ey, l.ez);
    p.mix(c["patch"], inside(oval(l, 0.078, 0.092, 0.066, 0.076, 10))).mix(c["line"], inside(0.042 - r));
    if (r < 0.06) p.on = "skin";
  }
}
void pied(Spot& p, const Cs& c, const Loc& l, const Barb* b) {
  plain(p, c, l, b);
  if (!b && l.high > 0.35) {
    bare(p, c, l, max(oval(l, 0.075, 0.08, 0.05, 0.066, 8), 0.0), 0);
    p.mix(c["mark"], inside(oval(l, 0.0, 0.082, 0.046, 0.05)));
  }
  if (is(b, "primary") || is(b, "secondary")) p.mix(c["light"], TIP(*b, 0.86));
  if (is(b, "tail")) p.set(b->i > 0.55 ? c["light"] : c["tail"]).mix(c["light"], TIP(*b, 0.86));
}
}  // namespace coats
const Named<Coat>& COATS() {
  static const Named<Coat> all{{"plain", coats::plain}, {"scarlet", coats::scarlet}, {"bluegold", coats::bluegold}, {"ash", coats::ash}, {"snow", coats::snow}, {"rouge", coats::rouge}, {"barred", coats::barred}, {"blush", coats::blush}, {"moss", coats::moss}, {"toco", coats::toco}, {"pied", coats::pied}};
  return all;
}
/** The bill: horn that grows from its root, each kind in its own colours. */
void paintBill(Spot& p, const Horn& h, const Cs& c, const Traits& t) {
  const bool up = h.up, casque = h.name == "casque";
  const double f = h.f, v = h.v, grow = 1 + 0.07 * sin(f * 46 + 2.4 * noise(p.x, p.y, p.z, 0.03, 6)) * (1 - f);
  const Str& bill = t.options["bill"];
  if (bill == "toucan") {
    p.set(c["beak"]).mix(c["beakTop"], up ? edge(v, 0.62, 0.3) : 0).mix(c["beakLow"], up ? 0.75 * (1 - edge(v, 0.12, 0.3)) : 0.7);
    const double tip = up ? f + 0.12 * (v - 0.4) - 0.8 : f - 0.86;
    p.mix(c["beakTip"], edge(max(tip, (up ? 0.05 : 0.055) - f), 0, 0.02));
    // teeth like a bread knife's
    if (v < 0.09 && f > 0.1 && f < 0.8) p.mix(c["beakTip"], 0.7 * edge(sin(f * 110), 0.2, 0.3));
  } else if (bill == "hornbill") {
    p.set(c["beak"]).mix(c["beakTop"], casque ? 0.35 + 0.65 * edge(v, 0.3, 0.5) : up ? 0.3 * edge(v, 0.6, 0.2) : 0).mix(c["beakLow"], casque ? 0.85 * (1 - edge(f, 0.2, 0.1)) : 0.9 * (1 - edge(f, 0.17, 0.14)));
    if (casque) p.mix(c["beakTip"], 0.9 * edge(f, 0.86, 0.05));
    else p.tone(1 - 0.3 * edge(sin(f * 60), 0.55, 0.2) * (f < 0.42 ? 1 : 0));
  } else if (up) p.set(c["beakTop"]).mix(c["beakTip"], max(0.95 * edge(f + 0.1 * (1 - v), 0.8, 0.12), 0.8 * (1 - edge(v, 0.05, 0.07)) * edge(f, 0.08, 0.1)));
  else p.set(c["beakLow"]).mix(c["beakTip"], 0.8 * edge(f, 0.7, 0.2));
  p.tone(grow);
  p.on = "skin";
}

// ---- what they do ----------------------------------------------------------------------------------------------------------------------------------
/** The hinge on its forehead: as the lower half goes down, the upper goes up. Every clip of a parrot goes through it (and sits a little higher, on its own shins). */
OwnClips hinged(const OwnClips& clips) {
  OwnClips all;
  for (const auto& [name, clip] : clips) {
    if (!clip) { all[name] = std::nullopt; continue; }
    const double shins = name.find("Die") != Str::npos || name.find("Dead") != Str::npos ? 0.095 : 0.11;
    all[name] = clip->with({.fn = [fn = clip->fn, shins](APose& p, double t, double u, const ClipContext& a) {
      fn(p, t, u, a);
      p.turn("Bill", -clamp(p.gape * (bigbill(a.options) ? 0.3 : 0.5), 0, 20));
      if (p.lie) p.sink -= shins * p.lie;
    }});
  }
  return all;
}
void crested(APose& p, double k) { p.turn("Crest", 46 * k); }
/** A long tail hangs down behind a branch, and is kept off the ground elsewhere. */
void hangs(APose& p, const ClipContext& a, double k = 1) { if (a.options["tail"] == "long") p.tail({.up = -26 * k}); }
OwnClips clips() {
  OwnClips all;
  for (const auto& [name, clip] : BIRD()) all[name] = clip;
  all.take(PERCHED());
  all.take(alive({
    {"Idle", clip("Stand", "stand", 10, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // it shifts from foot to foot, looks at you with one eye and then with the other, and grinds its bill
      const double side = keys(t, {{0, 0.3}, {2.4, 0.35}, {3.2, -0.55}, {6.6, -0.5}, {7.5, 0.4}, {10, 0.3}}), left = darts(t, {{0, 0}, {0.8, 34}, {2.6, 48}, {3.7, -10}, {4.6, -46}, {6.4, -30}, {7.6, 12}, {9.2, 0}}, 0.14), tilt = darts(t, {{0, 0}, {0.8, 20}, {2.6, 6}, {3.7, 0}, {4.6, -26}, {6.4, 0}, {7.6, 34}, {8.8, 0}}, 0.16), grind = hold(t, 5, 5.2, 6, 6.3) * (0.5 + 0.5 * wave(t * 3.2));
      const double foot = hold(t, 1.0, 1.4, 1.9, 2.2);
      over(p, a, side);
      p.breathe(u * 3, 0.9);
      p.leg("R", {.up = 0.2 * foot, .flat = 1 - foot});
      toes(p, {.grip = 34 * foot}, 'R');
      gaze(p, a, {.up = darts(t, {{0, 0}, {2.6, 8}, {4.6, -6}, {7.6, 4}, {9.2, 0}}, 0.14), .left = left, .tilt = tilt}, {.left = left * 0.002, .keep = 0.4});
      p.jaw(5 * grind);
      crested(p, 0.5 * hold(t, 0.8, 0.95, 1.5, 2.2) + 0.7 * hold(t, 7.6, 7.75, 8.2, 8.9));
      wings(p, a, {.raise = 6 * hold(t, 9.1, 9.25, 9.35, 9.7)});
      p.tail({.left = 8 * ring(t - 9.3, 4, 0.7)});
      p.blink(blinks(t, 0.84, 2.64, 4.64, 7.64, 9.3));
    })},
    {"Call", clip("Squawk", "voice", 3, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // it takes hold of the ground, leans at you and lets go of everything
      const double k = hold(t, 0.08, 0.4, 2.3, 2.75), n = hold(t, 0.42, 0.5, 0.78, 0.9) + hold(t, 1.02, 1.1, 1.36, 1.48) + 1.15 * hold(t, 1.62, 1.72, 2.2, 2.36);
      p.up -= 12 * k - 4 * n;
      p.y -= 0.1 * k;
      p.leg("*", {.out = 0.05 * k});
      gaze(p, a, {.up = 5 * k + 11 * n, .left = 7 * wave(t * 1.1) * k, .tilt = 2.5 * wave(t * 9) * n}, {.up = 0.05 * k, .ahead = 0.24 * k + 0.16 * n});
      p.jaw(36 * n + 3 * n * wave(t * 13));
      swell(p, {.throat = 0.35 * k + 0.7 * n, .breast = 0.35 * k});
      crested(p, k);
      wings(p, a, {.spread = 0.24 * k + 0.05 * n, .raise = 24 * k + 12 * n, .bend = -4 * n});
      p.tail({.up = 7 * k - 9 * n});
      fan(p, 26 * k);
      p.blink(max(0.45 * n, blinks(t, 2.6)));
    }, {.into = "Idle", .marks = {{"call", 0.46}, {"long", 1.68}}})},
    {"TalkBack", clip("Talk back", "tricks", 6.4, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // it listens to you with its head laid over; thinks; says it, with a nod for each word; and waits for what that was worth
      const double hear = hold(t, 0.2, 0.42, 1.7, 1.86), k = hold(t, 1.8, 2.05, 3.9, 4.2), wait = hold(t, 4.3, 4.45, 5.7, 6.0);
      double say = 0;
      for (double w : {2.2, 2.5, 2.95, 3.22, 3.5}) say += hold(t, w - 0.07, w, w + (w == 3.5 ? 0.28 : 0.09), w + (w == 3.5 ? 0.42 : 0.2));
      p.up += 5 * k - 3 * hear;
      p.y += 0.03 * k - 0.04 * say;
      gaze(p, a, {.up = 8 * k - 9 * say + 6 * wait, .left = 16 * hear - 14 * wait, .tilt = 38 * hold(t, 0.2, 0.42, 1.0, 1.12) - 32 * hold(t, 1.0, 1.14, 1.7, 1.86) + 24 * wait}, {.up = 0.08 * k, .ahead = 0.16 * hear + 0.1 * say + 0.12 * wait, .keep = 0.3});
      p.jaw(17 * say + 2 * hold(t, 1.9, 2.0, 2.05, 2.12));
      swell(p, {.throat = 0.3 * k + 0.6 * say});
      crested(p, 0.5 * hear + 0.35 * say + 0.9 * wait);
      wings(p, a, {.raise = 5 * say + 9 * hold(t, 4.9, 5.0, 5.05, 5.2)});
      p.tail({.up = -4 * say, .left = 7 * ring(t - 5.05, 5, 0.6)});
      over(p, a, 0.35 * hear - 0.3 * wait);
      p.blink(blinks(t, 0.46, 1.16, 1.95, 4.4, 5.4));
    }, {.into = "Idle", .marks = {{"say", 2.2}, {"last", 3.5}}})},
    {"Dance", clip("Dance to the music", "tricks", 2.4, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // four beats: the head goes down on every one, the feet take them in turn, and on the last it throws its head round
      const double beatAt = mod(u * 4, 1), down = 0.5 + 0.5 * cos(TAU * beatAt), s = wave(u * 2 + 0.25), l = max(0.0, wave(u * 2 - 0.02)), r = max(0.0, -wave(u * 2 - 0.02)), swing = wave(u);
      over(p, a, -0.8 * wave(u * 2));
      p.y -= 0.05 + 0.13 * down;
      p.up += 7 - 9 * down;
      p.leg("L", {.up = 0.34 * l, .flat = 1 - min(1.0, l * 1.4), .curl = 40 * l}).leg("R", {.up = 0.34 * r, .flat = 1 - min(1.0, r * 1.4), .curl = 40 * r});
      toes(p, {.grip = 34 * l, .shut = 0.5 * l}, 'L');
      toes(p, {.grip = 34 * r, .shut = 0.5 * r}, 'R');
      gaze(p, a, {.up = 15 - 34 * down, .left = 24 * swing, .tilt = 15 * wave(u + 0.25)}, {.up = 0.3 - 0.75 * down, .ahead = 0.05 + 0.35 * down, .left = 0.25 * swing});
      crested(p, 0.75 + 0.3 * down);
      wings(p, a, {.spread = 0.1, .raise = 13 + 9 * down + 6 * s}, 'L');
      wings(p, a, {.spread = 0.1, .raise = 13 + 9 * down - 6 * s}, 'R');
      p.tail({.up = 9 * down, .left = 13 * swing});
      fan(p, 10 + 8 * down);
      p.jaw(7 * hold(u, 0.7, 0.75, 0.85, 0.92));
      p.blink(blinks(t, 1.2));
    }, {.marks = {{"beat", 0}}})},
    {"HangUpsideDown", HANG()},
    {"CrackNut", clip("Hold a nut and crack it", "eat", 6.4, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // the left foot is a hand: up with it to the bill, turned about, a bite with all of the head behind it; the bits fall
      const double up = hold(t, 0.15, 0.6, 5.5, 6.0), bite = hold(t, 1.0, 1.35, 1.75, 1.82) + hold(t, 2.3, 2.6, 3.1, 3.18), eat = hold(t, 3.4, 3.6, 5.1, 5.4), chew = eat * (0.5 + 0.5 * wave(t * 3)), crack = ring(t - 1.8, 6, 0.3) * (t > 1.8 ? 1 : 0) + ring(t - 3.16, 6, 0.3) * (t > 3.16 ? 1 : 0), turned = 7 * wave(t * 1.4) * (1 - min(1.0, bite)) * up;
      over(p, a, -0.95 * up);
      p.y -= 0.07 * up;
      p.up -= 7 * up;
      dangling(p, "L", up, {118 + 3 * crack, 88 + turned, 158 + 6 * bite + turned, 112 + 2 * turned}, -14);
      toes(p, {.grip = 44 * up}, 'L');
      gaze(p, a, {.up = -46 * up - 6 * bite + 5 * chew, .left = 10 * up, .tilt = 12 * wave(t * 0.62) * up}, {.up = -0.5 * up - 0.05 * bite, .ahead = 0.02 * up + 0.08 * bite, .left = 0.3 * up});
      p.jaw(22 * hold(t, 0.7, 0.95, 1.1, 1.4) + 9 * hold(t, 1.3, 1.4, 1.7, 1.8) + 20 * hold(t, 2.05, 2.25, 2.35, 2.65) + 9 * hold(t, 2.6, 2.7, 3.05, 3.16) + 10 * chew);
      p.roll += 1.2 * bite * wave(t * 9);
      crested(p, 0.25 * up + 0.4 * max(0.0, crack));
      p.tail({.up = 3 * wave(u * 3)});
      p.blink(max(0.55 * bite, blinks(t, 0.6, 1.84, 3.2, 4.4)));
    }, {.marks = {{"crack", 1.8}, {"crack2", 3.16}}})},
    {"ClimbWithBill", clip("Climb with its bill", "tricks", 3.2, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      p.through = true;
      // three hands: the bill takes hold over its head, the neck pulls, and the feet walk up after it, one and then the other
      const double slope = birdOf(p.skel).slope, reachUp = hold(t, 0.1, 0.7, 0.75, 1.9), on = hold(t, 0.72, 0.8, 1.9, 2.05), pull = hold(t, 0.85, 1.7, 1.8, 3.1), a1 = sin(PI * clamp((t - 1.5) / 0.6, 0, 1)), b1 = sin(PI * clamp((t - 2.2) / 0.6, 0, 1));
      p.up += 76 - slope + 5 * reachUp;
      p.y += 0.4 + 0.24 * pull;
      p.x += 0.05 * (a1 - b1);
      p.roll += 4 * (b1 - a1);
      const double low = 30 * pull;
      dangling(p, "L", 1, {62 - low * (1 - a1) + 26 * a1, 4 - low * 0.6 + 16 * a1, 70, 170}, 9);
      dangling(p, "R", 1, {62 - low * (1 - b1) + 26 * b1, 4 - low * 0.6 + 16 * b1, 70, 170}, 9);
      toes(p, {.grip = 26 - 46 * a1}, 'L');
      toes(p, {.grip = 26 - 46 * b1}, 'R');
      gaze(p, a, {.up = 36 * reachUp - 22 * pull, .tilt = 6 * wave(u)}, {.up = 0.5 * reachUp - 0.55 * pull, .ahead = 0.25 * reachUp + 0.24 * pull});
      p.jaw(30 * hold(t, 0.2, 0.6, 0.66, 0.8) + 7 * on);
      p.tail({.up = -22 + 5 * wave(u)});
      wings(p, a, {.spread = 0.05, .raise = 6 + 5 * (a1 + b1)});
      p.blink(blinks(t, 0.76, 2.1));
    }, {.marks = {{"bite", 0.74}}})},
    {"Alert", upon("Alert", [](APose& p) { crested(p, 0.9); })},
    {"Happy", upon("Happy", [](APose& p) { crested(p, 0.7); })},
    {"Threaten", upon("Threaten", [](APose& p) { crested(p, 1); })},
    {"Scared", upon("Scared", [](APose& p) { crested(p, -0.5); })},
    {"PuffUp", PASTIMES().at("PuffUp")},
    {"Bathe", PASTIMES().at("Bathe")},
  }));
  for (const char* name : {"Soar", "Hop", "Swim"}) all[name] = std::nullopt;
  all.take(SHUFFLE());
  const AnimalClip& perch = *PERCHED().at("Perch");
  all["Perch"] = perch.with({.fn = [fn = perch.fn](APose& p, double t, double u, const ClipContext& a) {
    fn(p, t, u, a);
    toes(p, {.grip = -8});
    hangs(p, a);
    crested(p, 0.6 * hold(t, 2.6, 2.75, 3.3, 3.9));
  }});
  return hinged(all);
}
/** What only some of them do. */
namespace own {
OwnClips raise() {
  return alive({
    {"RaiseCrest", clip("Raise its crest", "tricks", 4.4, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // up it goes, and the whole bird with it; a bow to the left, a bow to the right, and down again feather by feather
      const double k = hold(t, 0.3, 0.55, 3.4, 4.1), bows = hold(t, 1.0, 1.25, 1.35, 1.65) - hold(t, 2.0, 2.25, 2.35, 2.65), b = abs(bows);
      p.up += 10 * k - 15 * b;
      p.y += 0.04 * k - 0.1 * b;
      over(p, a, 0.5 * bows);
      gaze(p, a, {.up = 6 * k - 13 * b, .left = 26 * bows + darts(t, {{0, 0}, {2.9, -10}, {3.5, 0}}, 0.12), .tilt = 10 * bows}, {.up = 0.2 * k - 0.3 * b, .ahead = 0.2 * b, .left = 0.2 * bows});
      crested(p, 1.15 * k + 0.08 * k * wave(t * 5));
      swell(p, {.throat = 0.3 * k, .breast = 0.4 * k});
      wings(p, a, {.spread = 0.12 * k + 0.24 * b, .raise = 13 * k + 24 * b});
      fan(p, 10 * k + 24 * b);
      p.tail({.up = 6 * k});
      p.jaw(13 * hold(t, 2.95, 3.05, 3.15, 3.3));
      p.breathe(u * 2, 0.6);
      p.blink(blinks(t, 0.32, 1.7, 3.0));
    })},
  });
}
OwnClips cockatoo() { return hinged(raise()); }
OwnClips cockatiel() {
  OwnClips all = raise();
  all["Call"] = alive(sing("Whistle", 3.6, {{0.4, 0.24, 0.4}, {0.82, 0.4, 1}, {1.5, 0.16, 0.5}, {1.8, 0.16, 0.7}, {2.1, 0.55, 1}}, {.up = 9, .wide = 17, .jerk = 1.2, .crest = 40}));
  return hinged(all);
}
OwnClips budgie() {
  return hinged(alive({
    {"Call", sing("Chatter", 4.2, {{0.35, 0.08, 0.4}, {0.52, 0.08, 0.7}, {0.7, 0.08, 0.3}, {0.9, 0.5, 0.6, 9}, {1.65, 0.08, 0.8}, {1.82, 0.08, 0.3}, {2.0, 0.08, 0.9}, {2.2, 0.9, 0.5, 8}, {3.35, 0.12, 1}}, {.up = 6, .wide = 19, .sway = 16, .jerk = 1.1})},
  }));
}
OwnClips lovebird() {
  return hinged(alive({
    {"Call", sing("Chirp", 2.4, {{0.35, 0.1, 0.6}, {0.7, 0.1, 0.7}, {1.05, 0.1, 0.6}, {1.4, 0.18, 0.9}}, {.up = 7, .wide = 22, .tail = 13, .jerk = 1.7})},
    {"Cuddle", clip("Lean on its other half", "feel", 5, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // over to its left, until there is somebody; a nibble at a neck, and its eyes shut
      const double k = 0.86 + 0.14 * wave(u), nib = hold(t, 1.2, 1.5, 2.6, 2.9);
      over(p, a, 0.8);
      p.y -= 0.16;
      p.roll -= 13 * k;
      swell(p, {.breast = 0.6, .belly = 0.6});
      gaze(p, a, {.up = -8 + 7 * nib * wave(t * 3), .left = 34 + 14 * nib, .tilt = 26 + 9 * wave(u)}, {.up = -0.18, .left = 0.5});
      p.jaw(nib * (5 + 5 * wave(t * 5)));
      wings(p, a, {.raise = 4}, 'R');
      wings(p, a, {.spread = 0.05, .raise = 11}, 'L');
      p.breathe(u * 2, 1.2);
      p.blink(max(0.55, hold(t, 3, 3.3, 4.5, 4.9)));
    })},
  }));
}
/** It does not fly: it thinks it does, from the top of a tree, once. */
OwnClips ground() {
  OwnClips all;
  for (const char* name : {"Fly", "Glide", "TakeOff", "Land", "HangUpsideDown", "Perch"}) all[name] = std::nullopt;
  all["Call"] = alive(clip("Boom", "voice", 5, false, [](APose& p, double t, double, const ClipContext& a) {
    carried(p, a);
    // it fills itself with air until it is round, and lets it out in a note that is felt more than heard; and again
    const double fill = keys(t, {{0, 0}, {1.0, 1}, {1.4, 0.75}, {2.0, 1.05}, {2.4, 0.8}, {3.0, 1.1}, {3.5, 0.85}, {4.6, 0}}), boom = hold(t, 1.02, 1.14, 1.3, 1.5) + hold(t, 2.02, 2.14, 2.3, 2.5) + hold(t, 3.02, 3.14, 3.4, 3.6);
    p.y -= 0.16 * min(1.0, fill);
    p.up += 6 * fill - 9 * boom;
    swell(p, {.throat = 0.7 * fill + 0.4 * boom, .breast = 1.3 * fill, .belly = 0.8 * fill});
    gaze(p, a, {.up = -26 * fill + 9 * boom}, {.up = -0.2 * fill, .ahead = 0.1 * fill});
    wings(p, a, {.spread = 0.14 * fill, .raise = 22 * fill + 4 * boom});
    p.roll += 1.2 * boom * wave(t * 9);
    fan(p, 16 * fill);
    p.blink(max(0.6 * boom, blinks(t, 0.5, 4.5)));
  }, {.into = "Idle", .marks = {{"call", 1.08}}}));
  return hinged(all);
}
OwnClips toucan() {
  OwnClips all = alive({
    {"Call", clip("Croak", "voice", 3.6, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // the bill is thrown up and brought down, and croaks on the way, from one side to the other
      const double k = hold(t, 0.1, 0.35, 2.9, 3.3);
      double up = 0, open = 0, side = 0, to = 1;
      for (double b : {0.5, 1.15, 1.8, 2.45}) {
        up += hold(t, b - 0.14, b + 0.06, b + 0.14, b + 0.4);
        open += hold(t, b - 0.05, b + 0.02, b + 0.2, b + 0.3);
        side += to * hold(t, b - 0.2, b, b + 0.2, b + 0.42);
        to = -to;
      }
      p.up += 4 * k + 4 * up;
      p.y -= 0.05 * k - 0.03 * up;
      gaze(p, a, {.up = 34 * up - 6 * k, .left = 22 * side, .tilt = 6 * side}, {.up = 0.12 * up, .ahead = 0.08 * k});
      p.jaw(20 * open);
      swell(p, {.throat = 0.3 * k + 0.6 * open});
      p.tail({.up = 26 * up});
      wings(p, a, {.raise = 5 * up});
      p.blink(max(0.3 * open, blinks(t, 3.1)));
    }, {.into = "Idle", .marks = {{"call", 0.5}}})},
    {"TossBerry", clip("Toss a berry and catch it", "eat", 3.4, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // it cannot reach its own throat with a bill like that: so it throws
      const double pick = hold(t, 0.1, 0.45, 0.6, 0.85), wind = hold(t, 0.95, 1.15, 1.2, 1.32), toss = hold(t, 1.22, 1.36, 1.85, 2.1), caught = hold(t, 1.72, 1.78, 1.84, 1.95), gulp = hold(t, 2.2, 2.32, 2.4, 2.6);
      p.up += -13 * pick - 6 * wind + 9 * toss;
      p.y += -0.08 * wind + 0.05 * toss;
      gaze(p, a, {.up = -34 * pick - 16 * wind + 48 * toss + 8 * gulp}, {.up = -0.2 * pick - 0.1 * wind + 0.2 * toss + 0.12 * caught, .ahead = 0.3 * pick});
      p.jaw(16 * hold(t, 0.2, 0.4, 0.44, 0.56) + 3 * hold(t, 0.5, 0.6, 1.2, 1.3) + 26 * hold(t, 1.26, 1.36, 1.72, 1.8) + 9 * gulp);
      swell(p, {.throat = gulp + 0.4 * caught});
      wings(p, a, {.raise = 7 * toss});
      p.tail({.up = 10 * toss - 6 * wind});
      p.blink(blinks(t, 0.5, 1.8, 2.8));
    }, {.into = "Idle", .marks = {{"pick", 0.46}, {"toss", 1.3}, {"catch", 1.76}}})},
  });
  all["CrackNut"] = std::nullopt;
  return hinged(all);
}
OwnClips hornbill() { return {{"CrackNut", std::nullopt}, {"HangUpsideDown", std::nullopt}, {"ClimbWithBill", std::nullopt}, {"Dance", std::nullopt}}; }
}  // namespace own

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
void tricorne(Kit& k) {
  crush(k);
  const OnHead h = onHead(k, 0.62, {.ahead = -0.1, .up = -0.24, .tilt = -7, .roll = 9});
  const double r = h.r;
  const Skin& s = h.s;
  const HatSpace& P = h.P;
  // the brim comes out in three corners and is turned up between them; `f` from the crown to its edge, `t` its thickness
  const auto brim = [](double a, double f, double t = 0) {
    const double c = 0.5 + 0.5 * cos(3 * a), up = pow(1 - c, 0.7), e = 1.0 + f * lerp(0.2, 1.05, c * c) + 0.16 * f * f * up, y = f * lerp(0.2, 1.0, up) + 0.05 * sin(f * 3) * c;
    return Vec3(sin(a) * (e - t * up), y + t * (1 - 0.6 * up), cos(a) * (e - t * up));
  };
  const auto on = [&](const Vec3& p) { return P(p.x, p.y, p.z); };
  lathe(k.sink("felt"), {{1.0, 0.0}, {1.02, 0.3}, {0.97, 0.62}, {0.8, 0.86}, {0.45, 0.98}, {0.001, 1.0}}, h.m, s, {.cols = k.n(30)});
  constexpr int n = 6;
  // (out along its underside and back over the top)
  const auto row = [](int i) { return i <= n ? V2{double(i) / n, 0} : V2{(2 * n + 1 - i) / double(n), 0.09}; };
  lathe(k.sink("felt"), filled(2 * n + 2, [&](int i) { return V2{1 + row(i)[0], row(i)[1]}; }), h.m, s, {.cols = k.n(54), .warp = [&](Vec3& p, double, int i) { p.copy(brim(atan2(p.x, p.z), row(i)[0], row(i)[1])); }});
  loop(k, "braid", filled(72, [&](int i) { return on(brim((i / 72.0) * TAU, 1.0, 0.045)); }), r * 0.075, s, 6);
  loop(k, "braid", hoop(P, 1.03, 0.14), Girth(r * 0.03, r * 0.08), s);
  // the loop and the button that hold the brim up on its left, and the plume behind them
  const double a = TAU / 6;
  const List<Vec3> q{on(brim(a, 0.98, -0.06)), on(brim(a, 0.7, -0.06)), on(brim(a, 0.42, -0.06))};
  const Vec3 o = P(sin(a) * 3, 0.6, cos(a) * 3).sub(P(0, 0.6, 0)).normalize();
  band(k, "braid", q, {o, o, o}, r * 0.16, r * 0.035, s);
  k.bead("button", q[2].clone().addScaledVector(o, r * 0.05), {r * 0.13, r * 0.13, r * 0.07}, s, {.rows = 6, .cols = 12, .turn = facing(o)});
  const Vec3 root = P(sin(a) * 1.06, 0.55, cos(a) * 1.0), zero = P(0, 0, 0);
  for (int i = 0; i < 15; i++) {
    const double f = i / 14.0;
    const int w = i % 3 - 1;
    k.lock(root.clone().add(P(-0.05 * w, 0.05 * f, -0.1 * f).sub(zero)), P(0.24 + 0.2 * w, 1.1 - 0.35 * f, -0.75 - 0.7 * f).sub(zero).normalize(), {.len = r * lerp(2.3, 1.5, f), .wide = r * 0.15, .thick = 0.45, .droop = 0.34, .skin = s, .points = 6, .sink = "plume", .belly = 0.62});
  }
}

void bandana(Kit& k) {
  const double R = k.need("hat").r;
  const EyeAt eye = eyeOf(k);
  const double brow = 58 + clamp((k.need("hat").at[1] - eye.e.y - 1.0 * R) * 40 / R, -8, 14);
  const Cap c = cap(k, "scarf", {.low = [=](double a) { return lerp(brow - 4, 104, smoothstep(62, 160, abs(a))) - 7 * (1 - smoothstep(0, 40, abs(a))); }, .off = R * 0.05, .thick = R * 0.05, .stiff = 3, .rows = 16, .warp = [=](Vec3& p, double a, double t) { p.y += R * 0.012 * sin(a * 0.12) * smoothstep(20, 60, t); }});
  rimOfCap(k, "hem", c, Girth(R * 0.05, R * 0.085), 2);
  // spots in rings, every second ring between those of the last
  struct Spots { double t; int n; double o; };
  for (const Spots& s : {Spots{14, 5, 0}, Spots{32, 9, 20}, Spots{50, 13, 6}, Spots{68, 13, 20}, Spots{86, 13, 6}}) for (int i = 0; i < s.n; i++) {
    const double a = (double(i) / s.n) * 360 + s.o;
    if (s.t > c.low(a) - 8) continue;
    const RingPoint q = c.on(a, s.t, -R * 0.012);
    k.bead("spot", q.p, {R * 0.085, R * 0.085, R * 0.022}, c.s, {.rows = 5, .cols = 10, .turn = facing(q.n)});
  }
  // the folds run to the knot, and out of it come two tails and an ear of the cloth
  const RingPoint at = c.on(172, 99);
  const Vec3 kn = at.p.clone().addScaledVector(at.n, R * 0.1);
  for (const auto& [a, t] : {V2{140, 84}, V2{152, 70}, V2{176, 64}, V2{200, 72}, V2{212, 86}}) {
    const RingPoint q0 = c.on(a, t);
    const RingPoint q1 = c.on(lerp(a, 172, 0.55), lerp(t, 99, 0.5), R * 0.02);
    k.cord("scarf", {q0.p, q1.p, kn}, Girth(R * 0.035, R * 0.05), c.s, {.cols = 6});
  }
  k.bead("scarf", kn, {R * 0.19, R * 0.16, R * 0.15}, c.s, {.rows = 8, .cols = 12, .warp = [](Vec3& p) { p.x *= 1 - 0.16 * cos(p.y * 5); }});
  for (const auto& [x, y, z, l] : {V4{0.5, -0.9, -0.75, 1.5}, V4{-0.45, -1, -0.5, 1.15}, V4{0.9, 0.35, -0.55, 0.6}}) {
    const Vec3 d = Vec3(x, y, z).normalize(), side(0.3, 0.2, -1);
    Pts pts;
    for (double f : {0.0, 0.3, 0.62, 1.0}) pts.push_back(kn.clone().addScaledVector(d, R * l * f).add(Vec3(R * 0.06 * sin(f * 6 + x * 4), R * 0.14 * f * (1 - f) * 4 * (y < 0 ? 0.6 : 0.2), -R * 0.1 * f)));
    const Curve line = curve(pts);
    band(k, "scarf", filled(9, [&](int i) { return line(i / 8.0); }), filled(9, [&](int i) { return Vec3(side.clone().add(Vec3(0.3 * sin(i), 0, 0))); }), [&](double f) { return R * (0.12 + 0.36 * sin(PI * min(0.75, f * 0.8)) * (1 - 0.35 * f * f)); }, R * 0.045, c.s);
  }
}

void eyepatch(Kit& k) {
  const EyeAt eye = eyeOf(k);
  const Vec3 &e = eye.e, &n = eye.n;
  const double r = eye.r, R = k.need("hat").r, size = r * 1.42, d = r * 1.35;
  const Skin s = k.on("Head");
  // the strap goes by over the beak and up over the other eye
  const Vec3 c(0, e.y + d - R * 0.35 * 0.3, e.z - R * 0.35), z = Vec3(d / e.x, 1, -0.3).normalize();
  const List<RingPoint> strap = k.strap("strap", c, z, {.wide = R * 0.12, .thick = R * 0.045, .off = R * 0.02, .cols = 40, .skin = [=](const Vec3&) { return s; }});
  press(k, [&](const Vec3& p, std::string_view) { return std::ranges::any_of(strap, [&](const RingPoint& q) { return q.p.distanceToSquared(p) < pow(R * 0.16, 2); }) ? 1.0 : -1.0; }, {"body", "hackle", "crest", "ruff"});
  // it stands off as far as the eye and its rim do
  double lift = r * 0.62;
  const Mat4 flat = upright(e, n);
  for (const auto& [a, b] : {V2{0, 0}, V2{1, 0}, V2{-1, 0}, V2{0, 1}, V2{0, -1}}) {
    const Vec3 q = Vec3(a * size * 0.7, 0, b * size * 0.7).applyMatrix4(flat);
    const Opt<Vec3> h = k.flesh.hit(q.clone().addScaledVector(n, -r), n, 0.3);
    lift = max(lift, h ? h->clone().sub(q).dot(n) : 0.0);
  }
  const Mat4 m = upright(e.clone().addScaledVector(n, min(lift, r * 1.1)), n, size, Vec3(0, -1, 0));
  // like a shield: straight above, pointed below, and bulged over the eye
  const auto shield = [](Vec3& p) {
    const double a = atan2(p.x, p.z), g = 0.9 + 0.16 * pow(max(0.0, cos(a)), 3) - 0.05 * max(0.0, cos(a + PI));
    p.x *= g;
    p.z *= g * 1.04;
  };
  const auto at = [&](double w, double e, double y) { Vec3 p(sin(w) * e, y, cos(w) * e); shield(p); return Vec3(p.applyMatrix4(m)); };
  lathe(k.sink("patch"), {{0.86, -0.32}, {1.0, -0.2}, {1.02, -0.1}, {0.94, 0.02}, {0.72, 0.15}, {0.4, 0.24}, {0.001, 0.27}}, m, s, {.cols = k.n(28), .warp = shield});
  loop(k, "patch", filled(30, [&](int i) { return at((i / 30.0) * TAU, 1, -0.1); }), size * 0.075, s);
  for (int i = 0; i < 18; i++) {
    const double w = ((i + 0.5) / 18) * TAU;
    k.cord("stitch", {at(w - 0.09, 0.82, 0.12), at(w, 0.82, 0.12), at(w + 0.09, 0.82, 0.12)}, size * 0.026, s, {.cols = 5});
  }
}

void headphones(Kit& k) {
  const EyeAt eye = eyeOf(k);
  const double r = eye.r, R = k.need("hat").r, size = r * 1.12;
  const Skin s = k.on("Head");
  const Vec3 c(0, eye.e.y - r * 0.2, eye.e.z - r * 1.95);
  const auto hit = [&](double w) {
    const Vec3 d = Vec3(cos(w), sin(w), 0.22 * sin(w)).normalize();
    return RingPoint{k.flesh.hit(c, d, 0.5).value_or(c.clone().addScaledVector(d, R)), d};
  };
  // the band stands a little off the crown and is stiff
  const List<RingPoint> arc = filled(25, [&](int i) { return hit((i / 24.0) * PI); });
  List<double> far = mapped(arc, [&](const RingPoint& q) { return q.p.distanceTo(c); });
  for (int n = 0; n < 6; n++) for (int i = 0; i < 25; i++) far[i] = max(far[i], (far[max(0, i - 1)] + far[min(24, i + 1)]) / 2);
  const List<Vec3> line = filled(25, [&](int i) { return Vec3(c.clone().addScaledVector(arc[i].n, far[i] + R * 0.09)); }), out = mapped(arc, [](const RingPoint& q) { return q.n; });
  press(k, [&](const Vec3& p, std::string_view) { return std::ranges::any_of(line, [&](const Vec3& q) { return q.distanceToSquared(p) < pow(R * 0.2, 2); }) ? 1.0 : -1.0; }, {"body", "hackle", "crest", "ruff"});
  band(k, "band", line, out, R * 0.2, R * 0.05, s);
  band(k, "pad", filled(11, [&](int i) { return Vec3(line[i + 7].clone().addScaledVector(out[i + 7], -R * 0.075)); }), filled(11, [&](int i) { return out[i + 7]; }), R * 0.26, R * 0.08, s);
  k.sides([&](int g) {
    const RingPoint q = hit(0);
    const Vec3 n = Vec3(q.n.x * g, 0.05, -0.06).normalize(), p(q.p.x * g, q.p.y, q.p.z);
    const Mat4 m = upright(p.clone().addScaledVector(n, -size * 0.1), n, size);
    lathe(k.sink("pad"), {{0.7, -0.2}, {0.98, -0.12}, {1.12, 0.1}, {1.1, 0.32}, {0.92, 0.42}}, m, s, {.cols = k.n(24)});
    lathe(k.sink("shell"), {{0.98, 0.32}, {1.04, 0.42}, {1.02, 0.6}, {0.86, 0.8}, {0.5, 0.88}, {0.001, 0.9}}, m, s, {.cols = k.n(24)});
    loop(k, "ring", circle(p.clone().addScaledVector(n, size * 0.52), n, size * 1.03, 28), size * 0.055, s);
    k.bead("ring", p.clone().addScaledVector(n, size * 0.78), {size * 0.3, size * 0.3, size * 0.09}, s, {.rows = 6, .cols = 14, .turn = facing(n)});
    // the fork that holds it, up to the band
    const Vec3& b = line[g > 0 ? 1 : 23];
    k.cord("ring", {p.clone().addScaledVector(n, size * 0.55).add(Vec3(0, size * 0.98, 0)), b.clone().lerp(p, 0.2).addScaledVector(n, size * 0.28).add(Vec3(0, size * 0.55, 0)), line[g > 0 ? 3 : 21]}, size * 0.08, s, {.cols = 6});
  });
}

void beads(Kit& k) {
  const NeckRing a = neckRing(k, 0.12, 0.35);
  const List<Vec3> pts = mapped(k.ring(a.at, a.ahead, 40, a.r * 0.1), [](const RingPoint& q) { return q.p; });
  const double each = a.r * 0.2;
  const auto& S = k.trunkAt;
  double round_ = 0;
  int i0 = 0;
  for (int i = 0; i < 40; i++) {
    round_ += pts[i].distanceTo(pts[(i + 1) % 40]);
    if (pts[i].z > pts[i0].z) i0 = i;
  }
  const Vec3& front = pts[i0];
  const int n = int(round(round_ / (each * 2.02)));
  const List<Vec3> at = strung(filled(40, [&](int i) { return pts[(i0 + i) % 40]; }), n);
  const Str cols[] = {"red", "yellow", "blue", "green"};
  loop(k, "string", pts, a.r * 0.035, S, 5);
  k.press(pts, each * 1.3);
  for (int i = 1; i < n; i++) {
    const Vec3 &p = at[i], d = at[(i + 1) % n].clone().sub(at[i - 1]).normalize();
    const Mat4 m = upright(p, d, each);
    if (i % 2) { lathe(k.sink(cols[i % 4]), {{0.2, -0.86}, {0.62, -0.8}, {0.96, -0.36}, {1.0, 0}, {0.96, 0.36}, {0.62, 0.8}, {0.2, 0.86}}, m, S(p), {.cols = 14}); continue; }
    lathe(k.sink(cols[(i / 2) % 4]), {{0.2, -0.7}, {0.72, -0.7}, {0.8, -0.6}, {0.8, 0.6}, {0.72, 0.7}, {0.2, 0.7}}, m, S(p), {.cols = 12});
    loop(k, cols[(i / 2 + 1) % 4], circle(p, d, each * 0.82, 14), each * 0.13, S(p), 5);
  }
  // the bell in front, with a slit and its two holes
  const Skin s = S(front);
  const double b = each * 1.25;
  const Vec3 w = front.clone().add(Vec3(0, -b * 1.15, b * 0.2));
  loop(k, "bell", filled(12, [&](int i) { return Vec3(w.clone().add(Vec3(cos((i / 12.0) * TAU) * b * 0.3, b * (1.16 + 0.3 * sin((i / 12.0) * TAU)), 0))); }), b * 0.09, s, 5);
  k.bead("bell", w, b, s, {.rows = 11, .cols = 18});
  loop(k, "bell", circle(w, Vec3(0, 1, 0), b * 1.02, 24), b * 0.1, s, 6);
  const auto on = [&](double x, double y) { return Vec3(w.clone().addScaledVector(Vec3(x, y, 1).normalize(), b * 0.99)); };
  k.cord("string", {on(-0.7, -0.55), on(-0.35, -0.55), on(0, -0.55), on(0.35, -0.55), on(0.7, -0.55)}, b * 0.09, s, {.cols = 5});
  for (double x : {-0.78, 0.78}) k.bead("string", on(x, -0.55), b * 0.17, s, {.rows = 5, .cols = 8});
}

void cracker(Kit& k) {
  const InBill b = inBill(k, 0.62);
  const double R = b.r * 0.62;
  const Skin& s = b.s;
  const Vec3 c = b.at.clone().addScaledVector(b.out, R * 0.62).addScaledVector(b.up, -R * 0.3);
  const Mat4 m = upright(c, Vec3(0.94, 0.1, 0.3), R, b.out);
  // a corner is gone already; `bitten` goes round it
  const auto bitten = [](Vec3& p) {
    const double a = atan2(p.x, p.z), e = hypot(p.x, p.z), g = (1 + 0.035 * cos(a * 16)) * (1 - 0.42 * exp(-pow((a - 0.5) / 0.3, 2)) * (0.8 + 0.2 * cos(a * 22)));
    if (e > 0.5) p.x *= g, p.z *= g;
  };
  lathe(k.sink("biscuit"), {{0.001, -0.11}, {0.6, -0.11}, {0.9, -0.12}, {1.0, -0.06}, {1.0, 0.06}, {0.9, 0.12}, {0.6, 0.11}, {0.001, 0.11}}, m, s, {.cols = k.n(48), .warp = bitten});
  for (double y : {-0.115, 0.115}) loop(k, "crust", filled(48, [&](int i) { Vec3 p(sin((i / 48.0) * TAU) * 0.93, y, cos((i / 48.0) * TAU) * 0.93); bitten(p); return p.applyMatrix4(m); }), R * 0.045, s, 5);
  struct Holes { double e; int n; };
  for (double y : {-0.115, 0.115}) for (const Holes& h : {Holes{0, 1}, Holes{0.34, 6}, Holes{0.66, 10}}) for (int i = 0; i < h.n; i++) {
    const double a = (double(i) / h.n) * TAU + 1.2;
    Vec3 p(sin(a) * h.e, y, cos(a) * h.e);
    if (h.e > 0.5 && abs(atan2(p.x, p.z) - 0.5) < 0.55) continue;
    k.bead("hole", p.applyMatrix4(m), R * 0.05, s, {.rows = 4, .cols = 7});
  }
}

List<WearDef> wardrobe() {
  return {
    {.id = "parrot-tricorne", .label = "Tiny tricorne", .about = "Black felt, gold braid, a red plume. The captain's, washed too hot.", .slot = "head",
     .channels = {{"felt", made("felt", "#2d2a33")}, {"braid", made("braid", "#d9ab45")}, {"button", made("metal", "#e2b64e")}, {"plume", made("hair", "#c23a2e")}}, .for_ = KIN(), .build = tricorne},
    {.id = "parrot-bandana", .label = "Pirate's head scarf", .about = "Red with white spots, tied at the back in a knot no one else can open. It can, with its bill.", .slot = "head",
     .channels = {{"scarf", made("cloth", "#b8322c")}, {"spot", made("cloth", "#f4ead6")}, {"hem", made("cloth", "#8f2320")}}, .for_ = KIN(), .build = bandana},
    {.id = "parrot-eyepatch", .label = "Eyepatch", .about = "There is nothing wrong with the eye. It is for below deck.", .slot = "face",
     .channels = {{"patch", made("leather", "#29262b")}, {"strap", made("leather", "#3b2c28")}, {"stitch", made("braid", "#c9b48a")}}, .for_ = KIN(), .build = eyepatch},
    {.id = "parrot-headphones", .label = "Headphones", .about = "Padded, and turned up. It now knows the whole record, and so will you.", .slot = "face",
     .channels = {{"band", made("plastic", "#2f333c")}, {"shell", made("plastic", "#e0503a")}, {"pad", made("leather", "#25262c")}, {"ring", made("metal", "#cfd3d8")}}, .for_ = KIN(), .build = headphones},
    {.id = "parrot-beads", .label = "Beads and a bell", .about = "Eleven painted beads and a bell on a string. It was a toy for ten minutes, and has been jewellery since.", .slot = "neck",
     .channels = {{"red", made("plastic", "#d8433a")}, {"yellow", made("plastic", "#efb934")}, {"blue", made("plastic", "#3f86c4")}, {"green", made("plastic", "#4f9a55")}, {"bell", made("metal", "#dcae48")}, {"string", made("leather", "#5b4330")}}, .for_ = KIN(), .build = beads},
    {.id = "parrot-cracker", .label = "A cracker", .about = "It did not ask for one. It has never, in its life, asked for one.", .slot = "face",
     .channels = {{"biscuit", made("straw", "#d9a45c")}, {"crust", made("straw", "#b57a3a")}, {"hole", made("leather", "#8a5a2c")}}, .for_ = {"parrot"}, .build = cracker},
  };
}

// ---- the animal ------------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const Build& B = buildOf(t);
  const double hs = headOf(t);
  const BirdJoints& j = loc(t).j;
  const auto [ry, rz] = rootOf(t);
  Skel s = sitter(j, B.ways, B, hs);
  // the upper half of the bill has a hinge of its own on the forehead
  s.bone("Bill", "Head", {0, j.head[0] + (ry + 0.05 * t.body["deep"] * t.body["beak"]) * hs, j.head[1] + (rz - 0.012) * hs});
  if (t.options["crest"] != "none") s.bone("Crest", "Head", {0, j.head[0] + 0.175 * hs, j.head[1] + 0.05 * hs});
  if (t.options["crest"] == "wisp") dangle(s, {{"Crest", 0.3}});
  return s;
}

void paint(Spot& p, const Cs& c, const Traits& t) {
  if ((p.part == "shank" || p.part == "toe") && p.on.empty()) {
    scales(p, c["legs"], c["scale"], 0.024);
    p.on = "skin";
    return;
  }
  if (const Horn* h = horn(p)) return paintBill(p, *h, c, t);
  const Coat coat = COATS().at(t.pattern);
  const Barb* b = barb(p);
  Loc& l = loc(t).at(p);
  if (p.on == "lid") {
    l.ey = 0, l.ez = 0.03;
    p.on = "";
    coat(p, c, l, nullptr);
    p.on = "lid";
    return void(p.tone(0.88));
  }
  if (!b) {
    constexpr double e = 0.011;
    l.y += (noise(p.x, p.y, p.z, 0.03, 3) - 0.5) * e;
    l.z += (noise(p.x, p.y, p.z, 0.03, 9) - 0.5) * e;
  }
  coat(p, c, l, b);
  if (b) finish(p, *b, c["sheen"], 1);
}

using HeadPlace = Fn<V3(double x, double y, double z)>;
/** A cockatoo's: long feathers in two rows from the forehead back, curled up and ahead at their ends; `Crest` lays them down and opens them. */
void fanCrest(Kit& k, const HeadPlace& h, double hs) {
  const double c = k.b("crest") * hs;
  crest(k, {.from = h(0, 0.186, 0.108), .to = h(0, 0.198, -0.02), .len = [=](double f) { return (0.16 + 0.1 * sin(PI * (0.1 + 0.75 * f))) * c; }, .wide = 0.032 * hs, .n = 10, .lean = {116, 166}, .spread = 9, .tip = 0.5, .droop = -0.62});
}
/** A cockatiel's: a few thin ones, from the forehead up and back. A hornbill has the same, hanging, on its nape. */
void wisp(Kit& k, const HeadPlace& h, double hs, bool hook) {
  const double c = k.b("crest") * hs;
  if (hook) crest(k, {.from = h(0, 0.196, 0.09), .to = h(0, 0.198, 0.0), .len = [=](double f) { return (0.13 + 0.13 * sin(PI * (0.16 + 0.6 * f))) * c; }, .wide = 0.017 * hs, .n = 9, .lean = {112, 152}, .spread = 5, .tip = 0.8, .droop = -0.42});
  else crest(k, {.from = h(0, 0.17, -0.05), .to = h(0, 0.07, -0.1), .len = [=](double f) { return (0.13 + 0.04 * sin(f * 9)) * c; }, .wide = 0.015 * hs, .n = 11, .lean = {148, 196}, .spread = 16, .tip = 0.8, .droop = 0.25});
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const Build& B = buildOf(t);
  const double hs = headOf(t);
  const auto h = k.local("Head", hs);
  const Str& kind = t.options["bill"];
  const bool hook = kind == "hook", long_ = longTail(t);
  const YZ root = rootOf(t);
  const Size size = sizeOf(t);
  const double gl = size.l, gd = size.d;
  const V3 at = h(0, root[0], root[1]);
  k.eye({.at = k.j("LeftEye"), .r = (hook ? 0.0295 : 0.028) * hs, .dir = {1, 0.05, 0.42}, .iris = 0.86, .pupil = bigbill(t.options) ? 0.6 : 0.46, .lid = 14, .rim = 0.2, .glint = 0.3});
  Arched bill = scaled(billOf(kind), size);
  bill.at = at, bill.rows = hook ? 18 : 24;
  arched(k, bill);
  if (kind == "hornbill") {
    Arched casque = scaled(billOf("casque"), size);
    casque.at = at, casque.only = "casque", casque.bone = "Head", casque.rows = 20;
    arched(k, casque);
  }
  // the tongue: short, thick and dry in a hooked bill, a long leaf in the others
  const Skin J = k.on("Jaw");
  const auto q = [&](double u, double v) { return V3{0, at[1] + u * gd, at[2] + v * gl}; };
  if (hook) k.cord("tongue", {q(-0.045, -0.02), q(-0.036, 0.02), q(-0.03, 0.045), q(-0.032, 0.06)}, Girth(0.019 * gd, 0.028 * gd), J, {.cols = 10});
  else k.cord("tongue", {q(-0.03, 0), q(-0.022, 0.12), q(-0.02, 0.24), q(-0.03, 0.32)}, Girth(0.006 * gd, 0.022 * gd), J, {.cols = 8});
  // the cere over its root, with the nostrils in it
  if (hook) {
    Pts over;
    for (double x : {-1.0, -0.62, 0.0, 0.62, 1.0}) over.push_back(Vec3(x * 0.046 * gd, at[1] + (0.03 + 0.036 * sqrt(1 - x * x * 0.98)) * gd, at[2] + (0.004 + 0.006 * (1 - x * x)) * gl));
    k.cord("cere", over, Girth(0.0125 * gd, 0.0115 * gd), k.on("Head"), {.cols = 9});
    k.sides([&](int s) { k.bead("nostril", V3{s * 0.024 * gd, at[1] + 0.065 * gd, at[2] + 0.0165 * gl}, {0.0052 * gd, 0.0048 * gd, 0.0035 * gd}, k.on("Head"), {.rows = 5, .cols = 8}); });
  }
  coat(k, B, hs, {.wing = B.wing, .wide = 0.036, .tip = 0.35, .primaries = 9, .secondaries = 8, .tail = {.n = long_ ? 10.0 : 11.0, .len = tailOf(t), .wide = long_ ? 0.033 : 0.038, .open = long_ ? 5.0 : 8.0, .tent = 16, .tip = long_ ? 0.62 : 0.2, .coverts = 2, .fine = 1}, .soft = k.b("fluff")});
  if (k.opt("crest") == "fan") fanCrest(k, h, hs);
  if (k.opt("crest") == "wisp") wisp(k, h, hs, hook);
  claws(k, 0.036 * k.b("feet"), 0.0086, 0.75);
  places(k);
}

Rec<ChannelLook> channels() {
  Rec<ChannelLook> all = BIRD_CHANNELS();
  all["tongue"] = {"skin", "tongue"};
  all["cere"] = {"skin", "cere"};
  return all;
}
List<Str> patterns() {
  List<Str> all;
  for (const auto& [name, coat] : COATS()) all.push_back(name);
  return all;
}

Rec<BreedDef> breeds() {
  return {
    {"scarlet", {.label = "Scarlet macaw", .about = "A metre of red, most of it tail, all of it opinion.", .pattern = "scarlet"}},
    {"bluegold", {.label = "Blue and gold macaw", .about = "Sky on its back, sun on its breast, and it can open a brazil nut.", .size = 0.98, .body = {{"head", 1.02}, {"beak", 1.04}, {"bulk", 1.02}, {"tail", 0.96}}, .pattern = "bluegold",
      .colors = {{"coat", "#2a7fc4"}, {"breast", "#f2ad28"}, {"belly", "#f0a51f"}, {"crown", "#2f86c8"}, {"patch", "#f6f2e8"}, {"line", "#1e2a26"}, {"wing", "#2352a4"}, {"cover", "#2a74c0"}, {"shoulder", "#2f86cc"}, {"lining", "#e8b040"}, {"tail", "#2360b4"}, {"tailTip", "#2a78c8"}, {"rump", "#3b95d6"}, {"vent", "#3f8fd0"}, {"dark", "#1d2422"}, {"mark", "#4f9a4a"}, {"beakTop", "#34322f"}, {"beakLow", "#2a2826"}, {"beakTip", "#191817"}, {"cere", "#3a3733"}, {"eyes", "#f0e7a8"}}}},
    {"grey", {.label = "Grey parrot", .about = "Red tail, white face, two hundred words and the sound of your telephone.", .size = 0.72, .body = {{"head", 1.04}, {"beak", 0.82}, {"bulk", 1.02}, {"tail", 0.94}, {"legs", 0.94}, {"wings", 0.96}, {"stance", 4}}, .options = {{"tail", "square"}}, .pattern = "ash",
      .colors = {{"coat", "#878c93"}, {"breast", "#9da2a8"}, {"belly", "#b5b9bd"}, {"crown", "#8f949b"}, {"patch", "#eeece6"}, {"line", "#c9c9c6"}, {"wing", "#5d626b"}, {"cover", "#7d828a"}, {"shoulder", "#848990"}, {"lining", "#a5aab0"}, {"tail", "#d0262a"}, {"tailTip", "#d0262a"}, {"rump", "#c5c9cc"}, {"vent", "#d0262a"}, {"light", "#d9dcde"}, {"dark", "#3c4048"}, {"sheen", "#aab4c4"}, {"beakTop", "#2f2e30"}, {"beakLow", "#2a292b"}, {"beakTip", "#18181a"}, {"cere", "#d8d6d0"}, {"eyes", "#f0e8a4"}, {"legs", "#6b6d72"}, {"scale", "#4b4d52"}, {"tongue", "#3a3538"}}}},
    {"cockatoo", {.label = "Cockatoo", .about = "Screams, dances, takes the hinges off things. The hat goes up when it means it.", .size = 0.86, .body = {{"head", 1.06}, {"beak", 0.84}, {"deep", 1.06}, {"bulk", 1.06}, {"tail", 0.98}, {"crest", 1.05}, {"stance", 2}}, .options = {{"tail", "round"}, {"crest", "fan"}}, .pattern = "snow",
      .colors = {{"coat", "#f4f2ec"}, {"breast", "#f8f6f0"}, {"belly", "#f3f0e8"}, {"crown", "#f8f6f0"}, {"patch", "#c9d8e2"}, {"wing", "#efece4"}, {"cover", "#f5f3ec"}, {"shoulder", "#f8f6f0"}, {"lining", "#f6e6a2"}, {"tail", "#f1eee6"}, {"tailTip", "#f1eee6"}, {"rump", "#f8f6f0"}, {"vent", "#f6e6a2"}, {"crest", "#f5c92a"}, {"mark", "#f8e08a"}, {"dark", "#3a3a40"}, {"beakTop", "#3d3d42"}, {"beakLow", "#35353a"}, {"beakTip", "#222226"}, {"cere", "#4a4a50"}, {"eyes", "#5a3a28"}, {"legs", "#55565c"}, {"scale", "#38393e"}, {"tongue", "#45404a"}}, .clips = own::cockatoo()}},
    {"cockatiel", {.label = "Cockatiel", .about = "A small grey one with a feather in its cap and rouge on. Whistles the first half of everything.", .size = 0.42, .body = {{"head", 1.08}, {"beak", 0.5}, {"deep", 0.98}, {"bulk", 0.84}, {"tail", 0.86}, {"neck", 0.96}, {"legs", 0.84}, {"crest", 0.95}, {"wings", 1.04}, {"stance", 2}}, .options = {{"tail", "long"}, {"crest", "wisp"}}, .pattern = "rouge",
      .colors = {{"coat", "#8b8d90"}, {"breast", "#a5a7a9"}, {"belly", "#b3b5b6"}, {"crown", "#f4df7c"}, {"cheek", "#f6e27e"}, {"mark", "#e8702c"}, {"wing", "#5c5e62"}, {"cover", "#8b8d90"}, {"shoulder", "#7d7f83"}, {"lining", "#8d8f92"}, {"tail", "#6c6e72"}, {"tailTip", "#7b7d81"}, {"rump", "#9b9da0"}, {"vent", "#77797d"}, {"crest", "#f4dc6a"}, {"light", "#f6f4ee"}, {"dark", "#3a3b3f"}, {"beakTop", "#9b9794"}, {"beakLow", "#8a8683"}, {"beakTip", "#6f6c6a"}, {"cere", "#b5b0ab"}, {"eyes", "#4a2c20"}, {"legs", "#a88f86"}, {"scale", "#7e6860"}, {"claws", "#5b4c47"}}, .clips = own::cockatiel()}},
    {"budgie", {.label = "Budgerigar", .about = "A chatterbox the size of a sock. Talks to the mirror and is agreed with.", .size = 0.34, .body = {{"head", 1.14}, {"beak", 0.4}, {"deep", 1.06}, {"bulk", 0.86}, {"tail", 0.76}, {"neck", 0.8}, {"legs", 0.76}, {"wings", 0.96}, {"feet", 0.94}, {"stance", 4}}, .options = {{"tail", "long"}}, .pattern = "barred",
      .colors = {{"coat", "#6cc043"}, {"breast", "#7acb4a"}, {"belly", "#7acb4a"}, {"crown", "#f7e54e"}, {"cheek", "#f6e24a"}, {"mark", "#4a62c4"}, {"wing", "#4b5a3c"}, {"cover", "#6cc043"}, {"shoulder", "#e9dc52"}, {"lining", "#9ac46a"}, {"tail", "#2a5a9c"}, {"tailTip", "#22406e"}, {"rump", "#6cc043"}, {"vent", "#8fce5a"}, {"dark", "#28291f"}, {"sheen", "#6a8a5a"}, {"beakTop", "#d9c06a"}, {"beakLow", "#c7ab58"}, {"beakTip", "#a98f48"}, {"cere", "#4a72c8"}, {"eyes", "#33251f"}, {"legs", "#b8a29c"}, {"scale", "#8f7a76"}, {"claws", "#5f504c"}}, .clips = own::budgie()}},
    {"lovebird", {.label = "Lovebird", .about = "Short, green, peach-faced and one half of a pair. Do not sit between them.", .size = 0.32, .body = {{"head", 1.18}, {"beak", 0.66}, {"deep", 1.04}, {"bulk", 1.06}, {"tail", 0.6}, {"neck", 0.66}, {"legs", 0.76}, {"wings", 0.86}, {"stance", 2}}, .options = {{"tail", "round"}}, .pattern = "blush",
      .colors = {{"coat", "#4aa63c"}, {"breast", "#74c24a"}, {"belly", "#86cb58"}, {"crown", "#4aa63c"}, {"cheek", "#f29a72"}, {"mark", "#e4492e"}, {"patch", "#fbf6ec"}, {"wing", "#2f6e3a"}, {"cover", "#3f963a"}, {"shoulder", "#4aa63c"}, {"lining", "#6aa870"}, {"tail", "#4aa84a"}, {"tailTip", "#7ac06a"}, {"rump", "#2f80d0"}, {"vent", "#86cb58"}, {"dark", "#26261f"}, {"beakTop", "#ecd6b2"}, {"beakLow", "#e2c69c"}, {"beakTip", "#c9a878"}, {"cere", "#f0dcc4"}, {"eyes", "#3c241a"}, {"legs", "#a49c9a"}, {"scale", "#7a7270"}, {"claws", "#524b49"}}, .clips = own::lovebird()}},
    {"ground", {.label = "Ground parrot", .about = "Fat, mossy and out at night. It forgot how to fly and has not missed it.", .size = 0.9, .body = {{"head", 1.16}, {"beak", 0.62}, {"deep", 0.94}, {"bulk", 1.3}, {"tail", 0.72}, {"neck", 0.84}, {"legs", 1.0}, {"feet", 1.24}, {"wings", 0.72}, {"stance", -24}, {"fluff", 1.3}}, .options = {{"tail", "round"}}, .pattern = "moss",
      .colors = {{"coat", "#78993c"}, {"breast", "#a9b257"}, {"belly", "#c3bf6c"}, {"crown", "#7a9a3e"}, {"cheek", "#c9b77c"}, {"wing", "#6c7f3c"}, {"cover", "#7a9a40"}, {"shoulder", "#86a544"}, {"lining", "#a9a860"}, {"tail", "#7a7a3c"}, {"tailTip", "#8d8c48"}, {"rump", "#83a042"}, {"vent", "#c3bf6c"}, {"dark", "#3c3a22"}, {"light", "#dccf7e"}, {"beakTop", "#b9b29e"}, {"beakLow", "#a49d8a"}, {"beakTip", "#857e6c"}, {"cere", "#a89f8c"}, {"eyes", "#3a2a1c"}, {"legs", "#9a917f"}, {"scale", "#6d6557"}, {"claws", "#4a443a"}}, .manner = {.tempo = 0.85}, .clips = own::ground()}},
    {"toucan", {.label = "Toucan", .about = "Mostly bill. It weighs nothing, and it has never once walked into anything with it.", .size = 0.88, .body = {{"bulk", 0.98}, {"tail", 0.86}, {"legs", 0.96}, {"wings", 0.94}}, .options = {{"form", "bigbill"}, {"bill", "toucan"}, {"tail", "square"}}, .pattern = "toco",
      .colors = {{"coat", "#1d1b20"}, {"breast", "#1f1d22"}, {"belly", "#1f1d22"}, {"crown", "#1d1b20"}, {"throat", "#fbf6e4"}, {"patch", "#f2902a"}, {"line", "#2f62c8"}, {"wing", "#1d1b20"}, {"cover", "#201e24"}, {"shoulder", "#1f1d22"}, {"lining", "#3a3640"}, {"tail", "#1b191e"}, {"tailTip", "#1b191e"}, {"rump", "#f8f2e2"}, {"vent", "#cc2c26"}, {"mark", "#d8412c"}, {"dark", "#17161a"}, {"sheen", "#4d5a86"}, {"beak", "#f08a1e"}, {"beakTop", "#f8bc3a"}, {"beakLow", "#dc5a22"}, {"beakTip", "#1b181a"}, {"cere", "#1b181a"}, {"mouth", "#a8483c"}, {"tongue", "#8a6a58"}, {"eyes", "#2a1a14"}, {"legs", "#5f7ea8"}, {"scale", "#3f5878"}, {"claws", "#24242a"}}, .clips = own::toucan()}},
    {"hornbill", {.label = "Hornbill", .about = "Has a second bill on top of the first, in case. Whooshes when it flies.", .size = 1.2, .body = {{"bulk", 0.96}, {"tail", 1.18}, {"neck", 1.2}, {"legs", 1.0}, {"beak", 1.0}, {"wings", 1.06}}, .options = {{"form", "bigbill"}, {"bill", "hornbill"}, {"tail", "round"}, {"crest", "wisp"}}, .pattern = "pied",
      .colors = {{"coat", "#201f25"}, {"breast", "#26252b"}, {"belly", "#f3eee0"}, {"crown", "#201f25"}, {"patch", "#4f86c4"}, {"wing", "#1f1e24"}, {"cover", "#232229"}, {"shoulder", "#201f25"}, {"lining", "#2f2e36"}, {"tail", "#1f1e24"}, {"tailTip", "#f3eee0"}, {"rump", "#201f25"}, {"vent", "#f3eee0"}, {"crest", "#2b2a31"}, {"mark", "#e8b8a0"}, {"dark", "#17161a"}, {"light", "#f3eee0"}, {"sheen", "#4c6a7c"}, {"beak", "#f0dfa8"}, {"beakTop", "#f0b23a"}, {"beakLow", "#c8452c"}, {"beakTip", "#2c2622"}, {"cere", "#2c2622"}, {"mouth", "#a05a4c"}, {"tongue", "#8a6a60"}, {"eyes", "#b8402a"}, {"legs", "#5a5a5f"}, {"scale", "#3c3c41"}, {"claws", "#222226"}}, .clips = own::hornbill()}},
  };
}

SpeciesDef parrot() {
  return {
    .id = "parrot",
    .label = "Parrot",
    .about = "Four toes, one can opener and a memory for exactly the wrong word.",
    .group = "jungle",
    .plan = "bird",
    .scale = 0.46,
    .sliders = {
      {"head", {"Head", 0.8, 1.35}}, {"bulk", {"Bulk", 0.72, 1.35}}, {"neck", {"Neck", 0.6, 1.8}}, {"beak", {"Beak length", 0.4, 1.5}}, {"deep", {"Beak depth", 0.7, 1.4}}, {"crest", {"Crest", 0.4, 1.6}}, {"legs", {"Legs", 0.7, 1.5}}, {"feet", {"Feet", 0.7, 1.4}},
      {"wings", {"Wings", 0.7, 1.4}}, {"tail", {"Tail", 0.4, 1.5}}, {"stance", {"Stance", -32, 22, 0}}, {"fluff", {"Fluff", 0.6, 1.5}},
    },
    .options = {{"form", {"Build", {"hookbill", "bigbill"}}}, {"bill", {"Beak", {"hook", "toucan", "hornbill"}}}, {"tail", {"Tail", {"long", "square", "round"}}}, {"crest", {"Crest", {"none", "fan", "wisp"}}}},
    .patterns = patterns(),
    .colors = {
      {"coat", "#c8281f"}, {"breast", "#d2301f"}, {"belly", "#c62a22"}, {"crown", "#d2301f"}, {"cheek", "#f4efe2"}, {"patch", "#f3eee4"}, {"line", "#b02a22"}, {"throat", "#f6f0dc"}, {"wing", "#2a55a8"}, {"cover", "#3a6fc0"}, {"band", "#f2b92c"}, {"shoulder", "#c8281f"}, {"lining", "#b8302a"}, {"tail", "#c02a24"}, {"tailTip", "#2f63b4"}, {"rump", "#5aaede"},
      {"vent", "#4f9fd4"}, {"crest", "#f4c83a"}, {"dark", "#26222a"}, {"light", "#f3ecdd"}, {"mark", "#3f8f4e"}, {"sheen", "#7fb0ea"}, {"eyes", "#e8dfa6"}, {"beak", "#e8dcc4"}, {"beakTop", "#efe5d0"}, {"beakLow", "#33302f"}, {"beakTip", "#2b2725"}, {"cere", "#e9dfcf"}, {"mouth", "#4a3c40"}, {"tongue", "#6f6468"}, {"legs", "#6e6a68"}, {"scale", "#4b4847"},
      {"claws", "#2f2c2b"},
    },
    .breeds = breeds(),
    .skeleton = skeleton,
    .flesh = [](Kit& k) { figure(k, buildOf(k.traits), headOf(k.traits)); },
    .paint = paint,
    .fur = FurLook{.len = 0.036, .gap = 0.0095, .much = 0.34, .dark = 0.16, .light = 0.12},
    .parts = parts,
    .channels = channels(),
    .fine = [](double, double y, double, Kit& k) { return y > k.j("Head")[1] - 0.08 ? 2.2 : y < 0.2 ? 1.4 : 1.0; },
    .manner = {.tail = 0, .tempo = 0.95},
    .gaits = {{"walk", {.time = 1.35, .stride = 1.05, .down = 0.66, .lift = 0.2, .curl = 20, .tip = 10, .sway = 0.05, .roll = 3}}, {"trot", {.time = 0.95, .stride = 1.6, .down = 0.54, .lift = 0.24, .curl = 26, .tip = 14, .carry = -0.04, .sway = 0.03, .roll = 2.4}}},
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_parrot() {
  bring_animals_clips_bird();
  animals::registerSpecies(animals::parrot());
}
}  // namespace fx
