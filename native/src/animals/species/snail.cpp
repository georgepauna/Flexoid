#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/serpent.h"
#include "../kit.h"
#include "../paint.h"
#include "../serpents.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace serpents;
using serpent_clips::clip;
using serpents::Where;

constexpr double D = PI / 180;
double headOf(const Traits& t) { return t.body["head"] * (1 + 0.12 * t.toon); }
/** From the neck to the end of the tail, and where along that the shell sits. */
double longOf(const Traits& t) { return 1.14 * t.body["long"]; }
constexpr double SEAT = 0.56;
bool bare(const Traits& t) { return t.options["shell"] == "none"; }
/** Half its width: the neck round, the back broad, the tail running out to a point; the sole is a form of its own. */
V3 girth(const Traits& t, double f) {
  const double T = 0.078 * t.body["thick"], end = 1 - 0.95 * pow(smoothstep(0.52, 1, f), 1.1), hump = bare(t) ? 1.12 * smoothstep(0.1, 0.36, f) + 0.94 * smoothstep(0.36, 0.1, f) : 1;
  return {T * lerp(0.86, 1.08, smoothstep(0.05, 0.35, f)) * end * hump, T * lerp(0.9, 1, smoothstep(0.05, 0.4, f)) * end * hump, max(0.012, 0.6 * T * end)};
}
/** Modelled with its fore part raised, as it carries it. */
Course RISE(double long_) { return [=](double s) { return V2{0, 46 * smoothstep(0, 0.09, s) * (1 - smoothstep(0.24, 0.42, s)) * min(1.0, long_)}; }; }
constexpr V3 STALK{0.036, 0.046, 0.03};
V3 topOf(const Traits& t) { return {STALK[0] + 0.05, STALK[1] + 0.19 * t.body["stalks"], STALK[2] + 0.03}; }

// ---- the shell ---------------------------------------------------------------------------------------------------------------------------------
struct Shell {
  /** Along its tube from the tip to the mouth: the middle, how wide, which way out from the axis, how far round (rounds). */
  List<Vec3> p;
  Doubles r;
  List<Vec3> out;
  Doubles q;
  Vec3 axis;
  Vec3 middle;
  double R = 0;
  /** How far it is over the ground: it comes down by that when nothing is left under it. */
  double low = 0;
};
/** Points to a round of it. */
constexpr int ROUND = 20;
/**
 * A tube wound round an axis, every round so many times as wide as the last. Seen from its right side it winds over the top, down in front and
 * back underneath; there, over the neck, it ends.
 */
Shell shellOf(const Traits& t, const SerpentSkel& s) {
  const Str& kind = t.options["shell"];
  const bool tall = kind == "cone", flat = kind == "flat";
  const double sp = t.body["spire"], grow = tall ? clamp(1.3 + 0.55 * (1 - sp), 1.2, 1.75) : flat ? 1.55 : 1.92, turns = tall ? 5.6 - 2 * max(0.0, 1 - sp) : flat ? 5.2 : 3.4;
  const double R = (tall ? 0.112 + 0.05 * max(0.0, 1 - sp) : flat ? 0.205 : 0.18) * t.body["shell"], h = R * (tall ? 3.7 * sp : flat ? 0.05 : 0.8 * sp);
  const Vec3 axis = (tall ? Vec3(-0.2, 0.5, -0.84) : flat ? Vec3(-1, 0.06, 0) : Vec3(-0.88, 0.4, -0.25)).normalize();
  Vec3 up = Vec3(0, 1, 0).addScaledVector(axis, -axis.y).normalize(), ahead = Vec3().crossVectors(up, axis);
  if (tall) { up.set(0, 0.86, 0.5).addScaledVector(axis, -(axis.y * 0.86 + axis.z * 0.5)).normalize(); ahead.crossVectors(up, axis); }
  const auto seat = s.place(s.long_ * SEAT);
  const V3 wide = s.wide(s.long_ * SEAT);
  const double tube = ((1 - 1 / grow) * sqrt(1 + pow(h / R, 2)) * 1.2) / (1 + 1 / grow);
  const int N = int(round(turns * ROUND));
  Shell o;
  o.axis = axis;
  o.R = R;
  for (int i = 0; i <= N; i++) {
    const double q = double(i - N) / ROUND, w = pow(grow, q), a = q * TAU + (tall ? 2.75 : 2.35);
    const Vec3 out = up.clone().multiplyScalar(cos(a)).addScaledVector(ahead, sin(a));
    o.q.push_back(q);
    o.out.push_back(out);
    o.r.push_back(R * w * (tall || flat ? min(tube, 0.72) : 0.53));
    o.p.push_back(out.clone().multiplyScalar(R * w).addScaledVector(axis, h * (1 - w)));
  }
  // set down on the back: all but its mouth, which goes into it
  double low = 9, z0 = 9, z1 = -9;
  for (int i = 0; i <= N; i++) { const Vec3& p = o.p[i]; if (o.q[i] < -0.3) low = min(low, p.y - o.r[i]); z0 = min(z0, p.z - o.r[i]); z1 = max(z1, p.z + o.r[i]); }
  Vec3 at((tall ? 0.045 : 0.05) * t.body["shell"], seat.p.y + wide[1] * 0.75 - low, seat.p.z - (tall ? -0.04 : (z0 + z1) / 2 + 0.02));
  // (its mouth stays in the back: it must not look out under the belly)
  double under = INF;
  for (int i = 0; i <= N; i++) under = min(under, o.p[i].y + at.y - o.r[i]);
  at.y += clamp(0.012 - under, 0, 0.03);
  for (Vec3& p : o.p) p.add(at);
  const double fit = min(1.0, (o.p[N].y - 0.03) / o.r[N]);
  for (int i = N - 5; i <= N; i++) o.r[i] *= lerp(1, fit, smoothstep(N - 6, N, i));
  o.low = INF;
  for (int i = 0; i <= N; i++) o.low = min(o.low, o.p[i].y - o.r[i]);
  o.middle.copy(at);
  return o;
}

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
/** How big its middle is when it is drawn in. Where its shell is joined, from how far above that hangs, how far it comes down, how far the root goes up. */
constexpr double SMALL = 0.12;
struct Drop { double y, hang, low, rise; };
/** What a snail has beside its line: drawn in (`more["hide"]`, 0 to 1) all of it goes up into the shell, and that comes down to the ground. */
void show(APose& p, Line& l) {
  const double* hide = l.more.find("hide");
  const double k = clamp(hide ? *hide : 0, 0, 1.05);
  const SerpentSkel& s = l.skel;
  const int m = s.mid;
  if (k <= 0) return;
  const double fore = smoothstep(0.1, 0.8, k), aft = smoothstep(0.3, 1, k);
  const Drop* drop = p.skel.kept.find<Drop>();
  if (!drop) {
    // without one it makes itself short and high
    const double a = lerp(1, 0.62, fore), b = lerp(1, 0.86, fore), c = lerp(1, 0.6, aft), e = lerp(1, 0.9, aft);
    grow(p, s.spine[m + 1], {b, b, a});
    grow(p, s.spine[m - 1], {e, e, c});
    for (int i = 0; i < int(s.ribs.size()); i++) if (!s.ribs[i].empty()) grow(p, s.ribs[i], {1 + 0.12 * k, 1 + 0.5 * k * smoothstep(5, 0, abs(double(i - m))), 1});
    return;
  }
  const double a = lerp(1, 0.03, fore), b = lerp(1, 0.03, aft);
  grow(p, s.spine[m + 1], {a, a, a});
  grow(p, s.spine[m - 1], {b, b, b});
  const Drop& d = *drop;
  const double q = smoothstep(0.35, 1, k), e = lerp(1, SMALL, q), up = d.rise * q, h = (up + e * (d.y + d.hang) - d.y + d.low * q) / d.hang;
  for (const int i : {m - 1, m, m + 1}) if (!s.ribs[i].empty()) grow(p, s.ribs[i], {lerp(1, 0.3, q), lerp(1, 0.3, q), lerp(1, 0.4, q)});
  p.y += up;
  grow(p, "Body", {e, e, e});
  // (what hangs there does not grow small with the middle)
  grow(p, "Free", {1 / e, 1 / e, 1 / e});
  grow(p, "Hang", {h, h, h});
  grow(p, "Shell", {1 / h, 1 / h, 1 / h});
}
Skel skeleton(const Traits& t) {
  const double H = headOf(t), long_ = longOf(t);
  SerpentStyle style;
  style.ease = {.swing = 9, .wave = 1.5, .at = 0.05};
  style.glide = 5, style.dash = 7, style.rear = 0.5, style.carry = 0;
  style.show = show;
  Skel s = serpent({
    .long_ = long_, .joints = 12, .girth = [&](double f) { return Radius(girth(t, f)); }, .rest = RISE(long_), .chin = 0.056 * H, .neck = 3, .tail = 3, .root = SEAT, .ribs = V2{0, 0.98}, .jaw = V3{0, -0.024 * H, 0.03 * H},
    .style = style,
  });
  const SerpentSkel& S = skelOf(s);
  const V3 h = s.j("Head"), top = topOf(t), mid{lerp(STALK[0], top[0], 0.42), lerp(STALK[1], top[1], 0.5), lerp(STALK[2], top[2], 0.3)};
  const auto at = [&](const V3& p) { return V3{p[0] * H, h[1] + p[1] * H, h[2] + p[2] * H}; };
  s.pair("Stalk", "Head", at(STALK)).pair("Stalk2", "Stalk", at(mid));
  for (const char* b : {"Eye", "Lid", "Cap"}) s.pair(b, "Stalk2", at(top));
  s.pair("Feeler", "Head", at({0.03, -0.018, 0.098}));
  const Vec3 seat = S.place(long_ * SEAT).p;
  const double y = seat.y + S.wide(long_ * SEAT)[1] * 0.6;
  s.bed = true;
  if (bare(t)) s.bone("Shell", "Body", {0, y, seat.z});
  else {
    // The shell hangs from a bone above it: the bigger that is, the lower hangs the shell, and so the root can rise into it while it sinks.
    const Shell o = shellOf(t, S);
    const double low = max(0.0, o.low), hang = low + 0.1;
    s.bone("Free", "Body", {0, y + hang, seat.z}).bone("Hang", "Free", {0, y + hang, seat.z}).bone("Shell", "Hang", {0, y, seat.z});
    // (the root ends in the end of the tube, which lies over it)
    s.kept.set<Drop>({y, hang, low, o.p.back().y + 0.1 * o.r.back() - low - SMALL * seat.y});
  }
  s.roles.eye = "Eye";
  s.roles.lid = "Lid";
  return s;
}
/** What flesh, paint and clothes have to know of the body: its line, how big the head is and where, and the shell, if it has one. Made once for an animal. */
struct Seen { std::shared_ptr<Skel> skel; const SerpentSkel* k; double H; V3 at; Shell shell; };
const Seen& seen(const Traits& t) {
  return t.kept.get<Seen>([&] {
    auto s = std::make_shared<Skel>(skeleton(t));
    const SerpentSkel& k = skelOf(*s);
    return Seen{s, &k, headOf(t), s->j("Head"), bare(t) ? Shell() : shellOf(t, k)};
  });
}

// ---- the flesh ---------------------------------------------------------------------------------------------------------------------------------
void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const SerpentSkel& s = skelOf(k);
  const Traits& t = k.traits;
  const double H = headOf(t), T = t.body["thick"], long_ = s.long_;
  const auto h = k.local("Head", H);
  const V3 top = topOf(t);
  f.cell = 0.0102;
  f.finer('z', h(0, 0, -0.03)[2], h(0, 0, 0.17)[2], 1.5);
  trunk(k, {.per = 3, .k = 0.012});
  // the foot: broad and thin at its edge, on the ground from the breast to the end of the tail
  trunk(k, {.part = "sole", .per = 3, .to = 0.12, .wide = [=](double v, const V3&) { const double e = v / long_, out = T * lerp(0.075, 0.118, smoothstep(0.12, 0.42, v)) * (1 - 0.9 * pow(smoothstep(0.55, 1, e), 1.4)); return Radius(out, 0.021, 0.014); }, .drop = [](double v, const V3& w) { return w[2] - 0.014 - 0.012 * smoothstep(0.34, 0.14, v); }, .k = 0.034});
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {h(0, 0, -0.05), {0.062 * H, 0.062 * H, 0.05 * H}}, {h(0, 0.004, 0.005), {0.07 * H, 0.062 * H, 0.054 * H}}, {h(0, 0.002, 0.055), {0.073 * H, 0.06 * H, 0.054 * H}}, {h(0, -0.006, 0.1), {0.064 * H, 0.05 * H, 0.046 * H}}, {h(0, -0.014, 0.128), {0.046 * H, 0.034 * H, 0.032 * H}},
  }, .k = 0.028, .e = 2.2});
  f.both([&] {
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.046, -0.02, 0.048), .r = {0.032 * H, 0.03 * H, 0.036 * H}, .k = 0.022});
    // the lobes of the lip, and the short feelers that hang over them
    f.ball({.part = "lip", .bone = "Head", .at = h(0.02, -0.006, 0.122), .r = {0.026 * H, 0.02 * H, 0.02 * H}, .k = 0.012});
    f.tube({.part = "feeler", .bones = {"LeftFeeler"}, .keys = {{h(0.03, -0.012, 0.09), 0.015 * H}, {h(0.046, -0.028, 0.142), 0.011 * H}, {h(0.054, -0.034, 0.178), 0.0125 * H}}, .k = 0.012});
    const V3& a = STALK;
    const double m = 0.5 * t.body["stalks"];
    f.limb("stalk", 0.02, [&] { f.tube({.part = "stalk", .bones = {"Head", "LeftStalk", "LeftStalk2"}, .keys = {{h(a[0] - 0.008, a[1] - 0.028, a[2] - 0.004), 0.027 * H}, {h(a[0], a[1], a[2]), 0.0225 * H}, {h(lerp(a[0], top[0], 0.4), a[1] + 0.19 * m, lerp(a[2], top[2], 0.3)), 0.0155 * H}, {h(lerp(a[0], top[0], 0.85), lerp(a[1], top[1], 0.84), lerp(a[2], top[2], 0.75)), 0.0155 * H}, {h(top[0], top[1] - 0.012, top[2] - 0.004), 0.0235 * H * lerp(1, t.body["eyes"], 0.6)}}, .k = 0.01}); });
  });
  f.mouth({.corner = h(0, -0.029, 0.028), .tip = h(0, -0.029, 0.2), .open = 9, .gap = 0.006, .sag = 0.006 * H, .k = 0.005});
  f.cutAs("gape");
  if (bare(t)) {
    // the cloak: a shield of thicker skin behind the neck, its edge free, and the hole it breathes by on the right
    const auto at = [&](double v, double up) { return s.on(v * long_, 0, up).p.toArray(); };
    const V3 w = s.wide(0.42 * long_);
    f.tube({.part = "cloak", .bones = {s.ribs[s.boneAt(0.3 * long_)], s.ribs[s.boneAt(0.42 * long_)], s.ribs[s.boneAt(0.54 * long_)]}, .keys = {{at(0.2, -0.03), {w[0] * 0.7, 0.042, 0.03}}, {at(0.3, -0.03), {w[0] * 1.1, 0.062, 0.036}}, {at(0.42, -0.03), {w[0] * 1.16, 0.064, 0.036}}, {at(0.53, -0.03), {w[0] * 0.86, 0.05, 0.032}}}, .k = 0.004});
    f.dig({.cut = "hole", .at = s.on(0.47 * long_, -74, 0.006).p.toArray(), .r = {0.016, 0.014, 0.018}, .k = 0.008});
    if (t.options["back"] == "keel") f.crease(filled(8, [&](int i) { return s.on(lerp(0.6, 0.97, i / 7.0) * long_, 0).p; }), 0.022, -0.014);
  } else {
    const Shell& shell = seen(t).shell;
    // (in pieces, or every point of the skin asks all of it)
    const int n = int(shell.p.size()), step = 10;
    f.limb("shell", 0.006, [&] {
      for (int i = 0; i < n - 1; i += step) {
        List<TubeKey> keys;
        for (int j = i; j <= std::min(n - 1, i + step); j += 2) keys.push_back({shell.p[j].toArray(), shell.r[j]});
        if (keys.size() > 1) f.tube({.part = "shell", .bones = {"Shell"}, .keys = keys, .k = 0.0035, .side = shell.axis});
      }
    });
  }
  // warts in rows, finer to the front
  f.relief([S = &s](double x, double y, double z) { const Where w = where(x, y, z, *S); if (w.s < 0.04 || w.far > 0.14 || y < 0.04) return 0.0; const Cell c = cells(x, y, z * 0.62, 0.027, 2, 0.7); return 0.0032 * smoothstep(0.04, 0.065, y) * smoothstep(0.03, 0.12, w.s) * smoothstep(0.05, 0.4, c.d2 - c.d); }, 0.0032);
}

// ---- its colours -------------------------------------------------------------------------------------------------------------------------------
using Colors = Rec<RGB>;
double fr(double v) { return v - floor(v); }
/** Where on the shell this is: how far round (rounds back from its mouth), the angle about the tube (0 its outermost line, over 0 towards the tip), and how near the seam to the next round (0 at it). */
struct OnShell { double q, a, seam; };
OnShell onShell(const Spot& p, const Shell& o) {
  // (asked for every point of the skin: squares, and the root only at the end)
  double b = 81;
  int i = 0;
  const int n = int(o.p.size());
  const auto near = [&](int j) { const Vec3& c = o.p[j]; const double x = p.x - c.x, y = p.y - c.y, z = p.z - c.z; return (x * x + y * y + z * z) / (o.r[j] * o.r[j]); };
  for (int j = 0; j < n; j++) { const double v = near(j); if (v < b) b = v, i = j; }
  double e = 81;
  for (int j = 0; j < n; j++) if (j - i > ROUND / 2 || i - j > ROUND / 2) { const double v = near(j); if (v < e) e = v; }
  b = sqrt(b);
  e = sqrt(e);
  const Vec3 &c = o.p[i], &d = o.out[i], &u = o.p[std::min(n - 1, i + 1)], &v = o.p[std::max(0, i - 1)];
  const double x = p.x - c.x, y = p.y - c.y, z = p.z - c.z, tx = u.x - v.x, ty = u.y - v.y, tz = u.z - v.z, l = either(tx * tx + ty * ty + tz * tz, 1);
  return {-(o.q[i] + (2 * (x * tx + y * ty + z * tz)) / l / ROUND), atan2(x * o.axis.x + y * o.axis.y + z * o.axis.z, x * d.x + y * d.y + z * d.z) / D, e - b};
}
void paintShell(Spot& p, const Colors& c, const Traits& t, const Shell& o) {
  const auto [q, a, seam] = onShell(p, o);
  const double round = a, age = clamp(q / 3, 0, 1), seed = t.seed;
  const Str& kind = t.pattern;
  const auto bands = [round](std::initializer_list<V2> list, double soft = 1.6) { double m = 0; for (const V2& b : list) m = max(m, 1 - edge(abs(round - b[0]), b[1], soft)); return m; };
  p.set(c["shell"]).mix(c["glow"], 0.45 * smoothstep(20, 80, a) + 0.25 * age);
  const double fleck = noise(q * 9, a / 40, 1, 1, seed);
  if (kind == "mottled") {
    // dark bands, broken again and again by pale strokes that run across them
    const double w = bands({{-44, 13}, {-8, 10}, {22, 9}, {52, 11}}), cross = noise(q * 26 + a * 0.012, a / 90, 2, 1, seed + 3);
    p.mix(c["band"], 0.9 * w).mix(c["glow"], 0.8 * edge(cross, 0.66, 0.05) * (0.35 + 0.65 * w)).mix(c["band"], 0.45 * edge(fleck, 0.7, 0.08) * (1 - w));
  } else if (kind == "banded") p.mix(c["band"], bands({{-58, 7}, {-30, 10}, {-4, 5.5}, {22, 9}, {47, 4.5}}));
  else if (kind == "streaked") {
    const double v = fr(q * 7.5 + 0.09 * sin(a * 0.09) + 0.13 * noise(q * 3, a / 30, 4, 1, seed)), w = 0.3 + 0.24 * noise(q * 5, a / 50, 5, 1, seed);
    p.mix(c["band"], 0.92 * (1 - edge(abs(v - 0.5), w * 0.5, 0.04)) * edge(a, -62, 10)).mix(c["band"], 0.35 * edge(fleck, 0.62, 0.06));
  } else if (kind == "racing") {
    // two stripes that run all the way round, and flames that start at its mouth
    const double flame = q * 5.2 + 0.32 * abs(fr(a / 38 + 0.2) - 0.5) * 2 * 5 - 0.6;
    if (a < 8) p.mix(c["band"], 1 - edge(flame, 1.7, 0.05)).mix(c["glow"], 0.95 * (1 - edge(flame, 0.95, 0.05)));
    p.mix(c["glow"], bands({{24, 5.5}, {42, 5.5}}, 0.8));
  } else p.mix(c["band"], 0.55 * bands({{62, 18}}, 14));
  // the lines it grew by, one here and there that a winter left; the seam from round to round; and the edge of its mouth
  const double len = q * TAU, g = fr(len * 6.5 + 0.25 * noise(len, a / 60, 7, 1, seed)), rest = noise(len * 1.7, 0, 8, 1, seed);
  p.tone(1 - 0.17 * (1 - edge(min(g, 1 - g), 0.09, 0.07))).tone(1 - 0.3 * edge(rest, 0.8, 0.04));
  p.tone(1 - 0.62 * (1 - edge(seam, 0.075, 0.07))).tone(1 + 0.1 * smoothstep(0.35, 1.1, seam) * smoothstep(-30, 60, a));
  if (q < 0.05) p.mix(c["lip"], 1 - edge(q, 0.018, 0.012)).tone(1 - 0.35 * (1 - edge(abs(q - 0.026), 0.006, 0.004)));
}
/** What it has on its back where no shell is. */
void paintBack(Spot& p, const Colors& c, const Traits& t, double s, double r, bool cloak) {
  const double a = abs(r), seed = t.seed;
  const Str& kind = t.pattern;
  if (kind == "mottled") { const Cell q = cells(p.x, p.y, p.z * 0.7, cloak ? 0.05 : 0.062, seed + 4, 0.75); p.mix(c["mark"], (1 - edge(q.d, 0.25 + 0.16 * q.id, 0.05)) * (1 - edge(a, 100, 10)) * 0.95); }
  else if (kind == "banded") p.mix(c["mark"], max(1 - edge(abs(a - 26), 7, 2), 1 - edge(abs(a - 68), 9, 2)) * 0.95);
  else if (kind == "streaked") p.mix(c["mark"], 0.9 * (1 - edge(abs(fr(s * 6 + 0.12 * noise(s * 9, a / 40, 2, 1, seed) + a * 0.0016) - 0.5), 0.17, 0.05)) * (1 - edge(a, 105, 8)));
  else if (kind == "racing") p.mix(c["mark"], 1 - edge(abs(a - 17), 9, 1.5));
  else p.mix(c["mark"], 0.8 * (1 - edge(a, 13 + 6 * noise(s * 14, 0, 0, 1, seed), 4)));
}
void paint(Spot& p, const Colors& c, const Traits& t) {
  const Seen& on = seen(t);
  // (the end of its tube that looks out of its mouth is no shell but skin)
  if (p.part == "shell") {
    const Shell& o = on.shell;
    const size_t n = o.p.size() - 1;
    const Vec3 &d = o.p[n], &e = o.p[n - 1];
    const double x = d.x - e.x, y = d.y - e.y, z = d.z - e.z;
    if ((p.x - d.x) * x + (p.y - d.y) * y + (p.z - d.z) * z < 0.12 * o.r[n] * hypot(x, y, z) || hypot(p.x - d.x, p.y - d.y, p.z - d.z) > 1.1 * o.r[n]) return paintShell(p, c, t, o);
  }
  const SerpentSkel& k = *on.k;
  const double H = on.H, x = abs(p.x) / H, y = (p.y - on.at[1]) / H, z = (p.z - on.at[2]) / H;
  const Where w = where(p, k);
  const double a = abs(w.round);
  const std::string_view part = p.part;
  const bool stalk = part == "stalk" || p.on == "lid", head = stalk || part == "head" || part == "cheek" || part == "lip" || part == "feeler";
  p.set(c["coat"]).mix(c["shade"], 0.75 * smoothstep(64, 14, a) * (stalk ? 0.5 : 1)).mix(c["light"], 0.8 * (head ? edge(-y, 0.012, 0.03) : edge(a, 108, 26)));
  if (p.cut == "gape") { p.set(c["mouth"]).tone(1 - 0.5 * smoothstep(0.1, 0.03, z)).mix(c["coat"], 1 - edge(0.142 - z, 0.012, 0.006)); return; }
  if (p.cut == "hole") { p.set(c["shade"]).tone(0.45); return; }
  if (stalk) { const double v = y - STALK[1]; p.mix(c["shade"], 0.55 * smoothstep(0.02, 0.15, v)).tone(1 - 0.16 * (1 - edge(abs(fr(v / 0.021) - 0.5), 0.1, 0.08)) * (v > 0.01 && p.on.empty() ? 1 : 0)); return; }
  if (part == "feeler" && z > 0.145) p.mix(c["shade"], 0.6 * edge(z, 0.158, 0.008));
  if (bare(t) && !head) {
    paintBack(p, c, t, w.s, w.round, part == "cloak");
    if (part == "cloak") { const double v = hypot((w.s / k.long_ - 0.37) / 0.2, a / 95), g = fr(v * 5.5 + 0.25 * noise(p.x, p.y, p.z, 0.05, 6)); p.tone(1.1).tone(1 - 0.3 * (1 - edge(min(g, 1 - g), 0.08, 0.07))); return; }
  }
  if (part == "sole" || p.y < 0.034) {
    // the edge of the foot: a pale hem with little strokes across it
    const double g = fr(w.s / 0.03), hem = smoothstep(0.046, 0.03, p.y);
    p.mix(c["light"], 0.85 * hem).tone(1 - 0.32 * hem * (1 - edge(abs(g - 0.5), 0.09, 0.06)) * edge(p.y, 0.005, 0.004));
    if (abs(p.y - 0.036) < 0.003 && w.s > 0.3) p.tone(0.72);
  } else {
    const Cell q = cells(p.x, p.y, p.z * 0.62, head ? 0.02 : 0.027, 2, 0.7);
    const double v = q.d2 - q.d;
    p.tone(0.92 + 0.14 * q.id).tone(1 - (head ? 0.2 : 0.36) * (1 - edge(v, 0.12, 0.1)));
    // two pale lines from the stalks back to the shell, and the furrow between them
    if (!bare(t) && w.s > -0.02 && w.s < 0.42 && a < 60) p.mix(c["light"], 0.45 * (1 - edge(abs(a - 27), 4.5, 3))).tone(1 - 0.22 * (1 - edge(a, 2.2, 1.5)));
  }
  if (head) { p.mix(c["blush"], 0.4 * (1 - smoothstep(0.012, 0.034, hypot(z - 0.05, y + 0.012))) * edge(x, 0.045, 0.01)); if (abs(y + 0.029) < 0.0035 && z > 0.026 && z < 0.034) p.tone(0.5); }
}

// ---- what is not its skin ----------------------------------------------------------------------------------------------------------------------
void put(Floats& all, int i, const Vec3& p) { all[i * 3] = float(p.x), all[i * 3 + 1] = float(p.y), all[i * 3 + 2] = float(p.z); }
/** The highest place of its back: of the shell, or of the cloak. */
struct Top { Vec3 p, n; Str bone; };
Top topOfBack(Kit& k) {
  const SerpentSkel& S = skelOf(k);
  // (from above and not from within: a shell is hollow in the middle)
  const auto from = [&](double x, double z) -> Opt<Onto> { const Opt<Vec3> p = k.flesh.hit({x, 1.2, z}, {0, -1, 0}); if (!p) return std::nullopt; return Onto{*p, k.flesh.normal(p->x, p->y, p->z)}; };
  if (!bare(k.traits)) {
    const Shell& o = seen(k.traits).shell;
    const bool tall = k.opt("shell") == "cone";
    const int n = int(o.p.size()) - 1;
    int i = n;
    for (int j = tall ? n - 14 : 0; j <= n; j++) if (o.p[j].y + o.r[j] > o.p[i].y + o.r[i]) i = j;
    if (const Opt<Onto> e = from(o.p[i].x, o.p[i].z)) return {e->p, e->n.clone().lerp(Vec3(0, 1, 0), 0.5).normalize(), "Shell"};
  }
  const double v = 0.42 * S.long_;
  const Vec3 q = S.place(v).p;
  const Opt<Onto> e = from(q.x, q.z);
  return {e ? e->p : q, Vec3(0, 1, 0), S.ribs[S.boneAt(v)]};
}
/** Fingers in rows down its back, their ends of another colour: what a sea slug breathes with and is not eaten for. */
void plumes(Kit& k) {
  const SerpentSkel& S = skelOf(k);
  const int n = 13;
  for (int row = 0; row < 3; row++) k.sides([&](int s) {
    for (int i = 0; i < n; i++) {
      const double f = (i + 0.5 * (row % 2)) / n, v = lerp(0.24, 0.9, f) * S.long_;
      const RingPoint q = S.on(v, s * (26 + 27 * row), -0.004);
      const double len = (0.15 - 0.022 * row) * sin(PI * (0.16 + 0.76 * f)) * k.b("frill") * (0.9 + 0.2 * fr(i * 0.618 + row * 0.3));
      const Skin skin = k.skinAt(q.p);
      const Vec3 d = q.n.clone().multiplyScalar(0.8).add(Vec3(0, 0.45, 0)).addScaledVector(S.place(v).d, -0.75).normalize();
      const auto at = [&](double u, double w) { return Vec3(q.p.clone().addScaledVector(d, len * u).addScaledVector(Vec3(0, 1, 0), len * w)); };
      k.spike("frill", {at(0, 0), at(0.4, 0.02), at(0.78, 0.1), at(0.97, 0.2)}, 0.0155, skin, {.tip = 0.75, .cols = 7, .steps = 5});
      k.spike("frillTip", {at(0.72, 0.085), at(0.9, 0.165), at(1.04, 0.28), at(1.1, 0.38)}, 0.0142, skin, {.tip = 0.2, .cols = 7, .steps = 5});
    }
  });
}
/** A band of cloth between two lines, seen from both sides; `by` is the place whose bones move it. */
using Rung = std::array<Vec3, 2>;
void sweepBand(Kit& k, std::string_view channel, const List<Rung>& line, const Fn<Vec3(int i)>& by) {
  Sink& s = k.sink(channel);
  const int many = int(line.size());
  const List<Vec3> nor = mapped(line, [&](const Rung& e, int i) { const Vec3 &p = line[std::max(0, i - 1)][0], &q = line[std::min(many - 1, i + 1)][0]; return Vec3(e[1].clone().sub(e[0]).cross(q.clone().sub(p)).normalize()); });
  for (const int sign : {1, -1}) {
    const int base = s.count();
    for (int i = 0; i < many; i++) { const Vec3 n = nor[i].clone().multiplyScalar(nor[i].y < 0 ? -sign : sign); const Skin skin = k.skinAt(by(i)); for (const Vec3& p : line[i]) s.vertex(p.clone().addScaledVector(n, 0.0025), n, p.x * 4, p.z * 4, skin); }
    for (int i = 0; i < many - 1; i++) { const int a = base + i * 2; const bool flip = nor[i].y < 0 ? sign > 0 : sign < 0; if (flip) s.idx.insert(s.idx.end(), {a, a + 1, a + 2, a + 1, a + 3, a + 2}); else s.idx.insert(s.idx.end(), {a, a + 2, a + 1, a + 1, a + 2, a + 3}); }
  }
}
/** A skirt all the way round its back, in folds that grow to the edge. */
void ruffle(Kit& k) {
  const SerpentSkel& S = skelOf(k);
  const int n = 96, rows = 5;
  const double wide = 0.16 * k.b("frill");
  k.sides([&](int s) {
    const auto line = [&](int i, int j) { const double f = double(i) / n, v = lerp(0.1, 1.0, f) * S.long_, u = double(j) / rows; const Vec3 q = S.on(v, s * 78, -0.006).p; const double w = wide * pow(sin(PI * clamp(0.1 + 0.86 * f, 0, 1)), 0.6), g = f * TAU * 8; return Vec3(q.clone().add(Vec3(s * w * u, w * u * (0.16 + 0.36 * u * sin(g)), 0)).addScaledVector(S.place(v).d, w * u * 0.2 * cos(g))); };
    for (int j = 0; j < rows; j++) sweepBand(k, j < rows - 1 ? "frill" : "frillTip", filled(n + 1, [&](int i) { return Rung{line(i, j), line(i, j + 1)}; }), [&](int i) { return S.on(lerp(0.1, 1.0, double(i) / n) * S.long_, s * 78).p; });
  });
}
void parts(Kit& k) {
  const Traits& t = k.traits;
  const double H = headOf(t);
  const SerpentSkel& S = skelOf(k);
  const Str& look = t.options["look"];
  k.eye({.at = k.j("LeftEye"), .r = 0.0345 * H * t.body["eyes"], .dir = {0.2, 0.06, 1}, .iris = 0.62, .pupil = 0.62, .shape = "round", .lid = look == "stern" ? 38.0 : look == "sleepy" ? 46.0 : 14.0, .slant = look == "stern" ? 20.0 : -5.0, .rim = 0.16});
  if (!bare(t)) {
    // the rim of its mouth, thick and turned out a little
    const Shell& o = seen(t).shell;
    const int n = int(o.p.size()) - 1;
    const Vec3 &c = o.p[n], &d = o.out[n];
    const double r = o.r[n];
    const Skin skin = k.on("Shell");
    sweep(k.sink("lip"), filled(24, [&](int i) { const double a = (i / 24.0) * TAU; return Vec3(c.clone().addScaledVector(d, cos(a) * r).addScaledVector(o.axis, sin(a) * r)); }), 0.0125 * t.body["shell"], skin, {.closed = true, .cols = 8});
    // What shuts it when nobody looks out. (There the shell is one skin with the back, which goes in with it: the last of the tube is drawn once more, inside.)
    const int m = 24;
    const auto way = [&](int i) { return Vec3(o.p[std::min(n, i + 1)].clone().sub(o.p[std::max(0, i - 1)]).normalize()); };
    struct Row { int i; double r, out, along; };
    const auto tube = [&](std::string_view sink, const List<Row>& rows) {
      Floats P(rows.size() * m * 3), N(P.size());
      for (int u = 0; u < int(rows.size()); u++) {
        const Row& e = rows[u];
        const Vec3 on = way(e.i);
        for (int j = 0; j < m; j++) { const double a = (double(j) / m) * TAU; Vec3 g = o.out[e.i].clone().multiplyScalar(cos(a)).addScaledVector(o.axis, sin(a)); put(P, u * m + j, o.p[e.i].clone().addScaledVector(g, o.r[e.i] * e.r).addScaledVector(on, e.out * o.r[e.i])); put(N, u * m + j, g.multiplyScalar(1 - e.along).addScaledVector(on, e.along)); }
      }
      addGrid(k.sink(sink), int(rows.size()), m, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &N});
    };
    const List<int> back = k.opt("shell") == "cone" ? List<int>{3, 2, 1, 0} : List<int>{6, 5, 4, 3, 2, 1, 0};
    tube("lip", mapped(back, [&](int i) { return Row{n - i, 0.95 - (0.17 * i) / double(back.size() - 1), 0, 0}; }));
    tube("door", mapped(List<V2>{{0.98, 0}, {0.8, 0.1}, {0.72, 0.07}, {0.52, 0.17}, {0.44, 0.14}, {0.24, 0.22}, {0.02, 0.22}}, [&](const V2& q) { return Row{n, q[0], q[1], 0.9}; }));
  }
  if (t.options["frill"] == "plumes") plumes(k);
  if (t.options["frill"] == "ruffle") ruffle(k);
  const double at = 0.15;
  const auto q = S.place(at);
  k.anchor("neck", {.bone = S.spine[S.boneAt(at)], .at = q.p, .up = q.u, .ahead = q.d, .r = S.thick(at) * 1.05});
  const Top b = topOfBack(k);
  k.anchor("saddle", {.bone = b.bone, .at = b.p, .up = b.n, .ahead = {0, 0, 1}, .r = 0.1});
  // (a hat sits behind the stalks: between them there is no room for one)
  const V3 j = k.j("Head");
  if (const Opt<Vec3> c = k.flesh.hit({0, j[1], j[2] - 0.034 * H}, {0, 1, 0})) k.anchor("hat", {.bone = "Head", .at = *c, .up = {0, 1, -0.22}, .r = 0.058 * H});
}

// ---- its clips ---------------------------------------------------------------------------------------------------------------------------------
double pick(const Two& v, int i, double def = 0) { return v ? v[i] : def; }
/**
 * Its eyes on their stalks, the left one first where they differ: `out` 0 drawn in, 1 as it carries them; `fwd` leaned ahead, `wide` apart, `side` both
 * to its left, degrees; `gaze` which way they look, `up` how high, on top of where the stalk takes them.
 */
struct Stalks { Two out, fwd, wide, side, gaze, up; };
void stalks(APose& p, const Stalks& o) {
  for (const int i : {0, 1}) {
    const Str n = i ? "Right" : "Left";
    const double s = i ? -1 : 1, out = pick(o.out, i, 1), k = lerp(0.14, 1, out), v = lerp(0.72, 1, clamp(out, 0, 1)) / k, fwd = pick(o.fwd, i), tip = -pick(o.wide, i) * s - pick(o.side, i);
    grow(p, n + "Stalk", {k, k, k});
    for (const char* b : {"Eye", "Lid", "Cap"}) grow(p, n + b, {v, v, v});
    p.turn(n + "Stalk", fwd * 0.55, 0, tip * 0.55).turn(n + "Stalk2", fwd * 0.45, 0, tip * 0.45);
    // (the eye does not lean as far as its stalk does)
    p.turn(n + "Eye", -fwd * 0.5 - pick(o.up, i), pick(o.gaze, i), -tip * 0.4);
  }
}
struct Standing { double left = 0, high = 46, long_ = 0.44, bend = 7; };
/** As it stands: the fore part raised (`k` 1) out of a loose bend, its foot on the ground behind that. */
Line& stand(Line& l, double k = 1, const Standing& o = {}) {
  l.wave({.swing = o.bend, .long_ = 1.5, .at = 0.1}).bend([&](double s) { return o.left * smoothstep(0.55, 0.05, s); });
  l.lift([&](double s) { return o.high * k * smoothstep(0, 0.09, s) * (1 - smoothstep(o.long_ * 0.55, o.long_, s)); });
  l.centre();
  l.face = {.left = o.left * 1.05, .up = 0};
  return l;
}
/** The waves that run along its foot and take it on: `at` in rounds. */
Line& ripple(Line& l, double at, double much = 1) { return l.each([&](double s, int i) { l.fat[i] += 0.075 * much * wave(s / 0.27 + at) * smoothstep(0.12, 0.3, s); }); }
APose& rock(APose& p, double up, double tilt, double left = 0) { return p.turn("Shell", -up, left, -tilt); }
/** Inside its shell, `k` of the way there (without one: short and high, the eyes in). `eyes`: how far they are out, unless the clip says it itself. */
void inside(APose& p, Line& l, double k, const Opt<double>& eyes) {
  stand(l, 1 - 0.8 * smoothstep(0.1, 0.7, k));
  l.more["hide"] = k;
  if (eyes) stalks(p, {.out = *eyes, .fwd = -10 * k});
}
void pivot(APose& p, double u, Line& l, double way) {
  stand(l, 0.95, {.left = 26 * way, .bend = 0});
  l.bend([&](double s) { return way * 30 * smoothstep(0.35, l.long_, s) * -1; }).centre();
  ripple(l, u * 2);
  stalks(p, {.fwd = {10 + 5 * wave(u), 10 + 5 * wave(u + 0.3)}, .side = 14 * way, .gaze = 10 * way});
  rock(p, 1.5 * wave(u), 2 * wave(u + 0.2) + 3 * way);
}
/** Its mouth on the ground or on a leaf there, `k` of the way; it rasps once a third of a round. */
void graze(APose& p, Line& l, double k, double u) {
  const double c = wave(u * 3);
  stand(l, 1 - 0.93 * k, {.left = 9 * wave(u) * k});
  l.face = {.left = 12 * wave(u) * k, .up = -7 * k - 3 * c * k};
  p.jaw(k * (11 + 9 * c));
  stalks(p, {.fwd = {k * (4 + 6 * wave(u * 3 - 0.2)), k * (4 + 6 * wave(u * 3 - 0.35))}, .wide = 9 * k, .up = -12 * k});
  p.both("Feeler", k * (-18 + 8 * c), 14 * k);
  rock(p, -1.5 * c * k, 0);
}
/** Limp and tipped over, `k` of the way. */
void limp(APose& p, Line& l, double k) {
  stand(l, 1 - 0.95 * k, {.bend = lerp(7, 24, k)});
  l.twist([&](double s) { return 62 * k * smoothstep(0.05, 0.4, s); });
  l.face = {.left = 10 * k, .up = 0, .tilt = -20 * k};
  l.y = 0.035 * k;
  p.jaw(20 * k).blink(0.7 * k);
}
using A = ClipContext;
OwnClips clips() {
  return {
    {"Stand", clip("Stand", "stand", 1, true, [](APose&, double, double, const A&, Line& l) { stand(l); })},
    {"Idle", clip("Stand about", "stand", 7, true, [](APose& p, double t, double u, const A&, Line& l) {
      stand(l, 1 + 0.05 * wave(u), {.left = 8 * wave(u)});
      // each eye minds its own business; now and then one is drawn in and put out again, which is how it blinks
      stalks(p, {.out = {1 - 0.55 * hold(t, 2.1, 2.3, 2.4, 2.9), 1 - 0.55 * hold(t, 4.9, 5.1, 5.2, 5.7)}, .fwd = {7 * wave(u + 0.1), 9 * wave(u - 0.2)}, .wide = {6 + 7 * wave(u * 2), 5 + 6 * wave(u + 0.4)}, .gaze = {16 * wave(u), 14 * wave(u - 0.06)}, .up = {4 * wave(u * 2 + 0.2), -4 * wave(u * 2)}});
      p.blink(max(hold(t, 2.1, 2.25, 2.4, 2.8), 0.6 * hold(t, 4.9, 5.05, 5.2, 5.6))).both("Feeler", 8 * wave(u * 3), 8 * wave(u * 2 + 0.3));
      ripple(l, u * 2, 0.35);
      rock(p, 1.2 * wave(u * 2 + 0.1), 1.2 * wave(u));
    })},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, const A&, Line& l) {
      const double left = keys(t, {{0, 0}, {0.6, 0}, {1.6, 46}, {2.9, 42}, {4, -40}, {5.3, -48}, {6.4, 0}, {7, 0}}), lead = keys(t, {{0, 0}, {0.3, 0}, {1.1, 40}, {2.6, 30}, {3.5, -40}, {5, -30}, {6, 0}, {7, 0}}), k = hold(t, 0, 0.9, 6, 7);
      // the eyes go first, and the neck comes after them
      stand(l, 1 + 0.25 * k, {.left = left, .high = 52});
      stalks(p, {.out = 1 + 0.1 * k, .fwd = 8 * wave(u * 2), .wide = 4, .side = lead * 0.75 - left * 0.2, .gaze = lead * 0.4});
      p.blink(0.8 * hold(t, 3.1, 3.2, 3.25, 3.45));
      rock(p, 0, 2.5 * wave(u + 0.1));
    })},
    {"Alert", clip("Up and watchful", "stand", 3, true, [](APose& p, double, double u, const A&, Line& l) {
      stand(l, 1.2, {.high = 54, .long_ = 0.44});
      stalks(p, {.out = 1.16, .fwd = 9, .wide = -5 + 2 * wave(u * 3), .gaze = {7 * wave(u), 7 * wave(u)}, .up = 2});
      p.blink(-0.1).both("Feeler", -14 + 5 * wave(u * 6));
      l.face.up = 5;
    })},

    {"Walk", clip("Glide along", "move", "ooze", true, [](APose& p, double, double u, const A&, Line& l) {
      stand(l, 0.94 + 0.05 * wave(u), {.left = 3 * wave(u), .bend = 6});
      ripple(l, u * 2);
      stalks(p, {.out = 1.03, .fwd = {13 + 6 * wave(u), 13 + 6 * wave(u - 0.18)}, .wide = {5 + 4 * wave(u * 2 - 0.1), 5 + 4 * wave(u * 2 - 0.3)}});
      p.both("Feeler", 12 + 10 * wave(u * 2));
      rock(p, 2.2 * wave(u - 0.2), 2.6 * wave(u + 0.1));
    })},
    {"Run", clip("Glide as fast as it can", "move", "scurry", true, [](APose& p, double, double u, const A&, Line& l) {
      // low and long, the eyes laid back by the wind it makes
      stand(l, 0.5 + 0.06 * wave(u * 2), {.high = 40, .bend = 3});
      l.wave({.swing = 9, .long_ = 0.95, .at = u});
      ripple(l, u * 3, 1.5);
      stalks(p, {.out = 0.94, .fwd = {-38 + 6 * wave(u * 2), -38 + 6 * wave(u * 2 - 0.2)}, .wide = 4 + 4 * wave(u), .up = 6});
      p.blink(0.32).jaw(5 + 3 * wave(u * 2)).both("Feeler", -20 + 8 * wave(u * 2));
      l.face.up = 3;
      rock(p, 7 + 3 * wave(u * 2 - 0.15), 5 * wave(u - 0.1));
    })},
    {"TurnLeft", clip("Turn on the spot, left", "move", "ooze", true, [](APose& p, double, double u, const A&, Line& l) { pivot(p, u, l, 1); })},
    {"TurnRight", clip("Turn on the spot, right", "move", "ooze", true, [](APose& p, double, double u, const A&, Line& l) { pivot(p, u, l, -1); })},
    {"Sneak", clip("Creep, its eyes just out", "move", "tiptoe", true, [](APose& p, double, double u, const A&, Line& l) {
      stand(l, 0.3, {.bend = 5});
      ripple(l, u * 2, 0.8);
      stalks(p, {.out = {0.5 + 0.14 * wave(u), 0.5 + 0.14 * wave(u + 0.5)}, .fwd = 26, .wide = 8, .side = 9 * wave(u)});
      p.blink(0.3);
      rock(p, -3, 1.5 * wave(u));
    })},
    {"Swim", clip("Swim", "water", "flutter", true, [](APose& p, double, double u, const A&, Line& l) {
      // wave upon wave, up and down, from the head to the tail
      stand(l, 0);
      for (double& y : l.yaw) y = 0;
      l.float_ = true;
      l.centre();
      l.lift([&](double s) { return (15 + 26 * smoothstep(0.1, l.long_, s)) * sin(TAU * (s / 0.92 - u)); });
      l.y = 0.26 + 0.025 * wave(u + 0.3);
      l.face = {.left = 0, .up = 8 * wave(u - 0.1)};
      stalks(p, {.fwd = -24 + 9 * wave(u - 0.2), .wide = 10 + 4 * wave(u)});
      rock(p, 7 * wave(u + 0.25), 0);
    }, {.speed = 0.9})},

    {"Coil", std::nullopt}, {"Coiled", std::nullopt}, {"Uncoil", std::nullopt}, {"RearUp", std::nullopt}, {"Threaten", std::nullopt}, {"Settle", std::nullopt},
    {"FallAsleep", clip("Go in for the night", "rest", 3.2, false, [](APose& p, double t, double, const A&, Line& l) {
      const double n = hold(t, 0.2, 0.7, 0.8, 1.1);
      inside(p, l, ramp(t, 1.1, 2.9), 1 - 0.35 * n - 0.65 * ramp(t, 1.2, 1.9));
      l.face.up = -14 * n;
      p.blink(max(0.7 * n, ramp(t, 1.1, 1.7))).jaw(22 * hold(t, 0.1, 0.45, 0.65, 0.95));
      rock(p, 0, 5 * ring(t - 2.7, 1.6, 0.4) * ramp(t, 2.7, 2.72));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep, shut in", "rest", 5, true, [](APose& p, double, double u, const A&, Line& l) { inside(p, l, 1, 0.0); p.blink(1); rock(p, 1.6 * wave(u), 0.8 * wave(u + 0.2)); l.swell(l.long_ * 0.5, 0.05 * wave(u), 0.3); })},
    {"GetUp", clip("Come out and look", "rest", 3.2, false, [](APose& p, double t, double, const A&, Line& l) {
      inside(p, l, 1 - ramp(t, 0.5, 1.7), std::nullopt);
      const double L = ramp(t, 1.4, 2.1), R = ramp(t, 1.9, 2.6);
      stalks(p, {.out = {L, R}, .fwd = 10 * hold(t, 1.4, 2, 2.4, 3)});
      p.blink(0.5 * (1 - ramp(t, 2.2, 2.7)));
      rock(p, 3 * hold(t, 0.1, 0.4, 0.7, 1.3), 4 * wave(t * 1.6) * hold(t, 0, 0.3, 0.6, 1.1));
    }, {.into = "Idle"})},

    {"EatStart", clip("Put its mouth to it", "eat", 1, false, [](APose& p, double t, double, const A&, Line& l) { graze(p, l, ramp(t, 0, 0.9), 0); }, {.into = "Eat"})},
    {"Eat", clip("Rasp away", "eat", 2.4, true, [](APose& p, double, double u, const A&, Line& l) { graze(p, l, 1, u); })},
    {"EatEnd", clip("Lift its head", "eat", 1, false, [](APose& p, double t, double, const A&, Line& l) { graze(p, l, 1 - ramp(t, 0.1, 1), 0); }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 3, true, [](APose& p, double, double u, const A&, Line& l) { graze(p, l, 1, 0); p.jaw(5 + 4 * wave(u * 5)); l.each([&](double s, int i) { l.fat[i] += 0.1 * max(0.0, wave(u * 5 - s / 0.3)) * smoothstep(0.5, 0.05, s); }); })},
    {"Sniff", clip("Feel for the way", "eat", 3, true, [](APose& p, double, double u, const A&, Line& l) {
      stand(l, 0.42, {.left = 24 * wave(u)});
      l.face.up = -14 + 4 * wave(u * 2);
      stalks(p, {.out = 1.05, .fwd = {24 + 9 * wave(u * 2), 24 + 9 * wave(u * 2 + 0.4)}, .side = 12 * wave(u + 0.1)});
      p.both("Feeler", 24 + 24 * wave(u * 4), 10 * wave(u * 4 + 0.25));
    })},

    {"Call", clip("Squeak", "voice", 1.7, false, [](APose& p, double t, double, const A&, Line& l) {
      // it blows up its cheeks, and what comes out is very small: twice
      const double g = hold(t, 0.05, 0.38, 0.42, 0.55), o = max(hold(t, 0.42, 0.5, 0.62, 0.74), hold(t, 0.86, 0.94, 1.12, 1.3)), k = hold(t, 0, 0.4, 1.3, 1.7);
      stand(l, 1 + 0.12 * k + 0.1 * o, {.high = 50});
      l.face.up = -8 * g + 17 * o + 4 * k;
      l.swell(0.05, 0.22 * g - 0.08 * o, 0.12);
      p.jaw(34 * o);
      stalks(p, {.out = 1 - 0.34 * o + 0.06 * g, .fwd = -20 * o + 10 * g, .wide = 15 * o});
      p.blink(0.75 * o);
      rock(p, 5 * o - 3 * g, 0);
    }, {.marks = {{"call", 0.46}}})},
    {"Yawn", clip("Yawn", "voice", 2.8, false, [](APose& p, double t, double, const A&, Line& l) {
      const double k = hold(t, 0.2, 1.1, 1.6, 2.5);
      stand(l, 1 + 0.15 * k);
      l.face.up = 20 * k;
      p.jaw(46 * hold(t, 0.4, 1.1, 1.6, 2.1)).blink(hold(t, 0.4, 0.9, 1.8, 2.4));
      stalks(p, {.out = 1 - 0.25 * k, .fwd = -26 * k, .wide = 16 * k});
      rock(p, 4 * k, 0);
    })},
    {"Happy", clip("Happy", "feel", 2.4, true, [](APose& p, double, double u, const A&, Line& l) {
      stand(l, 1.1 + 0.12 * wave(u * 4), {.left = 13 * wave(u * 2), .high = 50});
      l.face = {.left = -4 * wave(u * 2), .up = 7, .tilt = 15 * wave(u * 2 + 0.05)};
      stalks(p, {.out = 1.05 + 0.08 * wave(u * 4), .fwd = 5 * wave(u * 4), .wide = 4, .side = -20 * wave(u * 2 - 0.12)});
      p.jaw(13 + 4 * wave(u * 4)).blink(0.5).both("Feeler", 14 * wave(u * 4));
      rock(p, 3 * wave(u * 4 + 0.2), -9 * wave(u * 2));
      l.bend([&](double s) { return 14 * smoothstep(l.long_ * 0.7, l.long_, s) * wave(u * 4); });
      ripple(l, u * 4, 0.6);
    })},
    {"Scared", clip("Shiver in its shell", "feel", 2.6, true, [](APose& p, double t, double u, const A&, Line& l) {
      // in, all but one eye that has to see
      const double look = hold(t, 0.9, 1.15, 1.7, 1.85);
      inside(p, l, 1 - 0.54 * look, std::nullopt);
      stalks(p, {.out = {0.62 * look, 0}, .fwd = 12, .side = {9 * wave(t * 1.1) * look, 0}});
      p.blink(0.2 + 0.8 * (1 - look));
      rock(p, 0.8 * wave(u * 26), 1.3 * wave(u * 25 + 0.2), 1 * wave(u * 27));
    }, {.tempo = false})},
    {"Stretch", clip("Stretch up as far as it goes", "feel", 4.4, false, [](APose& p, double t, double, const A&, Line& l) {
      const double k = keys(t, {{0, 0}, {0.4, -0.12}, {1.7, 1}, {2.9, 1.02}, {3.8, 0.02}, {4.4, 0}}), w = hold(t, 1.4, 1.8, 2.7, 3.2);
      stand(l, 1 + 0.25 * max(0.0, k), {.left = 13 * w * wave(t * 0.9), .high = lerp(46, 68, k), .long_ = lerp(0.44, 0.54, k)});
      l.face = {.left = 20 * w * wave(t * 0.9 - 0.05), .up = 14 * k};
      l.each([&](double s, int i) { l.fat[i] -= 0.13 * max(0.0, k) * smoothstep(0.62, 0.2, s); });
      stalks(p, {.out = 1 + 0.3 * max(0.0, k), .fwd = 12 * w * wave(t * 0.9 + 0.2), .wide = 9 * k});
      p.blink(-0.12 * w);
      rock(p, 8 * k, 0);
    })},

    {"Attack", clip("Swing its shell", "fight", 1.5, false, [](APose& p, double t, double, const A&, Line& l) {
      // wound up to one side, round with all the weight there is, and what it was meant for flies off to its left
      const double g = keys(t, {{0, 0}, {0.45, 1}, {0.55, 1.04}, {0.7, -1.15}, {0.95, -0.7}, {1.5, 0}}), b = hold(t, 0, 0.3, 0.7, 1.4);
      stand(l, 0.65, {.left = -26 * g, .high = 40});
      l.bend([&](double s) { return 34 * g * smoothstep(0.3, 0.9, s); });
      l.face = {.left = -12 * g, .up = 0, .tilt = 9 * g};
      l.twist([&](double s) { return -30 * g * smoothstep(0.1, 0.4, s) * smoothstep(l.long_, l.long_ * 0.75, s); });
      rock(p, 6 * b, 14 * g, -20 * g);
      stalks(p, {.out = 1 - 0.3 * b, .fwd = -14 * b, .side = 24 * g});
      p.blink(0.45 * b).jaw(16 * hold(t, 0.52, 0.6, 0.8, 1.1));
    }, {.marks = {{"hit", 0.68}}})},
    {"Hurt", clip("Touched", "fight", 1.1, false, [](APose& p, double t, double, const A&, Line& l) {
      const double k = keys(t, {{0, 0}, {0.09, 1}, {0.35, 0.85}, {0.85, 0.1}, {1.1, 0}});
      stand(l, 1 - 0.45 * k, {.left = -20 * k});
      stalks(p, {.out = {1 - 0.95 * k, 1 - 0.7 * k}, .fwd = -20 * k});
      l.face.up = 8 * k;
      p.blink(hold(t, 0, 0.06, 0.4, 0.7)).jaw(16 * hold(t, 0, 0.07, 0.2, 0.45));
      rock(p, 4 * k, 9 * k);
    })},
    {"Die", clip("Fall over", "fight", 2.8, false, [](APose& p, double t, double, const A&, Line& l) { const double k = keys(t, {{0, 0}, {0.5, -0.12}, {1.5, 1}, {1.7, 0.94}, {1.95, 1}}); limp(p, l, k); stalks(p, {.out = 1 - 0.35 * k, .fwd = 30 * k, .wide = {70 * k, 48 * k}}); }, {.into = "Dead", .marks = {{"fall", 1.5}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A&, Line& l) { limp(p, l, 1); stalks(p, {.out = 0.65, .fwd = 30, .wide = {70, 48}}); })},

    {"Hide", clip("Into its shell and out again", "tricks", 5.4, false, [](APose& p, double t, double, const A&, Line& l) {
      // something came near: the eyes first, then all of it at once; a while of nothing; one eye; the other; and out
      const double k = keys(t, {{0, 0}, {0.35, 0.05}, {0.62, 1.04}, {0.75, 1}, {3.7, 1}, {4.7, 0}, {5.4, 0}}), L = max(max(1 - ramp(t, 0.12, 0.3), hold(t, 2.2, 2.55, 3.1, 3.2) * 0.75), ramp(t, 4.1, 4.7)), R = max(1 - ramp(t, 0.12, 0.3), ramp(t, 4.4, 5));
      inside(p, l, k, std::nullopt);
      stalks(p, {.out = {L, R}, .fwd = 9 * hold(t, 2.2, 2.6, 3, 3.2), .side = {16 * wave((t - 2.2) * 0.9) * hold(t, 2.4, 2.6, 2.95, 3.1), 0}});
      if (t > 2.1 && t < 3.3) l.more["hide"] = 1 - 0.56 * hold(t, 2.1, 2.45, 3.05, 3.2);
      p.blink(max(hold(t, 0.1, 0.2, 2.2, 2.45), hold(t, 3.05, 3.15, 4, 4.3)));
      rock(p, 7 * ring(t - 0.66, 2.4, 0.35) * ramp(t, 0.66, 0.68), 9 * ring(t - 0.66, 1.9, 0.4) * ramp(t, 0.66, 0.68));
    })},
    {"Munch", clip("Munch with its eyes shut", "tricks", 3.6, true, [](APose& p, double, double u, const A&, Line& l) {
      const double c = wave(u * 6);
      stand(l, 1 + 0.03 * c, {.left = 5 * wave(u)});
      l.face = {.left = 6 * wave(u), .up = 5 + 2.5 * c, .tilt = 6 * wave(u * 3)};
      p.jaw(8 + 8 * c).both("Feeler", 12 * wave(u * 6 + 0.3), 8 * wave(u * 6));
      l.swell(0.04, 0.06 + 0.05 * wave(u * 6 + 0.4), 0.1);
      stalks(p, {.out = 0.86 + 0.02 * c, .fwd = -9 + 3 * c, .wide = {15 + 6 * wave(u), 15 - 6 * wave(u)}});
      p.blink(0.86);
      rock(p, 1.5 * c, 3 * wave(u * 3));
    })},
    {"Slide", clip("Slide on its own slime", "tricks", "skid", true, [](APose& p, double, double u, const A&, Line& l) {
      // leaned back, its tail for a rudder; it did this on purpose
      stand(l, 1.12, {.high = 58, .bend = 0});
      l.bend([&](double s) { return 26 * wave(u - 0.1 * s) * smoothstep(0.2, l.long_, s); }).turn(9 * wave(u + 0.25)).centre(0.07 * wave(u), 0);
      l.face = {.left = 6 * wave(u), .up = 12, .tilt = -11 * wave(u + 0.2)};
      stalks(p, {.fwd = {-34 + 7 * wave(u * 2), -34 + 7 * wave(u * 2 - 0.25)}, .wide = 7, .side = 14 * wave(u - 0.1), .up = 10});
      p.jaw(24 + 5 * wave(u * 2)).blink(0.2).both("Feeler", -26 + 9 * wave(u * 3));
      rock(p, 9 + 2 * wave(u * 2), 10 * wave(u + 0.05));
    })},
    {"LookTwoWays", clip("Look two ways at once", "tricks", 6, true, [](APose& p, double t, double u, const A&, Line& l) {
      // ahead and behind, up and down, and at each other, which neither of them had expected
      const double k = hold(t, 0.2, 0.9, 5.3, 6), x = hold(t, 3.4, 3.8, 4.6, 4.9);
      const auto c = [&](double v) { return v * k * (1 - x); };
      stand(l, 1.05);
      stalks(p, {.out = 1 + 0.08 * k, .fwd = {c(34 * wave(u * 2)), c(-34 * wave(u * 2))}, .wide = {c(18 + 16 * wave(u * 3)) - 13 * x, c(18 - 16 * wave(u * 3)) - 13 * x}, .gaze = {c(40 * wave(u * 2)) - 46 * x, c(40 * wave(u * 2)) + 46 * x}, .up = {c(16 * wave(u * 3)), c(-16 * wave(u * 3))}});
      l.nod.tilt = 8 * x;
      p.blink(-0.1 * x + hold(t, 4.65, 4.72, 4.78, 4.92));
    })},
    {"Spin", clip("Spin on its shell", "tricks", 5.6, false, [](APose& p, double t, double, const A&, Line& l) {
      const double go = keys(t, {{0.7, 0}, {1.1, 0.06}, {2.6, 0.86}, {3.3, 1}}), k = keys(t, {{0, 0}, {0.55, 1}, {3.2, 1}, {4.1, 0}}), giddy = hold(t, 3.6, 4.1, 4.7, 5.5);
      inside(p, l, k, std::nullopt);
      l.turn(1080 * go);
      rock(p, 0, 7 * wave(t * 1.3) * hold(t, 0.8, 1.4, 2.6, 3.4));
      l.nod = {.left = 12 * giddy * wave(t * 1.3), .up = 9 * giddy * wave(t * 1.3 + 0.25), .tilt = 15 * giddy * wave(t * 1.3 + 0.1)};
      // round and round, each its own way
      stalks(p, {.out = 1 - ramp(t, 0, 0.25) + ramp(t, 3.5, 4.1), .fwd = {22 * giddy * wave(t * 1.4), 22 * giddy * wave(t * 1.4 + 0.5)}, .side = {22 * giddy * wave(t * 1.4 + 0.25), 22 * giddy * wave(t * 1.4 + 0.25)}});
      p.blink(max(hold(t, 0, 0.2, 3.3, 3.8), 0.45 * giddy)).jaw(11 * giddy);
    })},
  };
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** The place on top of its back, upright: `put` stands a box there, `at` is a point of it (to its left, up, ahead). */
struct Perch {
  Kit& k;
  Mat4 base;
  Skin skin;
  Vec3 at(double x, double y, double z) const { return Vec3(x, y, z).applyMatrix4(base); }
  Mat4 m(const V3& c, const V3& turn = {0, 0, 0}) const { return base.clone().multiply(Mat4().makeTranslation(c[0], c[1], c[2])).multiply(Mat4().makeRotationY(turn[1] * D)).multiply(Mat4().makeRotationZ(turn[2] * D)).multiply(Mat4().makeRotationX(turn[0] * D)); }
  void put(std::string_view channel, const V3& c, const V3& size, const V3& turn = {0, 0, 0}) const { box(k.sink(channel), m(c, turn), size, skin); }
};
Perch perch(Kit& k, double down = 0.02) {
  const Top b = topOfBack(k);
  const Vec3 up = Vec3(0, 1, 0).lerp(b.n, 0.25).normalize(), x = Vec3().crossVectors(up, Vec3(0, 0, 1)).normalize(), z = Vec3().crossVectors(x, up);
  return {k, Mat4().makeBasis(x, up, z).setPosition(b.p.clone().addScaledVector(up, -down)), k.on(b.bone)};
}
/** A strip laid along places, `half` wide to either side along `across`, `thick` over them. */
void strip(Kit& k, std::string_view channel, const List<Onto>& line, const Vec3& across, double half, double thick, const SkinAt& skin) {
  const List<V2> prof{{-1, -0.6}, {-1, 0.6}, {-0.8, 1}, {0.8, 1}, {1, 0.6}, {1, -0.6}};
  const int m = int(prof.size()), n = int(line.size());
  Floats P(n * m * 3), H(P.size());
  const List<Skin> skins = mapped(line, [&](const Onto& q) { return skin(q.p); });
  for (int i = 0; i < n; i++) for (int j = 0; j < m; j++) {
    const Onto& q = line[i];
    const double a = prof[j][0], h = prof[j][1];
    put(P, i * m + j, q.p.clone().addScaledVector(across, a * half).addScaledVector(q.n, h * thick));
    put(H, i * m + j, q.n.clone().multiplyScalar(h > 0.8 ? 1 : 0.2).addScaledVector(across, abs(a) > 0.9 ? a : 0));
  }
  addGrid(k.sink(channel), n, m, P, [&](int i, int) -> const Skin& { return skins[i]; }, {.hint = &H});
}
/** A round plate on a surface with a figure on it. */
void plate(Kit& k, const Vec3& at, const Vec3& n, double size, const Skin& skin) {
  const Vec3 up = Vec3(0, 1, 0).addScaledVector(n, -n.y).normalize(), x = Vec3().crossVectors(up, n).normalize();
  const Mat4 m = Mat4().makeBasis(x, n, x.clone().cross(n)).setPosition(at);
  const auto P = [&](double a, double b) { return Vec3(at.clone().addScaledVector(x, a * size).addScaledVector(up, b * size).addScaledVector(n, size * 0.2 * (1 - 0.35 * (a * a + b * b)))); };
  lathe(k.sink("plate"), {{size, -size * 0.3}, {size, size * 0.06}, {size * 0.94, size * 0.11}, {size * 0.5, size * 0.17}, {0, size * 0.19}}, m, skin, {.cols = k.n(24)});
  k.cord("figure", filled(25, [&](int i) { const double a = (i / 24.0) * TAU; return P(cos(a) * 0.88, sin(a) * 0.88); }), size * 0.05, skin, {.cols = 6});
  for (const List<V2>& l : {List<V2>{{-0.36, 0.42}, {0, 0.44}, {0.36, 0.42}}, List<V2>{{0.36, 0.42}, {0.12, 0}, {-0.06, -0.52}}}) k.cord("figure", mapped(l, [&](const V2& q) { return P(q[0], q[1]); }), size * 0.1, skin, {.cols = 6});
}

void number(Kit& k) {
  const SerpentSkel& S = skelOf(k);
  if (bare(k.traits)) {
    const auto down = [&](double x, double z) { const Vec3 p = *k.flesh.hit({x, 0.6, z}, {0, -1, 0}); return Onto{p, k.flesh.normal(p.x, p.y, p.z)}; };
    for (const double x : {-1.0, 1.0}) strip(k, "stripe", filled(34, [&](int i) { const double f = i / 33.0; Onto q = down(x * 0.017 * (1 - 0.6 * f), S.place(lerp(0.2, 0.92, f) * S.long_).p.z); q.p.y += 0.002; return q; }), Vec3(1, 0, 0), 0.0085, 0.0045, k.skinAt);
    const Vec3 c = S.place(0.36 * S.long_).p;
    k.sides([&](int s) { const Opt<Vec3> o = k.flesh.hit({c.x + s * 0.5, c.y + 0.2, c.z}, {double(-s), -0.36, 0}); if (o) plate(k, *o, k.flesh.normal(o->x, o->y, o->z), 0.056, k.skinAt(*o)); });
    return;
  }
  const Shell& o = seen(k.traits).shell;
  const Skin skin = k.on("Shell");
  const int n = int(o.p.size()) - 1;
  const bool tall = k.opt("shell") == "cone";
  const auto line = [&](double a) { return filled(ROUND - 2, [&](int i) { const int j = n - 1 - i; const Vec3 d = o.out[j].clone().multiplyScalar(cos(a)).addScaledVector(o.axis, sin(a)); return Onto{o.p[j].clone().addScaledVector(d, o.r[j] + 0.001), d}; }); };
  for (const double a : {-0.24, 0.24}) strip(k, "stripe", line(a), o.axis, 0.011 * k.b("shell"), 0.004, skin);
  const Vec3 c = tall ? Vec3(o.p[n - 6].clone().lerp(o.p[std::max(0, n - 16)], 0.5)) : Vec3(o.middle.clone().addScaledVector(Vec3(0, 1, 0.2), 0.012));
  k.sides([&](int s) {
    const Opt<Vec3> on = k.flesh.hit({c.x + s * 0.8, c.y, c.z}, {double(-s), 0, 0});
    if (!on) return;
    Vec3 p = *on;
    if (!tall) { double most = -INF; for (int i = n + 1 - ROUND; i <= n; i++) most = max(most, s * o.p[i].x + o.r[i] * 0.9); p.x = s * max(s * p.x, most - 0.045 * k.b("shell")); }
    plate(k, p, Vec3(s, 0.22, 0.1).normalize(), (tall ? 0.062 : 0.085) * k.b("shell"), skin);
  });
}
void garden(Kit& k) {
  const Perch g = perch(k, 0.012);
  const double small = k.opt("shell") == "cone" ? 0.8 : 1;
  // tufts that lie on whatever is under them
  for (int i = 0; i < 15; i++) {
    const double a = i * 2.4, w = 0.024 * sqrt(i) * small;
    Opt<Vec3> on = k.flesh.hit(g.at(cos(a) * w * 0.8, 0.2, sin(a) * w), {0, -1, 0});
    if (!on) on = k.flesh.hit(g.at(cos(a) * w * 0.8, -0.03, sin(a) * w), {0, 1, 0});
    if (on && on->y > g.at(0, 0, 0).y - 0.05) k.bead("moss", *on, {0.024, 0.014 + 0.004 * sin(i * 3), 0.024}, g.skin, {.rows = 6, .cols = 9, .warp = [i](Vec3& v) { v.multiplyScalar(1 + 0.12 * sin(v.x * 9 + i) * sin(v.z * 8)); }});
  }
  const auto toad = [&](double x, double z, double h, double r, double lean) {
    const Vec3 a = g.at(x, -0.01, z), b = g.at(x + lean, h, z);
    const Mat4 m = g.m({x + lean, h - r * 0.22, z}, {0, 40, -lean * 420});
    k.cord("stem", {a, a.clone().lerp(b, 0.5).add(Vec3(-lean * 0.3, 0, 0)), b}, r * 0.26, g.skin, {.cols = 8});
    lathe(k.sink("cap"), {{r * 0.2, r * 0.1}, {r * 0.85, r * 0.02}, {r, r * 0.06}, {r * 0.98, r * 0.2}, {r * 0.72, r * 0.6}, {r * 0.36, r * 0.8}, {0, r * 0.86}}, m, g.skin, {.cols = k.n(18)});
    for (int i = 0; i < 7; i++) { const double q = i * 2.1, w = i ? 0.42 + 0.3 * fr(i * 0.618) : 0, y = 0.86 - 0.62 * w * w - 0.12 * w; k.bead("dot", Vec3(cos(q) * w * r, y * r, sin(q) * w * r).applyMatrix4(m), r * (0.1 + 0.05 * fr(i * 0.37)), g.skin, {.rows = 5, .cols = 7}); }
  };
  toad(-0.012, 0.03 * small, 0.1, 0.05, -0.012);
  toad(0.034 * small, -0.022, 0.062, 0.034, 0.012);
  const Vec3 root = g.at(-0.035 * small, 0, -0.04), top = g.at(-0.062, 0.105, -0.055);
  k.cord("leaf", {root, root.clone().lerp(top, 0.55).add(Vec3(0.006, 0.004, 0)), top}, 0.0036, g.skin, {.cols = 5});
  for (int i = 0; i < 10; i++) { const double a = (i / 10.0) * TAU; k.lock(top, Vec3(cos(a), 0.35, sin(a)), {.len = 0.03, .wide = 0.0075, .thick = 0.3, .flat = {-sin(a), 0, cos(a)}, .skin = g.skin, .sink = "petal", .belly = 0.7}); }
  k.bead("heart", top.clone().add(Vec3(0, 0.004, 0)), {0.011, 0.008, 0.011}, g.skin, {.rows = 5, .cols = 8});
  for (const V3& q : {V3{-0.03, -0.045, 2.4}, V3{0.012, 0.062, 0.7}, V3{0.05, 0.02, 0}, V3{-0.05, 0.012, 3.4}}) k.lock(g.at(q[0] * small, 0, q[1] * small), Vec3(cos(q[2]), 1, sin(q[2]) * 0.6), {.len = 0.055, .wide = 0.0095, .thick = 0.2, .droop = 0.3, .skin = g.skin, .sink = "leaf", .belly = 0.4});
}
void house(Kit& k) {
  const Perch g = perch(k, 0.028);
  const double w = 0.155, d = 0.135, h = 0.115, rise = 0.082;
  g.put("stone", {0, 0.004, 0}, {w + 0.022, 0.05, d + 0.022});
  g.put("wall", {0, 0.026 + h / 2, 0}, {w, h, d});
  // the gables, and the timber in them
  const double y0 = 0.026 + h;
  for (const double z : {d / 2 - 0.004, -d / 2 + 0.004}) {
    Sink& s = k.sink("wall");
    for (const double f : {1.0, -1.0}) {
      const int base = s.count();
      const Vec3 n = Vec3(0, 0, f).transformDirection(g.m({0, 0, 0}));
      for (const V2& q : {V2{-w / 2, y0}, V2{w / 2, y0}, V2{0, y0 + rise}}) { const Vec3 p = g.at(q[0], q[1], z + 0.003 * f); s.vertex(p, n, p.x * 4, p.y * 4, g.skin); }
      if (f > 0) s.idx.insert(s.idx.end(), {base, base + 1, base + 2}); else s.idx.insert(s.idx.end(), {base, base + 2, base + 1});
    }
  }
  for (const double x : {-1.0, 1.0}) for (const double z : {-1.0, 1.0}) g.put("beam", {x * (w / 2), 0.026 + h / 2, z * (d / 2)}, {0.014, h, 0.014});
  for (const double z : {-1.0, 1.0}) { g.put("beam", {0, y0, z * (d / 2 + 0.001)}, {w + 0.01, 0.012, 0.012}); g.put("beam", {0, y0 + rise * 0.46, z * (d / 2)}, {0.011, rise * 0.86, 0.01}); }
  for (const double x : {-1.0, 1.0}) g.put("beam", {x * (w / 2 + 0.001), y0, 0}, {0.012, 0.012, d});
  // four rows of tiles to a side, each over the one below
  const double slope = atan2(rise, w / 2), len = hypot(rise, w / 2) + 0.03;
  for (const double x : {-1.0, 1.0}) for (int i = 0; i < 4; i++) { const double f = (i + 0.5) / 4, u = len * (1 - f), cx = x * cos(slope) * u, cy = y0 + rise + 0.012 - sin(slope) * u; for (int j = 0; j < 5; j++) g.put("tile", {cx, cy, (j - 2) * (d + 0.05) * 0.2 + (i % 2 ? 0.004 : -0.004)}, {len / 4 + 0.012, 0.009, (d + 0.05) * 0.19}, {0, 0, x * (-slope / D + 7)}); }
  k.cord("beam", {g.at(0, y0 + rise + 0.017, -d / 2 - 0.028), g.at(0, y0 + rise + 0.019, 0), g.at(0, y0 + rise + 0.017, d / 2 + 0.028)}, 0.008, g.skin, {.cols = 6});
  // a door ahead, a window to each side and one over the door, all lit
  g.put("beam", {0.02, 0.026 + 0.038, d / 2 + 0.002}, {0.05, 0.078, 0.01});
  g.put("stone", {0.02, 0.018, d / 2 + 0.014}, {0.06, 0.016, 0.03});
  k.bead("light", g.at(0.036, 0.066, d / 2 + 0.01), 0.0045, g.skin, {.rows = 5, .cols = 6});
  const auto pane = [&](const V3& c, const V3& size, bool z) {
    g.put("light", c, size);
    const double a = size[0], b = size[1], e = size[2], t = 0.0055;
    for (const double s : {-1.0, 0.0, 1.0}) {
      g.put("beam", {c[0], c[1] + (s * b) / 2, c[2]}, z ? V3{a + t, t, e + 0.006} : V3{a + 0.006, t, e + t});
      g.put("beam", z ? V3{c[0] + (s * a) / 2, c[1], c[2]} : V3{c[0], c[1], c[2] + (s * e) / 2}, z ? V3{t, b, e + 0.006} : V3{a + 0.006, b, t});
    }
  };
  pane({-0.042, 0.092, d / 2 + 0.001}, {0.036, 0.04, 0.006}, true);
  for (const double x : {-1.0, 1.0}) pane({x * (w / 2 + 0.001), 0.088, 0}, {0.006, 0.044, 0.05}, false);
  g.put("stone", {-0.045, y0 + rise * 0.86, -0.028}, {0.03, 0.085, 0.03});
  g.put("stone", {-0.045, y0 + rise * 0.86 + 0.045, -0.028}, {0.038, 0.011, 0.038});
}
void lantern(Kit& k) {
  const Perch g = perch(k, 0.02);
  const double r = 0.036;
  k.cord("pole", {g.at(0, 0, -0.03), g.at(0, 0.12, -0.045), g.at(0, 0.24, -0.02), g.at(0, 0.3, 0.05), g.at(0, 0.285, 0.115)}, 0.0105, g.skin, {.cols = 8});
  for (const double y : {0.0, 0.012, 0.024}) k.cord("iron", filled(13, [&](int i) { const double a = (i / 12.0) * TAU; return g.at(cos(a) * 0.0135, 0.03 + y, -0.0365 - y * 0.12 + sin(a) * 0.0135); }), 0.0045, g.skin, {.cols = 6});
  lathe(k.sink("iron"), {{0.055, -0.03}, {0.05, 0.004}, {0.02, 0.018}, {0, 0.02}}, g.m({0, 0.012, -0.031}), g.skin, {.cols = k.n(18)});
  // it hangs from the end by a ring
  const V3 c{0, 0.185, 0.115};
  const Mat4 m = g.m(c);
  k.cord("iron", filled(13, [&](int i) { const double a = (i / 12.0) * TAU; return g.at(sin(a) * 0.014, c[1] + 0.086 + cos(a) * 0.014, c[2]); }), 0.0034, g.skin, {.cols = 6});
  lathe(k.sink("iron"), turned({{r * 0.2, r * 2.05}, {r * 0.34, r * 1.8}, {r * 1.22, r * 1.22}, {r * 1.26, r * 1.08}, {r * 0.9, r * 1.04}}), m, g.skin, {.cols = k.n(18)});
  lathe(k.sink("iron"), {{0, -r * 1.3}, {r * 1.05, -r * 1.28}, {r * 1.14, -r * 1.05}, {r * 0.94, -r * 0.9}, {0, -r * 0.88}}, m, g.skin, {.cols = k.n(18)});
  lathe(k.sink("pane"), {{r * 0.88, -r * 0.95}, {r * 1.02, 0}, {r * 0.88, r * 1.08}}, m, g.skin, {.cols = k.n(18)});
  for (int i = 0; i < 4; i++) { const double a = ((i + 0.5) / 4) * TAU; const auto q = [&](double y, double w) { return Vec3(Vec3(cos(a) * w * r, y * r, sin(a) * w * r).applyMatrix4(m)); }; k.cord("iron", {q(-0.95, 0.94), q(0, 1.08), q(1.08, 0.94)}, 0.0034, g.skin, {.cols = 6}); }
  k.spike("flame", {Vec3(0, -r * 0.6, 0).applyMatrix4(m), Vec3(0, -r * 0.05, 0).applyMatrix4(m), Vec3(r * 0.08, r * 0.62, 0).applyMatrix4(m)}, r * 0.42, g.skin, {.tip = 0.05, .cols = 9, .steps = 8});
  k.bead("flame", Vec3(0, -r * 0.5, 0).applyMatrix4(m), {r * 0.42, r * 0.36, r * 0.42}, g.skin, {.rows = 6, .cols = 9});
}
void bowler(Kit& k) {
  const Anchor& a = k.need("hat");
  const double q = a.r * 1.12;
  const Mat4 m = k.stand("hat", {.up = -0.1 * a.r, .tilt = -9}).multiply(Mat4().makeRotationZ(-6 * D));
  const Skin skin = k.on(a.bone);
  const auto lap = [&](std::string_view channel, const List<V2>& prof) {
    LatheOpts o{.cols = k.n(24)};
    if (channel == "felt") o.warp = [q](Vec3& p, double an, int) { const double w = hypot(p.x, p.z) / q; if (w > 0.92) p.y += (w - 0.92) * 0.42 * q * pow(abs(cos(an)), 1.5); };
    lathe(k.sink(channel), mapped(prof, [&](const V2& e) { return V2{e[0] * q, e[1] * q}; }), m, skin, o);
  };
  lap("felt", {{0.1, 0.02}, {0.84, 0}, {1.22, 0.04}, {1.32, 0.09}, {1.34, 0.14}, {1.28, 0.16}, {1.18, 0.1}, {0.88, 0.1}, {0.85, 0.2}, {0.85, 0.62}, {0.72, 0.98}, {0.42, 1.2}, {0, 1.27}});
  lap("ribbon", {{0.85, 0.11}, {0.92, 0.13}, {0.91, 0.36}, {0.84, 0.38}});
  k.bead("ribbon", Vec3(0.93 * q, 0.25 * q, 0).applyMatrix4(m), {0.07 * q, 0.13 * q, 0.2 * q}, skin, {.rows = 6, .cols = 8});
}
void caps(Kit& k) {
  const double R = 0.0345 * headOf(k.traits) * k.b("eyes") * 1.13;
  k.sides([&](int s, const Str& side) {
    const Skin skin = k.on(side + "Cap");
    const Mat4 m = Mat4().makeRotationZ(-s * 13 * D).multiply(Mat4().makeRotationX(-17 * D)).setPosition(v3(k.j(side + "Cap")));
    const auto lay = [&](std::string_view channel, const List<V2>& prof) { lathe(k.sink(channel), mapped(prof, [&](const V2& q) { return V2{q[0] * R, q[1] * R}; }), m, skin, {.cols = k.n(18)}); };
    lay(s > 0 ? "left" : "right", {{0.86, 0.5}, {0.8, 0.72}, {0.62, 0.98}, {0.36, 1.2}, {0.12, 1.32}, {0, 1.34}});
    lay("cuff", {{0.78, 0.42}, {0.93, 0.36}, {1.02, 0.45}, {1, 0.6}, {0.88, 0.68}});
    k.bead("cuff", Vec3(0, 1.46 * R, 0).applyMatrix4(m), 0.26 * R, skin, {.rows = 9, .cols = 12, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.13 * sin(p.x * 9 + 1) * sin(p.y * 10) * sin(p.z * 9 + 2)); }});
  });
}
void gentleman(Kit& k) {
  const double H = headOf(k.traits), r = 0.0345 * H * k.b("eyes");
  const auto h = k.local("Head", H);
  const Skin skin = k.on("LeftCap");
  const Vec3 e = v3(k.j("LeftCap")), d = Vec3(0.2, 0.06, 1).normalize(), x = Vec3(0, 1, 0).cross(d).normalize(), y = Vec3().crossVectors(d, x), c = e.clone().addScaledVector(d, r * 0.72);
  const auto at = [&](double a, double w = 1) { return Vec3(c.clone().addScaledVector(x, cos(a) * r * 0.86 * w).addScaledVector(y, sin(a) * r * 0.86 * w)); };
  k.cord("gold", filled(25, [&](int i) { return at((i / 24.0) * TAU); }), r * 0.105, skin, {.cols = 7});
  const Vec3 p = at(-0.5, 1.06);
  k.bead("gold", p, r * 0.15, skin, {.rows = 5, .cols = 7});
  k.cord("gold", {p, p.clone().add(Vec3(r * 0.45, -r * 0.9, -r * 0.2)), p.clone().add(Vec3(r * 0.15, -r * 2, -r * 0.7)), p.clone().add(Vec3(-r * 0.55, -r * 2.3, -r * 1.3))}, r * 0.05, skin, {.cols = 5});
  // two wings of hair from under the nose, waxed, their ends turned up
  k.sides([&](int s) {
    List<Vec3> pts;
    for (const V4& o : {V4{0.004, -0.012, 0.15, 0.004}, V4{0.024, -0.017, 0.142, 0.009}, V4{0.046, -0.02, 0.12, 0.014}, V4{0.066, -0.006, 0.1, 0.026}, V4{0.074, 0.016, 0.1, 0.038}, V4{0.062, 0.027, 0.108, 0.036}}) { const Onto q = k.flesh.onto(h(o[0] * s, o[1], o[2])); pts.push_back(q.p.clone().addScaledVector(q.n, o[3] * H)); }
    k.spike("hair", pts, 0.0125 * H, k.on("Head"), {.tip = 0.12, .cols = 8, .steps = 14});
  });
}
void pennant(Kit& k) {
  const SerpentSkel& S = skelOf(k);
  const double at = 0.8 * S.long_, w = S.thick(at);
  const RingPoint q = S.on(at, 0, 0);
  const Skin skin = k.skinAt(q.p);
  const auto P = [&](double y, double z) { return Vec3(q.p.clone().add(Vec3(0, y, z))); };
  band(k, "strap", at, {.wide = 0.03, .thick = 0.006});
  k.bead("strap", P(0.004, 0), {max(0.018, w * 0.5), 0.014, 0.02}, skin, {.rows = 6, .cols = 10});
  k.cord("pole", {P(0, 0), P(0.15, -0.004), P(0.3, -0.018), P(0.42, -0.04)}, 0.0048, skin, {.cols = 6});
  k.bead("knob", P(0.426, -0.041), 0.0115, skin, {.rows = 6, .cols = 9});
  // blown back, narrower to its end
  const int n = 7;
  const auto cloth = [&](double f, double h) { return Vec3(P(0.335 - 0.012 * f + h * 0.078 * (1 - 0.84 * f), -0.03 - 0.32 * f + 0.014 * (1 - h) * (1 - f)).add(Vec3(0.03 * sin(f * 7.5) * sqrt(f), 0, 0))); };
  for (int i = 0; i < n; i++) for (int j = 0; j < 3; j++) sweepBand(k, (i + j) % 2 ? "light" : "flag", mapped(Doubles{0, 0.5, 1}, [&](double t) { const double f = (i + t) / n; return Rung{cloth(f, 1 - (2 * j) / 3.0), cloth(f, 1 - (2 * (j + 1)) / 3.0)}; }), [&](int) { return q.p; });
}

List<WearDef> wardrobe() {
  return {
    {.id = "snail-number", .label = "Racing number", .about = "A seven on both sides and two stripes over the top. Faster already.", .slot = "body",
     .channels = {{"plate", {"plastic", "#f4efe2"}}, {"figure", {"plastic", "#1f2228"}}, {"stripe", {"plastic", "#f4efe2"}}}, .build = number},
    {.id = "snail-garden", .label = "Garden on its back", .about = "Moss, two toadstools and a daisy. It stood still for one wet week.", .slot = "body",
     .channels = {{"moss", {"felt", "#6f9440"}}, {"stem", {"plastic", "#efe6cf"}}, {"cap", {"plastic", "#c2382c"}}, {"dot", {"plastic", "#f6efdc"}}, {"leaf", {"cloth", "#5e8f3e"}}, {"petal", {"cloth", "#f7f3e8"}}, {"heart", {"plastic", "#f0be3a"}}}, .build = garden},
    {.id = "snail-house", .label = "A house on top", .about = "Two rooms, a stove, and a landlord that moves.", .slot = "back",
     .channels = {{"wall", {"felt", "#efe2c2"}}, {"beam", {"leather", "#6a4529"}}, {"tile", {"plastic", "#b5452f"}}, {"light", {"glow", "#ffd873"}}, {"stone", {"felt", "#8d8a84"}}}, .build = house},
    {.id = "snail-lantern", .label = "Lantern on a pole", .about = "So that nobody treads on it after dark.", .slot = "back",
     .channels = {{"pole", {"leather", "#6f4a2c"}}, {"iron", {"metal", "#4a4a50"}}, {"pane", {"glass", "#ffe9a8", 0.35}}, {"flame", {"glow", "#ffc04a"}}}, .build = lantern},
    {.id = "snail-scarf", .label = "Scarf, wound twice", .about = "It is all neck in front, and feels every draught.", .slot = "neck",
     .channels = {{"wool", {"knit", "#3f7f8a"}}, {"stripe", {"knit", "#f2e3bd"}}}, .build = [](Kit& k) { scarf(k, 0.08, 0.072, 0.21); }},
    {.id = "snail-bowler", .label = "Bowler", .about = "It would raise it if it had anything to raise it with.", .slot = "head",
     .channels = {{"felt", {"felt", "#33303a"}}, {"ribbon", {"cloth", "#a8553a"}}}, .build = bowler},
    {.id = "snail-caps", .label = "Two woolly caps", .about = "One for each eye. They were sold as a pair.", .slot = "head",
     .channels = {{"left", {"knit", "#c8402f"}}, {"right", {"knit", "#3a78a8"}}, {"cuff", {"knit", "#f1e6cb"}}}, .build = caps},
    {.id = "snail-gentleman", .label = "Monocle and moustache", .about = "For one eye only; the other one manages.", .slot = "face",
     .channels = {{"gold", {"metal", "#d0a23c"}}, {"hair", {"hair", "#4a2f1e"}}}, .build = gentleman},
    {.id = "snail-flag", .label = "Pennant", .about = "A chequered one, on a whip of a pole. The winner is known in advance.", .slot = "tail",
     .channels = {{"pole", {"plastic", "#e8e2d2"}}, {"flag", {"cloth", "#25252b"}}, {"light", {.kind = "cloth", .color = "#f3efe4", .ink = false}}, {"strap", {"rubber", "#3b3a40"}}, {"knob", {"plastic", "#d8462f"}}}, .build = pennant},
  };
}

SpeciesDef snail() {
  return {
    .id = "snail",
    .label = "Snail",
    .about = "At home wherever it is, and there in good time.",
    .group = "small",
    .plan = "serpent",
    .scale = 0.06,
    .sliders = {
      {"long", {"Length", 0.8, 1.4}},
      {"thick", {"Thickness", 0.75, 1.35}},
      {"head", {"Head", 0.75, 1.4}},
      {"stalks", {"Eye stalks", 0.5, 1.5}},
      {"eyes", {"Eyes", 0.7, 1.5}},
      {"shell", {"Shell", 0.65, 1.45}},
      {"spire", {"Height of the spire", 0.4, 1.4}},
      {"frill", {"Frills", 0.5, 1.5}},
    },
    .options = {
      {"shell", {"Shell", {"spiral", "cone", "flat", "none"}}},
      {"frill", {"Frills", {"none", "plumes", "ruffle"}}},
      {"look", {"Look", {"mild", "sleepy", "stern"}}},
      {"back", {"Back without a shell", {"round", "keel"}}},
    },
    .patterns = {"mottled", "banded", "streaked", "racing", "plain"},
    .colors = {{"coat", "#b59a6c"}, {"shade", "#7d6547"}, {"light", "#e6d6ae"}, {"mark", "#5b4430"}, {"blush", "#d98a78"}, {"shell", "#c08a4a"}, {"band", "#5e3a22"}, {"glow", "#ecd199"}, {"lip", "#f1e4c4"}, {"eyes", "#6b8f3c"}, {"mouth", "#7c3a3c"}, {"frill", "#4f86c6"}, {"frillTip", "#f2a23a"}},
    .breeds = {
      {"garden", {.label = "Garden snail", .about = "Brown and mottled, met on every path after rain."}},
      {"giant", {.label = "Giant snail", .about = "As big as a shoe, with a tall streaked shell.", .size = 2.4, .body = {{"thick", 1.12}, {"head", 0.95}, {"stalks", 0.95}, {"eyes", 0.85}, {"shell", 1.2}, {"spire", 0.5}}, .options = {{"shell", "cone"}, {"look", "sleepy"}}, .pattern = "streaked", .colors = {{"coat", "#8a7256"}, {"shade", "#5b4835"}, {"light", "#cdb68c"}, {"shell", "#d2a766"}, {"band", "#6b2f1e"}, {"glow", "#efd9a4"}, {"lip", "#f3e6cf"}}}},
      {"grove", {.label = "Grove snail", .about = "Yellow with chocolate bands, no two of them alike.", .size = 0.62, .body = {{"long", 0.94}, {"thick", 0.92}, {"head", 1.08}, {"eyes", 1.12}, {"spire", 1.15}}, .pattern = "banded", .colors = {{"coat", "#cdbd92"}, {"shade", "#9b8a62"}, {"light", "#f0e6c6"}, {"shell", "#f0c545"}, {"band", "#4d2a1b"}, {"glow", "#f7e08a"}, {"lip", "#5a3220"}, {"eyes", "#7a5a2a"}}}},
      {"ramshorn", {.label = "Ramshorn snail", .about = "A flat coil carried on edge like a wheel; it lives in ponds.", .size = 0.5, .body = {{"long", 0.86}, {"thick", 0.84}, {"stalks", 1.25}, {"eyes", 0.95}}, .options = {{"shell", "flat"}}, .pattern = "plain", .colors = {{"coat", "#a04a3e"}, {"shade", "#6f2f2c"}, {"light", "#d98a72"}, {"shell", "#b5502f"}, {"band", "#7a2c1e"}, {"glow", "#e79a5c"}, {"lip", "#f0c08c"}, {"eyes", "#c9a23a"}}}},
      {"turret", {.label = "Turret snail", .about = "It drags a whole spire behind it.", .size = 0.8, .body = {{"long", 1.05}, {"stalks", 0.9}, {"spire", 1.12}, {"shell", 1.05}}, .options = {{"shell", "cone"}}, .pattern = "banded", .colors = {{"coat", "#8f9a92"}, {"shade", "#5f6c68"}, {"light", "#d5dccb"}, {"shell", "#dcc5a8"}, {"band", "#8a4f3c"}, {"glow", "#f1e4cc"}, {"lip", "#f4ecd8"}, {"eyes", "#3f7f8a"}}}},
      {"racer", {.label = "Racing snail", .about = "Low, lean and red. It has been timed.", .size = 0.9, .body = {{"long", 1.2}, {"thick", 0.86}, {"head", 0.94}, {"stalks", 0.8}, {"eyes", 1.12}, {"shell", 0.88}, {"spire", 0.55}}, .options = {{"look", "stern"}}, .pattern = "racing", .colors = {{"coat", "#4e5866"}, {"shade", "#2f3743"}, {"light", "#aeb9c2"}, {"shell", "#c9302a"}, {"band", "#f08a24"}, {"glow", "#f6e6b8"}, {"lip", "#2b2a30"}, {"eyes", "#e0b02c"}}}},
      {"slug", {.label = "Slug", .about = "It gave up the house and has regretted it in every frost.", .size = 1.3, .body = {{"long", 1.36}, {"thick", 1.02}, {"stalks", 0.95}, {"eyes", 0.95}}, .options = {{"shell", "none"}, {"back", "keel"}, {"look", "sleepy"}}, .colors = {{"coat", "#b98c5a"}, {"shade", "#94683d"}, {"light", "#e5cf9f"}, {"mark", "#3f2c20"}, {"eyes", "#8a6a34"}}}},
      {"seaslug", {.label = "Sea slug", .about = "Rows of fingers down its back, every tip a warning.", .size = 0.7, .body = {{"long", 1.18}, {"thick", 0.95}, {"stalks", 0.85}, {"eyes", 1.05}}, .options = {{"shell", "none"}, {"frill", "plumes"}}, .pattern = "plain", .colors = {{"coat", "#e9eef0"}, {"shade", "#b9d3e4"}, {"light", "#ffffff"}, {"mark", "#e8662c"}, {"frill", "#3f74c4"}, {"frillTip", "#f29a2e"}, {"eyes", "#2f6fae"}, {"blush", "#f0a58c"}, {"mouth", "#a8475a"}}}},
      {"dancer", {.label = "Sea dancer", .about = "It swims by its skirt, and knows how it looks.", .size = 1.1, .body = {{"long", 1.12}, {"thick", 1}, {"stalks", 0.8}, {"eyes", 1.12}}, .options = {{"shell", "none"}, {"frill", "ruffle"}}, .pattern = "mottled", .colors = {{"coat", "#c9374a"}, {"shade", "#97203c"}, {"light", "#f3b3a4"}, {"mark", "#f4d9c4"}, {"frill", "#d94a52"}, {"frillTip", "#fbe3cf"}, {"eyes", "#f0b83c"}, {"blush", "#f6a08c"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"lip", {"plastic", "lip"}}, {"door", {"leather", "band"}}, {"frill", {"skin", "frill"}}, {"frillTip", {"skin", "frillTip"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.03 ? 1.7 : y < 0.012 ? 0.4 : 1.0; },
    .manner = {.tempo = 0.6},
    // (the time of a gait goes with the root of its size, and a snail is small: these are its own)
    .gaits = {{"ooze", {.time = 10, .stride = 0.42, .down = 1, .lift = 0}}, {"scurry", {.time = 4.2, .stride = 0.66, .down = 1, .lift = 0}}, {"tiptoe", {.time = 16, .stride = 0.34, .down = 1, .lift = 0}}, {"flutter", {.time = 5.6, .stride = 0.8, .down = 1, .lift = 0}}, {"skid", {.time = 6.4, .stride = 2.4, .down = 1, .lift = 0}}},
    .clips = clips(),
    .wear = wardrobe(),
    .bare = {"feet"},
  };
}

}  // namespace
}  // namespace fx::animals

namespace fx {
void bring_animals_species_snail() {
  bring_animals_clips_serpent();
  animals::registerSpecies(animals::snail());
}
}  // namespace fx
