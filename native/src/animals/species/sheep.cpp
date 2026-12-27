#include "../caprines.h"

namespace fx::animals {

namespace {

using namespace caprines;
using namespace quadruped_clips;

/** A ewe's bones under the wool: 62 cm at the withers. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.5, 0}, .loin = {0.51, -0.11}, .hips = {0.505, -0.215}, .chest = {0.485, 0.105},
    .neck = {{0.55, 0.22}, {0.625, 0.265}, {0.69, 0.3}}, .head = {0.75, 0.325}, .jaw = {0.7, 0.36},
    .tail = {{0.52, -0.32}, {0.5, -0.385}, {0.43, -0.415}, {0.35, -0.42}},
    .fore = {.x = 0.078, .foot = 0.07, .blade = {0.57, 0.15}, .shoulder = {0.42, 0.23}, .elbow = {0.335, 0.145}, .wrist = {0.19, 0.161}, .ball = {0.045, 0.165}},
    .hind = {.x = 0.08, .foot = 0.078, .hip = {0.45, -0.23}, .knee = {0.335, -0.16}, .hock = {0.205, -0.295}, .ball = {0.045, -0.268}},
  };
  return q;
}
constexpr double SLOPE = 40, OPEN = 8;
constexpr V3 EYE{0.0445, 0.054, 0.09};
double headOf(const Traits& t) { return 1.2 * t.body["head"] * (1 + 0.2 * t.toon); }
/** How much wool there is on it: none on what has hair. */
double fleece(const Traits& t) { return t.options["coat"] == "hair" ? 0 : t.body["wool"]; }
double woolOf(const Traits& t) { return 0.064 * fleece(t); }

struct Known {
  std::shared_ptr<Wool> wool;
  OnHead on;
  /** The line of the neck, from the breast to the throat. */
  Vec3 from, to;
  /** Where the nose is along the face, against a head of the usual length. */
  double nose = 0;
};

Skel skeleton(const Traits& t) {
  const auto& b = t.body;
  const double e = b["ears"], fat = woolOf(t);
  QuadJoints J = JOINTS();
  for (int i = 0; i < static_cast<int>(J.tail.size()); i++) { const auto [y, z] = J.tail[i]; J.tail[i] = {y + (i ? 0 : fat * 0.4), z - fat * (i ? 1.3 : 0.9)}; }
  return caprine(J, {
    .legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = headOf(t), .wide = 0.75 + 0.25 * b["bulk"], .slope = SLOPE, .jaw = {0, 0.002, 0.062}, .eye = EYE,
    .ear = {{0.047, 0.045, 0.026}, {0.047 + 0.05 * e, 0.045 + 0.006 * e, 0.026 - 0.004 * e}, {0.047 + 0.105 * e, 0.045 - 0.012 * e, 0.026 + 0.004 * e}},
  });
}

List<TubeKey> keysOf(const List<Oval>& l) { return mapped(l, [](const Oval& o) { return TubeKey{o.p, o.r}; }); }

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const double w = k.b("bulk"), hs = headOf(t), wl = fleece(t), fat = woolOf(t), bare = 1 - smoothstep(0.1, 0.5, wl);
  const HeadFrame h = headFrame(k.j("Head"), hs, SLOPE);
  const OnHead on = onHead(k.j("Head"), hs, SLOPE);
  const Str coat = k.opt("coat");
  const bool hair = coat == "hair", grown = wl > 0.15 && !hair;
  f.cell = 0.012;
  const V3 body = k.j("Body"), hips = k.j("Hips"), chest = k.j("Chest"), arm = k.j("LeftUpperArm");
  const double by = body[1], bz = body[2], hy = hips[1], hz = hips[2], cy = chest[1], cz = chest[2], sy = arm[1], sz = arm[2], ey = k.j("LeftForearm")[1];
  const auto O = [&](double a, double b, double c, double v = 1) -> V3 { return {a * w + fat * v, b + fat * v * 0.9, c + fat * v}; };
  const List<Oval> trunk{
    {{0, hy - 0.055, hz - 0.085}, O(0.055, 0.06, 0.06, 1.05)},
    {{0, hy - 0.045, hz - 0.01}, O(0.1, 0.09, 0.105)},
    {{0, by - 0.042, bz - 0.085}, O(0.112, 0.09, 0.112 + 0.012 * w, 1.1)},
    {{0, by - 0.045, bz + 0.03}, O(0.12, 0.096, 0.12 + 0.005 * w, 1.1)},
    {{0, cy - 0.035, cz + 0.05}, O(0.105, 0.1, 0.122)},
    {{0, sy + 0.04, sz - 0.02}, O(0.075, 0.095, 0.1, 0.9)},
  };
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = keysOf(trunk), .k = 0.05, .straight = grown});
  const V3 n[] = {k.j("Neck1"), k.j("Neck2"), k.j("Neck3")};
  const double thick = hair ? 1.3 * w : 1;
  const List<Oval> neck{
    {{0, n[0][1] - 0.055, n[0][2] - 0.055}, O(0.065, 0.08, 0.09, 0.9)},
    {{0, n[1][1] - 0.02, n[1][2] - 0.012}, O(0.052 * thick, 0.066 * thick, 0.075 * thick, 0.8)},
    {{0, n[2][1], n[2][2]}, O(0.045 * thick, 0.054 * thick, 0.056 * thick, 0.62)},
    {h(0, 0.006, 0.008), {0.043 * hs + fat * 0.3, 0.045 * hs + fat * 0.3, 0.05 * hs + fat * 0.3}},
  };
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = keysOf(neck), .k = 0.045, .straight = grown});
  const Along reach = skull(k, h, hs, {.long_ = hair ? 0.9 : 0.96 - 0.24 * max(0.0, 1 - k.b("nose")), .roman = k.b("nose"), .wide = 1, .slope = SLOPE, .open = OPEN});
  // (without wool the shoulder blades and what lies between them show, and the neck goes over into them)
  if (hair || bare > 0) f.ball({.part = "trunk", .bone = "Chest", .at = {0, n[0][1] - 0.028, n[0][2] - 0.075}, .r = {0.045 * w, 0.052, 0.12}, .k = 0.07, .turn = {-20, 0, 0}});
  legs(k, {.w = w, .thin = 0.78 + 0.22 * w, .wool = fat * 0.9});
  dry(k, w, bare);
  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail.back());
  List<TubeKey> brush{{{0, hy + fat * 0.3, hz - 0.075}, 0.03 + fat * 0.3}};
  for (int i = 0; i < static_cast<int>(tail.size()); i++) brush.push_back({k.j(tail[i]), 0.022 + fat * 0.28 - 0.002 * i});
  brush.push_back({{0, end[1] - 0.075 * k.b("tail"), end[2] - 0.004}, 0.013 + fat * 0.22});
  f.limb("tail", 0.03, [&] { f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = brush, .k = 0.02, .straight = grown}); });

  // the crown of wool between the ears
  const bool crown = k.opt("crown") == "woolly" && wl > 0.15;
  const Oval cap{h(0, 0.06, 0.034), {0.044 * hs, (0.024 + 0.014 * wl) * hs, 0.044 * hs}};
  if (crown) f.ball({.part = "crown", .bone = "Head", .at = cap.p, .r = cap.r, .k = 0.02 * hs, .turn = {SLOPE, 0, 0}});

  // the wool itself: curls that stand out of the skin like cushions
  const double G = k.b("curls") * (0.064 + 0.014 * wl), high = coat == "locks" ? 0.45 : 1;
  List<V3> seeds;
  if (grown) {
    const auto P = [](double y, double z, double x, double r) -> Oval { return {{x, y, z}, {r, r, r}}; };
    const auto sow = [&](const List<V3>& l) { seeds.insert(seeds.end(), l.begin(), l.end()); };
    sow(ovals(trunk, G * 0.5));
    sow(ovals(neck, G * 0.42, false));
    if (crown) sow(globe(cap.p, cap.r, G * 0.3));
    const V3 a = k.j("LeftUpperArm"), b = k.j("LeftForearm"), c = k.j("LeftThigh"), d = k.j("LeftShin");
    for (const int s : {1, -1}) {
      sow(ovals({P(a[1], a[2], a[0] * s, 0.055 + fat * 0.5), P(b[1] - 0.03, b[2], b[0] * s, 0.045 + fat * 0.5)}, G * 0.5));
      sow(ovals({P(c[1], c[2] - 0.02, c[0] * s, 0.07 + fat * 0.5), P(d[1] - 0.03, d[2] - 0.03, d[0] * s, 0.045 + fat * 0.5)}, G * 0.5));
    }
    List<Oval> along = mapped(tail, [&](const Str& b) { const V3 j = k.j(b); return P(j[1], j[2], 0, 0.03); });
    along.push_back(P(end[1] - 0.07 * k.b("tail"), end[2], 0, 0.02));
    sow(ovals(along, G * 0.4));
  }
  const double kneeY = k.j("LeftShin")[1], hockY = k.j("LeftFoot")[1], neck2 = n[1][1], neck3 = n[2][1];
  const Vec3 a(0, n[0][1] - 0.06, n[0][2] - 0.02), b(h(0, -0.02, 0));
  Vec3 way = b.clone().sub(a);
  const double long_ = way.length();
  way.normalize();
  // (a merino's skin is too big for it: it hangs in aprons round the neck and over the breast, and in a few over the rump)
  Wool::Over folds = [](double, double, double, bool) { return 0.0; };
  if (coat == "folds") folds = [=](double x, double y, double z, bool flat) -> double {
    const double s = (y - a.y) * way.y + (z - a.z) * way.z, off = -(y - a.y) * way.z + (z - a.z) * way.y, front = smoothstep(-0.06, 0.06, off), u = s < -0.1 ? 0 : (s + 0.55 * abs(x) * front) / 0.052 + 0.6 * noise(x, y, z, 0.09, 5);
    const double m = smoothstep(-0.1, -0.03, s) * (1 - smoothstep(long_ - 0.03, long_ + 0.02, s));
    if (m > 0) {
      const V3 q = on(x, y, z);
      const double face = smoothstep(-0.01, 0.03, q[2]) * smoothstep(-0.095, -0.06, q[1]);
      if (face >= 1) return 0;
      return (1 - face) * (0.01 + 0.024 * front) * m * (flat ? 0.9 : pow(0.5 + 0.5 * cos(u * TAU), 0.75)) * min(1.0, wl);
    }
    // (over the rump they hang round the tail)
    const double r = z < hz + 0.02 ? smoothstep(kneeY - 0.02, kneeY + 0.08, y) * smoothstep(hz + 0.02, hz - 0.05, z) : 0;
    return r > 0 ? 0.014 * r * (flat ? 0.9 : pow(0.5 + 0.5 * cos((hypot(x * 1.2, y - hy - 0.02) / 0.062 + 0.5 * noise(x, y, z, 0.09, 8)) * TAU), 0.9)) * min(1.0, wl) : 0;
  };
  const auto wool = std::make_shared<Wool>(f, seeds, [&](const Vec3& p) -> Opt<Wool::Size> {
    const auto [x, y, z] = on(p.x, p.y, p.z);
    // (none on the face, nor on the dry part of the legs)
    const double front = y > 0.045 ? (crown ? 0.078 - 0.5 * abs(x) : 0.012) : y > -0.02 ? 0.022 : -0.004;
    if (z > front && y > -0.16 && p.y > neck2 - 0.04) return {};
    if (abs(x) > 0.036 && y > 0.024 && y < 0.07 && z > 0.0 && z < 0.05 && p.y > neck3) return {};
    if (p.y < (p.z > bz ? ey - 0.03 : lerp(kneeY, hockY, 0.3)) && abs(p.x) > 0.03 && p.z > hz - 0.12) return {};
    const double small = z > -0.03 && p.y > neck3 ? 0.52 : p.y > neck3 - 0.02 ? 0.75 : p.y < by - 0.14 ? 0.8 : 1;
    return Wool::Size{G * small, min(0.46 * G, 0.014 + 0.03 * wl) * high * (0.35 + 0.65 * small)};
  }, folds);
  if (grown) f.relief([wool](double x, double y, double z) { return wool->height(x, y, z); }, wool->most + 0.008 + (coat == "folds" ? 0.03 : 0));
  keep(t, Known{wool, on, a, b, reach(0.232) - 0.232});
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Known* m = recall<Known>(t);
  const Str& pat = t.pattern;
  const double wl = fleece(t);
  const bool hair = t.options["coat"] == "hair", leg = p.part == "foreleg" || p.part == "hindleg" || p.part == "hoofskin", face = p.part == "head" || p.part == "muzzle";
  const V3 q = m ? m->on(p.x, p.y, p.z) : V3{};
  const Wool::On curl = m && p.on != "lid" && p.on != "ear" && p.on != "earIn" ? m->wool->on(p.x, p.y, p.z) : Wool::On{};
  const RGB &dark = c["dark"], &light = c["light"], &shade = c["shade"];
  if (m && gob(p, c, abs(q[0]), q[1], q[2] - m->nose, SLOPE)) return;
  // the colour of the wool where a curl has its middle, so that each is of one
  const Vec3 at = curl ? curl.q->c : Vec3(p.x, p.y, p.z);
  const double pied = pat == "pied" ? edge(cloud(at.x, at.y, at.z, 0.21, t.seed), 0.545, curl ? 0.001 : 0.02) : 0;
  if (curl || (!face && !leg)) {
    p.set(c["wool"]).mix(dark, pied);
    if (pat == "badger") p.mix(dark, 0.8 * edge(-at.y, -0.36, curl ? 0.001 : 0.03));
  }
  if (curl && p.on.empty()) {
    // each curl is drawn: a spiral from its middle out, and a line where it lies on the next
    const double id = curl.q->id;
    const int hand = id > 0.5 ? 1 : -1;
    const bool small = curl.q->r < 0.05;
    const double u = (curl.a * hand) / TAU + id * 5 + curl.r * (small ? 1.5 : 1.9), off = abs(u - round(u)), wide = (small ? 0.15 : 0.13) * (1 - 0.5 * curl.r);
    if (curl.r < 0.78) p.mix(pied > 0.5 ? light : shade, (pied > 0.5 ? 0.4 : 0.85) * (1 - edge(off, wide, 0.07)) * edge(curl.r, 0.1, 0.06) * (0.4 + 0.6 * edge(noise(p.x, p.y, p.z, 0.05, 3), 0.42, 0.2)));
    p.mix(shade, 0.5 * (1 - edge(curl.gap, 0.07, 0.06)));
    return;
  }
  if (leg && !curl) p.set(c["legs"]);
  if (face) p.set(c["face"]);
  if (hair) {
    // a mountain sheep: brown, a white rump with a sharp edge, white down the back of the legs and on the nose
    p.set(c["wool"]);
    if (pat == "bighorn") {
      if (p.part == "trunk") p.mix(dark, 0.5 * edge(p.round, 60, 30)).mix(dark, 0.55 * p.under(-18, 20)).mix(light, p.under(-62, 10) * (1 - edge(p.s, 0.6, 0.05)));
      if (leg) p.mix(c["legs"], edge(p.s, 0.3, 0.2)).mix(light, edge(-p.nz, 0.62, 0.16) * edge(p.s, 0.16, 0.1));
      if (p.part == "trunk" || p.part == "hindleg" || p.part == "tail") {
        const double e = p.z + 0.45 * max(0.0, abs(p.y - (m ? m->from.y - 0.04 : 0.45)) - 0.03) + 0.02 * (noise(p.x, p.y, p.z, 0.04, 2) - 0.5);
        if (p.part != "tail") p.mix(light, 1 - edge(e, -0.255 * t.body["trunk"], 0.02));
        else p.mix(dark, 0.8);
      }
      if (m && face) p.mix(light, edge(q[2], 0.185, 0.02) * (1 - edge(q[1], 0.03, 0.02) * (1 - edge(q[2], 0.21, 0.02))));
    }
  } else if (!curl && !face && !leg && wl <= 0.15) {
    // the tracks of the shears, side by side down the body
    const double lane = (p.round + 9 * noise(p.x, p.y, p.z, 0.12, 4)) / 15, v = abs(lane - round(lane));
    p.mix(shade, 0.55 * (1 - edge(v, 0.055, 0.06)) * edge(noise(p.x, p.y, p.z, 0.07, 9), 0.36, 0.12)).tone(mod(round(lane), 2) != 0 ? 0.965 : 1.015);
  }
  if (p.on == "ear" || p.on == "lid") p.set(c["face"]);
  if (p.on == "earIn") p.set(c["earIn"]);
  if (pat == "pied" && (face || leg)) p.mix(dark, face && m ? edge(cloud(p.x, p.y, p.z, 0.12, t.seed), 0.5, 0.02) * edge(q[2], 0.05, 0.02) * (1 - edge(q[2], 0.17, 0.01)) * edge(abs(q[0]), 0.018, 0.006) : pied);
  if (m && face) {
    const double y = q[1], ax = abs(q[0]), z = q[2] - m->nose * smoothstep(0.09, 0.2, q[2]);
    if (pat == "badger") p.mix(dark, edge(ax + 0.12 * (z - 0.09), 0.0205, 0.006) * edge(y, 0.004, 0.01) * edge(z, 0.05, 0.03) * (1 - edge(z, 0.2, 0.02))).mix(dark, 0.9 * (1 - edge(y, -0.012, 0.012)));
    // the bare skin of the nose, the line from it to the mouth, and the corner of the lips
    const double nose = edge(z + 0.45 * max(0.0, y) - 0.9 * max(0.0, ax - 0.012), 0.232, 0.008) * edge(y, -0.012, 0.006);
    p.mix(c["nose"], 0.75 * nose);
    if (z > 0.22) p.mix(dark, 0.8 * (1 - edge(ax, 0.0028, 0.002)) * (1 - edge(y, 0.012, 0.006)) * nose);
    const double lip = -0.009 + 0.55 * max(0.0, 0.162 - z);
    p.mix(dark, 0.8 * (1 - edge(abs(y - lip), 0.0022, 0.0016)) * edge(z, 0.132, 0.008) * (1 - edge(z, 0.166, 0.004)));
  }
  if (p.on.empty() || p.on == "ear") p.tone(1 - (hair ? 0.34 : 0.26) * strokes(p, hair ? 0.05 : 0.035, 0.011, hair ? 0.34 : 0.28, 1));
}

void horning(Kit& k, const HeadFrame& h, double hs) {
  const Str kind = k.opt("horns");
  const double s = k.b("horns") * hs;
  if (kind == "curled") {
    horns(k, {.line = curl(h(0.026, 0.056, 0.03), {.big = 0.066 * s, .end = 0.4, .turns = 1.1, .out = 0.08 * s, .lean = 24}), .r = {0.021 * s, 0.027 * s}, .tip = 0.2, .hold = 1.4, .keel = 0.25, .rings = 18, .deep = 0.24, .front = {0, 1, 0.3}});
  } else if (kind == "great") {
    horns(k, {.line = curl(h(0.027, 0.054, 0.03), {.big = 0.092 * s, .end = 0.5, .turns = 1.12, .out = 0.12 * s, .lean = 24}), .r = {0.031 * s, 0.039 * s}, .tip = 0.2, .hold = 1.6, .keel = 0.25, .rings = 22, .deep = 0.22, .front = {0, 1, 0.3}});
  } else if (kind == "corkscrew") {
    horns(k, {.line = corkscrew(h(0.024, 0.055, 0.03), {0.72, 1, -0.3}, {.len = 0.27 * s, .wind = 0.014 * s, .turns = 3}), .r = {0.02 * s, 0.024 * s}, .tip = 0.16, .hold = 1.1, .keel = 0.6, .screw = 3, .front = {1, 0, 0.4}, .steps = 54});
  } else if (kind == "four") {
    horns(k, {.line = curl(h(0.036, 0.05, 0.02), {.big = 0.064 * s, .end = 0.6, .turns = 0.85, .out = 0.075 * s, .lean = 30}), .r = {0.016 * s, 0.021 * s}, .tip = 0.2, .hold = 1.4, .rings = 10, .deep = 0.2, .front = {0, 1, 0.3}});
    horns(k, {.line = sweepBack(h(0.018, 0.06, 0.045), {.len = 0.24 * s, .up = 78, .bend = 38, .out = 0.055 * s}), .r = {0.018 * s, 0.022 * s}, .tip = 0.14, .hold = 1.3, .rings = 14, .deep = 0.2, .front = {0, 0, 1}});
  }
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const double hs = headOf(t), e = k.b("ears"), wl = fleece(t);
  const HeadFrame h = headFrame(k.j("Head"), hs, SLOPE);
  const Known* m = recall<Known>(t);
  const bool locks = k.opt("coat") == "locks" && wl > 0.15;
  k.eye({.at = h(EYE), .r = 0.0195 * hs, .dir = {0.86, 0.02, 0.5}, .iris = 0.78, .pupil = 0.62, .shape = "bar", .lid = 14, .slant = -8});
  k.ear({.line = {h(0.04, 0.045, 0.026), h(0.047 + 0.05 * e, 0.045 + 0.006 * e, 0.026 - 0.004 * e), h(0.047 + 0.105 * e, 0.045 - 0.012 * e, 0.026 + 0.004 * e)}, .face = {0.15, -0.25, 1},
    .wide = [=](double v) { return 0.026 * hs * sqrt(e) * pow(sin(PI * pow(0.12 + 0.88 * v, 0.85)), 0.7) + 0.0004; }, .cup = 0.6});
  mouthful(k, h, hs, [nose = m ? m->nose : 0](double v) { return v + nose * smoothstep(0.09, 0.2, v); });
  hooves(k, 0.78 + 0.22 * k.b("bulk"));
  horning(k, h, hs);
  if (locks) {
    const double belly = k.j("LeftForearm")[1] - 0.02, high = k.j("Neck3")[1];
    strew(k, 0.042, [&](const ShagAt& q) { return m && m->wool->on(q.x, q.y, q.z) && q.n.y < 0.93 && q.y > belly ? 0.95 : 0; }, [&](const Vec3& p, const Vec3& n, double id) {
      ringlet(k, p.clone().addScaledVector(n, -0.004), n.clone().multiplyScalar(0.55).add(Vec3(0, -0.75, -0.12)),
        {.len = (0.1 + 0.07 * id) * (0.5 + 0.5 * wl) * (p.y > high ? 0.45 : 1), .r = 0.0125, .wind = 0.008, .turns = 2.2 + id, .droop = 0.5, .phase = id * 6, .tip = 0.8});
    });
  }
  const List<Str>& tail = k.skel.roles.tail;
  const Str& before = tail[tail.size() - 2];
  const Vec3 t1 = k.skel.where(before), t2 = k.skel.where(tail.back());
  k.anchor("tail", {.bone = before, .at = t1.clone().lerp(t2, 0.45), .up = {0, 0.01, -1}, .ahead = t2.clone().sub(t1)});
  // (what is worn lies on the wool)
  if (m) m->wool->press();
  if (locks) overcoat(k, 0.016 + 0.01 * wl);
}

OwnClips clips() {
  using A = ClipContext;
  constexpr auto clip = clipOf;
  OwnClips all = CAPRINE();
  return all.take({
    {"Call", clip("Bleat", "voice", 1.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      bleat(p, t, a, {.long_ = 1.05, .rate = 7, .wide = 19, .up = 15});
    }, {.marks = {{"call", 0.32}}})},
    // held on its rump between somebody's knees it gives up at once, whatever is done to it
    {"Shear", clip("Sit to be shorn", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double stroke = hold(mod(t, 1), 0.1, 0.55, 0.6, 0.95), sway = wave(u);
      p.up += 74;
      p.lie = 1;
      p.sink = 0.045;
      p.hips(-16);
      p.roll += 7 * sway;
      p.spine({.arch = 26 + 3 * stroke, .left = 6 * sway});
      p.leg("HL", {.splay = 24 + 2 * stroke, .free = 1, .joints = {66, -8, 12, -10}}).leg("HR", {.splay = 20 - 2 * stroke, .free = 1, .joints = {58, 4, 4, 0}});
      p.leg("FL", {.splay = 10, .free = 1, .joints = {-6 + 4 * stroke, 30, -58, -24}}).leg("FR", {.splay = 6, .free = 1, .joints = {4, 22 + 5 * stroke, -70, -30}});
      p.neck({.up = -34, .left = 22 + 5 * sway, .tilt = 6}).head({.up = -10 - 3 * stroke, .left = 8, .tilt = 16 + 3 * sway});
      p.ears({.back = 6, .out = 16}).ears({.turn = 14 * hold(t, 1.8, 1.9, 2.2, 2.5)}, 'L');
      p.jaw(3 + 3 * max(0.0, wave(t * 1.5)) * hold(t, 0.4, 0.6, 1.8, 2.2));
      p.blink(max(0.4, blinks(t, 1.1, 2.9, 3.2)));
      p.look(10 * sway, 6);
      p.breathe(u * 2, 1.2);
    }, {})},
  });
}

SpeciesDef sheep() {
  return {
    .id = "sheep",
    .label = "Sheep",
    .about = "A cloud of wool on thin legs, from a lamb to a bighorn.",
    .group = "farm",
    .plan = "quadruped",
    .scale = 1,
    .sliders = {
      {"wool", {"Wool", 0, 1.8}},
      {"curls", {"Size of its curls", 0.5, 1.6}},
      {"legs", {"Legs", 0.6, 1.3}},
      {"trunk", {"Length", 0.75, 1.3}},
      {"bulk", {"Bulk", 0.7, 1.4}},
      {"neck", {"Neck", 0.6, 1.4}},
      {"head", {"Head", 0.75, 1.4}},
      {"nose", {"Roman nose", 0, 2}},
      {"ears", {"Ears", 0.5, 1.6}},
      {"horns", {"Horns", 0.4, 1.5}},
      {"tail", {"Tail", 0.3, 1.6}},
    },
    .options = {
      {"coat", {"Coat", {"curls", "folds", "locks", "hair"}}},
      {"horns", {"Horns", {"none", "curled", "great", "corkscrew", "four"}}},
      {"crown", {"Crown", {"woolly", "bare"}}},
    },
    .patterns = {"white", "points", "pied", "badger", "bighorn"},
    .colors = {{"wool", "#efe7d6"}, {"shade", "#a08d78"}, {"face", "#f0dccb"}, {"dark", "#33292a"}, {"light", "#f6efe2"}, {"legs", "#ead3bf"}, {"eyes", "#d9a13c"}, {"nose", "#c98f88"}, {"earIn", "#e3aca2"}, {"mouth", "#6a3237"}, {"nostril", "#5b3634"}, {"horn", "#c8ae84"}, {"hoof", "#4a3f38"}},
    .breeds = {
      {"white", {.label = "White sheep", .about = "A white ewe with a pink nose, all curls."}},
      {"blackface", {.label = "Black-faced sheep", .about = "Big and broad, white wool and a bare black face on black legs.", .size = 1.08, .body = {{"wool", 1.05}, {"nose", 1.7}, {"ears", 1.25}, {"bulk", 1.12}, {"legs", 0.98}}, .options = {{"crown", "bare"}}, .pattern = "points", .colors = {{"wool", "#f1e9d8"}, {"face", "#2f2829"}, {"legs", "#2f2829"}, {"dark", "#1d1819"}, {"nose", "#4a3d3e"}, {"earIn", "#6b4b4a"}, {"hoof", "#26211f"}, {"shade", "#a4937f"}}}},
      {"merino", {.label = "Merino", .about = "Fine wool in deep folds round the neck, down to the eyes, and curled horns.", .size = 1.02, .body = {{"wool", 1.1}, {"curls", 0.62}, {"nose", 1.1}, {"bulk", 1.08}, {"horns", 0.95}, {"ears", 0.9}}, .options = {{"coat", "folds"}, {"horns", "curled"}}, .colors = {{"wool", "#e6d6b8"}, {"shade", "#9a8260"}, {"face", "#eedcc4"}, {"legs", "#e6d6b8"}, {"horn", "#d2b88a"}}}},
      {"ram", {.label = "Great-horned ram", .about = "The master of the flock behind horns that wind once round.", .size = 1.18, .body = {{"wool", 0.85}, {"bulk", 1.25}, {"neck", 1.05}, {"nose", 1.5}, {"horns", 1.12}, {"ears", 0.9}, {"legs", 0.98}}, .options = {{"horns", "great"}, {"crown", "bare"}}, .pattern = "badger", .colors = {{"wool", "#d9c9ac"}, {"shade", "#8d7657"}, {"face", "#e9d8bd"}, {"legs", "#5a4638"}, {"dark", "#4a382f"}, {"nose", "#5a4641"}, {"horn", "#b3946a"}, {"earIn", "#b98f80"}}, .manner = {.neck = 4}}},
      {"racka", {.label = "Corkscrew sheep", .about = "A steppe sheep with long hanging ringlets and horns like two screws.", .size = 0.98, .body = {{"wool", 0.75}, {"legs", 1.06}, {"bulk", 0.95}, {"neck", 1.1}, {"nose", 0.8}, {"horns", 1.1}, {"tail", 1.2}}, .options = {{"coat", "locks"}, {"horns", "corkscrew"}, {"crown", "woolly"}}, .pattern = "points", .colors = {{"wool", "#cdb084"}, {"shade", "#7f6340"}, {"face", "#7d5638"}, {"legs", "#7d5638"}, {"dark", "#4b3222"}, {"nose", "#4b3630"}, {"earIn", "#b38468"}, {"horn", "#a08a68"}}, .manner = {.neck = 6}}},
      {"fourhorn", {.label = "Four-horned sheep", .about = "Pied, with one pair of horns up and one pair down.", .size = 0.94, .body = {{"wool", 0.8}, {"legs", 1.04}, {"bulk", 0.93}, {"nose", 0.7}}, .options = {{"horns", "four"}, {"crown", "bare"}}, .pattern = "pied", .colors = {{"wool", "#f0e8d8"}, {"dark", "#3a2f2c"}, {"shade", "#94826e"}, {"face", "#f0e4d2"}, {"legs", "#f0e4d2"}, {"horn", "#6e5c4a"}, {"nose", "#6a5450"}}}},
      {"bighorn", {.label = "Bighorn", .about = "A mountain ram: smooth brown hair, a white rump and horns as heavy as the rest of its bones.", .size = 1.35, .body = {{"bulk", 1.36}, {"legs", 0.96}, {"neck", 0.86}, {"nose", 1.1}, {"horns", 1.2}, {"ears", 0.7}, {"tail", 0.45}, {"head", 1.02}}, .options = {{"coat", "hair"}, {"horns", "great"}, {"crown", "bare"}}, .pattern = "bighorn", .colors = {{"wool", "#94714f"}, {"face", "#94714f"}, {"legs", "#5d4534"}, {"dark", "#4b372a"}, {"light", "#efe5d2"}, {"shade", "#5f4632"}, {"horn", "#a58761"}, {"nose", "#5b4a44"}, {"earIn", "#cbb49a"}, {"hoof", "#2d2623"}}, .manner = {.neck = -4, .head = 2, .tail = -4}}},
      {"lamb", {.label = "Lamb", .about = "All legs, ears and tail, in tight little curls.", .size = 0.52, .body = {{"wool", 0.42}, {"curls", 0.62}, {"legs", 1.28}, {"trunk", 0.8}, {"bulk", 0.86}, {"neck", 0.85}, {"head", 1.36}, {"nose", 0.15}, {"ears", 1.2}, {"tail", 1.5}}, .colors = {{"wool", "#f7f1e6"}, {"face", "#f7e6d8"}, {"legs", "#f1dccb"}, {"eyes", "#8a5a2c"}, {"nose", "#d99a95"}, {"shade", "#b5a590"}}, .manner = {.neck = 6, .tail = 6, .wag = 16, .wagRate = 2, .tempo = 1.25}}},
      {"shorn", {.label = "Shorn sheep", .about = "Fresh from the shears, half as big as it was and a little cold.", .body = {{"wool", 0}, {"neck", 1.05}, {"bulk", 0.95}, {"ears", 1.1}}, .options = {{"crown", "bare"}}, .colors = {{"wool", "#f3e2d0"}, {"shade", "#b69a86"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .under = {.body = {{"wool", 0}}, .options = {{"crown", "bare"}}},
    .channels = {{"horn", {"leather", "horn"}}, {"hoof", {"leather", "hoof"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > k.j("Head")[1] - 0.2 ? 1.8 : 1.0; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 10, .wag = 5, .wagRate = 0.5, .graze = 46},
    .gaits = GOING(),
    .clips = clips(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_sheep() {
  bring_animals_clips_quadruped();
  bring_animals_caprines();
  animals::registerSpecies(animals::sheep());
}
}  // namespace fx
