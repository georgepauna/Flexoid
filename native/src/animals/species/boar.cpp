#include "../../core/prims.h"
#include "../clips/fight.h"
#include "../swine.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace swine;
using namespace quadruped_clips;

constexpr double D = PI / 180;

/** A wild boar's bones as it stands: all of it in the shoulders, the hips lower, the head a wedge a third as long as the rest. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.47, 0}, .loin = {0.468, -0.095}, .hips = {0.45, -0.195}, .chest = {0.475, 0.1},
    .neck = {{0.495, 0.195}, {0.495, 0.25}}, .head = {0.488, 0.3}, .jaw = {0.44, 0.345},
    .tail = {{0.505, -0.325}},
    .fore = {.x = 0.088, .foot = 0.07, .blade = {0.57, 0.12}, .shoulder = {0.415, 0.19}, .elbow = {0.305, 0.13}, .wrist = {0.15, 0.16}, .ball = {0.035, 0.168}},
    .hind = {.x = 0.085, .foot = 0.074, .hip = {0.42, -0.21}, .knee = {0.305, -0.135}, .hock = {0.175, -0.262}, .ball = {0.035, -0.232}},
    .eye = {0, 0, 0},
  };
  return q;
}
double headOf(const Traits& t) { return 1.2 * t.body["head"] * (1 + 0.2 * t.toon); }
/** The eye, from the head's joint: a warthog has it high and far back. */
V3 eyeOf(const Traits& t) { return {0.047 + 0.012 * (t.body["face"] - 1), 0.04 + 0.018 * t.body["warts"], 0.086 - 0.016 * t.body["warts"]}; }
V3 faceOf(const Traits& t) { return {0, -0.056, 0.105 + 0.17 * t.body["muzzle"]}; }
List<V3> earOf(const Traits& t) {
  const double b = t.body["ears"], x0 = 0.04 + 0.01 * (t.body["face"] - 1);
  const auto e = [&](double x, double y, double z) -> V3 { return {x0 + x * b, 0.066 + y * b, 0.02 + z * b}; };
  if (t.options["ears"] == "tasselled") return {{x0, 0.062, 0.02}, e(0.04, 0.02, -0.022), e(0.08, 0.016, -0.05)};
  return {{x0, 0.062, 0.02}, e(0.022, 0.038, -0.01), e(0.04, 0.078, -0.012)};
}
/** Where the left tusk comes out of the lip, from the head's joint. */
V3 tuskAt(const Traits& t) {
  const V3 front = faceOf(t);
  const double v = 0.72;
  return {0.034 * (0.45 + 0.55 * t.body["face"]), -0.05 + (front[1] + 0.016) * v, 0.088 + (front[2] - 0.108) * v};
}
Skel bones(const Traits& t) {
  const auto& b = t.body;
  const double hs = headOf(t);
  const auto on = [](const V3& p) -> V3 { return {p[0], JOINTS().head[0] + p[1], JOINTS().head[1] + p[2]}; };
  QuadJoints q = JOINTS();
  q.eye = on(eyeOf(t));
  q.ear = mapped(earOf(t), on);
  q = shaped(q, {.legs = b["legs"], .trunk = b["trunk"], .head = hs, .wide = 0.6 + 0.4 * b["bulk"]});
  const V3 face = faceOf(t);
  const double ty = q.tail[0][0], tz = q.tail[0][1], l = 0.036 * b["tail"];
  const List<V3> tail = filled(7, [&](int i) -> V3 { return {0, ty - l * i * (0.72 + 0.045 * i), tz - 0.012 - l * (0.62 * i - 0.052 * i * i)}; });
  return swineBones(quadruped(q), tail, {0, q.head[0] + (face[1] + 0.004) * hs, q.head[1] + (face[2] - 0.045) * hs});
}

const Ways WAYS{
  .rim = [](const ClipContext& a) { return 0.038 * 1.2 * a.body["head"]; },
  .sit = [](const ClipContext& a) { return 41 + 26 * (a.body["legs"] - 1); },
  .droop = [](APose& p, const ClipContext&, double k) { p.tail({.up = -14 * k}); },
  .belly = [](const ClipContext& a) { return 0.015 + 0.158 * pow(a.body["bulk"], 0.6) + 0.008 * a.body["fur"]; },
};

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const double w = k.b("bulk"), dp = pow(w, 0.6), hump = k.b("hump"), hs = headOf(t), wide = k.b("face"), wart = k.b("warts"), fur = k.b("fur");
  const V3 front = faceOf(t), eye = eyeOf(t);
  const double fy = front[1], fz = front[2], ex = eye[0], ey = eye[1], ez = eye[2], fat = 0.008 * fur;
  f.cell = 0.013;
  const V3 body = k.j("Body"), hips = k.j("Hips"), chest = k.j("Chest"), n1 = k.j("Neck1"), n2 = k.j("Neck2");
  const double by = body[1], bz = body[2], hy = hips[1], hz = hips[2], cy = chest[1], cz = chest[2], up = 0.045 * hump;
  const auto h = k.local("Head", hs);
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hy - 0.02, hz - 0.115}, {0.062 * w, 0.075 * dp, 0.08 * dp}},
    {{0, hy - 0.02, hz - 0.045}, {0.1 * w + fat, 0.112 * dp + fat, 0.105 * dp}},
    {{0, by - 0.012, bz - 0.09}, {0.112 * w + fat, 0.122 * dp + 0.2 * up + fat, 0.125 * dp + fat}},
    {{0, by - 0.015, bz + 0.015}, {0.138 * w + fat, 0.148 * dp + 0.65 * up + fat, 0.158 * dp + fat}},
    {{0, cy - 0.01, cz + 0.02}, {0.146 * w + fat, 0.15 * dp + up + fat, 0.172 * dp + fat}},
    {{0, cy - 0.01, cz + 0.105}, {0.118 * w + fat, 0.145 * dp + 0.55 * up + fat, 0.155 * dp + fat}},
  }, .k = 0.05});
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Head"}, .keys = {
    {{0, n1[1] - 0.005, n1[2] - 0.03}, {0.118 * w + fat, 0.135 * dp + 0.35 * up + fat, 0.15 * dp + fat}},
    {{0, n2[1] - 0.005, n2[2]}, {0.095 * w + 0.01 * hs + fat, 0.112 * dp + 0.1 * up + fat, 0.125 * dp + fat}},
    {h(0, 0.004, 0.02), {0.07 * hs * (0.6 + 0.4 * wide), 0.074 * hs, 0.082 * hs}},
  }, .k = 0.045});
  // the head: one long wedge from the nape to the disc, flat on top, the jaw deep behind
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.022, 0.04), .r = {0.066 * hs * (0.6 + 0.4 * wide), 0.06 * hs, 0.078 * hs}, .k = 0.03 * hs});
  const auto at = [&](double v) { return 0.085 + (fz - 0.12) * v; };
  const double broad = 0.5 + 0.5 * wide;
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {h(0, 0.006, at(0)), {0.056 * hs * broad, 0.044 * hs, 0.052 * hs}},
    {h(0, fy * 0.42, at(0.45)), {0.045 * hs * broad, 0.037 * hs, 0.042 * hs}},
    {h(0, fy * 0.86, at(1)), {0.038 * hs * (0.25 + 0.75 * wide), 0.032 * hs, 0.031 * hs}},
  }, .k = 0.028 * hs, .e = 2.3});
  const Disc face{.at = h(0, fy, fz), .r = {0.044 * hs * (0.35 + 0.65 * wide), 0.038 * hs}, .tilt = 4, .wide = 0.92};
  disc(f, face.at, face.r, face.tilt, {.long_ = 0.03 * hs});
  f.tube({.part = "chin", .bones = {"Jaw"}, .keys = {{h(0, -0.062, 0.065), {0.045 * hs * broad, 0.034 * hs}}, {h(0, -0.082, at(0.45)), {0.035 * hs * broad, 0.026 * hs}}, {h(0, fy - 0.055, at(0.96)), {0.027 * hs * (0.3 + 0.7 * wide), 0.0175 * hs}}}, .k = 0.022 * hs});
  f.both([&] {
    f.ball({.part = "head", .bone = "Head", .at = h(0.036 * wide, -0.026, 0.036), .r = {0.036 * hs, 0.056 * hs, 0.055 * hs}, .k = 0.03 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(ex - 0.012, ey + 0.021, ez - 0.012), .r = {0.026 * hs, 0.014 * hs, 0.034 * hs}, .k = 0.018 * hs, .turn = {16, 0, -18}});
    f.dig({.cut = "socket", .at = h(ex, ey, ez + 0.002), .r = 0.0135 * hs, .k = 0.012 * hs});
    // the lip pushed up over the root of the tusk
    const V3 root = tuskAt(t);
    if (k.b("tusks") > 0.1 || k.b("uppers") > 0.6) f.ball({.part = "muzzle", .bone = "Head", .at = h(root[0] - 0.006, root[1] + 0.021, root[2] - 0.004), .r = {0.0165 * hs, 0.0145 * hs, 0.024 * hs}, .k = 0.016 * hs});
    if (wart > 0) {
      // two great ones that stand out under the eyes, two small ones over the snout
      const double g = 0.6 + 0.4 * wart;
      f.tube({.part = "wart", .bones = {"Head"}, .keys = {{h(ex + 0.002, ey - 0.032, ez + 0.01), 0.02 * hs * g}, {h(ex + 0.026 * wart, ey - 0.034, ez + 0.008), 0.0145 * hs * g}, {h(ex + 0.05 * wart, ey - 0.02, ez + 0.0), 0.0085 * hs * g}}, .k = 0.016 * hs});
      f.tube({.part = "wart", .bones = {"Head"}, .keys = {{h(0.028 * wide, fy * 0.42 + 0.02, at(0.4)), 0.0135 * hs * g}, {h(0.028 * wide + 0.016 * wart, fy * 0.42 + 0.034, at(0.4)), 0.0075 * hs * g}}, .k = 0.012 * hs});
      f.ball({.part = "wart", .bone = "Head", .at = h(0.05 * wide, -0.052, 0.082), .r = {0.014 * hs * g, 0.011 * hs * g, 0.016 * hs * g}, .k = 0.01 * hs});
    }
  });
  const Mouth mouth{.corner = h(0, -0.05, 0.088), .tip = h(0, fy - 0.034, fz - 0.02), .open = 8, .gap = 0.0052 * hs, .sag = 0.008 * hs};
  f.mouth({.corner = mouth.corner, .tip = mouth.tip, .open = mouth.open, .gap = mouth.gap, .sag = mouth.sag});

  swineLegs(k, {.w = 0.35 + 0.65 * w, .thin = 0.66 + 0.24 * w, .fur = 1 + 0.06 * fur, .shoulder = 1.04, .ham = 0.8, .dry = 0.86});
  f.ball({.part = "trunk", .bone = "Hips", .at = k.j("Tail1"), .r = 0.024, .k = 0.02});

  const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), hp = k.j("LeftThigh"), kn = k.j("LeftShin");
  const double out = 0.3;
  List<PenLine> pen;
  const auto ink = [&](double wide, double dark = 0.5) { return Pen{pen, wide, dark}; };
  f.both([&] {
    pressed(f, {{out, sh[1] + 0.2, sh[2] - 0.04}, {out, sh[1] + 0.12, sh[2] - 0.105}, {out, sh[1], sh[2] - 0.115}, {out, el[1] + 0.005, el[2] - 0.045}}, 0.016, 0.011, ink(0.006));
    pressed(f, {{out, sh[1] + 0.05, sh[2] + 0.03}, {out, sh[1] - 0.03, sh[2] + 0.035}, {out, el[1] + 0.03, el[2] + 0.03}}, 0.012, 0.006, ink(0.004, 0.3));
    pressed(f, {{out, hp[1] + 0.09, hp[2] + 0.02}, {out, hp[1] + 0.03, hp[2] + 0.08}, {out, hp[1] - 0.05, hp[2] + 0.1}, {out, kn[1] + 0.005, kn[2] + 0.03}}, 0.015, 0.0095, ink(0.006));
    // the plate of gristle a boar has over its ribs, and the neck behind the jowl
    pressed(f, {{out, by + 0.03, bz - 0.02}, {out, by - 0.06, bz + 0.0}, {out, by - 0.12, bz + 0.03}}, 0.012, 0.006 * min(1.0, hump), ink(0.004, 0.3));
    pressed(f, {h(0.2, 0.03, -0.012), h(0.2, -0.03, -0.018), h(0.2, -0.085, 0.004)}, 0.01 * hs, 0.006 * hs, ink(0.004, 0.4));
    for (int i = 0; i < 3; i++) {
      const double v = V3{0.3, 0.55, 0.76}[i], z = at(v), y = 0.05 + fy * v;
      pressed(f, {h(0, y, z + 0.004), h(0.022, y - 0.004, z), h(0.04 * wide, y - 0.045, z - 0.008)}, 0.0055 * hs, (0.0026 + 0.0006 * i) * hs, ink(0.0032 * hs, 0.4));
    }
    pressed(f, {h(ex + 0.05, ey - 0.012, ez - 0.012), h(ex + 0.04, ey - 0.024, ez + 0.008), h(ex, ey - 0.02, ez + 0.05)}, 0.006 * hs, 0.004 * hs, ink(0.003 * hs, 0.4));
  });
  pressed(f, {h(0, 0.12, 0.05), h(0, 0.12, 0.09), h(0, 0.1, 0.14)}, 0.008 * hs, 0.004 * hs);
  f.finer('y', 0, 0.075, 1.5);
  f.finer('z', h(0, 0, 0.06)[2], h(0, 0, fz - 0.045)[2], 1.5);
  f.finer('z', h(0, 0, fz - 0.045)[2], h(0, 0, fz + 0.02)[2], 2.8);
  notes(t, {.head = h(0, 0, 0), .hs = hs, .sh = sh, .hip = hp, .knee = k.j("LeftHand")[1], .hock = k.j("LeftFoot")[1], .body = k.j("Body"), .eye = h(ex, ey, ez), .pen = pen, .mouth = mouth, .disc = face});
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Notes& n = recall(t);
  const bool leg = p.part == "foreleg" || p.part == "hindleg", foot = p.part == "foot", face = p.part == "muzzle" || p.part == "chin" || p.part == "snout", head = face || p.part == "head" || p.part == "wart";
  const Str& pat = t.pattern;
  const RGB &dark = c["dark"], &light = c["light"];
  if (p.on == "crest") { p.set(c["crest"]).mix(light, 0.35 * edge(noise(p.x, p.y, p.z, 0.02, 4), 0.62, 0.1)); return; }
  if (p.on == "bristle") { p.set(c["bristle"]); return; }
  p.set(c["coat"]);
  const double blot = cloud(p.x, p.y, p.z, 0.09, t.seed);
  if (pat == "grizzled") {
    // darker along the back and down the legs, frosted at the cheeks and the shoulder
    if (!head && !leg && !foot) p.mix(dark, 0.7 * edge(p.round + 40 * (blot - 0.5), 48, 26)).mix(dark, 0.45 * p.under(-30, 30));
    if (leg) p.mix(dark, edge(p.s + 0.2 * (blot - 0.5), 0.42, 0.14));
    if (foot || p.on == "tail") p.mix(dark, 0.9);
    if (p.part == "head" || p.part == "chin") p.mix(light, 0.55 * edge(blot, 0.5, 0.1) * edge(-p.ny, -0.35, 0.3));
    if (p.part == "muzzle") p.mix(dark, 0.7 * edge(p.s + 0.3 * (blot - 0.5), 0.35, 0.3));
    if (!leg && !foot && p.on.empty()) p.mix(light, 0.5 * strokes(p, 0.045, 0.015, 0.32, 21));
  }
  if (pat == "striped") {
    // along the body, by the angle round its own middle line, so that they run on over the shoulder and the ham; broken into dashes
    const double a = (atan2(p.y - n.body[1] + 0.01 + 0.1 * max(0.0, n.hip[2] + 0.1 - p.z), abs(p.x)) * 180) / PI + 13 * (noise(p.x, p.y, p.z, 0.12, t.seed) - 0.5);
    if (!head && p.on.empty()) {
      p.mix(light, 0.6 * p.under(-46, 24) * (leg ? 0 : 1));
      const double u = (a - 78) / 27, v = abs(u - round(u)) * 27, on = a > -28 && a < 92 ? 1 : 0, gap = edge(noise(p.x * 2, p.y * 0.6, p.z, 0.075, t.seed + round(u) * 7), 0.24, 0.05);
      p.mix(dark, 0.75 * on * (1 - edge(abs(v - 9.5), 3.6, 1.2)) * gap).mix(light, on * (1 - edge(v, 5.4, 1.4)) * gap * (leg && p.s > 0.4 ? 0 : 1));
    }
    if (leg) p.mix(light, 0.35 * edge(p.s, 0.5, 0.2));
    if (p.part == "head") p.mix(light, 0.5 * p.under(-20, 30));
    if (p.part == "muzzle") p.mix(dark, 0.5 * edge(p.s, 0.5, 0.4));
  }
  if (pat == "plain") {
    if (!leg && !foot) p.mix(dark, 0.5 * edge(p.round + 50 * (blot - 0.5), 55, 30)).mix(light, 0.45 * p.under(-28, 30));
    if (leg || foot) p.mix(dark, 0.6 * (1 - edge(p.y + 0.06 * (blot - 0.5), n.knee * 0.75, 0.03)));
    if (p.part == "wart") p.mix(dark, 0.55 * edge(p.s, 0.35, 0.3));
    if (head) p.mix(dark, 0.35 * edge(blot, 0.55, 0.08));
  }
  if (pat == "masked") {
    if (p.part == "trunk" || p.part == "neck") p.mix(light, edge(p.round + 14 * (blot - 0.5), 84, 5)).mix(dark, 0.35 * p.under(-40, 24));
    if (leg) p.mix(dark, edge(p.s + 0.2 * (blot - 0.5), 0.5, 0.06));
    if (foot || p.on == "tail") p.mix(dark, 0.85);
    if (head) {
      const auto [ex, ey, ez] = n.eye;
      const double hs = n.hs, w = 0.02 * (blot - 0.5), d = hypot(abs(p.x) - ex, p.y - ey, p.z - ez) / hs;
      // black down the face, a white line over the eye and one along the cheek, a white ring round it
      p.mix(dark, edge(p.z + w, ez - 0.045 * hs, 0.012));
      p.mix(light, 1 - edge(p.from({{ex * 0.75, ey + 0.036 * hs, ez - 0.05 * hs}, {ex, ey + 0.03 * hs, ez}, {ex, ey + 0.006 * hs, ez + 0.05 * hs}}, true), 0.0085 * hs, 0.004));
      p.mix(light, 1 - edge(p.from({{ex + 0.03 * hs, ey - 0.02 * hs, ez - 0.045 * hs}, {ex + 0.01 * hs, ey - 0.038 * hs, ez + 0.01 * hs}, {ex, ey - 0.055 * hs, ez + 0.07 * hs}}, true), 0.01 * hs, 0.004));
      p.mix(light, 0.9 * (1 - edge(d, 0.024, 0.004)));
      if (p.on == "lid") p.set(light);
    }
  }
  if (p.on == "ear") p.mix(dark, pat == "masked" ? 0.85 : 0.6);
  if (p.on == "earIn") p.set(c["earIn"]).mix(dark, 0.5 * strokes(p, 0.04, 0.01, 0.6, 4));
  if (p.part == "snout" || p.cut == "disc") p.set(c["disc"]);
  if (p.on.empty()) drawn(p, n.pen);
  openings(p, n);
}

/** The crest: stiff bristles that stand along the middle of the back from the brow to the loin, or a long mane that falls to both sides. */
void mane(Kit& k, double much) {
  const bool flowing = k.opt("mane") == "flowing";
  const double a = k.j("Head")[2] + 0.03, b = k.j("Hips")[2] + (flowing ? 0.14 : 0.02);
  const int N = flowing ? 30 : 38;
  const Doubles rows = flowing ? Doubles{-1.5, -0.5, 0.5, 1.5} : Doubles{-1, 0, 1};
  for (int i = 0; i <= N; i++) {
    const double f = double(i) / N, z = a + (b - a) * f, tall = much * (flowing ? 0.07 + 0.065 * sin(PI * min(1.0, 0.12 + f * 1.25)) : 0.03 + 0.05 * pow(sin(PI * min(1.0, 0.16 + f * 0.86)), 0.8));
    for (const double j : rows) {
      const double h1 = noise(i * 1.7, j * 3.1, 2, 1, 5), x = j * (flowing ? 0.011 : 0.0125) + 0.006 * (h1 - 0.5), y0 = 0.45;
      Opt<Vec3> p = k.flesh.hit({x, max(y0, k.j("Body")[1]), z}, {0, 1, 0}, 1, true);
      if (!p) continue;
      const double lean = flowing ? 0.75 : 0.55 + 0.35 * f;
      k.lock(p->addScaledVector({0, -1, 0}, 0.006), {x * (flowing ? 45 : 18) + 0.3 * (h1 - 0.5), 1, -lean}, {.len = tall * (0.75 + 0.5 * h1), .wide = flowing ? 0.0105 : 0.0095, .thick = 0.5, .droop = flowing ? 0.95 : 0.12, .flat = flowing ? Pt(0, 0, 1) : Pt(1, 0, 0), .points = flowing ? 6 : 4, .on = "crest", .belly = flowing ? 0.5 : 0.35});
    }
  }
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const double hs = headOf(t), big = k.b("ears"), fur = k.b("fur"), crest = k.b("crest");
  const auto h = k.local("Head", hs);
  const bool young = t.pattern == "striped", tasselled = k.opt("ears") == "tasselled";
  const double eyeR = (0.0168 + 0.0035 * young) * hs, lid = young ? 8 : 24;
  const V3 eye = eyeOf(t), front = faceOf(t), sight = h(eye[0] - 0.0015, eye[1], eye[2]);
  const double fy = front[1], fz = front[2];
  k.eye({.at = sight, .r = eyeR, .dir = {0.75, 0.1, 1}, .iris = 0.76, .pupil = 0.55, .lid = lid, .slant = young ? -4.0 : 11.0});
  lashes(k, sight, eyeR, {0.75, 0.1, 1}, lid, "lash", 0.4);
  k.ear({.line = mapped(earOf(t), [&](const V3& q) { return h(q[0], q[1], q[2]); }), .face = tasselled ? V3{0.3, -0.2, 1} : V3{0.55, 0, 1}, .wide = [=](double v) { return 0.036 * big * hs * pow(sin(PI * (0.2 + 0.74 * v)), 0.7); }, .cup = 0.65, .thick = 0.012});
  // tusks: the lower ones out over the lip and up, honed on the short upper ones
  const V3 root = tuskAt(t);
  const double lo = k.b("tusks"), hi = k.b("uppers");
  k.sides([&](int s) {
    const auto g = [&](double x, double y, double z) -> V3 { return h((root[0] + x) * s, root[1] + y, root[2] + z); };
    const Tusk low{.line = {g(-0.012, -0.012, 0), g(0.008, 0.004, 0.006), g(0.008 + 0.014 * lo, 0.004 + 0.022 * lo, 0.004), g(0.008 + 0.012 * lo, 0.004 + 0.046 * lo, -0.012 * lo)}, .r = (0.0072 + 0.0018 * lo) * hs, .bone = "Jaw"};
    const Tusk high{.line = {g(-0.012, 0.012, -0.022), g(0.012, 0.012, -0.022), g(0.014 + 0.032 * hi, 0.016 + 0.004 * hi, -0.018), g(0.014 + 0.04 * hi, 0.018 + 0.034 * hi, -0.018), g(0.014 + 0.018 * hi, 0.018 + 0.064 * hi, -0.028)}, .r = (0.0074 + 0.0034 * hi) * hs, .bone = "Head"};
    if (lo > 0.05) k.spike("tusk", listOf<Pt>(low.line), low.r, k.on("Jaw"), {.tip = 0.06, .cols = 9, .flat = 0.8, .steps = 9});
    if (hi > 0.05) k.spike("tusk", listOf<Pt>(high.line), high.r, k.on("Head"), {.tip = 0.08, .cols = 10, .steps = 12});
    if (s > 0) {
      List<Tusk> tusks;
      if (lo > 0.4) tusks.push_back(low);
      if (hi > 0.6) tusks.push_back(high);
      tusked(t, tusks);
    }
  });
  if (tasselled) k.sides([&](int s, const Str& side) {
    const List<V3> e = mapped(earOf(t), [&](const V3& q) { return h(q[0] * s, q[1], q[2]); });
    const V3 a = e[2], b = e[1];
    for (int i = 0; i < 9; i++) k.lock({a[0] + (b[0] - a[0]) * 0.02 * i, a[1] + (b[1] - a[1]) * 0.02 * i, a[2]}, {a[0] - b[0] + 0.02 * s * sin(i * 2.1), a[1] - b[1] + 0.012 * cos(i * 2.1), a[2] - b[2] + 0.02 * cos(i * 1.3)}, {.len = 0.075 * hs, .wide = 0.005 * hs, .droop = 0.45, .skin = k.on(side + "Ear2"), .on = "bristle"});
  });
  if (k.b("warts") > 0.8) k.sides([&](int s) {
    // white whiskers along the jaw
    for (int i = 0; i < 9; i++) {
      const Onto q = k.flesh.onto(h((0.07 - 0.003 * i) * s, -0.07 - 0.002 * i, 0.03 + 0.012 * i));
      k.lock(q.p, {q.n.x + 0.3 * s, -0.5, -0.7}, {.len = 0.055 * hs, .wide = 0.0055 * hs, .droop = 0.25, .skin = k.skinAt(q.p), .on = "bristle"});
    }
  });
  k.teeth({h(0.016, fy - 0.026, fz - 0.05), h(0.034, -0.062, 0.12)}, 5, 0.006 * hs, {0, -1, 0}, "Head");
  k.teeth({h(0.013, fy - 0.05, fz - 0.052), h(0.03, -0.074, 0.12)}, 5, 0.0065 * hs, {0, 1, 0}, "Jaw");
  k.cord("tongue", {h(0, -0.066, 0.08), h(0, -0.07, 0.14), h(0, fy - 0.041, fz - 0.055)}, Girth(0.005 * hs, 0.016 * hs), k.on("Jaw"));
  trotters(k, 0.0265 * (0.66 + 0.24 * k.b("bulk")) / 0.9);
  const auto tail = rope(k, 0.0105, 0.6);
  const OnRope end = tail(0.96), was = tail(0.78);
  const Vec3 d = end.p.clone().sub(was.p).normalize();
  for (int i = 0; i < 12; i++) {
    const double a = i * 2.4;
    k.lock(tail(0.8 + 0.016 * i).p, {d.x + 0.35 * sin(a), d.y - 0.1, d.z + 0.35 * cos(a)}, {.len = 0.06 * (0.6 + 0.4 * k.b("tail")), .wide = 0.0085, .droop = 0.1, .skin = end.skin, .on = "crest"});
  }
  if (crest > 0.05) mane(k, crest);
  if (fur > 0.1) {
    ShagOptions o{.len = 0.052 * fur, .wide = 0.012, .droop = 0.1, .gap = 0.031, .rise = 0.2, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.3, -0.8, -0.75); }};
    k.shag([](const ShagAt& q) { return (q.part == "neck" && q.round < 60) || (q.part == "trunk" && q.s > 0.72 && q.round < 50) ? 0.85 : q.part == "trunk" && q.round < -25 ? 0.6 : 0; }, o);
    const double jaw = h(0, 0.02, 0)[1], cheek = h(0, 0, 0.075)[2];
    ShagOptions cheeks = o;
    cheeks.len = 0.05 * fur, cheeks.wide = 0.0105, cheeks.gap = 0.021;
    cheeks.way = [](const Vec3&, const Vec3&) { return Vec3(0, -0.8, -1); };
    k.shag([=](const ShagAt& q) { return q.part == "head" && q.n.x * q.n.x > 0.3 && q.y < jaw && q.z < cheek ? 0.9 : 0; }, cheeks);
    o.len = 0.042 * fur;
    o.way = [](const Vec3&, const Vec3&) { return Vec3(0, -1, -0.3); };
    k.shag([](const ShagAt& q) { return q.part == "hindleg" && q.s < 0.45 && q.n.z < -0.4 ? 0.85 : q.part == "foreleg" && q.s > 0.25 && q.s < 0.62 && q.n.z < -0.5 ? 0.85 : 0; }, o);
  }
  k.anchor("nose", {.bone = "Snout", .at = h(0, fy, fz), .up = {0, 0.1, 1}, .ahead = {0, 0, 1}, .r = 0.04 * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = h(0, fy - 0.045, fz - 0.05), .r = 0.028 * hs});
  k.anchor("tail", {.bone = "Tail1", .at = tail(0.1).p, .up = {0, 0.7, -0.7}, .ahead = {0, -0.7, -0.7}, .r = 0.014});
  k.usual();
  const Anchor back = k.need("saddle");
  k.anchor("rider", {.bone = back.bone, .at = back.at, .up = back.up, .ahead = back.ahead, .r = back.r});
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------------
/** A place of a grid as it is filled: a point and its way out. */
void place(Floats& P, Floats& N, int m, const Vec3& p, const Vec3& n) {
  const double at[]{p.x, p.y, p.z}, out[]{n.x, n.y, n.z};
  for (int i = 0; i < 3; i++) P[m * 3 + i] = static_cast<float>(at[i]), N[m * 3 + i] = static_cast<float>(out[i]);
}

void saddle(Kit& k) {
  const Anchor g = k.need("girth"), sad = k.need("saddle");
  const double r = g.r, t = r * 0.05, z0 = sad.at.z - r * 0.62, z1 = g.at.z + r * 0.12;
  const Skin on = k.on(sad.bone);
  const List<V3> line = backLine(k, 0, 1, 12);
  const auto over = [&](double z) -> V3 {
    V3 near = line[0];
    for (const V3& p : line) if (abs(p[2] - z) < abs(near[2] - z)) near = p;
    return {0, near[1], z};
  };
  const Sheet pad = k.cover("cloth", {over(z0), over((z0 + z1) / 2), over(z1)}, {.reach = [=](double f) { return r * (1.5 + 0.12 * cos(f * TAU)); }, .off = t * 0.4, .thick = t * 0.8, .rows = 14, .cols = 28, .hem = "hem"});
  List<Vec3> laid;
  for (const auto& row : pad) laid.insert(laid.end(), row.begin(), row.end());
  tuck(k, laid, r * 0.13);
  // the seat, from behind the cantle to before the pommel: how far it stands off the cloth along it, less and less to its sides
  const double H = r * 0.52, wide = 0.2;
  const List<V2> prof{{0.09, 0.02}, {0.1, 0.5}, {0.12, 0.95}, {0.16, 1}, {0.21, 0.72}, {0.3, 0.36}, {0.42, 0.22}, {0.56, 0.2}, {0.68, 0.28}, {0.76, 0.52}, {0.81, 0.86}, {0.85, 0.88}, {0.88, 0.5}, {0.9, 0.02}};
  const int cols = 17, rows = int(prof.size());
  const auto at = [&](double u, double h, double a) -> Vec3 {
    const double w = pow(max(0.0, 1 - pow(abs(a), 2.6)), 0.6);
    return onCloth(pad, u, 0.5 + a * wide, t * 0.6 + h * H * w * 0.35).add({0, h * H * w * 0.65, 0});
  };
  Floats P(rows * cols * 3), N(P.size());
  for (int i = 0; i < rows; i++) for (int j = 0; j < cols; j++) {
    const double a = (double(j) / (cols - 1)) * 2 - 1;
    place(P, N, i * cols + j, at(prof[i][0], prof[i][1], a), {a * 0.6, 1, i < 2 ? -2.0 : i > rows - 3 ? 2.0 : 0.0});
  }
  const auto rigid = [&](int, int) -> const Skin& { return on; };
  addGrid(k.sink("seat"), rows, cols, P, rigid, {.hint = &N});
  const auto across = [&](const Fn<Vec3(double a)>& of) { return filled(13, [&](int i) -> Pt { return of((i / 12.0) * 2 - 1); }); };
  // rolls of leather over both ends, nailed down, and iron under them
  for (const V3& e : {V3{0.14, 1.0, 0.085}, V3{0.83, 0.9, 0.075}}) {
    const double u = e[0], h = e[1], w = e[2];
    k.cord("dark", across([&](double a) { return at(u, h, a * 0.96); }), Girth(r * w, r * w * 0.8), on, {.up = {0, 1, 0}});
    for (const double a : {-0.8, -0.55, -0.3, 0.0, 0.3, 0.55, 0.8}) k.bead("brass", at(u, h, a).add({a * r * 0.05, r * w * 0.62, (u < 0.5 ? -1 : 1) * r * 0.045}), r * 0.032, on, {.rows = 5, .cols = 8});
  }
  for (const V2& e : {V2{0.1, -1}, V2{0.885, 1}}) k.cord("iron", across([&](double a) { return at(e[0], 0.42, a * 0.93).add({0, 0, e[1] * r * 0.03}); }), Girth(r * 0.035, r * 0.14), on, {.up = {0, 0, 1}});
  k.sides([&](int s, const Str& side) {
    const auto flap = [&](double u, double f, double lift) { return onCloth(pad, u, 0.5 + s * f, lift); };
    // the flap under the rider's leg: a tongue of stiff leather with a stitched edge
    const int R = 7, C = 9;
    Floats Q(R * C * 3), M(R * C * 3);
    const auto edgeAt = [](double a) { return 0.17 + 0.25 * sqrt(max(0.0, 1 - pow(abs(a), 3))); };
    for (int i = 0; i < R; i++) for (int j = 0; j < C; j++) {
      const double a = (double(j) / (C - 1)) * 2 - 1;
      place(Q, M, i * C + j, flap(0.52 + a * 0.21, lerp(0.15, edgeAt(a), double(i) / (R - 1)), t * (0.9 + 0.5 * sin((PI * i) / (R - 1)))), {double(s), 0.3, 0});
    }
    addGrid(k.sink("seat"), R, C, Q, rigid, {.hint = &M});
    k.cord("dark", filled(15, [&](int i) -> Pt { const double a = cos(PI * (1 - i / 14.0)); return flap(0.52 + a * 0.21, edgeAt(a), t * 0.9); }), r * 0.028, on);
    // the stirrup on its leather, an iron arch with a tread
    const Vec3 top = flap(0.55, 0.2, t * 1.8), low = flap(0.55, 0.42, t * 2), foot(low.x + s * r * 0.05, low.y - r * 0.42, low.z);
    const double w = r * 0.17;
    const auto X = [&](double z, double up) { return foot.clone().add({0, up, z}); };
    k.cord("dark", {top, top.clone().lerp(low, 0.5).add({s * r * 0.02, 0, 0}), low, X(0, r * 0.3)}, Girth(r * 0.022, r * 0.055), on, {.up = Vec3(s, 0, 0)});
    buckle(k, "brass", {top.clone().lerp(low, 0.55).add({s * r * 0.03, 0, 0}), Vec3(s, 0.1, 0)}, r * 0.12, {0, 1, 0}, on);
    k.cord("iron", {X(w, 0), X(w * 1.02, r * 0.12), X(w * 0.6, r * 0.27), X(0, r * 0.33), X(-w * 0.6, r * 0.27), X(-w * 1.02, r * 0.12), X(-w, 0)}, r * 0.028, on, {.cols = 7});
    box(k.sink("iron"), xf({foot.x, foot.y, foot.z}, {0, 0, 0}), {r * 0.2, r * 0.045, w * 2.2}, on);
    k.anchor("stirrup" + side, {.bone = sad.bone, .at = foot, .r = w});
  });
  // two girths, and a strap round the breast with a boss on it
  for (const double z : {g.at.z - r * 0.02, z0 + r * 0.3}) {
    const List<RingPoint> q = belt(k, "dark", {0, g.at.y, z}, {0, 0, 1}, {.wide = r * 0.17, .thick = t * 0.8, .off = t * 0.2, .arc = V2{80, 280}});
    const RingPoint b = q[toInt(round(q.size() * 0.12))];
    buckle(k, "brass", b, r * 0.2, {0, 1, 0}, k.trunkAt(b.p));
  }
  const List<RingPoint> breast = breastband(k, "dark", r * 0.15, t);
  const int n = int(breast.size());
  const RingPoint m = breast[toInt(round(n / 2.0)) - (n % 2 ? 0 : 1)];
  k.bead("brass", m.p, {r * 0.15, r * 0.15, r * 0.06}, k.skinAt(m.p), {.rows = 6, .cols = 16});
  for (const double i : {0.12, 0.24, 0.36, 0.64, 0.76, 0.88}) {
    const RingPoint& q = breast[toInt(round(i * (n - 1)))];
    k.bead("brass", q.p, r * 0.04, k.skinAt(q.p), {.rows = 5, .cols = 8});
  }
  k.anchor("rider", {.bone = sad.bone, .at = at(0.46, 0.3, 0), .r = r});
}

void spikes(Kit& k) {
  const Anchor a = k.need("neck");
  const double r = a.r, t = r * 0.09, wide = r * 0.4, off = t * 0.3;
  const List<RingPoint> q = belt(k, "strap", a.at, a.ahead, {.wide = wide, .thick = t, .off = off, .cols = 32, .skin = k.skinAt});
  const int n = int(q.size());
  for (const int e : {-1, 1}) k.cord("rim", filled(n + 1, [&](int i) -> Pt { return q[i % n].p.clone().addScaledVector(a.ahead, e * wide * 0.5).addScaledVector(q[i % n].n, -t * 0.35); }), r * 0.042, k.skinAt, {.cols = 7});
  for (int i = 0; i < n; i++) {
    const RingPoint& e = q[i];
    const bool under = abs((double(i) / n) * 360 - 180) < 30;
    const Skin on = k.skinAt(e.p);
    if (i % 2) {
      for (const int v : {-1, 1}) k.bead("rim", e.p.clone().addScaledVector(a.ahead, v * wide * 0.27), r * 0.035, on, {.rows = 5, .cols = 7});
    } else if (!under) {
      const double len = r * (0.36 + 0.12 * cos((double(i) / n) * TAU));
      k.bead("rim", e.p, {r * 0.1, r * 0.1, r * 0.1}, on, {.rows = 6, .cols = 10});
      k.spike("spike", {e.p, e.p.clone().addScaledVector(e.n, len * 0.5), e.p.clone().addScaledVector(e.n, len)}, r * 0.078, on, {.tip = 0.04, .cols = 8, .steps = 4});
    }
  }
  // a ring under the throat, and three links that go nowhere
  const Vec3 low = q[toInt(round(n / 2.0))].p;
  const Skin on = k.skinAt(low);
  const auto link = [&](double y, const Vec3& axis, double R) { hoop(k, "rim", low.clone().add({0, -y, 0}), axis, R, r * 0.03, on); };
  link(r * 0.09, {0, 0, 1}, r * 0.12);
  link(r * 0.24, {1, 0, 0.2}, r * 0.085);
  link(r * 0.36, {0.2, 0, 1}, r * 0.08);
  link(r * 0.48, {1, 0, -0.3}, r * 0.08);
}

void tuskrings(Kit& k) {
  const List<Tusk>& tusks = recall(k.traits).tusks;
  for (const Tusk& q : tusks) k.sides([&](int s) {
    const Curve c = curve(mapped(q.line, [&](const V3& p) -> Pt { return {p[0] * s, p[1], p[2]}; }));
    const Skin on = k.on(q.bone);
    const auto rad = [&](double f) { return q.r * lerp(1, 0.07, pow(f, 1.25)); };
    const auto way = [&](double f) { return c(min(1.0, f + 0.03)).sub(c(f - 0.03)).normalize(); };
    for (const V2& e : {V2{0.44, 1}, V2{0.6, 0.8}}) {
      // a band with a bead at each edge
      const double f = e[0], w = e[1];
      const auto along = [&](double d) { return c(f).addScaledVector(way(f), d * q.r * 0.3 * w); };
      sweep(k.sink("gold"), {along(-1.3), along(-0.6), along(0), along(0.6), along(1.3)}, rad(f - 0.03) + q.r * 0.13, on, {.cols = 12, .caps = true});
      for (const double d : {-1.3, 1.3}) hoop(k, "gold", along(d), way(f), rad(f) + q.r * 0.12, q.r * 0.13, on);
    }
    k.spike("gold", {c(0.84), c(0.92), c(1), c(1).addScaledVector(way(0.97), q.r * 0.25)}, rad(0.84) + q.r * 0.16, on, {.tip = 0.22, .cols = 10, .steps = 6});
    const Vec3 side(s, 0, 0.35), o = side.clone().addScaledVector(way(0.44), -side.dot(way(0.44))).normalize();
    k.bead("stone", c(0.44).addScaledVector(o, rad(0.44) + q.r * 0.15), q.r * 0.34, on, {.rows = 6, .cols = 9});
  });
  if (tusks.empty()) {
    const double hs = headOf(k.traits);
    const auto h = k.local("Head", hs);
    const List<V3> e = earOf(k.traits);
    const Vec3 at = v3(h(e[1][0], e[1][1], e[1][2])).lerp(v3(h(e[2][0], e[2][1], e[2][2])), 0.35).add({0.016 * hs * k.b("ears"), -0.004 * hs, 0.002});
    hoop(k, "gold", at.clone().add({0.004 * hs, -0.012 * hs, 0}), Vec3(0.25, 0, 1).normalize(), 0.0135 * hs, 0.0026 * hs, k.on("LeftEar"));
    k.bead("stone", at.clone().add({0.004 * hs, -0.0265 * hs, 0}), 0.0052 * hs, k.on("LeftEar"), {.rows = 6, .cols = 8});
  }
}

void chamfron(Kit& k) {
  const Traits& t = k.traits;
  const double hs = headOf(t);
  const auto h = k.local("Head", hs);
  const Skin on = k.on("Head");
  const V3 eye = eyeOf(t), front = faceOf(t);
  const double ex = eye[0], ey = eye[1], ez = eye[2], fy = front[1], fz = front[2], T = 0.0055 * hs, z0 = 0.036, z1 = fz - 0.062;
  const int R = 26, C = 21;
  const auto mid = [&](double z) { return 0.012 + fy * 0.8 * clamp((z - ez) / (fz - ez), 0, 1); };
  const double ear = (atan2(earOf(t)[0][0] - 0.012, 0.05) * 180) / PI;
  // how far round it comes at each place along it: up to the ears, clear of the eyes, over the cheeks, in to the nose
  const auto reach = [&](double z) {
    const double v = (z - z0) / (z1 - z0), sight = (atan2(ex, ey - mid(z)) * 180) / PI - 27, cheek = lerp(84, 58, smoothstep(0.4, 1, v));
    return lerp(lerp(min(ear, 40.0), cheek, smoothstep(ez - 0.016, ez + 0.05, z)), min(sight, 60.0), exp(-pow((z - ez) / 0.024, 2))) * (1 - 0.3 * pow(v, 8));
  };
  const auto laid = [&](double z, double a, double lift) -> RingPoint {
    const V3 c = h(0, mid(z), z);
    const Vec3 d(sin(a * D), cos(a * D), 0);
    Vec3 p = k.flesh.hit(c, d, 0.4).value_or(Vec3(c));
    const Vec3 n = k.flesh.normal(p.x, p.y, p.z).lerp(d, 0.35).normalize();
    return {p.addScaledVector(n, lift), n};
  };
  Floats P(R * C * 3), N(P.size());
  List<List<RingPoint>> rim;
  for (int i = 0; i < R; i++) {
    const double z = lerp(z0, z1, double(i) / (R - 1)), w = reach(z);
    List<RingPoint> row;
    for (int j = 0; j < C; j++) {
      const double a = ((double(j) / (C - 1)) * 2 - 1) * w;
      row.push_back(laid(z, a, T * (1 + 1.5 * max(0.0, 1 - abs(a) / 9))));
      place(P, N, i * C + j, row.back().p, row.back().n);
    }
    rim.push_back(row);
  }
  addGrid(k.sink("steel"), R, C, P, [&](int, int) -> const Skin& { return on; }, {.hint = &N});
  // all round its edge
  List<Vec3> edge;
  const auto turn = [&](const RingPoint& q) { edge.push_back(q.p.clone().addScaledVector(q.n, -T * 0.4)); };
  for (const RingPoint& q : rim[0]) turn(q);
  for (int i = 1; i < R; i++) turn(rim[i][C - 1]);
  for (int j = C - 2; j >= 0; j--) turn(rim[R - 1][j]);
  for (int i = R - 2; i >= 1; i--) turn(rim[i][0]);
  sweep(k.sink("trim"), edge, T * 0.85, on, {.closed = true, .cols = 7});
  for (int i = 2; i < R - 1; i += 3) for (const int j : {2, C - 3}) k.bead("trim", rim[i][j].p, T * 0.75, on, {.rows = 5, .cols = 8});
  // a spike on a boss in the middle of the brow
  const RingPoint& b = rim[toInt(round(R * 0.3))][(C - 1) / 2];
  const Vec3 up = b.n.clone().add({0, 0, 0.55}).normalize();
  k.bead("trim", b.p, 0.015 * hs, on, {.rows = 7, .cols = 14});
  k.spike("steel", {b.p, b.p.clone().addScaledVector(up, 0.035 * hs), b.p.clone().addScaledVector(up, 0.068 * hs)}, 0.0095 * hs, on, {.tip = 0.05, .cols = 9, .steps = 5});
  // held by one strap behind the jaw and one behind the ears
  const List<RingPoint> jaw = belt(k, "strap", h(0, -0.015, 0.05), {0, -0.12, 1}, {.wide = 0.016 * hs, .thick = T * 0.8, .arc = V2{min(ear, 40.0) + 6, 354 - min(ear, 40.0)}, .skin = [=](const Vec3&) { return on; }});
  buckle(k, "trim", jaw[toInt(round(jaw.size() * 0.22))], 0.02 * hs, {0, 1, 0}, on);
}

void barding(Kit& k) {
  const Anchor g = k.need("girth"), nk = k.need("neck");
  const double r = g.r, t = r * 0.045, hump = k.b("hump"), fur = k.b("fur");
  // one lame: a band of steel on each side from beside the crest down, its front edge standing out over the one before; where the strap crosses it on each side
  const auto lame = [&](const Vec3& c, const Vec3& z, double wide, double from, double to) -> std::array<Vec3, 2> {
    const int n = 72;
    List<List<RingPoint>> rings;
    for (const V2& e : {V2{-0.5, 0.3}, V2{-0.5, 2.1}, V2{0, 1.7}, V2{0.5, 0.9}}) rings.push_back(k.ring(c.clone().addScaledVector(z, e[0] * wide), z, n, t * (e[1] + 0.1 * fur)));
    std::array<Vec3, 2> out;
    for (const int s : {1, -1}) {
      const int i0 = toInt(round((from / 360) * n)), cols = toInt(round((to / 360) * n)) - i0 + 1;
      const auto at = [&](int i, int j) -> const RingPoint& { return rings[i][(n + s * (i0 + j)) % n]; };
      Floats P(4 * cols * 3), N(P.size());
      List<Skin> skins;
      List<Vec3> all;
      for (int i = 0; i < 4; i++) for (int j = 0; j < cols; j++) {
        const RingPoint& e = at(i, j);
        place(P, N, i * cols + j, e.p, e.n);
        skins.push_back(k.trunkAt(e.p));
        all.push_back(e.p);
      }
      addGrid(k.sink("steel"), 4, cols, P, [&](int i, int j) -> const Skin& { return skins[i * cols + j]; }, {.hint = &N});
      tuck(k, all, 0.024);
      sweep(k.sink("trim"), filled(cols, [&](int j) { return at(1, j).p; }), t * 0.42, k.trunkAt, {.cols = 6, .caps = true});
      for (const int j : {0, cols - 1}) k.cord("trim", {at(1, j).p, at(2, j).p, at(3, j).p}, t * 0.42, k.trunkAt, {.cols = 6});
      for (const int j : {1, toInt(round(cols / 2.0)), cols - 2}) k.bead("trim", at(2, j).p, t * 0.7, k.trunkAt(at(2, j).p), {.rows = 5, .cols = 8});
      out[s > 0 ? 0 : 1] = at(2, 1).p;
    }
    return out;
  };
  const double gap = 15 + 3 * hump;
  const Vec3 n1 = v3(k.j("Neck1")), ch = v3(k.j("Chest")), first = nk.at.clone().addScaledVector(nk.ahead, nk.r * 0.12), last = n1.clone().lerp(ch, 0.55);
  const Curve c = curve({first, n1, last});
  const double wide = first.distanceTo(last) / 3 * 1.32;
  Pts back[2];
  const auto rivet = [&](const std::array<Vec3, 2>& at) { for (int s = 0; s < 2; s++) back[s].push_back(at[s]); };
  for (int i = 0; i < 4; i++) {
    const double f = i / 3.0;
    const Vec3 z = c(max(0.0, f - 0.05)).sub(c(min(1.0, f + 0.05))).normalize().negate();
    rivet(lame(c(f), z, -wide, gap, V4{104, 100, 82, 66}[i]));
  }
  const V3 hip = k.j("Hips"), loin = k.j("Loin");
  const double z0 = lerp(loin[2], hip[2], 0.3), z1 = hip[2] - 0.085;
  for (int i = 0; i < 4; i++) {
    const double f = i / 3.0, y = lerp(loin[1], hip[1] - 0.01, f);
    rivet(lame({0, y, lerp(z0, z1, f)}, Vec3(0, 0.25 * f, 1).normalize(), -((z0 - z1) / 3) * 1.35, 9, V4{66, 72, 74, 66}[i]));
  }
  // a strap down each side of the spine that all of them are riveted to
  for (const Pts& l : back) k.cord("strap", l, Girth(t * 0.35, r * 0.075), k.trunkAt, {.up = {0, 1, 0}});
}

List<WearDef> wardrobe() {
  return {
    {.id = "boar-saddle", .label = "War saddle", .about = "A high saddle on a red cloth, iron at both ends of it, for one who means to stay on.", .slot = "back", .channels = {{"seat", {"leather", "#7a4a2c"}}, {"dark", {"leather", "#3f2a20"}}, {"cloth", {"cloth", "#8c2f2a"}}, {"hem", {"braid", "#d2a64a"}}, {"iron", {"metal", "#8b9096"}}, {"brass", {"metal", "#caa04e"}}}, .build = saddle},
    {.id = "boar-spikes", .label = "Spiked collar", .about = "Wide leather between two iron rims, with spikes, and what is left of a chain.", .slot = "neck", .channels = {{"strap", {"leather", "#4a2d22"}}, {"rim", {"metal", "#6f757c"}}, {"spike", {"metal", "#c3c8cc"}}}, .build = spikes},
    {.id = "boar-tuskrings", .label = "Tusk rings", .about = "Gold bands and caps on its tusks; one without tusks has a ring through its ear.", .slot = "face", .channels = {{"gold", {"metal", "#e0b04a"}}, {"stone", {"glass", "#b8322f"}}}, .build = tuskrings},
    {.id = "boar-chamfron", .label = "Face plate", .about = "A steel plate from its brow to its nose, with a ridge, a spike and room for the eyes.", .slot = "head", .channels = {{"steel", {"metal", "#949aa1"}}, {"trim", {"metal", "#c79c48"}}, {"strap", {"leather", "#4a2d22"}}}, .build = chamfron},
    {.id = "boar-barding", .label = "Plates", .about = "Steel lames over its neck and its rump, left open along the spine for the bristles.", .slot = "body", .channels = {{"steel", {"metal", "#8a9097"}}, {"trim", {"metal", "#c79c48"}}, {"strap", {"leather", "#5a2f26"}}}, .build = barding},
  };
}

// ---- how it moves -----------------------------------------------------------------------------------------------------------------------------------
/** On its wrists with the rump high, as a warthog grazes, `k` of the way. */
void kneeling(APose& p, const ClipContext& a, double k) {
  const double cannon = (p.skel.j("LeftHand")[1] - p.skel.j("LeftPaw")[1]) / a.L;
  p.up -= 19 * k;
  p.y -= (cannon + 0.02) * k;
  p.z -= 0.05 * k;
  p.leg("F", {.ahead = (0.06 - cannon) * k, .flat = 1 - k, .curl = 30 * k, .lay = k, .toe = 180 * k});
  p.shift("FL", {.ahead = 0.08 * k});
  // (up first: the solver only brings a muzzle down)
  const auto& b = a.body;
  const double over = max(0.0, (b["head"] * (0.4 + 0.6 * b["muzzle"])) / b["legs"] - 1);
  p.neck({.up = (52 + 90 * over) * k});
  p.muzzle = {.k = k, .y = 0.02 + (WAYS.rim(a) * 0.95) / a.L, .pitch = -52 + 60 * over};
}

OwnClips clips() {
  using A = ClipContext;
  constexpr auto clip = clipOf;
  return able(WAYS, {
    {"Call", clip("Grunt", "voice", 1.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // from the belly: three thumps of the ribs, the head low, and a snort to end it
      double g = 0;
      for (int i = 0; i < 3; i++) { const double s = V3{0.14, 0.5, 0.82}[i]; g += hold(t, s, s + 0.07, s + 0.12, s + 0.3) * (1 - 0.15 * i); }
      const double snort = hold(t, 1.15, 1.25, 1.28, 1.5), low = hold(t, 0, 0.2, 1.0, 1.5);
      p.neck({.up = -9 * low + 12 * snort + 3 * g}).head({.up = 6 * low + 8 * snort + 4 * g + 0.8 * wave(t * 14) * g});
      p.spine({.arch = 5 * g - 5 * snort});
      p.y += 0.018 * g - 0.03 * low;
      p.up += -2 * low + 3 * snort;
      p.jaw(5 * low + 11 * g + 6 * snort);
      p.turn("Snout", -7 * g - 13 * snort, 0, 0);
      p.ears({.back = 10 * low - 8 * snort});
      p.tail({.up = 12 * g + 20 * snort});
      p.blink(0.3 * low);
    }, {.marks = {{"call", 0.2}}})},
    {"Run", clip("Run", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      p.neck({.up = -10}).head({.up = 6});
      stride(p, a.gaits["gallop"], u);
      p.level(0.7);
      // (a tail that stands up stands: the wind only bends it)
      if (orElse(a.manner.tailRun, 0.0) > 120) p.tail({.curl = -8, .at = u, .turns = 0.4, .dip = 2});
      else p.tail({.at = u, .turns = 0.45, .dip = 6});
      p.ears({.back = 26 + 10 * wave(u + 0.3)});
      p.jaw(8 + 2 * wave(u));
    }, {})},
    {"Charge", clip("Charge", "fight", "charge", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.8);
      stride(p, a.gaits["charge"], u);
      // the head down with the tusks ahead, everything behind it pushing
      p.up -= 3;
      p.neck({.up = -orElse(a.manner.neck, 0.0) - 24}).head({.up = 3 - orElse(a.manner.head, 0.0), .tilt = 3 * wave(u)});
      p.level(0.35);
      p.jaw(10 + 3 * wave(u * 2));
      p.turn("Snout", -8, 0, 0);
      p.ears({.back = 34 + 6 * wave(u + 0.3)});
      p.tail({.up = 12, .at = u, .dip = 7});
      p.blink(0.2);
    }, {})},
    {"Gore", clip("Hook with its tusks", "fight", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // low and to one side, and up through it with the hind legs behind it; then the other way
      const double w = hold(t, 0, 0.28, 0.32, 0.43), h1 = keys(t, {{0.32, 0}, {0.45, 1}, {0.6, 0.35}, {0.7, 0}}), w2 = hold(t, 0.55, 0.72, 0.74, 0.85), h2 = keys(t, {{0.74, 0}, {0.87, 1}, {1.05, 0.45}, {1.4, 0}}), on = hold(t, 0.3, 0.45, 0.95, 1.45);
      p.z += -0.12 * w + 0.24 * on;
      p.y += -0.13 * w - 0.08 * w2 - 0.03 * on;
      p.up += -8 * w - 5 * w2 + 9 * h1 + 7 * h2;
      p.spine({.arch = 9 * w - 8 * h1 + 5 * w2 - 6 * h2, .left = 13 * w - 15 * h1 - 11 * w2 + 14 * h2, .twist = -9 * h1 + 9 * h2});
      p.neck({.up = -18 * w - 14 * w2 + 11 * h1 + 9 * h2, .left = 18 * w - 24 * h1 - 18 * w2 + 23 * h2}).head({.up = -10 * w - 8 * w2 + 16 * h1 + 14 * h2, .left = -10 * h1 + 10 * h2, .tilt = 13 * w - 30 * h1 - 13 * w2 + 28 * h2});
      p.jaw(14 * max(h1, h2));
      p.shift("FR", {.up = 0.1 * hold(t, 0.3, 0.38, 0.38, 0.46), .ahead = 0.24 * on}).shift("FL", {.up = 0.1 * hold(t, 0.66, 0.75, 0.75, 0.84), .ahead = 0.3 * hold(t, 0.66, 0.84, 0.95, 1.45)});
      p.leg("H", {.tip = 24 * on});
      p.ears({.back = 34 * max(w, on)});
      p.tail({.up = 26 * on, .left = 14 * h1 - 14 * h2});
      p.blink(0.35 * on);
    }, {.marks = {{"hit", 0.44}, {"again", 0.86}}})},
    {"Attack", clip("Rip upward", "fight", 0.95, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.23, 0.27, 0.4), s = keys(t, {{0.27, 0}, {0.43, 1}, {0.6, 0.45}, {0.95, 0}}), on = hold(t, 0.27, 0.42, 0.5, 0.9);
      p.z += -0.12 * w + 0.25 * on;
      p.y += -0.13 * w - 0.03 * s;
      p.up += -7 * w + 8 * s;
      p.spine({.arch = 11 * w - 10 * s, .left = 7 * w - 9 * s});
      p.neck({.up = -18 * w + 11 * s, .left = 12 * w - 15 * s}).head({.up = -10 * w + 17 * s, .left = -8 * s, .tilt = 11 * w - 30 * s});
      p.jaw(15 * on);
      p.leg("FL", {.up = 0.12 * hold(t, 0.27, 0.35, 0.35, 0.43), .ahead = 0.28 * on, .flex = 30 * hold(t, 0.27, 0.35, 0.35, 0.43)});
      p.leg("FR", {.up = 0.09 * hold(t, 0.31, 0.39, 0.39, 0.46), .ahead = 0.18 * on});
      p.leg("H", {.tip = 25 * on});
      p.ears({.back = 34 * max(w, on)});
      p.tail({.up = 22 * on});
    }, {.marks = {{"bite", 0.42}}})},
    {"Scrape", clip("Paw the ground", "fight", 2, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // one forefoot rakes the earth back twice; the head swings low over it, and it snorts
      const double f = mod(u * 2, 1), up = hold(f, 0.02, 0.22, 0.3, 0.46), ahead = keys(f, {{0, -0.2}, {0.3, 0.24}, {0.45, 0.26}, {0.85, -0.22}, {1, -0.2}}), rake = hold(f, 0.45, 0.55, 0.75, 0.9);
      p.leg("FL", {.up = 0.17 * up, .ahead = ahead, .flat = 1 - up, .tip = 24 * rake, .curl = 45 * up, .flex = 60 * up});
      p.x -= 0.05;
      p.up -= 5;
      p.y -= 0.06 + 0.02 * rake;
      p.z += 0.03 * rake;
      p.spine({.arch = 8, .twist = 5 * rake});
      p.neck({.up = -orElse(a.manner.neck, 0.0) - 18 - 5 * rake, .left = 9 * wave(u)}).head({.up = -4 + 7 * wave(u * 2 + 0.1), .left = 5 * wave(u), .tilt = 9 * wave(u + 0.1)});
      p.jaw(6 + 5 * max(0.0, wave(u * 2)));
      p.turn("Snout", -9 * max(0.0, wave(u * 2 + 0.1)), 0, 0);
      p.ears({.back = 24});
      p.tail({.up = 22, .left = 16 * wave(u * 2)});
      p.breathe(u * 4, 1.2);
      p.blink(0.15);
    }, {})},
    {"Whet", clip("Whet its tusks", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the lower tusks run on the upper ones: the jaw goes fast and a little sideways, foam and all
      const double run = hold(t, 0.2, 0.4, 1.2, 1.4) + hold(t, 1.6, 1.75, 2.1, 2.3), c = wave(t * 10);
      p.up += 2;
      p.neck({.up = 7}).head({.up = 2 + 0.9 * c * run, .left = 7 * wave(u), .tilt = 5 * wave(u)});
      p.jaw(5 * run + 4 * c * run);
      p.turn("Jaw", 0, 3.4 * wave(t * 5) * run, 0);
      p.turn("Snout", -4 * run + 2 * c * run, 0, 0);
      p.spine({.arch = 5});
      p.ears({.back = 13 + 5 * run});
      p.tail({.up = 18 + 8 * run, .left = 12 * wave(u * 3)});
      p.leg("FR", {.ahead = 0.06});
      p.breathe(u * 3);
      p.blink(blinks(t, 1.45));
    }, {})},
    {"Kneel", clip("Kneel to eat", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      kneeling(p, a, 1);
      const double c = wave(t * 2.5);
      p.jaw(7 + 7 * c);
      p.neck({.left = 14 * wave(u)}).head({.left = 6 * wave(u * 2), .tilt = 5 * wave(u)});
      p.turn("Snout", 6 * wave(u * 4), 3 * c, 0);
      // now and then a knee is moved up
      p.shift("FL", {.up = 0.05 * hold(t, 1, 1.15, 1.15, 1.3), .ahead = 0.05 * hold(t, 1, 1.3, 2.4, 2.8)});
      p.ears({.turn = 16 * hold(t, 2, 2.2, 2.7, 3)}, 'R').ears({.back = 6 * hold(t, 0.6, 0.7, 0.8, 1)}, 'L');
      wag(p, t, 9, 1.25);
      p.breathe(u * 2, 0.4);
      p.blink(blinks(t, 0.8, 3));
    }, {})},
    {"KneelDown", clip("Go down on its knees", "eat", 1.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      kneeling(p, a, ramp(t, 0.05, 1));
      p.shift("FL", {.up = 0.09 * hold(t, 0.05, 0.3, 0.35, 0.6)}).shift("FR", {.up = 0.09 * hold(t, 0.35, 0.6, 0.65, 0.95)});
    }, {.into = "Kneel"})},
    {"KneelUp", clip("Get up off its knees", "eat", 1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      kneeling(p, a, 1 - ramp(t, 0.05, 0.9));
      p.shift("FR", {.up = 0.09 * hold(t, 0.05, 0.3, 0.35, 0.55)}).shift("FL", {.up = 0.09 * hold(t, 0.3, 0.55, 0.6, 0.85)});
    }, {.into = "Idle"})},
    {"FlagTrot", clip("Trot off with its tail up", "tricks", "flag", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      stride(p, a.gaits["flag"], u);
      p.neck({.up = 9}).level(0.7);
      p.head({.up = 5});
      // straight up like a flag, its tuft whipping behind
      p.tail({.up = 168 - orElse(a.manner.tail, 0.0), .curl = 12 + 6 * wave(u * 2), .wave = 5, .at = u * 2, .turns = 0.4});
      p.ears({.back = 5 + 7 * wave(u * 2 + 0.2)});
      p.jaw(4);
    }, {})},
  });
}

SpeciesDef boar() {
  return {
    .id = "boar",
    .label = "Boar",
    .about = "A wedge of bristles and temper: tusks ahead, a crest along its back, and very little behind.",
    .group = "forest",
    .plan = "quadruped",
    .scale = 1.32,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.35}},
      {"trunk", {"Length", 0.8, 1.25}},
      {"bulk", {"Bulk", 0.7, 1.4}},
      {"hump", {"Shoulders", 0.3, 1.7}},
      {"head", {"Head", 0.8, 1.4}},
      {"face", {"Width of the face", 0.8, 1.6}},
      {"muzzle", {"Snout", 0.5, 1.3}},
      {"tusks", {"Lower tusks", 0, 2}},
      {"uppers", {"Upper tusks", 0, 2.4, 0.4}},
      {"warts", {"Warts", 0, 1.4, 0}},
      {"ears", {"Ears", 0.6, 1.6}},
      {"tail", {"Tail", 0.5, 1.6}},
      {"crest", {"Crest", 0, 1.8}},
      {"fur", {"Fur", 0, 1.5}},
    },
    .options = {{"ears", {"Ears", {"round", "tasselled"}}}, {"mane", {"Crest", {"bristling", "flowing"}}}},
    .patterns = {"grizzled", "striped", "plain", "masked"},
    .shapedBy = {"pattern"},
    .colors = {{"coat", "#5b4a3d"}, {"dark", "#2b2423"}, {"light", "#a08a6e"}, {"crest", "#241d1c"}, {"skin", "#6a4f49"}, {"disc", "#5a4341"}, {"nostril", "#191112"}, {"eyes", "#8a4a1e"}, {"earIn", "#7a5a50"}, {"mouth", "#6d2a2d"}, {"tusk", "#efe3c4"}, {"hoof", "#2e2723"}, {"bristle", "#c9b48f"}},
    .breeds = {
      {"wild", {.label = "Wild boar", .about = "The one in the woods: dark, bristling, and between you and the way out.", .body = {{"tusks", 1.15}}}},
      {"sow", {.label = "Sow", .about = "Longer, browner and rounder, with hardly a tusk, and far worse if there are young.", .size = 0.88, .body = {{"hump", 0.45}, {"bulk", 1.02}, {"trunk", 1.08}, {"legs", 0.92}, {"head", 0.94}, {"muzzle", 1.12}, {"tusks", 0.2}, {"uppers", 0}, {"crest", 0.45}, {"fur", 0.75}, {"ears", 1.12}}, .colors = {{"coat", "#80634a"}, {"dark", "#4a382d"}, {"light", "#bd9f78"}, {"crest", "#4a372b"}}, .manner = {.neck = -8}}},
      {"young", {.label = "Striped youngster", .about = "Cream stripes down its sides, always in a row of brothers and sisters.", .size = 0.34, .body = {{"hump", 0.3}, {"bulk", 0.88}, {"trunk", 0.86}, {"legs", 0.96}, {"head", 1.36}, {"muzzle", 0.62}, {"tusks", 0}, {"uppers", 0}, {"crest", 0}, {"fur", 0.35}, {"ears", 1.05}, {"tail", 0.75}}, .pattern = "striped", .colors = {{"coat", "#a5703f"}, {"dark", "#5f3d25"}, {"light", "#f0d9a8"}, {"disc", "#7a5550"}, {"eyes", "#5a3018"}, {"hoof", "#4a3c32"}}, .manner = {.neck = 4, .wag = 18, .tempo = 1.2}}},
      {"war", {.label = "War boar", .about = "As tall as a horse at the shoulder and bred to go through a gate.", .size = 1.75, .body = {{"hump", 1.7}, {"bulk", 1.32}, {"legs", 1.02}, {"trunk", 1.02}, {"head", 1.12}, {"face", 1.2}, {"muzzle", 0.92}, {"tusks", 2}, {"uppers", 1}, {"crest", 1.7}, {"fur", 1.4}, {"ears", 0.8}, {"tail", 1.1}}, .colors = {{"coat", "#4a3b38"}, {"dark", "#1f1a1c"}, {"light", "#8d7a6c"}, {"crest", "#5e1f1c"}, {"eyes", "#d0671e"}, {"skin", "#5a3f3c"}}, .manner = {.neck = -10, .tempo = 0.8}}},
      {"warthog", {.label = "Warthog", .about = "Warts, a mane and tusks like handlebars; it kneels to eat and runs with its tail for a flag.", .size = 0.84, .body = {{"hump", 0.55}, {"bulk", 0.84}, {"trunk", 0.94}, {"legs", 1.02}, {"head", 1.26}, {"face", 1.42}, {"muzzle", 0.98}, {"tusks", 0.75}, {"uppers", 2.1}, {"warts", 1.15}, {"ears", 0.92}, {"tail", 1.45}, {"crest", 1.25}, {"fur", 0.12}}, .options = {{"mane", "flowing"}}, .pattern = "plain", .colors = {{"coat", "#8c7668"}, {"dark", "#5a4940"}, {"light", "#b39c89"}, {"crest", "#8a4e2b"}, {"disc", "#6b554c"}, {"earIn", "#9d7c6e"}, {"eyes", "#7d4a22"}, {"bristle", "#efe2c8"}}, .manner = {.neck = 4, .head = -4, .tailRun = 172, .graze = 58}}},
      {"giant", {.label = "Giant forest hog", .about = "Black, shaggy and as broad in the face as in the shoulders.", .size = 1.3, .body = {{"hump", 0.8}, {"bulk", 1.34}, {"trunk", 1.08}, {"legs", 0.9}, {"head", 1.14}, {"face", 1.6}, {"muzzle", 0.82}, {"tusks", 0.7}, {"uppers", 1.1}, {"warts", 0.45}, {"ears", 0.9}, {"crest", 0.75}, {"fur", 1.5}, {"tail", 1.15}}, .pattern = "plain", .colors = {{"coat", "#3f3836"}, {"dark", "#211d1e"}, {"light", "#6e625a"}, {"crest", "#262021"}, {"disc", "#6b5a54"}, {"earIn", "#5b4a46"}, {"eyes", "#7a5230"}, {"bristle", "#8f8274"}}, .manner = {.tempo = 0.85}}},
      {"river", {.label = "River hog", .about = "Fox red with a white line down its back, a mask, and tassels on its ears.", .size = 0.78, .body = {{"hump", 0.45}, {"bulk", 1.08}, {"trunk", 0.94}, {"legs", 0.86}, {"head", 1.1}, {"face", 1.1}, {"muzzle", 0.9}, {"tusks", 0.55}, {"uppers", 0.25}, {"warts", 0.2}, {"ears", 1.3}, {"crest", 0.6}, {"fur", 0.9}, {"tail", 1.3}}, .options = {{"ears", "tasselled"}}, .pattern = "masked", .colors = {{"coat", "#c4622a"}, {"dark", "#2a2222"}, {"light", "#f6ead2"}, {"crest", "#f6ead2"}, {"disc", "#5a4340"}, {"earIn", "#6b4a40"}, {"eyes", "#6e3c1a"}, {"bristle", "#f6ead2"}}, .manner = {.tailRun = 40}}},
    },
    .skeleton = bones,
    .jawOpen = 8,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.05, .gap = 0.0125, .much = 0.42, .dark = 0.42, .light = 0.24},
    .parts = parts,
    .channels = {{"tusk", {"plastic", "tusk"}}, {"lash", {"hair", "#33231c"}}, {"hoof", {"leather", "hoof"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > k.j("Head")[1] - 0.15 ? 2 : 1; },
    .manner = {.neck = -4, .head = 0, .tail = 0, .tailRun = 60, .wag = 12, .wagRate = 0.9, .graze = 46},
    .gaits = {
      {"walk", {.stride = 1.4, .flex = {48, 12}, .bend = 5}},
      {"trot", {.time = 0.64, .stride = 1.95, .lift = {0.21, 0.18}, .flex = {50, 20}, .carry = -0.055}},
      {"canter", {.time = 0.54, .stride = 2.6, .lift = {0.25, 0.2}, .flex = {50, 24}, .carry = -0.075}},
      {"gallop", {.time = 0.38, .stride = 3.8, .lift = {0.34, 0.28}, .flex = {52, 34}, .arch = {.much = 20, .at = 0.93}}},
      {"charge", GAITS()["gallop"].with({.time = 0.33, .stride = 3.7, .lift = {0.3, 0.26}, .flex = {48, 32}, .carry = -0.1, .pitch = {.much = 9, .at = 0.14}, .arch = {.much = 17, .at = 0.93}, .nod = {.much = 5, .times = 1, .at = 0.66}})},
      {"flag", GAITS()["trot"].with({.time = 0.54, .stride = 2.05, .lift = {0.26, 0.22}, .flex = {52, 22}, .carry = -0.07, .bob = {.much = 0.055, .times = 2, .at = 0.46}, .nod = {.much = 2, .times = 2, .at = 0.4}})},
    },
    .clips = clips().take(fights({"Jab", "Butt", "Charge"}, "tusk")),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_boar() {
  bring_animals_clips_quadruped();
  bring_animals_swine();
  animals::registerSpecies(animals::boar());
}
}  // namespace fx
