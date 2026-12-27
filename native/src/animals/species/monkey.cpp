#include "../primates.h"

namespace fx::animals {

namespace {

using namespace primates;

/** A capuchin's bones as it stands, 1 unit = 0.8 m: 30 cm at the shoulder, its tail as long as the rest of it. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.392, 0}, .loin = {0.402, -0.085}, .hips = {0.392, -0.162}, .chest = {0.398, 0.085},
    .neck = {{0.42, 0.155}, {0.452, 0.185}}, .head = {0.484, 0.205}, .jaw = {0.488, 0.247},
    .tail = {{0.412, -0.212}, {0.43, -0.268}, {0.436, -0.328}, {0.426, -0.388}, {0.406, -0.446}, {0.384, -0.502}, {0.37, -0.56}, {0.374, -0.62}, {0.398, -0.674}, {0.44, -0.712}, {0.49, -0.722}},
    .fore = {.x = 0.062, .foot = 0.066, .blade = {0.43, 0.1}, .shoulder = {0.35, 0.142}, .elbow = {0.198, 0.1}, .wrist = {0.07, 0.118}, .ball = {0.017, 0.156}},
    .hind = {.x = 0.056, .foot = 0.066, .hip = {0.35, -0.168}, .knee = {0.208, -0.082}, .hock = {0.026, -0.18}, .ball = {0.017, -0.094}},
    .eye = {0.027, 0.545, 0.3}, .ear = {{0.07, 0.542, 0.23}, {0.09, 0.56, 0.22}},
  };
  return q;
}
constexpr double GRIP = 0.062;
double headOf(const Traits& t) { return 1.24 * t.body["head"] * (1 + 0.18 * t.toon); }
Face faceOf(const Traits& t) {
  const auto& b = t.body;
  const double e = b["eyes"];
  const Str& nose = t.options["nose"];
  return {.hs = headOf(t), .wide = 0.94 + 0.06 * b["cheeks"], .high = b["crown"], .mz = b["muzzle"], .mw = nose == "snout" ? 0.86 : 0.96, .mh = 0.78 + 0.18 * min(1.6, b["muzzle"]), .brow = b["brow"], .cheek = b["cheeks"], .crest = 0, .nose = nose, .eye = {0.0225 + 0.0045 * e, 0.061, 0.0985 - 0.003 * e, 0.0125 + 0.0045 * e}, .chin = 1};
}
Skel skeleton(const Traits& t) {
  const auto& b = t.body;
  const Str& tail = t.options["tail"];
  const double hs = headOf(t), F = GRIP * b["hands"], wide = 0.6 + 0.4 * b["bulk"];
  Skel s = primateSkeleton(proportioned(JOINTS(), {.legs = b["legs"], .arms = b["arms"], .trunk = b["trunk"], .neck = b["neck"], .tail = tail == "stub" ? 0.16 : b["tail"], .head = hs, .wide = wide, .shoulders = wide}), {.finger = F, .toe = F * 1.05}, hs, tail != "none");
  // (the eye's joint is where the eye is, whatever the face)
  const Face o = faceOf(t);
  const Vec3 h = s.where("Head");
  for (const char* n : {"LeftEye", "LeftLid"}) s.at[s.index[n]].set(h.x + o.eye[0] * hs, h.y + o.eye[1] * hs, h.z + o.eye[2] * hs);
  for (const char* n : {"RightEye", "RightLid"}) s.at[s.index[n]].set(h.x - o.eye[0] * hs, h.y + o.eye[1] * hs, h.z + o.eye[2] * hs);
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const double W = k.b("bulk"), w = 0.6 + 0.4 * W, fat = 0.009 * k.b("fur"), belly = k.b("belly"), hh = k.b("hands"), hs = headOf(t);
  const V3 B = k.j("Body"), P = k.j("Hips"), L = k.j("Loin"), C = k.j("Chest"), n1 = k.j("Neck1"), n2 = k.j("Neck2");
  f.cell = 0.0128;
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, P[1] - 0.006, P[2] - 0.056}, {0.046 * w, 0.044}},
    {{0, P[1] - 0.014, P[2] - 0.012}, {0.066 * w + fat * 0.6, 0.06 + fat * 0.5}},
    {{0, L[1] - 0.024, L[2]}, {0.058 * W + fat, 0.05 + fat, 0.052 + 0.012 * belly + fat}},
    {{0, B[1] - 0.026, B[2] + 0.005}, {0.062 * W + fat, 0.054 + fat, 0.058 + 0.016 * belly + fat}},
    {{0, C[1] - 0.03, C[2] + 0.016}, {0.068 * W + fat, 0.06 + fat, 0.07 * w + fat}},
    {{0, C[1] - 0.02, C[2] + 0.072}, {0.055 * W + fat, 0.05 + fat, 0.052 + fat}},
  }, .k = 0.04});
  const auto h = k.local("Head", hs);
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Head"}, .keys = {
    {{0, n1[1] - 0.028, n1[2] - 0.03}, 0.05 * w + fat},
    {{0, n2[1] - 0.008, n2[2] + 0.002}, 0.043 * w + fat},
    {h(0, 0.028, 0.016), 0.044 * hs},
  }, .k = 0.035});
  primateHead(k, faceOf(t));
  const double F = GRIP * hh, r = 0.0088 * hh, m = 0.55 + 0.45 * W;
  f.both([&] {
    f.limb("fore", 0.03, [&] {
      arm(k, {{0.03 * w, 0.045, 0.045}, {0.034 * m + fat * 0.4, 0.04, 0.042}, {0.028 * m + fat * 0.6, 0.031 * m, 0.033 * m}, {0.0225 * m + fat * 0.6, 0.0235 * m, 0.027 * m}, {0.0255 * m + fat * 0.7, 0.026 * m, 0.027 * m}, {0.0165 * m + fat * 0.3, 0.0155 * m, 0.0155 * m}});
      hand(k, {.w = 0.0225 * hh, .r = r, .len = F, .thumb = F * 0.3, .wrist = 0.0165 * m});
    });
    f.limb("hind", 0.034, [&] {
      leg(k, {{0.04 * w, 0.058, 0.058}, {0.036 * m + fat * 0.5, 0.05 * m, 0.046 * m}, {0.027 * m + fat * 0.5, 0.0285 * m, 0.032 * m}, {0.025 * m + fat * 0.6, 0.023 * m, 0.032 * m}, {0.017 * m + fat * 0.3, 0.0165 * m, 0.0165 * m}});
      foot(k, {.w = 0.0215 * hh, .r = r, .len = F, .ankle = 0.0165 * m, .heel = 0.0165 * hh});
    });
  });
  // the muscles are drawn in: the edge of the shoulder and the haunch
  const V3 S = k.j("LeftUpperArm"), H = k.j("LeftThigh"), K = k.j("LeftShin");
  f.both([&] {
    f.crease({{S[0] + 0.01, S[1] + 0.06, S[2] - 0.052}, {S[0] + 0.03, S[1] - 0.005, S[2] - 0.05}, {S[0] + 0.02, S[1] - 0.06, S[2] - 0.036}}, 0.009, 0.0055);
    f.crease({{H[0] + 0.012, H[1] + 0.045, H[2] + 0.044}, {H[0] + 0.03, H[1] - 0.01, H[2] + 0.06}, {K[0] + 0.02, K[1] + 0.03, K[2] + 0.024}}, 0.009, 0.0055);
  });
  if (const List<Str>& tails = k.skel.roles.tail; !tails.empty()) {
    const Str kind = k.opt("tail");
    const double T = min(1.1, 0.7 + 0.3 * k.b("tail")), thin = kind == "gripping" ? 0.0145 : kind == "tufted" ? 0.011 : 0.0125;
    List<V3> pts = mapped(tails, [&](const Str& x) { return k.j(x); });
    if (kind == "stub") pts = {pts[0], pts[4], pts[8]};
    else {
      const V3 a = pts[pts.size() - 2], z = pts.back();
      pts.push_back({0, z[1] * 2 - a[1] + 0.004, z[2] * 2 - a[2] + 0.012});
    }
    List<TubeKey> keys{{{0, P[1] - 0.004, P[2] - 0.03}, 0.028}};
    for (size_t i = 0; i < pts.size(); i++) keys.push_back({pts[i], (lerp(0.0235, thin, smoothstep(0, 0.7, double(i) / (pts.size() - 1))) + fat * 0.45) * T});
    f.limb("tail", 0.022, [&] { f.tube({.part = "tail", .bones = listOf<Str>("Hips", tails), .keys = keys, .k = 0.02}); });
  }
  f.finer('y', 0, 0.045, 1.5);
  f.finer('y', h(0, -0.045, 0)[1], h(0, 0.105, 0)[1], 1.7);
  f.finer('y', h(0, -0.022, 0)[1], h(0, 0.014, 0)[1], 2.5);
  f.finer('z', h(0, 0, 0.055)[2], h(0, 0, 0.115 + 0.05 * k.b("muzzle"))[2], 1.75);
  f.finer('x', 0, 0.05 * hs, 1.35);
}

/** How far outside the bare face a place of the head is (under 0: on it), in head units: the paint and the hair go by it. */
double faceEdge(const Traits& t, const Face& o, double u, double v, double w) {
  const auto& e = o.eye;
  const double big = t.pattern == "masked" || t.pattern == "ringed" ? 0.8 : 1;
  const double eyes = hypot(u - e[0] * 1.02, (v - e[1] + 0.002) * 1.02) - 0.0305 * big, mouth = hypot(u * 0.98, max(0.0, std::abs(v - 0.008) - 0.012)) - 0.046 * o.mw, near = max(0.0, 0.02 - std::abs(eyes - mouth)) / 0.02;
  return max(min(eyes, mouth) - 0.005 * near * near, 0.052 - w - 0.12 * max(0.0, 0.03 - v), t.options["hair"] == "beard" ? 0.6 * (-0.014 - v) : -1);
}
/** Hair where it is long. `hair` says of what kind it is; the slider how much there is of it. */
void hair(Kit& k) {
  const Traits& t = k.traits;
  const Str kind = k.opt("hair");
  const double fur = k.b("fur"), hs = headOf(t), L = 0.6 + 0.4 * fur;
  const auto h = k.local("Head", hs);
  const Face o = faceOf(t);
  const auto clump = [](double len, double wide, double gap, double rise, double droop, double seed, Fn<Vec3(const Vec3& p, const Vec3& n)> way, double vary = 0.5) {
    return ShagOptions{.len = len, .wide = wide, .thick = 0.3, .droop = droop, .points = 4, .belly = 0.4, .gap = gap, .rise = rise, .seed = seed, .way = std::move(way), .vary = vary};
  };
  const auto back = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.45 - 0.5 * std::abs(n.x), -0.75 - 0.6 * max(0.0, n.y)); };
  const auto down = [](double z) { return [z](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -1, z); }; };
  if (fur > 0.12) {
    // clumps that lie flat over the trunk and the thick of the limbs, and a fringe where the light falls through
    k.shag([](const ShagAt& q) { return (q.part == "trunk" && q.s > 0.05 ? 0.8 : q.part == "neck" && q.s < 0.75 ? 0.8 : q.part == "leg" && q.s < 0.5 ? 0.75 : q.part == "arm" && q.s < 0.62 ? 0.75 : 0) * (q.n.y < -0.6 ? 0.3 : 1); }, clump(0.046 * L, 0.0135, 0.027, 0.05 + 0.03 * fur, 0.05, 0, back));
    k.shag([](const ShagAt& q) { return q.part == "arm" && q.s > 0.45 && q.s < 0.93 && q.n.z < -0.2 ? 0.9 : q.part == "leg" && q.s > 0.35 && q.s < 0.9 && q.n.z < -0.35 ? 0.9 : 0; }, clump(0.032 * fur, 0.01, 0.018, 0.25, 0, 2, down(-0.35)));
    k.shag([](const ShagAt& q) { return (q.part == "trunk" || q.part == "neck") && q.n.y < -0.4 ? 0.85 : 0; }, clump(0.034 * fur, 0.011, 0.021, 0.22, 0, 1, down(-0.3)));
  }
  // the head: a short nap that ends round the bare face, longer at the cheeks
  const V3 c = h(0, 0, 0);
  const auto at = [=](const ShagAt& q) -> V3 { return {std::abs(q.x - c[0]) / hs, (q.y - c[1]) / hs, (q.z - c[2]) / hs}; };
  const auto bare = [&](const ShagAt& q) { const V3 a = at(q); return faceEdge(t, o, a[0], a[1], a[2]); };
  const double mid = h(0, 0.045, 0)[1], over = h(0, 0.06, 0)[1], ruff = kind == "mane" ? 0.66 : kind == "ruff" || kind == "beard" ? 0.4 : kind == "cape" || kind == "mantle" ? 0.5 : 0.28;
  if (fur > 0.05) {
    k.shag([&](const ShagAt& q) { return isOne(q.part, {"head", "cheek", "crest"}) && bare(q) > 0.012 && at(q)[2] < 0.075 && (kind != "cap" || at(q)[1] < 0.1) ? 0.8 : 0; },
      clump(0.021 * hs * L, 0.0095 * hs, 0.0165 * hs, 0.1, 0, 3, [=](const Vec3& p, const Vec3& n) { return Vec3(n.x * 0.6 + p.x, p.y > over ? 0.1 : -0.6, -1); }));
    // round the face, standing off it
    k.shag([&](const ShagAt& q) { const double b = bare(q), y = at(q)[1]; return !isOne(q.part, {"muzzle", "jaw", "lip", "nose", "brow"}) && b > 0.004 && b < (kind == "mane" ? 0.045 : 0.026) && y < (kind == "mane" ? 0.2 : 0.06) ? 0.95 : 0; },
      clump(0.105 * hs * ruff * (0.45 + 0.55 * fur), 0.0115 * hs * (kind == "ruff" || kind == "beard" ? 1.15 : kind == "mane" ? 1.2 : 0.9), 0.0135 * hs, 0.36, 0.12, 4, [=](const Vec3& p, const Vec3&) { return Vec3(p.x, p.y - mid, -0.045); }));
  }
  if (kind == "cap") k.shag([&](const ShagAt& q) { return isOne(q.part, {"head", "crest"}) && at(q)[1] > 0.09 && at(q)[2] < 0.085 ? 0.95 : 0; }, clump(0.036 * hs * L, 0.011 * hs, 0.0125 * hs, 0.55, 0, 5, [](const Vec3& p, const Vec3&) { return Vec3(p.x * 5, 0.5, -0.55); }));
  if (kind == "mane") k.shag([&](const ShagAt& q) { return isOne(q.part, {"neck", "head", "cheek"}) && bare(q) > 0.03 ? 0.9 : 0; }, clump(0.062 * hs * L, 0.0165 * hs, 0.02 * hs, 0.24, 0.3, 6, [=](const Vec3& p, const Vec3&) { return Vec3(p.x * 0.7, (p.y - mid) * 0.7 - 0.06, -0.09); }));
  if (kind == "beard") k.shag([&](const ShagAt& q) { const V3 a = at(q); return (q.part == "jaw" && a[1] < -0.012 && a[2] > 0.03) || (isOne(q.part, {"neck", "jaw", "cheek"}) && a[1] < 0.02 && q.n.y < 0.1 && a[2] > -0.03) ? 0.95 : 0; }, clump(0.062 * hs * L, 0.0135 * hs, 0.014 * hs, 0.36, 0.4, 10, [](const Vec3& p, const Vec3&) { return Vec3(p.x * 2.5, -1, 0.1); }));
  // a cape over the shoulders; a mantle that hangs from the flanks
  const V3 loin = k.j("Loin");
  const double ly = loin[1], lz = loin[2];
  if (kind == "cape") k.shag([=](const ShagAt& q) { return ((q.part == "trunk" && q.z > lz + 0.03) || q.part == "neck" || (q.part == "arm" && q.s < 0.4)) && q.n.y > -0.45 ? 0.9 : 0; }, clump(0.1 * L, 0.018, 0.024, 0.16, 0.2, 7, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.5, -0.75, -0.6 - 0.4 * n.y); }));
  if (kind == "mantle") k.shag([=](const ShagAt& q) { return q.part == "trunk" && std::abs(q.n.x) > 0.35 && q.y > ly - 0.05 && q.y < ly + 0.022 ? 1 : 0; }, clump(0.17 * L, 0.0155, 0.015, 0.3, 0.42, 8, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.6, -0.55, -0.6); }, 0.3));
  // the tail: a tuft on its end, or bushy all along
  const Str tail = k.opt("tail");
  const List<V3> T = mapped(k.skel.roles.tail, [&](const Str& n) { return k.j(n); });
  if (T.empty()) return;
  const auto along = [T](const Vec3& p, const Vec3&) {
    int b = 0;
    double m = INF;
    const int n = static_cast<int>(T.size());
    for (int i = 0; i < n; i++) if (const double d = hypot(p.y - T[i][1], p.z - T[i][2]); d < m) m = d, b = i;
    const V3 &a = T[max(0, b - 1)], &c = T[min(n - 1, b + 1)];
    return Vec3(0, c[1] - a[1], c[2] - a[2]);
  };
  const bool ringed = t.pattern == "ringed";
  if (tail == "tufted") k.shag([](const ShagAt& q) { return q.part == "tail" && q.s > 0.72 ? 1 : 0; }, clump(0.085 * L, 0.0135, 0.0125, 0.22, 0.25, 9, along));
  if (tail == "bushy") k.shag([](const ShagAt& q) { return q.part == "tail" && q.s > 0.08 ? 0.95 : 0; }, clump((ringed ? 0.03 : 0.042) * L, 0.0135, ringed ? 0.014 : 0.0165, 0.42, 0, 9, along));
  if (tail == "stub") k.shag([](const ShagAt& q) { return q.part == "tail" && q.s > 0.2 ? 0.95 : 0; }, clump(0.032 * L, 0.012, 0.014, 0.4, 0, 9, along));
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Places& body = places(t, skeleton, faceOf);
  const Str& pat = t.pattern;
  const RGB &dark = c["dark"], &light = c["light"], &accent = c["accent"], &face = c["face"];
  const bool head = isOne(p.part, {"head", "brow", "muzzle", "jaw", "lip", "nose", "cheek", "crest"}), ring = pat == "ringed", mantled = pat == "mantled";
  const double n = cloud(p.x, p.y, p.z, 0.05, t.seed) - 0.5;
  p.set(c["coat"]);
  if (p.on == "finger" || p.part == "palm" || p.part == "sole") {
    // bare hands; the hair comes down over the back of them
    p.set(c["skin"]);
    if (p.on.empty()) p.mix(dark, 0.75 * edge(p.ny + n, 0.5, 0.2)), p.on = "skin";
    else if (p.ny > 0.2) p.tone(0.92 + 0.16 * noise(p.x, p.y, p.z, 0.008, 3));
    return;
  }
  if (p.on == "ear") return void(p.set(ring ? light : c["ear"]).tone(0.86));
  if (p.on == "earIn") return void(p.set(c["ear"]));
  const bool limb = p.part == "arm" || p.part == "leg", tail = p.part == "tail";
  if (!head) {
    // paler below, darker along the back, with a ragged edge
    if (p.part == "trunk" || p.part == "neck") p.mix(light, (mantled || pat == "plain" ? 0.25 : 0.88) * edge(-p.round + 60 * n, pat == "capped" ? 52 : 34, 12)).mix(dark, 0.35 * edge(p.round + 70 * n, 62, 16));
    if (limb) p.mix(light, (mantled ? 0 : 0.5) * edge(-p.nx * p.side + 0.8 * n, 0.55, 0.25) * (p.s < 0.6 ? 1 : 0));
  }
  if (pat == "capped") {
    const V3 S = body.j("LeftUpperArm");
    if (limb) p.mix(dark, 0.85 * edge(p.s + 0.4 * n, p.part == "arm" ? 0.56 : 0.5, 0.08));
    if (tail) p.mix(dark, 0.75 * edge(p.s + 0.3 * n, 0.25, 0.2));
    // the cream of the face runs down over the breast and the shoulders
    if (!head) p.mix(light, 0.95 * (1 - edge(hypot((std::abs(p.x) - 0.04) * 0.9, p.y - S[1] - 0.03, p.z - S[2] - 0.05) + 0.05 * n, 0.082, 0.014)));
  }
  if (pat == "pale" || pat == "plain" || pat == "snowy") {
    if (limb) p.mix(dark, 0.6 * edge(p.s + 0.4 * n, 0.62, 0.12));
    if (tail) p.mix(dark, 0.5 * edge(p.s + 0.3 * n, 0.5, 0.3));
  }
  if (pat == "plain" && p.part == "trunk") p.mix(light, 0.45 * edge(p.round + 60 * n, 40, 20));
  if (pat == "masked") {
    if (limb) p.mix(accent, 0.95 * edge(p.s + 0.35 * n, 0.4, 0.08));
    if (p.part == "trunk") p.mix(accent, 0.4 * edge(p.round + 60 * n, 46, 20));
    if (tail) p.mix(dark, edge(p.s + 0.05 * n, 0.84, 0.03));
  }
  if (pat == "bluenose") {
    if (limb) p.mix(dark, 0.5 * edge(p.s + 0.4 * n, 0.5, 0.2));
    if (p.part == "neck") p.mix(light, 0.9 * edge(-p.ny + 0.2 * n, 0.35, 0.15));
  }
  if (mantled) {
    const double ly = body.j("Loin")[1];
    if (p.part == "trunk") p.mix(light, edge(std::abs(p.nx), 0.34, 0.1) * edge(p.y, ly - 0.055, 0.01) * (1 - edge(p.y, ly + 0.026, 0.008)));
    if (tail) p.mix(light, edge(p.s + 0.1 * n, 0.42, 0.06));
  }
  if (ring) {
    if (tail) p.set(light).mix(dark, stripes(p, p.s, 0.142, 0.5, 0.02, 1, 0.06) + edge(p.s, 0.95, 0.01));
    if (limb) p.mix(light, 0.55 * edge(p.s + 0.4 * n, 0.5, 0.2));
  }
  // bare seats
  if (isOne(t.options["tail"], {"plain", "stub", "none", "tufted"}) && (p.part == "trunk" || p.part == "leg") && !mantled && pat != "masked") {
    const V3 H = body.j("Hips");
    const double d = hypot((std::abs(p.x) - 0.026) * 1.1, p.y - H[1] + 0.03, (p.z - H[2] + 0.075) * 0.55);
    if (p.nz < -0.1 && d < (pat == "bluenose" ? 0.05 : 0.036)) {
      p.set(c["rump"]);
      if (pat == "bluenose") p.mix(accent, 1 - edge(std::abs(p.x) + 0.02 * n, 0.012, 0.008));
      if (p.on.empty()) p.on = "skin";
    }
  }
  if (head) {
    const V3 o = body.h(0, 0, 0);
    const double hs = body.hs, u = std::abs(p.x - o[0]) / hs, v = (p.y - o[1]) / hs, w = (p.z - o[2]) / hs, d = faceEdge(t, body.face, u, v, w) + 0.012 * n, bare = 1 - edge(d, 0, 0.0035), ex = body.face.eye[0], ey = body.face.eye[1];
    if (pat == "capped" || pat == "pale") p.mix(light, (pat == "pale" ? 0.7 : 1) * (1 - edge(d + 0.02 * n, 0.021, 0.006)) * edge(w, 0.012, 0.012));
    // the cap comes down to a point between the brows
    if (pat == "capped") p.mix(dark, edge(v + 0.77 * max(0.0, 0.02 - u) + 0.02 * n - 0.25 * max(0.0, 0.03 - w), 0.104, 0.005));
    if (pat == "pale") p.mix(dark, 0.6 * edge(v + 0.02 * n, 0.112, 0.012));
    if (mantled) p.mix(light, (1 - edge(d + 0.015 * n, 0.032, 0.006)) * edge(w, -0.005, 0.012));
    if (pat == "snowy") p.mix(light, 0.7 * (1 - edge(d + 0.02 * n, 0.02, 0.01)));
    if (pat == "masked" || ring) p.mix(light, 1 - edge(d + 0.01 * n, ring ? 0.02 : 0.012, 0.005)).mix(dark, 0.85 * edge(v + 0.01 * n, ring ? 0.13 : 0.106, 0.006));
    if (pat == "bluenose") p.mix(light, (1 - edge(v + 0.1 * n - 0.4 * min(0.0, w - 0.02), 0.012, 0.01)) * (1 - bare)).mix(dark, 0.5 * edge(v, 0.1, 0.02));
    p.mix(face, bare);
    if (pat == "masked" && bare > 0.5) p.mix(dark, 1 - edge(hypot(u * 0.9, v - 0.012) + 0.004 * n, 0.034, 0.004));
    if (ring) p.mix(dark, 1 - edge(hypot((u - ex) * 0.95, v - ey + 0.004 + 0.25 * (u - ex)), 0.0265, 0.004)).mix(dark, edge(w, 0.123, 0.004) * edge(v, 0, 0.006));
    if (pat == "bluenose") {
      // blue ridges either side of a red nose
      const double top = edge(w, 0.098, 0.006) * edge(v, 0.004, 0.006), mid = 1 - edge(u + 0.002 * n, 0.0125, 0.003);
      p.mix(c["mark"], top * (1 - mid) * (1 - edge(v - 0.35 * max(0.0, 0.03 - u), 0.05, 0.004)) * (1 - 0.35 * stripes(p, u, 0.0085, 0.34, 0.1, 2, 0.2))).mix(accent, mid * edge(w, 0.098, 0.006) * edge(v, 0, 0.004) * (1 - edge(v, 0.074, 0.005)));
    }
    if (bare > 0.5 && p.on.empty()) {
      p.on = "skin";
      // a flush over the cheeks
      p.mix(c["lip"], 0.35 * (1 - edge(hypot(u - 0.034, v - 0.03) + 0.006 * n, 0.014, 0.01)));
    }
    if (p.part == "lip") p.mix(pat == "masked" ? dark : c["lip"], 0.85);
    if (p.on == "lid") p.set(ring ? dark : face).tone(0.86);
  }
  if (p.on == "lock") p.tone(0.9 + 0.2 * noise(p.x, p.y, p.z, 0.01, 5));
}

void parts(Kit& k) {
  const Face o = faceOf(k.traits);
  const auto h = k.local("Head", o.hs);
  const double hh = k.b("hands"), F = GRIP * hh, r = 0.0088 * hh, e = k.b("ears"), brow = k.b("brow");
  const Str kind = k.opt("ears");
  const V3 E = h(0.074 * o.wide + 0.008 * e, kind == "round" ? 0.056 : 0.078, 0.006);
  k.eye({.at = h(o.eye[0], o.eye[1], o.eye[2]), .r = o.eye[3] * o.hs, .dir = {0.2, 0, 1}, .iris = 0.74, .pupil = 0.5, .lid = 14 + 6 * min(1.5, brow), .slant = -6 + 5 * brow, .rim = 0.2});
  primateTeeth(k, o, 0.6 + 0.4 * o.mz);
  primateEar(k, E, {0.022 * e * o.hs, (kind == "round" ? 0.027 : 0.03) * e * o.hs}, 50, {.point = kind == "pointed" ? 1 : kind == "tufted" ? 0.6 : 0});
  if (kind == "tufted") k.sides([&](int s, const Str& side) {
    for (int i = 0; i < 16; i++) {
      const double a = -0.4 + (i / 15.0) * 3.2, x = cos(a), y = sin(a);
      k.lock({(E[0] + x * 0.014 * e) * s, E[1] + y * 0.02 * e, E[2]}, {x * s, y, -0.2}, {.len = 0.026 * e * o.hs, .wide = 0.0065 * o.hs, .thick = 0.4, .skin = k.on(side + "Ear"), .points = 3, .on = "ear"});
    }
  });
  digits(k, {.w = 0.0225 * hh, .r = r, .len = F, .thumb = F * 0.46, .bones = {"Hand", "Paw", "Fingers", "Index"}, .big = {"Thumb", "Thumb2"}, .bigR = 1.08});
  digits(k, {.w = 0.0215 * hh, .r = r, .len = F * 1.02, .thumb = F * 0.5, .bones = {"Foot", "Toe", "Toes", ""}, .big = {"BigToe", "BigToe2"}, .bigR = 1.2});
  hair(k);
  dressed(k, {.h = h, .face = o, .ear = E, .F = F, .r = r, .w = 0.0225 * hh});
  remember(k, {.knuckles = false, .finger = F, .face = o});
}

SpeciesDef monkey() {
  return {
    .id = "monkey",
    .label = "Monkey",
    .about = "Four hands, a tail and an idea.",
    .group = "jungle",
    .plan = "quadruped",
    .scale = 0.8,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.5}},
      {"arms", {"Arms", 0.7, 1.6}},
      {"trunk", {"Length", 0.75, 1.3}},
      {"bulk", {"Bulk", 0.6, 1.7}},
      {"belly", {"Belly", 0, 2.5}},
      {"neck", {"Neck", 0.6, 1.8}},
      {"tail", {"Tail", 0.4, 1.6}},
      {"head", {"Head", 0.7, 1.6}},
      {"crown", {"Crown", 0.8, 1.3}},
      {"muzzle", {"Muzzle", 0.4, 2.8}},
      {"brow", {"Brow", 0, 2.2}},
      {"cheeks", {"Cheeks", 0.4, 2}},
      {"eyes", {"Eyes", 0.6, 2}},
      {"ears", {"Ears", 0.5, 2}},
      {"hands", {"Hands and feet", 0.75, 1.5}},
      {"fur", {"Fur", 0, 2}},
    },
    .options = {
      {"tail", {"Tail", {"gripping", "plain", "tufted", "bushy", "stub", "none"}}},
      {"nose", {"Nose", {"wide", "small", "snout"}}},
      {"hair", {"Hair", {"cap", "short", "ruff", "beard", "mane", "cape", "mantle"}}},
      {"ears", {"Ears", {"round", "tufted", "pointed"}}},
    },
    .patterns = {"capped", "plain", "pale", "snowy", "masked", "bluenose", "mantled", "ringed"},
    .shapedBy = {"pattern"},
    .colors = {{"coat", "#7a5233"}, {"dark", "#38261d"}, {"light", "#ecd6a8"}, {"mark", "#4f7fc0"}, {"accent", "#c8433a"}, {"face", "#dfae90"}, {"skin", "#6d4b41"}, {"lip", "#b0705f"}, {"eyes", "#8a5520"}, {"rim", "#2a1a16"}, {"mouth", "#5b2529"}, {"ear", "#cf9a80"}, {"nostril", "#3a211d"}, {"rump", "#c98a80"}},
    .breeds = {
      {"capuchin", {.label = "Capuchin", .about = "The clever one: a dark cap over a cream face, and a tail that holds on."}},
      {"spider", {.label = "Spider monkey", .about = "All arms, legs and tail, with a small head and a round belly.", .size = 1.15, .body = {{"arms", 1.6}, {"legs", 1.48}, {"trunk", 0.86}, {"bulk", 0.76}, {"belly", 2}, {"tail", 1.5}, {"head", 0.86}, {"muzzle", 1.15}, {"brow", 0.7}, {"cheeks", 0.75}, {"ears", 0.8}, {"hands", 1.18}, {"fur", 0.55}, {"neck", 1.1}}, .options = {{"hair", "short"}, {"nose", "wide"}}, .pattern = "pale", .colors = {{"coat", "#3a2a26"}, {"dark", "#1f1817"}, {"light", "#a8794f"}, {"face", "#d59a84"}, {"skin", "#2e2422"}, {"eyes", "#6f8fa0"}, {"ear", "#6b4a42"}, {"lip", "#9a6558"}}}},
      {"macaque", {.label = "Snow macaque", .about = "A red face in a thick pale coat, made for hot springs and cold winters.", .size = 1.3, .body = {{"bulk", 1.28}, {"fur", 1.8}, {"arms", 1.02}, {"legs", 0.94}, {"neck", 0.85}, {"head", 1.02}, {"cheeks", 1.4}, {"brow", 1.2}, {"muzzle", 1.2}, {"ears", 0.62}, {"trunk", 0.95}, {"eyes", 0.85}, {"belly", 1.2}}, .options = {{"hair", "ruff"}, {"tail", "stub"}, {"nose", "small"}}, .pattern = "snowy", .colors = {{"coat", "#a08c74"}, {"dark", "#77644f"}, {"light", "#e0d3bb"}, {"face", "#d8574a"}, {"skin", "#8f5a4c"}, {"eyes", "#c98a2e"}, {"ear", "#c96a58"}, {"lip", "#b8433e"}, {"rump", "#d8574a"}}}},
      {"baboon", {.label = "Baboon", .about = "A long muzzle, a cape over the shoulders and a walk that owns the savanna.", .size = 1.7, .body = {{"muzzle", 2.8}, {"brow", 1.7}, {"arms", 1.3}, {"legs", 1.2}, {"bulk", 1.2}, {"head", 0.98}, {"cheeks", 1.05}, {"ears", 0.72}, {"eyes", 0.72}, {"fur", 1.25}, {"neck", 1.15}, {"hands", 0.95}, {"tail", 0.8}, {"belly", 0.4}}, .options = {{"nose", "snout"}, {"tail", "tufted"}, {"hair", "cape"}}, .pattern = "pale", .colors = {{"coat", "#8a7646"}, {"dark", "#4d4128"}, {"light", "#c4ae78"}, {"face", "#4a3a3a"}, {"skin", "#3a2e2c"}, {"eyes", "#b9772a"}, {"ear", "#4a3a3a"}, {"lip", "#5b4040"}, {"rump", "#b8625c"}}}},
      {"mandrill", {.label = "Mandrill", .about = "The most painted face in the forest, over a golden beard.", .size = 1.7, .body = {{"muzzle", 2.2}, {"brow", 2}, {"arms", 1.16}, {"legs", 1}, {"bulk", 1.5}, {"head", 1.18}, {"cheeks", 1.3}, {"ears", 0.7}, {"eyes", 0.72}, {"fur", 1.4}, {"neck", 0.95}, {"trunk", 0.95}, {"belly", 1.1}}, .options = {{"nose", "snout"}, {"tail", "stub"}, {"hair", "ruff"}}, .pattern = "bluenose", .colors = {{"coat", "#5e5638"}, {"dark", "#3a3527"}, {"light", "#d9a843"}, {"face", "#3a3034"}, {"skin", "#4b3a3e"}, {"eyes", "#c07a28"}, {"ear", "#8c6f78"}, {"lip", "#7a3a3c"}, {"mark", "#5f97d6"}, {"accent", "#d8392f"}, {"rump", "#8a78c4"}}}},
      {"squirrel", {.label = "Squirrel monkey", .about = "A white mask, a black muzzle and yellow sleeves; never still.", .size = 0.62, .body = {{"head", 1.12}, {"eyes", 1.5}, {"muzzle", 0.62}, {"brow", 0.15}, {"cheeks", 0.75}, {"ears", 1.02}, {"bulk", 0.76}, {"arms", 0.88}, {"legs", 1.02}, {"trunk", 0.95}, {"fur", 0.45}, {"tail", 1.2}, {"hands", 1.02}, {"crown", 1.06}, {"belly", 0.4}}, .options = {{"hair", "short"}, {"tail", "plain"}, {"nose", "small"}}, .pattern = "masked", .colors = {{"coat", "#a08c44"}, {"dark", "#33302c"}, {"light", "#f5efdf"}, {"accent", "#e8a22e"}, {"face", "#f1ddcd"}, {"skin", "#8a5f45"}, {"eyes", "#7a4516"}, {"ear", "#ecc7b0"}, {"lip", "#3a2f30"}}}},
      {"tamarin", {.label = "Golden tamarin", .about = "No bigger than a squirrel, with the mane of a lion.", .size = 0.55, .body = {{"head", 1}, {"eyes", 1.05}, {"muzzle", 0.7}, {"brow", 0.35}, {"cheeks", 0.85}, {"ears", 0.6}, {"bulk", 0.82}, {"arms", 1}, {"legs", 0.98}, {"fur", 1.5}, {"tail", 1.2}, {"hands", 1.05}, {"neck", 0.9}}, .options = {{"hair", "mane"}, {"tail", "bushy"}, {"nose", "wide"}}, .pattern = "plain", .colors = {{"coat", "#e08a2c"}, {"dark", "#a8541c"}, {"light", "#f3b552"}, {"face", "#a08088"}, {"skin", "#a8644a"}, {"eyes", "#6f3f18"}, {"ear", "#a08088"}, {"lip", "#8a5a62"}}}},
      {"colobus", {.label = "Colobus", .about = "Black and white, with a mantle that flies when it leaps.", .size = 1.2, .body = {{"head", 0.95}, {"muzzle", 0.95}, {"brow", 0.9}, {"cheeks", 1}, {"ears", 0.6}, {"bulk", 1.02}, {"arms", 1}, {"legs", 1.14}, {"fur", 1.4}, {"tail", 1.3}, {"belly", 1.5}, {"eyes", 0.85}}, .options = {{"hair", "mantle"}, {"tail", "tufted"}, {"nose", "wide"}}, .pattern = "mantled", .colors = {{"coat", "#2b2829"}, {"dark", "#1a1819"}, {"light", "#f6f1e4"}, {"face", "#5a5054"}, {"skin", "#2a2425"}, {"eyes", "#a5672e"}, {"ear", "#3f3739"}, {"lip", "#463c40"}}}},
      {"howler", {.label = "Howler", .about = "A beard, a great throat, and the loudest voice in the trees.", .size = 1.2, .body = {{"head", 1.08}, {"muzzle", 1.35}, {"brow", 1.1}, {"cheeks", 1.25}, {"ears", 0.6}, {"bulk", 1.3}, {"arms", 1.04}, {"legs", 0.96}, {"fur", 1.3}, {"belly", 1.5}, {"eyes", 0.8}, {"tail", 1.05}}, .options = {{"hair", "beard"}, {"nose", "wide"}}, .pattern = "plain", .colors = {{"coat", "#a24e24"}, {"dark", "#5c2718"}, {"light", "#d4823c"}, {"face", "#4a3230"}, {"skin", "#3a2826"}, {"eyes", "#c08a3a"}, {"ear", "#4a3230"}, {"lip", "#5c3a36"}}}},
      {"lemur", {.label = "Ring-tailed lemur", .about = "A cousin from an island: a pointed face, amber eyes and a tail in rings.", .size = 0.9, .body = {{"head", 0.96}, {"muzzle", 2}, {"brow", 0.1}, {"cheeks", 0.72}, {"eyes", 1.35}, {"ears", 1.05}, {"bulk", 0.92}, {"arms", 0.98}, {"legs", 1.2}, {"fur", 1.05}, {"tail", 1.35}, {"hands", 1.02}, {"neck", 1.05}}, .options = {{"hair", "short"}, {"tail", "bushy"}, {"nose", "snout"}, {"ears", "tufted"}}, .pattern = "ringed", .colors = {{"coat", "#9a918b"}, {"dark", "#2a2526"}, {"light", "#f4f0e6"}, {"face", "#f4f0e6"}, {"skin", "#3a3233"}, {"eyes", "#e8961e"}, {"ear", "#d9cfc6"}, {"lip", "#2a2526"}}}},
      {"baby", {.label = "Baby", .about = "All head, ears and grabbing hands.", .size = 0.5, .body = {{"head", 1.42}, {"eyes", 1.5}, {"ears", 1.35}, {"muzzle", 0.6}, {"brow", 0}, {"cheeks", 1.05}, {"bulk", 0.86}, {"arms", 0.94}, {"legs", 0.78}, {"trunk", 0.78}, {"belly", 1.8}, {"neck", 0.75}, {"hands", 1.15}, {"tail", 0.95}, {"fur", 0.4}, {"crown", 1.05}}, .options = {{"hair", "cap"}, {"nose", "wide"}}, .pattern = "pale", .colors = {{"coat", "#8a5f3c"}, {"dark", "#5a3a28"}, {"light", "#ecd0a0"}, {"face", "#eec0a4"}, {"skin", "#d59a84"}, {"eyes", "#5f3718"}, {"ear", "#eebba0"}, {"lip", "#c98672"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 8,
    .lidShut = 78,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.035, .gap = 0.0085, .much = 0.36, .dark = 0.36, .light = 0.16},
    .parts = parts,
    .channels = {{"gum", {"skin", "#b3565c"}}, {"claw", {"plastic", "#3a2c28"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > k.j("Head")[1] - 0.07 ? 2.6 : 1; },
    .manner = {.neck = 0, .head = 0, .tail = 24, .tailRun = 30, .curl = 20, .wag = 3, .wagRate = 0.4, .graze = 45, .bow = 0.75},
    .gaits = PRIMATE_GAITS(),
    .clips = primateClips().take(monkeyClips()),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_monkey() {
  bring_animals_clips_quadruped();
  bring_animals_primates();
  animals::registerSpecies(animals::monkey());
}
}  // namespace fx
