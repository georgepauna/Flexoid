#include "../primates.h"

#include "../clips/fight.h"

namespace fx::animals {

namespace {

using namespace primates;

/** A silverback's bones as it stands on its knuckles, 1 unit = 1.35 m: 1 m at the shoulders, and its hips much lower. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.515, 0}, .loin = {0.47, -0.1}, .hips = {0.42, -0.19}, .chest = {0.56, 0.105},
    .neck = {{0.632, 0.2}, {0.665, 0.25}}, .head = {0.688, 0.292}, .jaw = {0.692, 0.354},
    .tail = {{0.43, -0.27}, {0.41, -0.3}},
    .fore = {.x = 0.162, .foot = 0.166, .blade = {0.655, 0.105}, .shoulder = {0.54, 0.172}, .elbow = {0.3, 0.128}, .wrist = {0.118, 0.178}, .ball = {0.026, 0.228}},
    .hind = {.x = 0.082, .foot = 0.112, .hip = {0.362, -0.19}, .knee = {0.215, -0.085}, .hock = {0.038, -0.19}, .ball = {0.026, -0.085}},
    .eye = {0.027, 0.79, 0.37}, .ear = {{0.08, 0.78, 0.29}, {0.1, 0.79, 0.28}},
  };
  return q;
}
constexpr double GRIP = 0.112;
double headOf(const Traits& t) { return 1.38 * t.body["head"] * (1 + 0.16 * t.toon); }
Face faceOf(const Traits& t) {
  const auto& b = t.body;
  const double e = b["eyes"];
  const Str& nose = t.options["nose"];
  return {.hs = headOf(t), .wide = 1, .high = 0.96 * b["crown"], .mz = 1.15 * b["muzzle"], .mw = 1.24, .mh = 1.42 * (0.7 + 0.3 * b["muzzle"]), .brow = 2 * b["brow"], .cheek = b["cheeks"], .crest = 1.2 * b["crest"], .nose = nose, .eye = {0.0235 + 0.0035 * e, 0.066, 0.0975 + 0.001 * b["brow"] - 0.002 * e, 0.0075 + 0.005 * e}, .chin = 1.2, .back = nose == "small" ? 0.85 : 0};
}
Skel skeleton(const Traits& t) {
  const auto& b = t.body;
  const double hs = headOf(t), F = GRIP * b["hands"];
  Skel s = primateSkeleton(proportioned(JOINTS(), {.legs = b["legs"], .arms = b["arms"], .trunk = b["trunk"], .neck = b["neck"], .tail = 1, .head = hs / 1.38, .wide = 0.6 + 0.4 * b["bulk"], .shoulders = 0.45 + 0.55 * b["bulk"]}), {.finger = F, .toe = F * 0.82}, hs, false);
  const Face o = faceOf(t);
  const Vec3 h = s.where("Head");
  for (const char* n : {"LeftEye", "LeftLid"}) s.at[s.index[n]].set(h.x + o.eye[0] * hs, h.y + o.eye[1] * hs, h.z + o.eye[2] * hs);
  for (const char* n : {"RightEye", "RightLid"}) s.at[s.index[n]].set(h.x - o.eye[0] * hs, h.y + o.eye[1] * hs, h.z + o.eye[2] * hs);
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double W = k.b("bulk"), w = 0.5 + 0.5 * W, fat = 0.014 * k.b("fur"), belly = k.b("belly"), hh = k.b("hands"), hs = headOf(k.traits);
  const auto h = k.local("Head", hs);
  const V3 B = k.j("Body"), P = k.j("Hips"), L = k.j("Loin"), C = k.j("Chest"), n1 = k.j("Neck1"), n2 = k.j("Neck2");
  const double cy = C[1], cz = C[2];
  f.cell = 0.0165;
  // a barrel that slopes from the shoulders to small hips, round at the belly
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, P[1] - 0.012, P[2] - 0.075}, {0.078 * w, 0.066}},
    {{0, P[1] - 0.024, P[2] - 0.012}, {0.118 * w + fat, 0.09 + fat, 0.1 * w}},
    {{0, L[1] - 0.05, L[2]}, {0.13 * W + fat, 0.092 + fat, 0.104 * w + 0.022 * belly + fat}},
    {{0, B[1] - 0.052, B[2] + 0.01}, {0.158 * W + fat, 0.118 * w + fat, 0.12 * w + 0.022 * belly + fat}},
    {{0, cy - 0.044, cz + 0.032}, {0.178 * W + fat, 0.142 * w + fat, 0.142 * w + fat}},
    {{0, cy - 0.01, cz + 0.104}, {0.134 * W + fat, 0.108 * w + fat, 0.11 * w + fat}},
  }, .k = 0.06});
  // the neck is all muscle: from the crest straight down to the shoulders
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Head"}, .keys = {
    {{0, n1[1] - 0.025, n1[2] - 0.05}, {0.125 * w + fat, 0.108 * w + fat}},
    {{0, n2[1] - 0.006, n2[2] - 0.012}, {0.1 * w + fat, 0.09 * w + fat, 0.08 * w}},
    {h(0, 0.03, -0.004), {0.062 * hs, 0.052 * hs}},
  }, .k = 0.055});
  const double crest = k.b("crest"), pads = k.b("pads");
  if (crest > 0.05) f.tube({.part = "neck", .bones = {"Chest", "Neck2", "Head"}, .keys = {{{0, cy + 0.052 * w, cz + 0.04}, {0.085 * w, 0.045}}, {{0, n2[1] + 0.05 * w, n2[2] - 0.05}, {0.064, 0.036 + 0.02 * crest}}, {h(0, 0.07 + 0.015 * crest, -0.035), {0.04 * hs, 0.032 * hs}}}, .k = 0.05});
  primateHead(k, faceOf(k.traits));
  if (pads > 0.05) f.both([&] {
    // (a plate from the temple to the jaw, its rim a little forward)
    f.tube({.part = "pad", .bones = {"Head"}, .keys = {{h(0.044, 0.1, 0.056), {0.018 * hs, 0.013 * hs}}, {h(0.066 + 0.01 * pads, 0.066, 0.056), {(0.024 + 0.012 * pads) * hs, 0.014 * hs}}, {h(0.07 + 0.013 * pads, 0.018, 0.056), {(0.026 + 0.012 * pads) * hs, 0.015 * hs}}, {h(0.054 + 0.005 * pads, -0.022, 0.056), {0.022 * hs, 0.014 * hs}}}, .k = 0.018 * hs, .side = {1, 0, -0.35}});
    f.tube({.part = "pad", .bones = {"Head"}, .keys = mapped(List<V2>{{0.058, 0.108}, {0.09, 0.08}, {0.102, 0.036}, {0.088, -0.012}, {0.056, -0.034}}, [&](const V2& e) -> TubeKey { return {h(0.05 + (e[0] - 0.05) * (0.75 + 0.25 * pads), e[1], 0.064), 0.0085 * hs}; }), .k = 0.008 * hs});
    f.ball({.part = "neck", .at = h(0, -0.05, 0.035), .r = {0.05 * hs, 0.036 * hs * pads, 0.045 * hs}, .k = 0.03 * hs});
  });
  const double F = GRIP * hh, r = 0.0162 * hh, m = 0.45 + 0.55 * W;
  f.both([&] {
    f.limb("fore", 0.055, [&] {
      arm(k, {{0.07 * w, 0.09, 0.095}, {0.084 * m + fat * 0.6, 0.092 * m, 0.094 * m}, {0.068 * m + fat, 0.074 * m, 0.076 * m}, {0.053 * m + fat, 0.054 * m, 0.062 * m}, {0.061 * m + fat * 1.1, 0.06 * m, 0.065 * m}, {0.039 * m + fat * 0.4, 0.034 * m, 0.036 * m}}, {0.07, -0.05});
      hand(k, {.w = 0.0465 * hh, .r = r, .len = F, .thumb = F * 0.3, .wrist = 0.0385 * m});
    });
    f.limb("hind", 0.05, [&] {
      leg(k, {{0.066 * w, 0.082, 0.085}, {0.064 * m + fat * 0.8, 0.076 * m, 0.072 * m}, {0.05 * m + fat * 0.7, 0.05 * m, 0.054 * m}, {0.047 * m + fat * 0.8, 0.042 * m, 0.054 * m}, {0.035 * m + fat * 0.4, 0.034 * m, 0.034 * m}});
      foot(k, {.w = 0.0415 * hh, .r = r * 0.94, .len = F * 0.82, .ankle = 0.035 * m, .heel = 0.033 * hh});
    });
  });
  // what is muscle: the breast in two plates, the edge of the shoulder, the haunch
  const V3 S = k.j("LeftUpperArm"), E = k.j("LeftForearm"), H = k.j("LeftThigh"), K = k.j("LeftShin");
  const double low = cy - 0.054 - 0.135 * w - fat;
  f.both([&] {
    f.crease({{0.012, low + 0.03, cz + 0.12}, {0.05 * W, low + 0.004, cz + 0.055}, {0.1 * W, low + 0.025, cz + 0.02}, {0.13 * W, low + 0.07, cz + 0.02}}, 0.014, 0.009);
    f.crease({{S[0] + 0.01, S[1] + 0.11, S[2] - 0.11}, {S[0] + 0.05, S[1] + 0.01, S[2] - 0.1}, {E[0] + 0.03, (S[1] + E[1]) / 2, E[2] - 0.045}}, 0.017, 0.011);
    f.crease({{S[0] + 0.05, S[1] - 0.07, S[2] + 0.05}, {S[0] + 0.07, S[1] - 0.1, S[2]}, {S[0] + 0.04, S[1] - 0.1, S[2] - 0.05}}, 0.014, 0.007);
    f.crease({{H[0] + 0.03, H[1] + 0.07, H[2] + 0.075}, {H[0] + 0.055, H[1] - 0.01, H[2] + 0.095}, {K[0] + 0.035, K[1] + 0.045, K[2] + 0.03}}, 0.016, 0.01);
  });
  f.crease({{0, low + 0.045, cz + 0.13}, {0, low, cz + 0.05}, {0, low - 0.01, cz - 0.02}}, 0.012, 0.007);
  f.finer('y', 0, 0.07, 1.5);
  f.finer('y', h(0, -0.05, 0)[1], h(0, 0.1, 0)[1], 1.6);
  f.finer('y', h(0, -0.024, 0)[1], h(0, 0.012, 0)[1], 2.3);
  f.finer('z', h(0, 0, 0.06)[2], h(0, 0, 0.115 + 0.055 * k.b("muzzle"))[2], 1.7);
}

/** How far outside the bare face a place of the head is (under 0: on it), in head units. */
double faceEdge(const Traits& t, const Face& o, double u, double v, double w) {
  const double eyes = hypot((u - o.eye[0]) * 0.95, v - o.eye[1] - 0.004) - 0.036, mouth = hypot(u * 0.92, max(0.0, std::abs(v - 0.008) - 0.018)) - 0.048 * o.mw * 0.92, near = max(0.0, 0.02 - std::abs(eyes - mouth)) / 0.02;
  // (a plate of a cheek belongs to the face; under a long beard there is hair)
  const double much = t.body["pads"], pads = much > 0.05 ? hypot(u * 0.92, v - 0.04) - 0.082 - 0.012 * much : 1, chin = t.options["hair"] == "long" ? 0.6 * (-0.024 - v) : -1;
  return max(min(eyes, mouth, pads) - 0.005 * near * near, (pads < 1 ? 0.034 : 0.05) - w - 0.1 * max(0.0, 0.03 - v), chin);
}
/** How far inside the bare breast a place of the trunk is (over 0: bare); `ny` how far its skin looks up. */
double breast(const V3& chest, double x, double y, double z, double ny, double much) {
  return much < 0.05 ? -1 : 1 - hypot(x, z - chest[2] - 0.055) / (0.115 * much) - (y > chest[1] ? 9 : 0) - max(0.0, ny + 0.15) * 2;
}

/** The coat: clumps that lie flat, a fringe on the arms, and as long as the slider has it over all of it. */
void hair(Kit& k) {
  const Traits& t = k.traits;
  const double fur = k.b("fur"), hs = headOf(t), L = 0.5 + 0.5 * fur, much = k.b("breast");
  if (fur < 0.08) return;
  const auto h = k.local("Head", hs);
  const Face o = faceOf(t);
  const V3 c = h(0, 0, 0), chest = k.j("Chest");
  const double over = h(0, 0.06, 0)[1], mid = h(0, 0.05, 0)[1];
  const auto clump = [](double len, double wide, double gap, double rise, double droop, double seed, Fn<Vec3(const Vec3& p, const Vec3& n)> way) {
    return ShagOptions{.len = len, .wide = wide, .thick = 0.34, .droop = droop, .points = 4, .belly = 0.4, .gap = gap, .rise = rise, .seed = seed, .way = std::move(way)};
  };
  const auto inHead = [=](const ShagAt& q) -> V3 { return {std::abs(q.x - c[0]) / hs, (q.y - c[1]) / hs, (q.z - c[2]) / hs}; };
  const auto bare = [&](const ShagAt& q) { const V3 a = inHead(q); return faceEdge(t, o, a[0], a[1], a[2]); };
  const auto breastAt = [=](const ShagAt& q) { return breast(chest, q.x, q.y, q.z, q.n.y, much); };
  const auto down = [](double z) { return [z](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -1, z); }; };
  const auto lies = [](const ShagAt& q) { return q.part == "trunk" && q.s > 0.04 ? 0.85 : q.part == "neck" && q.s < 0.86 ? 0.85 : q.part == "leg" && q.s < 0.62 ? 0.85 : q.part == "arm" && q.s < 0.6 ? 0.85 : 0; };
  const auto back = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.55 - 0.5 * std::abs(n.x), -0.7 - 0.6 * max(0.0, n.y)); };
  k.shag([&](const ShagAt& q) { return (breastAt(q) > 0 || q.n.y > 0.55 ? 0 : q.n.y < -0.6 ? 0.3 : 1) * lies(q); }, clump(0.08 * L, 0.0175, 0.037, 0.05 + 0.02 * fur, 0.08, 0, back));
  k.shag([&](const ShagAt& q) { return (q.n.y > 0.5 ? 1 : 0) * lies(q); }, clump(0.08 * L, 0.0175, 0.037, 0.13, 0.02, 8, back));
  // (the long hair of the forearms hangs back from the wrist to the elbow, and that of the elbow over it)
  k.shag([](const ShagAt& q) { return q.part == "arm" && q.s > 0.4 && q.s < 0.93 && q.n.z < 0.15 ? 0.95 : q.part == "leg" && q.s > 0.35 && q.s < 0.92 && q.n.z < -0.2 ? 0.9 : 0; }, clump(0.062 * fur, 0.0175, 0.028, 0.24, 0, 2, down(-0.4)));
  k.shag([&](const ShagAt& q) { return q.part == "trunk" && q.n.y < -0.35 && breastAt(q) <= 0 ? 0.85 : 0; }, clump(0.05 * fur, 0.018, 0.033, 0.22, 0, 1, down(-0.3)));
  k.shag([&](const ShagAt& q) { return isOne(q.part, {"head", "cheek", "crest"}) && bare(q) > 0.012 && inHead(q)[2] < 0.078 ? 0.85 : 0; }, clump(0.028 * hs * L, 0.0105 * hs, 0.0165 * hs, 0.12, 0, 3, [=](const Vec3& p, const Vec3& n) { return Vec3(n.x * 0.5 + p.x, p.y > over ? 0.05 : -0.7, -1); }));
  k.shag([&](const ShagAt& q) { const double b = bare(q); return !isOne(q.part, {"muzzle", "jaw", "lip", "nose", "brow", "pad"}) && b > 0.004 && b < 0.026 && inHead(q)[1] < 0.06 ? 0.95 : 0; }, clump(0.034 * hs * (0.4 + 0.6 * fur), 0.0105 * hs, 0.0135 * hs, 0.32, 0.15, 4, [=](const Vec3& p, const Vec3&) { return Vec3(p.x, p.y - mid, -0.05); }));
  if (k.opt("hair") == "parted") k.shag([&](const ShagAt& q) { return isOne(q.part, {"head", "crest"}) && inHead(q)[1] > 0.085 && inHead(q)[2] < 0.09 ? 0.95 : 0; }, clump(0.052 * hs * L, 0.012 * hs, 0.014 * hs, 0.2, 0.5, 9, [](const Vec3& p, const Vec3&) { return Vec3(sign(either(p.x, 1)), -0.25, -0.3); }));
  if (k.opt("hair") != "long") return;
  // a cloak of hair: from the shoulders, the arms and the flanks nearly to the ground
  ShagOptions cloak = clump(0.15 * L, 0.0195, 0.03, 0.09, 0.3, 6, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.45, -1, -0.4); });
  cloak.belly = 0.5, cloak.vary = 0.7;
  k.shag([&](const ShagAt& q) { return ((q.part == "trunk" && q.n.y > -0.3) || (q.part == "arm" && q.s < 0.86 && q.n.z < 0.45) || (q.part == "neck" && q.n.y > -0.3) || (q.part == "leg" && q.s < 0.6)) && breastAt(q) <= 0 ? 0.8 : 0; }, cloak);
  // and a beard
  k.shag([&](const ShagAt& q) { const V3 a = inHead(q); return q.part == "jaw" && a[1] < -0.024 && a[2] > 0.05 ? 0.95 : 0; }, clump(0.042 * hs * L, 0.011 * hs, 0.0115 * hs, 0.3, 0.5, 7, [](const Vec3& p, const Vec3&) { return Vec3(p.x * 2, -1, 0.15); }));
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Places& body = places(t, skeleton, faceOf);
  const Str& pat = t.pattern;
  const RGB &dark = c["dark"], &light = c["light"], &face = c["face"], &lip = c["lip"];
  const bool head = isOne(p.part, {"head", "brow", "muzzle", "jaw", "lip", "nose", "cheek", "crest", "pad"});
  const double n = cloud(p.x, p.y, p.z, 0.08, t.seed) - 0.5;
  p.set(c["coat"]);
  if (p.on == "finger" || p.part == "palm" || p.part == "sole") {
    p.set(c["skin"]);
    if (p.on.empty()) p.mix(dark, 0.8 * edge(p.ny + n, 0.5, 0.2)), p.on = "skin";
    else if (p.ny > 0.2) p.tone(0.92 + 0.18 * noise(p.x, p.y, p.z, 0.014, 3));
    return;
  }
  if (p.on == "ear" || p.on == "earIn") return void(p.set(c["ear"]).tone(p.on == "ear" ? 0.86 : 1));
  if (!head) {
    const V3 L = body.j("Loin");
    const double by = body.j("Body")[1];
    if (p.part == "trunk" || p.part == "neck") p.mix(dark, 0.4 * edge(-p.round + 60 * n, 20, 20));
    if (pat == "silver" && (p.part == "trunk" || p.part == "leg")) {
      // the saddle: from behind the shoulders over the back and down on the thighs
      const double z = p.z - L[2], top = edge(p.y - L[1] + 0.35 * n + 0.6 * min(0.0, z + 0.04), -0.035, 0.05);
      p.mix(light, 0.92 * top * (1 - edge(z + 0.12 * n, 0.115, 0.04)) * (p.part == "leg" ? 1 - edge(p.s + 0.4 * n, 0.3, 0.1) : 1));
    }
    if (pat == "tuft" && (p.part == "trunk" || p.part == "leg")) {
      const V3 H = body.j("Hips");
      p.mix(light, 1 - edge(hypot(p.x, p.y - H[1] + 0.02, p.z - H[2] + 0.1) + 0.1 * n, 0.062, 0.012));
    }
    if (pat == "grey") p.mix(light, 0.5 * edge(p.round + 80 * n, 20, 30));
    if (pat == "red") p.mix(light, 0.5 * edge(p.ny + 1.2 * n, 0.35, 0.3)).mix(dark, 0.5 * edge(0.5 - p.y / by + 0.8 * n, 0.2, 0.3));
    if (p.part == "trunk" && p.on != "lock") {
      const double b = breast(body.j("Chest"), p.x, p.y, p.z, p.ny, t.body["breast"]) + 0.5 * n;
      p.mix(face, edge(b, 0.02, 0.05));
      if (b > 0.05) p.on = "skin";
    }
  } else {
    const V3 o = body.h(0, 0, 0);
    const double hs = body.hs, u = std::abs(p.x - o[0]) / hs, v = (p.y - o[1]) / hs, w = (p.z - o[2]) / hs, d = faceEdge(t, body.face, u, v, w) + 0.01 * n, bare = p.part == "pad" ? edge(p.nz, -0.1, 0.1) : 1 - edge(d, 0, 0.0035);
    p.mix(face, bare);
    if (bare > 0.5 && p.on.empty()) {
      p.on = "skin";
      p.mix(lip, 0.4 * (1 - edge(hypot(u, v) + 0.01 * n, 0.036, 0.016)));
      p.mix(dark, 0.5 * (1 - edge(hypot(u - 0.027, v - 0.062) + 0.004 * n, 0.02, 0.006)));
    }
    if (p.part == "lip") p.mix(lip, 0.8);
    if (p.on == "lid") p.set(face).tone(0.8);
  }
  if (p.on == "lock") p.tone(0.88 + 0.24 * noise(p.x, p.y, p.z, 0.014, 5));
}

void parts(Kit& k) {
  const Face o = faceOf(k.traits);
  const auto h = k.local("Head", o.hs);
  const double hh = k.b("hands"), F = GRIP * hh, r = 0.0162 * hh, e = k.b("ears");
  const V3 E = h(0.07 + 0.007 * e, 0.056, 0);
  k.eye({.at = h(o.eye[0], o.eye[1], o.eye[2]), .r = o.eye[3] * o.hs, .dir = {0.16, -0.02, 1}, .iris = 0.82, .pupil = 0.5, .lid = 20, .slant = 4 * k.b("brow"), .rim = 0.24});
  primateTeeth(k, o, 1.1);
  primateEar(k, E, {0.0145 * e * o.hs, 0.0175 * e * o.hs}, 52);
  digits(k, {.w = 0.0465 * hh, .r = r, .len = F, .thumb = F * 0.36, .bones = {"Hand", "Paw", "Fingers", "Index"}, .big = {"Thumb", "Thumb2"}, .bigR = 1.02});
  digits(k, {.w = 0.0415 * hh, .r = r * 0.94, .len = F * 0.8, .thumb = F * 0.4, .bones = {"Foot", "Toe", "Toes", ""}, .big = {"BigToe", "BigToe2"}, .bigR = 1.25});
  hair(k);
  dressed(k, {.h = h, .face = o, .ear = E, .F = F, .r = r, .w = 0.0465 * hh}, true);
  remember(k, {.knuckles = true, .finger = F, .face = o});
}

SpeciesDef gorilla() {
  return {
    .id = "gorilla",
    .label = "Gorilla",
    .about = "The great apes: a mountain on its knuckles, and its kin.",
    .group = "jungle",
    .plan = "quadruped",
    .scale = 1.35,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.4}},
      {"arms", {"Arms", 0.75, 1.35}},
      {"trunk", {"Length", 0.75, 1.25}},
      {"bulk", {"Bulk", 0.5, 1.3}},
      {"belly", {"Belly", 0, 2.4}},
      {"neck", {"Neck", 0.7, 1.6}},
      {"head", {"Head", 0.7, 1.5}},
      {"crest", {"Crest", 0, 1.6}},
      {"crown", {"Crown", 0.85, 1.3}},
      {"muzzle", {"Muzzle", 0.5, 1.6}},
      {"brow", {"Brow", 0, 1.4}},
      {"cheeks", {"Cheeks", 0.4, 1.8}},
      {"pads", {"Cheek pads", 0, 1.6, 0}},
      {"eyes", {"Eyes", 0.6, 2}},
      {"ears", {"Ears", 0.6, 2.6}},
      {"hands", {"Hands and feet", 0.75, 1.35}},
      {"breast", {"Bare breast", 0, 1.4}},
      {"fur", {"Fur", 0, 2}},
    },
    .options = {{"hair", {"Hair", {"short", "long", "parted"}}}, {"nose", {"Nose", {"broad", "small"}}}},
    .patterns = {"silver", "plain", "grey", "tuft", "red"},
    .colors = {{"coat", "#2f2c30"}, {"dark", "#1c1a1e"}, {"light", "#a9a7a8"}, {"face", "#3b3539"}, {"skin", "#332d31"}, {"lip", "#4b4045"}, {"eyes", "#8a5520"}, {"rim", "#141114"}, {"mouth", "#3a1a20"}, {"ear", "#3b3539"}, {"nostril", "#120f11"}},
    .breeds = {
      {"silverback", {.label = "Silverback", .about = "The old male of a troop: a crested skull and a saddle of silver."}},
      {"female", {.label = "Female", .about = "Two thirds of his weight and most of the sense.", .size = 0.8, .body = {{"bulk", 0.78}, {"crest", 0.15}, {"crown", 0.92}, {"brow", 0.8}, {"head", 0.95}, {"arms", 0.95}, {"belly", 1.6}, {"muzzle", 0.95}, {"breast", 0.85}, {"fur", 0.9}, {"neck", 0.95}, {"ears", 1.1}, {"eyes", 1.12}}, .pattern = "plain", .colors = {{"coat", "#38312f"}, {"dark", "#211d1d"}, {"light", "#8a7568"}}}},
      {"mountain", {.label = "Mountain gorilla", .about = "Up where it is cold and wet, and dressed for it.", .size = 0.98, .body = {{"bulk", 1.12}, {"crest", 1.35}, {"fur", 2}, {"brow", 1.1}, {"arms", 0.95}, {"belly", 1.4}, {"breast", 0.75}, {"ears", 0.8}, {"muzzle", 0.92}}, .pattern = "silver", .colors = {{"coat", "#23232a"}, {"dark", "#141419"}, {"light", "#b9bbc4"}, {"face", "#2b2a30"}, {"skin", "#26252a"}, {"lip", "#3c3a42"}, {"eyes", "#7a3f18"}, {"ear", "#2b2a30"}}}},
      {"young", {.label = "Young one", .about = "A round belly, a white tuft behind and no idea of danger.", .size = 0.42, .body = {{"head", 1.4}, {"eyes", 1.7}, {"crest", 0}, {"crown", 1.06}, {"brow", 0.35}, {"muzzle", 0.72}, {"ears", 1.5}, {"bulk", 0.78}, {"arms", 0.86}, {"legs", 0.92}, {"trunk", 0.85}, {"belly", 2}, {"neck", 0.75}, {"hands", 1.1}, {"fur", 1.15}, {"breast", 0.6}, {"cheeks", 1.15}}, .pattern = "tuft", .colors = {{"coat", "#3a3336"}, {"dark", "#231f22"}, {"light", "#efe8df"}, {"face", "#4a4044"}, {"skin", "#40373a"}, {"eyes", "#6f3f18"}, {"ear", "#54484c"}, {"lip", "#5e4f54"}}}},
      {"chimpanzee", {.label = "Chimpanzee", .about = "Great ears, a long upper lip and a head full of plans.", .size = 0.68, .body = {{"breast", 0}, {"bulk", 0.62}, {"crest", 0}, {"brow", 0.62}, {"muzzle", 1.12}, {"ears", 2.3}, {"arms", 0.98}, {"legs", 1.02}, {"head", 0.98}, {"crown", 1.0}, {"eyes", 1.35}, {"belly", 1.1}, {"fur", 0.9}, {"neck", 1.15}, {"hands", 0.92}, {"trunk", 0.9}, {"cheeks", 0.8}}, .options = {{"nose", "small"}}, .pattern = "plain", .colors = {{"coat", "#2b2526"}, {"dark", "#1a1617"}, {"light", "#d8cdbf"}, {"face", "#c89a80"}, {"skin", "#4a3a38"}, {"lip", "#a87866"}, {"eyes", "#7a4516"}, {"ear", "#d3a68c"}}}},
      {"bonobo", {.label = "Bonobo", .about = "Slim, long-legged, its hair parted in the middle, and all for peace.", .size = 0.64, .body = {{"bulk", 0.5}, {"crest", 0}, {"brow", 0.36}, {"muzzle", 0.96}, {"ears", 1.4}, {"arms", 1}, {"legs", 1.24}, {"head", 0.92}, {"crown", 0.95}, {"eyes", 1.3}, {"belly", 0.7}, {"fur", 1.05}, {"neck", 1.25}, {"hands", 0.95}, {"trunk", 0.92}, {"cheeks", 1.05}, {"breast", 0}}, .options = {{"nose", "small"}, {"hair", "parted"}}, .pattern = "plain", .colors = {{"coat", "#1f1c20"}, {"dark", "#121014"}, {"light", "#5a4a48"}, {"face", "#3a3032"}, {"skin", "#2c2527"}, {"lip", "#c07a78"}, {"eyes", "#8a4a1c"}, {"ear", "#4a3c3c"}}}},
      {"orangutan", {.label = "Orangutan", .about = "A cloak of red hair, cheek pads like a plate, and all the time there is.", .size = 0.9, .body = {{"breast", 0}, {"bulk", 0.78}, {"crest", 0.1}, {"brow", 0.12}, {"muzzle", 1.18}, {"ears", 0.62}, {"arms", 1.24}, {"legs", 0.76}, {"head", 1.05}, {"crown", 1.16}, {"eyes", 0.95}, {"belly", 2}, {"fur", 1.5}, {"pads", 1}, {"hands", 1.1}, {"trunk", 0.94}, {"cheeks", 1}}, .options = {{"hair", "long"}, {"nose", "small"}}, .pattern = "red", .colors = {{"coat", "#a84f22"}, {"dark", "#6b2c14"}, {"light", "#d07f3c"}, {"face", "#6a5350"}, {"skin", "#5a4340"}, {"lip", "#8a6a62"}, {"eyes", "#5a3418"}, {"ear", "#6a5350"}}}},
      {"white", {.label = "White ape", .about = "Out of an old story: snow on the shoulders, and eyes like ice.", .size = 1.3, .body = {{"bulk", 1.25}, {"crest", 1.1}, {"brow", 1.3}, {"arms", 1.06}, {"fur", 1.7}, {"belly", 0.9}, {"legs", 0.95}, {"muzzle", 1.05}, {"eyes", 1.05}, {"hands", 1.1}, {"breast", 0.95}}, .pattern = "grey", .colors = {{"coat", "#cfd2d9"}, {"dark", "#8791a3"}, {"light", "#ffffff"}, {"face", "#5f6a7c"}, {"skin", "#566072"}, {"lip", "#77839a"}, {"eyes", "#5cb7e6"}, {"ear", "#6d788c"}, {"rim", "#1c222c"}, {"nostril", "#1c222c"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 8,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.055, .gap = 0.0115, .much = 0.36, .dark = 0.36, .light = 0.13},
    .parts = parts,
    .channels = {{"gum", {"skin", "#b3565c"}}, {"claw", {"plastic", "#221c1f"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > k.j("Head")[1] - 0.09 ? 2.4 : 1; },
    .manner = {.neck = 0, .head = 0, .wag = 0, .graze = 40},
    .gaits = PRIMATE_GAITS(),
    .clips = primateClips().take(apeClips()).take(quadruped_clips::fights({"Bite", "Swipe", "Stamp"})).take({{"Swim", std::nullopt}, {"RunBadly", std::nullopt}}),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_gorilla() {
  bring_animals_clips_quadruped();
  bring_animals_primates();
  animals::registerSpecies(animals::gorilla());
}
}  // namespace fx
