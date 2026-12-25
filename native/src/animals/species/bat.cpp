#include "../clips/index.h"
#include "../hoppers.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using hoppers::along, hoppers::bow, hoppers::BoneAt, hoppers::button, hoppers::clip, hoppers::D, hoppers::Edge, hoppers::Edges, hoppers::eyes, hoppers::note, hoppers::noted, hoppers::pulse, hoppers::tape, hoppers::tuck, hoppers::turned;
using A = ClipContext;

/**
 * A bat. It is modelled as it would be pinned on a board that leans: wings and legs spread in one plane that rises
 * `REST` degrees to the front, the toes on the ground, the head level. That is halfway between how it flies (the trunk
 * level), how it crawls and how it hangs, and each clip lays the whole trunk where it wants it (`lay`). Places on the
 * body are written [out to its left, out of its back, along it to the head] from the hips: `BodyAt` puts them into the world.
 *
 * It hangs from a branch that is as high as its toes: the root bone is then about 0.6 units over the ground, the ears are
 * just clear of y = 0, and the origin lies on the ground straight under its feet. Put it with its toes to a beam.
 */
constexpr double REST = 42;
constexpr Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
/** From the plane it is modelled in to one that is level, and back. */
const Quat UP = Quat().setFromAxisAngle(X, -REST * D), BACK = UP.clone().invert();
/** How much smaller than life a thing lies in the body until a clip has a use for it, and how long the pole is that it is fetched out on. */
constexpr double SMALL = 24, POLE = 0.02;
/** How far the mouth is open as it is modelled, degrees; it is drawn for 5, and everything on the jaw is let down by the rest. */
constexpr double JAW = 14, DROP = (JAW - 5) * D;
V3 dropped(const V3& j, const V3& p) {
  const double u = p[1] - j[1], v = p[2] - j[2];
  return {p[0], j[1] + u * cos(DROP) - v * sin(DROP), j[2] + v * cos(DROP) + u * sin(DROP)};
}

/** Places on the head in its own measure; beyond its brow the snout is longer or shorter. */
struct HeadAt {
  V3 o{};
  double hs = 1, snout = 1;
  V3 operator()(double x, double y, double z) const { return {x * hs, o[1] + y * hs, o[2] + (z > 0.09 ? 0.09 + (z - 0.09) * snout : z) * hs}; }
};
/** Places on the body in its own measure: out to its left, out of its back, along it from the hips to the head. */
struct BodyAt {
  double lift = 0, back = 0, c = 1, n = 0;
  V3 operator()(double x, double d, double a) const { return {x, lift + a * n + d * c, back + a * c - d * n}; }
  V3 operator()(const V3& p) const { return (*this)(p[0], p[1], p[2]); }
};
/** A ray of the wing: its places from the root outward, the bones that move it, and at which of the places the second of them begins. */
struct Ray { List<V3> pts; List<Str> bones; int at = 0; };
/** What the clips, the paint and the clothes have to know of a bat: kept both by its traits and by its skeleton. */
struct Geo {
  HeadAt h;
  double hs = 1, sn = 1;
  V3 eye{};
  BodyAt R;
  Rec<Ray> rays;
  double perch = 0;
  V3 toe{};
  double size = 1;
  V3 jaw{};
  double earTop = 0;
  /** A way in the body's own measure, in the world. */
  Vec3 way(double x, double d, double a) const { return v3(R(x, d, a)).sub(v3(R(0, 0, 0))); }
  /** A place in the world in the body's own measure. */
  Vec3 inv(const Vec3& p) const { return p.clone().sub(v3(R(0, 0, 0))).applyQuaternion(BACK); }
};
const Geo& geoOf(const Skel& s) {
  if (const Geo* g = s.kept.find<Geo>()) return *g;
  throw Refused("this skeleton is no bat's");
}

Skel skeleton(const Traits& t) {
  const Rec<double>& b = t.body;
  const double hs = b["head"] * (1 + 0.06 * t.toon), w = b["span"], broad = b["broad"], g = lerp(1, b["bulk"], 0.7), lg = b["legs"], sx = 0.072 * g;
  // a place on the wings, which are as wide and as deep as the sliders have them
  const auto P = [&](double x, double a, double d = 0) { return V3{sx + (x - 0.072) * w, 0.02 + d, 0.235 + (a - 0.235) * lerp(w, 1, 0.45) * (a < 0.235 ? broad : 1)}; };
  const V3 hip = {0.042 * g, 0.004, 0}, knee = {hip[0] + 0.082 * lg, 0.012, -0.078 * lg}, ankle = {knee[0] + 0.028 * lg, -0.002, knee[2] - 0.118 * lg}, toe = {ankle[0] + 0.004, -0.004, ankle[2] - 0.034};
  const double c = cos(REST * D), n = sin(REST * D);
  const BodyAt R{.lift = -0.002 - ((toe[2] - 0.035) * n + (toe[1] - 0.004) * c), .back = -0.11 * c, .c = c, .n = n};
  Skel s;
  s.bone("Body", nullptr, R(0, 0, 0.11)).bone("Hips", "Body", R(0, 0, 0.015)).bone("Chest", "Body", R(0, 0.004, 0.2)).bone("Neck1", "Chest", R(0, 0.012, 0.27)).bone("Head", "Neck1", R(0, 0.022, 0.312));
  const HeadAt h{s.j("Head"), hs, b["snout"]};
  const V3 jaw = h(0, 0.014, 0.03);
  s.bone("Jaw", "Head", jaw).bone("Tongue", "Jaw", dropped(jaw, h(0, 0.006, 0.055)));
  const double r = b["eyes"];
  const V3 eye = h(0.047 + 0.004 * r, 0.062, 0.088 - 0.004 * r);
  s.pair("Eye", "Head", eye).pair("Lid", "Head", eye);
  const double e = b["ears"], tilt = lerp(0.42, 0.3, smoothstep(1, 2.4, e));
  const V3 er = h(0.052, 0.098, 0.012);
  s.pair("Ear", "Head", er).pair("Ear2", "Ear", {er[0] + 0.15 * e * 0.45 * hs * tilt, er[1] + 0.15 * e * 0.45 * hs, er[2] + 0.02 * hs * 0.45});

  const V3 wrist = P(0.56, 0.36), elbow = P(0.305, 0.1);
  const Rec<Ray> rays{
    {"F2", {.pts = {wrist, P(0.7, 0.383), P(0.815, 0.383, -0.004)}, .bones = {"F2"}}},
    {"F3", {.pts = {wrist, P(0.72, 0.374), P(0.86, 0.366, -0.004), P(1.03, 0.285, -0.012), P(1.12, 0.09, -0.02)}, .bones = {"F3", "F3b"}, .at = 2}},
    {"F4", {.pts = {wrist, P(0.72, 0.262), P(0.825, 0.15, -0.006), P(0.9, 0.02, -0.014), P(0.905, -0.105, -0.02)}, .bones = {"F4", "F4b"}, .at = 2}},
    {"F5", {.pts = {wrist, P(0.635, 0.21), P(0.668, 0.095, -0.004), P(0.665, -0.03, -0.012), P(0.635, -0.15, -0.018)}, .bones = {"F5", "F5b"}, .at = 2}},
    {"Sail", {.pts = {elbow, P(0.345, 0.02), P(0.372, -0.055, -0.004), P(0.378, -0.165, -0.01)}, .bones = {"Sail", "Sail2"}, .at = 2}},
  };
  s.pair("Arm", "Chest", R(P(0.072, 0.235))).pair("Forearm", "Arm", R(elbow)).pair("Hand", "Forearm", R(wrist));
  // (the skin before the elbow: made small about the elbow when the arm is shut, or it would stand out as a flap)
  s.pair("Web", "Arm", R(P(0.29, 0.12)));
  s.pair("Thumb", "Hand", R(P(0.566, 0.372))).pair("F2", "Hand", R(wrist));
  for (const Str f : {"F3", "F4", "F5"}) s.pair(f, "Hand", R(wrist)).pair(f + "b", f, R(rays[f].pts[2]));
  s.pair("Sail", "Forearm", R(elbow)).pair("Sail2", "Sail", R(rays["Sail"].pts[2]));
  s.pair("Thigh", "Hips", R(hip)).pair("Shin", "Thigh", R(knee)).pair("Foot", "Shin", R(ankle)).pair("Toes", "Foot", R(toe));
  List<Str> tail;
  if (t.options["tail"] != "none") {
    tail = {"Tail1", "Tail2"};
    s.bone("Tail1", "Hips", R(0, 0.002, -0.045)).bone("Tail2", "Tail1", R(0, 0.002, -0.045 - 0.095 * b["tail"]));
  }
  // what turns up in some clips only lies in the body, tiny: the branch it hangs from (which does not move with it: a bone without a parent), a fruit, a moth
  const double legs = hypot(knee[0] - hip[0], knee[2] - hip[2]) + hypot(ankle[0] - knee[0], ankle[2] - knee[2]), top = (0.098 + 0.15 * e * 0.94) * hs, perch = 0.965 * legs + 0.03 + 0.33 + max(0.15 * hs, top) + 0.07;
  const V3 c0 = R(0, -0.01, 0.12), c1 = {0, c0[1], c0[2] + POLE};
  // (how far a thing may be from the body, for what leaves out what is not in the picture, is measured along the bones: so the way to these goes round by a place a long way off)
  const V3 off = R(0, 1.1, 0.12);
  s.bone("PerchWay", nullptr, off).bone("Perch", "PerchWay", c0).bone("PoleWay", "Body", off).bone("Pole", "PoleWay", c0).bone("Fruit", "Pole", c1).bone("Moth", "Pole", c1);
  s.roles = {.front = {"Chest"}, .back = {"Hips"}, .neck = {"Neck1"}, .head = "Head", .jaw = "Jaw", .tail = tail, .ears = {"Ear", "Ear2"}, .eye = "Eye", .lid = "Lid", .wing = {"Arm", "Forearm", "Hand"}};
  const Geo geo{.h = h, .hs = hs, .sn = b["snout"], .eye = eye, .R = R, .rays = rays, .perch = perch, .toe = toe, .size = g, .jaw = jaw, .earTop = top};
  s.kept.set(geo);
  note(t, geo);
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Geo& G = noted<Geo>(k.traits);
  const HeadAt& h = G.h;
  const BodyAt& R = G.R;
  const double hs = G.hs, w = k.b("bulk"), g = lerp(1, w, 0.7), fz = k.b("cheeks"), m = k.b("muzzle");
  f.cell = 0.0105;
  f.tube({.part = "trunk", .bones = {"Hips", "Body", "Chest", "Neck1"}, .keys = {
    {.p = R(0, -0.004, -0.045), .r = {0.03 * g, 0.028}},
    {.p = R(0, -0.003, 0.0), .r = {0.056 * g, 0.048, 0.05 * w}},
    {.p = R(0, -0.006, 0.075), .r = {0.072 * g, 0.056, 0.066 * w}},
    {.p = R(0, -0.004, 0.165), .r = {0.087 * g, 0.062, 0.079 * w}},
    {.p = R(0, 0.006, 0.24), .r = {0.081 * g, 0.056, 0.068 * w}},
    {.p = R(0, 0.018, 0.3), .r = {0.063 * lerp(g, hs, 0.5), 0.05, 0.055}},
  }, .k = 0.03});
  // the muscles that beat the wings, and the ruff of the neck
  f.both([&] { f.ball({.part = "trunk", .bone = "Chest", .at = R(0.038 * g, -0.032 * w, 0.195), .r = {0.044 * g, 0.042 * w, 0.066}, .k = 0.03, .turn = {-REST, 0, 0}}); });
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.05, -0.028), .r = {0.064 * hs, 0.06 * hs, 0.052 * hs}},
    {.p = h(0, 0.06, 0.02), .r = {0.083 * hs, 0.071 * hs, 0.052 * hs}},
    {.p = h(0, 0.052, 0.068), .r = {0.068 * hs, 0.057 * hs, 0.036 * hs}},
  }, .k = 0.028 * hs});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.042, 0.06), .r = {0.054 * hs, 0.04 * hs, 0.028 * hs}},
    {.p = h(0, 0.036, 0.1), .r = {0.041 * m * hs, 0.026 * hs, 0.02 * hs}},
    {.p = h(0, 0.033, 0.142), .r = {0.029 * m * hs, 0.018 * hs, 0.0145 * hs}},
  }, .k = 0.02 * hs});
  const auto low = [&](double x, double y, double z) { return dropped(G.jaw, h(x, y, z)); };
  f.tube({.part = "chin", .bones = {"Jaw"}, .keys = {
    {.p = low(0, -0.003, 0.018), .r = {0.052 * hs, 0.022 * hs}},
    {.p = low(0, 0.0, 0.065), .r = {0.043 * hs, 0.0175 * hs}},
    {.p = low(0, 0.004, 0.1), .r = {0.033 * m * hs, 0.0135 * hs}},
    {.p = low(0, 0.008, 0.135), .r = {0.02 * m * hs, 0.0095 * hs}},
  }, .k = 0.014 * hs});
  f.both([&] {
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.048, 0.03, 0.028), .r = {0.034 * hs * fz, 0.036 * hs * fz, 0.042 * hs * fz}, .k = 0.022 * hs});
    // swellings beside the nose, which a bat smells and shouts with
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.021 * m, 0.045, 0.118), .r = {0.0165 * hs * m, 0.0135 * hs, 0.02 * hs}, .k = 0.01 * hs});
    const V3& e = G.eye;
    const double r = 0.0205 * hs * k.b("eyes");
    f.dig({.cut = "socket", .at = {e[0] + 0.002 * hs, e[1], e[2] + 0.002 * hs}, .r = r * 1.03, .k = 0.005});
    f.dig({.cut = "nostril", .at = h(0.0105 * m, 0.044, 0.158), .r = {0.0055 * hs, 0.0048 * hs, 0.009 * hs}, .k = 0.003});
  });
  f.mouth({.corner = h(0, 0.017, 0.052), .tip = h(0, 0.017 - 0.15 * tan(DROP / 2), 0.2), .open = JAW, .gap = 0.0045 * hs, .sag = 0.006 * hs});
  f.cutAs("lips", "mouth");
  f.both([&] {
    const V3 sh = k.j("LeftArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ak = k.j("LeftFoot"), to = k.j("LeftToes"), end = R(0, -0.004, G.toe[2] - 0.024);
    const auto mid = [](const V3& a, const V3& b, double t) { return V3{lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)}; };
    // (two pieces: one tube round so sharp a corner leaves shreds of skin beside it)
    f.limb("wing", 0.02, [&] {
      f.tube({.part = "arm", .bones = {"LeftArm", "LeftForearm"}, .keys = {{.p = mid(sh, el, -0.12), .r = 0.04 * g}, {.p = mid(sh, el, 0.3), .r = {0.027, 0.024}}, {.p = mid(sh, el, 0.72), .r = 0.018}, {.p = el, .r = 0.0165}}, .k = 0.012});
      f.tube({.part = "arm", .bones = {"LeftForearm"}, .keys = {{.p = el, .r = 0.0162}, {.p = mid(el, wr, 0.1), .r = 0.0145}}, .k = 0.008});
    });
    f.limb("hind", 0.018, [&] {
      f.tube({.part = "leg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToes"}, .keys = {
        {.p = mid(hp, kn, -0.1), .r = 0.03 * g},
        {.p = mid(hp, kn, 0.5), .r = 0.022},
        {.p = kn, .r = 0.0155},
        {.p = mid(kn, ak, 0.5), .r = 0.0145},
        {.p = ak, .r = 0.0125},
        {.p = to, .r = {0.0175, 0.0115}},
        {.p = {to[0] + 0.002, end[1], end[2]}, .r = {0.015, 0.0085}},
      }, .k = 0.01});
    });
  });
  if (k.opt("tail") != "none") f.limb("tail", 0.012, [&] {
    const double t = k.b("tail");
    f.tube({.part = "tail", .bones = {"Tail1", "Tail2"}, .keys = {{.p = R(0, 0.001, -0.03), .r = 0.019}, {.p = R(0, 0.001, -0.045 - 0.095 * t), .r = 0.0115}, {.p = R(0, 0.001, -0.05 - 0.2 * t), .r = 0.0085}}, .k = 0.01});
  });
}

// ---- the wings ----------------------------------------------------------------------------------------------------------------------------------------------
/** What may be said of a line on the wing: how softly one bone hands over to the next, whether it goes straight from place to place, and where along it (0 to 1) each bone after the first begins, if not at a place of it. */
struct WayOptions { double soft = 0.05; bool straight = false; List<double> cuts; };
/** A line on the wing with what moves each place of it: its bones in turn from the root outward. */
class Way {
  const Skel* skel;
  List<Vec3> pts;
  List<Str> bones;
  double soft;
  /** How far along it each place is, and where each bone after the first begins (0 to 1). */
  Doubles len{0}, from;
  Opt<Curve> bent;
 public:
  /** `side` is what the names of its bones begin with (those that are pairs); each bone after the first begins at the place `breaks` says. */
  Way(const Kit& k, const Str& side, const List<Vec3>& pts, const List<Str>& names, const List<int>& breaks, const WayOptions& o = {}) : skel(&k.skel), pts(pts), soft(o.soft) {
    for (size_t i = 1; i < pts.size(); i++) len.push_back(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
    if (!o.straight) bent = curve(pts);
    for (const Str& b : names) bones.push_back(k.skel.has(side + b) ? side + b : b);
    for (size_t i = 0; i + 1 < bones.size(); i++) from.push_back(i < o.cuts.size() ? o.cuts[i] : len[breaks[i]] / len.back());
  }
  Vec3 at(double f) const {
    if (bent) return (*bent)(f);
    const double all = len.back();
    size_t i = 0;
    while (i + 2 < pts.size() && f * all > len[i + 1]) i++;
    return pts[i].clone().lerp(pts[i + 1], (f * all - len[i]) / either(len[i + 1] - len[i], 1));
  }
  Skin skin(double v) const {
    Named<double> w;
    double left = 1;
    for (size_t i = 0; i < bones.size(); i++) {
      const double t = i < from.size() ? smoothstep(from[i] - soft, from[i] + soft, v) : 0;
      w[bones[i]] += left * (1 - t);
      left *= t;
    }
    return skel->skin(w);
  }
  struct Near { double d, at; };
  /** How near it comes to a place, and where along it. */
  Near near(const Vec3& p) const {
    Near n{INFINITY, 0};
    const auto look = [&](double t) { const double d = at(t).distanceTo(p); if (d < n.d) n = {d, t}; };
    for (int i = 0; i <= 24; i++) look(i / 24.0);
    for (double h = 1 / 48.0; h > 0.002; h /= 2) {
      const double before = n.at - h, after = n.at + h;
      if (before >= 0 && before <= 1) look(before);
      if (after >= 0 && after <= 1) look(after);
    }
    return n;
  }
};
/** What moves a place: the lines round it, each by how near it is. */
Skin blend(const Vec3& p, const List<const Way*>& lines) {
  Skin sum{};
  double all = 0;
  for (const Way* l : lines) {
    const auto [d, f] = l->near(p);
    const double w = 1 / pow(d + 0.0006, 1.35);
    const Skin q = l->skin(f);
    all += w;
    for (size_t i = 0; i < q.size(); i++) sum[i] += w * q[i];
  }
  for (float& v : sum) v /= all;
  return sum;
}
/** How a panel lies between its two lines: how deep it sags, and how far down each of them it goes. */
struct Sag { double sag = 0.014, endA = 1, endB = 1; };
/** A vein: places on its panel, [across it, down it]. */
using Vein = List<V2>;
/** One panel between two lines, its edge cut in `deep` between them; `more` is what else holds it, `out` the way out of the wing's back. */
void panel(Kit& k, const Vec3& out, const Way& a, const Way& b, double deep, const List<const Way*>& more, const List<Vein>& veins, const Sag& o = {}) {
  const double cut = k.b("scallop");
  const int nc = max(6, toInt(round(11 * sqrt(k.detail)))), nr = max(8, toInt(round(15 * sqrt(k.detail))));
  const auto end = [&](double t) { return lerp(o.endA, o.endB, t) - deep * cut * pow(4 * t * (1 - t), 0.75); };
  const auto at = [&](double t, double v) { return a.at(clamp(v, 0, 1)).lerp(b.at(clamp(v, 0, 1)), t).addScaledVector(out, -o.sag * 4 * t * (1 - t) * smoothstep(0, 0.4, v)); };
  List<const Way*> lines{&a, &b};
  lines.insert(lines.end(), more.begin(), more.end());
  List<Vec3> grid;
  List<Skin> w;
  for (int r = 0; r <= nr; r++) for (int c = 0; c <= nc; c++) {
    const double t = double(c) / nc;
    const Vec3 p = at(t, end(t) * pow(double(r) / nr, 0.92));
    grid.push_back(p);
    w.push_back(blend(p, c == 0 ? List<const Way*>{&a} : c == nc ? List<const Way*>{&b} : lines));
  }
  for (int face : {1, -1}) k.coat("wing", [&](Sink& sink) {
    Floats places, ways;
    for (const Vec3& p : grid) for (int e = 0; e < 3; e++) {
      const double q = e == 0 ? p.x : e == 1 ? p.y : p.z, n = e == 0 ? out.x : e == 1 ? out.y : out.z;
      places.push_back(float(q + n * face * 0.0014));
      ways.push_back(float(n * face));
    }
    addGrid(sink, nr + 1, nc + 1, places, [&](int r, int c) -> const Skin& { return w[r * (nc + 1) + c]; }, {.hint = &ways});
  });
  // veins: threads that leave a bone and lose themselves before the edge
  for (const Vein& v : veins) {
    const Curve c = curve(mapped(v, [](const V2& q) { return Vec3(q[0], q[1], 0); }));
    const auto line = filled(11, [&](int i) { const Vec3 q = c(i / 10.0); const double t = clamp(q.x, 0, 1); return at(t, min(q.y, end(t) - 0.03)); });
    const auto skins = mapped(line, [&](const Vec3& p) { return blend(p, lines); });
    sweep(k.sink("vein"), line, [](double f) { return lerp(0.0034, 0.0014, f); }, [&](const Vec3&, double f) { return skins[toInt(round(f * 10))]; }, {.cols = 5});
  }
}
/** A swelling on something long: 1 at `at` along it, and gone about `wide` from there. */
double knuckle(double f, double at, double wide) { return exp(-pow((f - at) / wide, 2)); }
/** Skin between bones, thin as paper: panels from finger to finger, each place of them moved by the bones at its edges, the nearer the more; so they fold up between the bones as a fan does. */
void wings(Kit& k) {
  const Geo& G = noted<Geo>(k.traits);
  k.sides([&](int s, const Str& side) {
    const Vec3 out = G.way(0, 1, 0);
    const auto at = [&](double x, double d, double a) { Vec3 q = v3(G.R(x, d, a)); q.x *= s; return q; };
    const auto joint = [&](const char* n) { return k.skel.where(side + n); };
    const auto way = [&](const List<Vec3>& pts, const List<Str>& bones, const List<int>& breaks, const WayOptions& o = {}) { return Way(k, side, pts, bones, breaks, o); };
    const auto ray = [&](const char* n) { const Ray& r = G.rays[n]; return way(mapped(r.pts, [&](const V3& p) { return at(p[0], p[1], p[2]); }), r.bones, {r.at}); };
    const Way F2 = ray("F2"), F3 = ray("F3"), F4 = ray("F4"), F5 = ray("F5"), Sail = ray("Sail");
    const V3& palm = G.rays["F3"].pts[1];
    const Way arm = way({joint("Arm"), joint("Forearm")}, {"Arm"}, {}), fore = way({joint("Forearm"), joint("Hand")}, {"Forearm"}, {}), hand = way({joint("Hand"), at(palm[0], palm[1], palm[2])}, {"Hand"}, {});
    // along the flank, a little inside it, and down the leg
    const double g = k.j("LeftArm")[0];
    const auto flankAt = [&](double x, double a) { return k.flesh.onto(at(x, 0.004, a), true).p.lerp(at(0, 0, a), 0.1); };
    const Vec3 rib = flankAt(g * 1.05, 0.16);
    const Vec3 loin = flankAt(g * 0.95, 0.08);
    const Way flank = way({joint("Arm"), rib, loin, joint("Thigh").lerp(joint("Shin"), 0.25), joint("Shin"), joint("Foot")}, {"Chest", "Body", "Hips", "Thigh", "Shin"}, {1, 2, 3, 4}, {.soft = 0.06, .straight = true});
    panel(k, out, F2, F3, 0, {&hand}, {}, {.sag = 0, .endA = 1, .endB = 0.54});
    panel(k, out, F3, F4, 0.2, {&hand}, {{{0, 0.42}, {0.3, 0.58}, {0.42, 0.9}}, {{1, 0.36}, {0.76, 0.55}, {0.7, 0.9}}});
    panel(k, out, F4, F5, 0.2, {&hand}, {{{0, 0.38}, {0.24, 0.55}, {0.3, 0.92}}, {{1, 0.42}, {0.72, 0.6}, {0.66, 0.9}}});
    panel(k, out, F5, Sail, 0.16, {&fore}, {{{0, 0.3}, {0.22, 0.52}, {0.27, 0.9}}, {{0.62, 0}, {0.58, 0.4}, {0.52, 0.9}}, {{1, 0.3}, {0.8, 0.5}, {0.74, 0.9}}});
    panel(k, out, Sail, flank, 0.15, {&arm}, {{{0.4, 0}, {0.38, 0.35}, {0.3, 0.9}}, {{1, 0.35}, {0.76, 0.5}, {0.62, 0.9}}, {{1, 0.6}, {0.86, 0.72}, {0.8, 0.92}}});
    // before the arm: from the neck to the wrist
    const Way front = way({at(0.045 * G.hs, -0.002, 0.28), joint("Arm").lerp(joint("Hand"), 0.45).addScaledVector(G.way(0, 0, 1), 0.012), joint("Hand")}, {"Chest", "Web", "Forearm"}, {1, 1}, {.soft = 0.2, .cuts = {0.28, 0.8}});
    const Way bent = way({joint("Arm").addScaledVector(out, -0.016), joint("Forearm"), joint("Hand")}, {"Arm", "Forearm"}, {1}, {.soft = 0.03, .straight = true});
    panel(k, out, front, bent, 0, {}, {{{1, 0.3}, {0.6, 0.45}, {0.3, 0.6}}, {{1, 0.62}, {0.6, 0.66}, {0.25, 0.75}}}, {.sag = 0.008});
    // between the legs, and out to the tail
    const Way leg = way({joint("Thigh").lerp(at(0, 0, 0), 0.5), joint("Shin"), joint("Foot")}, {"Thigh", "Shin"}, {1}, {.soft = 0.06, .straight = true});
    if (k.opt("tail") != "none") {
      const Way tail = way({at(0, 0.002, -0.02), k.skel.where("Tail2"), at(0, 0.002, -0.05 - 0.2 * k.b("tail"))}, {"Tail1", "Tail2"}, {1}, {.soft = 0.1, .straight = true});
      panel(k, out, leg, tail, 0.1, {}, {{{0, 0.5}, {0.4, 0.62}, {0.6, 0.9}}, {{1, 0.35}, {0.7, 0.55}, {0.5, 0.92}}});
    } else {
      const Way rump = way({at(0, 0.002, -0.028), at(0, 0.002, -0.066)}, {"Hips"}, {}, {.soft = 0.1, .straight = true});
      panel(k, out, leg, rump, 0.3, {}, {});
    }

    // the bones themselves: the forearm, the fingers with their knuckles, all in one with the skin
    Sink& nail = k.sink("claw");
    k.coat("finger", [&](Sink& sink) {
      sweep(sink, filled(11, [&](int i) { return fore.at(lerp(0.02, 1.0, i / 10.0)).addScaledVector(out, 0.004 * sin(PI * (i / 10.0))); }), [](double f) { return lerp(0.0155, 0.0112, f) + 0.0022 * knuckle(f, 0.25, 0.2) + 0.003 * knuckle(f, 1, 0.06); }, k.on(side + "Forearm"), {.cols = k.n(9), .caps = true});
      const auto finger = [&](const Way& l, double a, double b, double kn) {
        sweep(sink, filled(21, [&](int i) { return l.at(i / 20.0); }), [&](double f) { return lerp(a, b, pow(f, 0.85)) + 0.0032 * knuckle(f, kn, 0.035); }, [&](const Vec3&, double f) { return l.skin(f); }, {.cols = k.n(7), .caps = true});
      };
      finger(F2, 0.0085, 0.0055, 2);
      finger(F3, 0.0098, 0.0036, 0.44);
      finger(F4, 0.0094, 0.0036, 0.48);
      finger(F5, 0.0094, 0.0036, 0.5);
    });
    // the thumb: a stout finger with a hook on it, which it climbs with
    const Vec3 th = joint("Thumb"), dir = G.way(0.35 * s, -0.12, 1).normalize(), down = out.clone().negate();
    const double tl = 0.062 * k.b("thumb");
    const Vec3 tip = th.clone().addScaledVector(dir, tl);
    const Skin thumb = k.on(side + "Thumb"), toes = k.on(side + "Toes");
    k.coat("finger", [&](Sink& sink) {
      sweep(sink, {th.clone().addScaledVector(dir, -0.014), th.clone().addScaledVector(dir, tl * 0.4), tip}, [](double f) { return lerp(0.0125, 0.0088, f) + 0.0022 * knuckle(f, 0.95, 0.1); }, thumb, {.cols = k.n(8), .caps = true});
    });
    const Curve hook = curve({tip.clone().addScaledVector(dir, -0.004), tip.clone().addScaledVector(dir, 0.02).addScaledVector(down, 0.002), tip.clone().addScaledVector(dir, 0.03).addScaledVector(down, 0.017), tip.clone().addScaledVector(dir, 0.024).addScaledVector(down, 0.03)});
    sweep(nail, filled(8, [&](int i) { return hook(i / 7.0); }), [](double f) { return lerp(0.0078, 0.001, pow(f, 1.2)); }, thumb, {.cols = k.n(7), .caps = true});
    // five toes on each foot, all of one length, and a hooked claw on each
    const Vec3 to = joint("Toes"), away = G.way(0, 0, -1);
    for (int i = 0; i < 5; i++) {
      const double u = i / 2.0 - 1;
      const Vec3 d = away.clone().add(Vec3(u * 0.42 + 0.1 * s, 0, 0)).normalize(), a = to.clone().add(Vec3(u * 0.0125, 0, 0)).addScaledVector(away, -0.003), b = a.clone().addScaledVector(d, 0.03).addScaledVector(out, 0.003);
      k.coat("finger", [&](Sink& sink) { sweep(sink, {a, a.clone().lerp(b, 0.5).addScaledVector(out, 0.004), b}, [](double f) { return lerp(0.0068, 0.0052, f); }, toes, {.cols = k.n(6), .caps = true}); });
      const Curve claw = curve({b.clone().addScaledVector(d, -0.003), b.clone().addScaledVector(d, 0.01).addScaledVector(out, -0.001), b.clone().addScaledVector(d, 0.014).addScaledVector(out, -0.013)});
      sweep(nail, filled(6, [&](int j) { return claw(j / 5.0); }), [](double f) { return lerp(0.0048, 0.0008, f); }, toes, {.cols = 6, .caps = true});
    }
  });
}

// ---- the head, and what else is not skin --------------------------------------------------------------------------------------------------------------------
struct PlateWay { double deep = 0, thick = 0.004, lean = 0; };
/** A thin plate with a front and a back: its half width by the height (0 to 1) from the foot up along `up`, bulging `deep` towards `z`. */
void plate(Kit& k, std::string_view tag, const Vec3& foot, const Vec3& up, const Vec3& z, const Fn<double(double v)>& wide, double high, const Skin& skin, const PlateWay& o = {}) {
  const Vec3 x = Vec3().crossVectors(up, z).normalize(), n = Vec3().crossVectors(x, up).normalize();
  for (int face : {1, -1}) k.coat(tag, [&](Sink& sink) {
    sheet(sink, 9, 8, [&](double u, double v, Vec3& out) {
      const double a = u * 2 - 1, w = wide(v);
      out.copy(foot).addScaledVector(up, v * high).addScaledVector(x, a * w).addScaledVector(n, o.deep * (1 - a * a) * w + o.lean * v * v * high + face * o.thick * (1 - a * a) * (1 - v * 0.7));
    }, [&] { return skin; }, n.clone().multiplyScalar(face));
  });
}
/** An ear: how wide it is at its widest against how long, how deep it is cupped, how far it leans back, and its half width along it, tip and all. */
struct EarForm { double wide, cup, back; double (*shape)(double v); };
EarForm earForm(std::string_view kind) {
  if (kind == "pointed") return {0.44, 0.66, -0.02, [](double v) { return pow(sin(PI * pow(0.2 + 0.8 * v, 0.74)), 0.9); }};
  if (kind == "fox") return {0.36, 0.72, 0, [](double v) { return pow(sin(PI * pow(0.24 + 0.76 * v, 0.8)), 0.8); }};
  if (kind == "long") return {0.31, 0.7, -0.05, [](double v) { return 0.72 * pow(sin(PI * pow(0.16 + 0.84 * v, 1.15)), 0.5) + 0.28 * sin(PI * min(1, v + 0.12)); }};
  return {0.5, 0.62, -0.004, [](double v) { return pow(sin(PI * pow(0.2 + 0.8 * v, 0.95)), 0.62); }};
}
/** The ears: two shells on two bones, ribs across them, and the little spear that stands in the hole. */
void ears(Kit& k) {
  const double hs = noted<Geo>(k.traits).hs, e = k.b("ears"), length = 0.15 * e * hs;
  const EarForm form = earForm(k.opt("ear"));
  const double wide = form.wide * k.b("earwide") * length;
  const Vec3 a = v3(k.j("LeftEar")), dir = v3(k.j("LeftEar2")).sub(a).normalize();
  const auto p = [&](double f, double z) { const Vec3 q = a.clone().addScaledVector(dir, f * length); return V3{q.x, q.y, q.z + z * length}; };
  k.ear({.line = {p(-0.09, 0.04), p(0.22, 0.02), p(0.5, form.back * 0.6), p(0.78, form.back), p(1.0, form.back * 0.4)}, .face = {0.42, 0.05, 1}, .wide = [&](double v) { return max(0.0012, wide * form.shape(v)); }, .cup = form.cup, .thick = 0.0052, .rows = 14});
  const Vec3 ahead = Vec3(0.42, 0, 1).normalize(), across = Vec3().crossVectors(dir, ahead).normalize();
  k.sides([&](int s, const Str& side) {
    const auto sk = k.chain({side + "Ear", side + "Ear2"});
    const auto mine = [&](const Vec3& q) { return Vec3(q.x * s, q.y, q.z); };
    const double count = round(5 + 3 * min(2, e));
    if (e > 0.75) for (int i = 0; i < count; i++) {
      const double v = 0.3 + (0.58 * i) / count, w = wide * form.shape(v) * 0.72;
      const auto rib = mapped(List<double>{-0.9, -0.45, 0, 0.45, 0.9}, [&](double u) {
        return mine(v3(p(v, form.back * v)).addScaledVector(across, u * w).addScaledVector(ahead, wide * form.cup * (1 - 0.35 * v) * (1 - cos(u * 0.97)) * 1.2 + 0.0066 * (1 - u * u * 0.5)).addScaledVector(dir, -0.012 * length * (1 - u * u)));
      });
      sweep(k.sink("rib"), rib, [&](double f) { return (0.0009 + 0.0017 * sin(PI * f)) * min(1.2, e); }, sk, {.cols = 5});
    }
    if (k.opt("leaf") != "horseshoe" && k.opt("ear") != "fox") {
      const Vec3 foot = mine(v3(p(0.06, 0.02)).addScaledVector(across, -wide * 0.12).addScaledVector(ahead, 0.008 * hs)), up = mine(dir.clone().addScaledVector(ahead, 0.25).normalize());
      plate(k, "tragus", foot, up, mine(ahead), [&](double v) { return wide * 0.17 * pow(sin(PI * (0.25 + 0.75 * v)), 0.7) + 0.0006; }, length * lerp(0.42, 0.36, smoothstep(1, 2, e)), k.on(side + "Ear"), {.deep = 0.2, .thick = 0.004});
    }
  });
}
/** The nose, and what some have on it. */
void nose(Kit& k) {
  const Geo& G = noted<Geo>(k.traits);
  const HeadAt& h = G.h;
  const double hs = G.hs, m = k.b("muzzle"), nz = 0.1565, ls = k.b("leafsize");
  const Skin head = k.on("Head");
  k.bead("nose", h(0, 0.0415, nz), {0.0185 * m * hs, 0.0115 * hs, 0.0105 * hs}, head, {.rows = 8, .cols = 14, .warp = [](Vec3& q) {
    q.y += 0.25 * q.x * q.x - 0.12;
    if (q.z > 0) q.z *= 1 - 0.55 * exp(-pow(q.x / 0.22, 2));
  }});
  k.sides([&](int s) { k.bead("hole", h(0.0098 * m * s, 0.0412, nz + 0.0092 / G.sn), {0.0046 * hs, 0.0038 * hs, 0.0032 * hs}, head, {.rows = 5, .cols = 8, .turn = {0, 0, 24.0 * s}}); });
  const Str& leaf = k.opt("leaf");
  if (leaf == "spear") {
    const Vec3 foot = v3(h(0, 0.047, nz - 0.006)), up = Vec3(0, 1, -0.3).normalize();
    plate(k, "leaf", foot, up, Vec3(0, 0.3, 1), [&](double v) { return 0.0245 * ls * hs * (v < 0.36 ? lerp(0.62, 1, sin((v / 0.36) * PI * 0.5)) : pow(1 - (v - 0.36) / 0.64, 0.85)) + 0.0004; }, 0.068 * ls * hs, head, {.deep = 0.25, .thick = 0.0055, .lean = -0.1});
    k.cord("leafrib", {foot.clone().addScaledVector(Vec3(0, 0.2, 1), 0.008 * hs), foot.clone().addScaledVector(up, 0.03 * ls * hs).add(Vec3(0, 0, 0.0125 * hs)), foot.clone().addScaledVector(up, 0.062 * ls * hs).add(Vec3(0, 0, 0.0015 * hs))}, [&](double f) { return lerp(0.0036, 0.0012, f) * hs; }, head);
  } else if (leaf == "horseshoe") {
    // a shoe round the nostrils, a saddle that stands out between them, and a lancet over it
    const Vec3 c = v3(h(0, 0.042, nz - 0.003));
    const double rr = 0.036 * ls * hs;
    const auto turnAt = [](double u) { return (u - 0.5) * 2 * 158 * D; };
    for (int face : {1, -1}) k.coat("leaf", [&](Sink& sink) {
      sheet(sink, 4, 26, [&](double u, double v, Vec3& out) {
        const double q = turnAt(u), r = rr * lerp(0.42, 1 - 0.1 * cos(q), v);
        out.copy(c).add(Vec3(sin(q) * r * 1.08, cos(q) * r, -0.3 * abs(sin(q)) * r + 0.0065 * hs * sin(PI * v) + face * 0.0036 * hs));
      }, [&] { return head; }, Vec3(0, 0, face));
    });
    k.cord("leafrib", filled(15, [&](int i) { const double q = turnAt(i / 14.0), r = rr * (1 - 0.1 * cos(q)); return c.clone().add(Vec3(sin(q) * r * 1.08, cos(q) * r, -0.3 * abs(sin(q)) * r)); }), 0.0042 * hs, head);
    plate(k, "leaf", c.clone().add(Vec3(0, 0.018 * hs, 0.002)), Vec3(0, 0.92, 0.4).normalize(), Vec3(0, -0.4, 1), [&](double v) { return 0.0095 * ls * hs * (1 - 0.35 * v); }, 0.024 * ls * hs, head, {.deep = 0.6, .thick = 0.004});
    plate(k, "leaf", c.clone().add(Vec3(0, 0.026 * ls * hs, -0.012 * hs)), Vec3(0, 1, -0.22).normalize(), Vec3(0, 0.2, 1), [&](double v) { return 0.021 * ls * hs * (v < 0.25 ? lerp(0.7, 1, v / 0.25) : pow(1 - (v - 0.25) / 0.75, 1.15)) + 0.0004; }, 0.06 * ls * hs, head, {.deep = 0.3, .thick = 0.005});
  }
}
/** Four long teeth (the row of small ones between them is not seen), and the tongue. */
void bite(Kit& k) {
  const Geo& G = noted<Geo>(k.traits);
  const double hs = G.hs, m = k.b("muzzle"), fg = k.b("fangs");
  const auto low = [&](double x, double y, double z) { return dropped(G.jaw, G.h(x, y, z)); };
  k.sides([&](int s) {
    const Vec3 u = v3(G.h(0.0165 * m * s, 0.0245, 0.138)), d = v3(low(0.0128 * m * s, 0.0125, 0.132));
    k.spike("tooth", {u.clone().add(Vec3(0, 0.004 * hs, 0)), u.clone().add(Vec3(0.0006 * s, -0.007 * fg * hs, 0.0012 * hs)), u.clone().add(Vec3(-0.0008 * s, -0.0165 * fg * hs, -0.0018 * hs))}, 0.0043 * hs * min(1.25, 0.6 + 0.4 * fg), k.on("Head"), {.cols = 8, .steps = 5});
    k.spike("tooth", {d.clone().add(Vec3(0, -0.003 * hs, 0)), d.clone().add(Vec3(0, 0.006 * hs, 0.001 * hs)), d.clone().add(Vec3(0, 0.0115 * hs * min(1.2, fg), -0.0008 * hs))}, 0.0034 * hs, k.on("Jaw"), {.cols = 8, .steps = 5});
  });
  k.bead("tongue", low(0, 0.009, 0.075), {0.021 * m * hs, 0.0052 * hs, 0.046 * hs * lerp(1, G.sn, 0.6)}, k.on("Tongue"), {.rows = 7, .cols = 12, .warp = [](Vec3& q) { q.y -= 0.25 * (1 - q.x * q.x) * (q.z > -0.5 ? 1 : 0); }});
}
/** Fur: a tousled head, tufts on the shoulders, a ruff. */
void coat(Kit& k) {
  const Geo& G = noted<Geo>(k.traits);
  const double hs = G.hs, fl = k.b("fur");
  const bool mantle = k.opt("mantle") == "yes";
  const V3 skull = k.j("Head");
  for (const bool under : {false, true}) k.shag([&](const ShagAt& q) -> double {
    const Vec3 a = G.inv(Vec3(q.x, q.y, q.z));
    if (under != (q.part == "trunk" && a.y < 0)) return 0;
    if (q.part == "trunk") return (a.z > 0.21 ? 1 : a.z > 0.05 && a.y < 0 ? 0.75 : a.z < -0.01 ? 0.5 : mantle && a.z > 0.13 ? 0.9 : 0.42) * (abs(a.x) > 0.06 && abs(a.y) < 0.03 && a.z < 0.24 ? 0 : 1);
    if (q.part == "head") return q.z > G.eye[2] - 0.022 * hs || ((q.y - G.jaw[1]) / hs > 0.075 && abs(q.x) > 0.025 * hs && q.z < G.eye[2]) ? 0 : 0.85;
    return q.part == "cheek" && q.z < G.eye[2] - 0.03 * hs ? 1 : 0;
  }, {.len = 0.046 * fl, .wide = 0.0135, .thick = 0.4, .droop = 0.12, .points = 4, .gap = 0.0235, .rise = under ? 0.13 : 0.42, .seed = 3, .way = [&](const Vec3& q, const Vec3&) { return q.z > skull[2] - 0.03 && q.y > skull[1] ? Vec3(q.x * 3, -0.12, -1) : G.way(0, 0, -1); }, .vary = 0.5});
  const Vec3 neck = v3(G.R(0, 0.012, 0.285));
  constexpr int count = 26;
  for (int r = 0; r < (mantle ? 3 : 2); r++) for (int i = 0; i < count; i++) {
    const double q = ((i + 0.5 * (r % 2) + 0.4 * (hash(i * 3.7 + r) - 0.5)) / count) * TAU;
    const Vec3 d = Vec3(sin(q), 0, 0).add(G.way(0, cos(q), 0));
    const Opt<Vec3> on = k.flesh.hit(neck.clone().add(G.way(0, 0, -0.028 * r)), d, 0.4, true);
    if (!on || (abs(sin(q)) > 0.93 && r)) continue;
    k.lock(*on, d.clone().multiplyScalar(0.62).add(G.way(0, 0, -1)), {.len = (0.062 + 0.022 * hash(i * 1.9 + r * 5)) * fl * (1 + 0.25 * mantle), .wide = 0.0205, .thick = 0.42, .droop = 0.06, .points = 5, .on = "lock"});
  }
  // a tuft between the ears
  for (int i = 0; i < 7; i++) {
    const double u = i / 3.0 - 1;
    const Opt<Vec3> on = k.flesh.hit(G.h(u * 0.026, 0.06, 0.02 - 0.012 * (i % 2)), {u * 0.3, 1, 0.1}, 0.3);
    if (on) k.lock(*on, Vec3(u * 0.55, 1, -0.35 + 0.3 * (i % 2)), {.len = (0.036 + 0.018 * hash(i * 4.1)) * fl * hs, .wide = 0.0125 * hs, .thick = 0.45, .droop = 0.15, .points = 5});
  }
}
/** Where things are worn, put by hand: no other animal has its head this near its shoulders, and none hangs by its feet. */
void places(Kit& k) {
  const Geo& G = noted<Geo>(k.traits);
  const HeadAt& h = G.h;
  const BodyAt& R = G.R;
  const double hs = G.hs;
  const Vec3 top = k.flesh.hit(h(0, 0.07, 0.012), {0, 1, 0}, 0.3).value_or(v3(h(0, 0.13, 0.012)));
  k.anchor("hat", {.bone = "Head", .at = top.clone().add(Vec3(0, -0.004 * hs, 0)), .up = {0, 1, -0.06}, .ahead = {0, 0, 1}, .r = 0.05 * hs});
  const Vec3 c = v3(R(0, 0.012, 0.268)), d = G.way(0, 0.12, 1).normalize();
  double round = 0;
  for (const RingPoint& q : k.ring(c, d, 12)) round += q.p.distanceTo(c);
  k.anchor("neck", {.bone = "Neck1", .at = c, .up = G.way(0, 1, -0.12), .ahead = d, .r = round / 12});
  k.anchor("saddle", {.bone = "Body", .at = k.flesh.hit(R(0, 0, 0.1), G.way(0, 1, 0), 0.3, true).value_or(v3(R(0, 0.05, 0.1))), .up = G.way(0, 1, 0), .ahead = G.way(0, 0, 1), .r = 0.075 * G.size});
  k.anchor("girth", {.bone = "Body", .at = R(0, -0.006, 0.09), .up = G.way(0, 1, 0), .ahead = G.way(0, 0, 1), .r = 0.076 * G.size});
  k.anchor("nose", {.bone = "Head", .at = h(0, 0.042, 0.168), .up = {0, 0.3, 1}, .ahead = {0, 0, 1}, .r = 0.02 * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = dropped(k.j("Jaw"), h(0, 0.012, 0.14)), .r = 0.02 * hs});
  k.anchor("feet", {.bone = "Hips", .at = R(0, 0, -0.26), .up = G.way(0, 0, 1), .ahead = G.way(0, -1, 0), .r = 0.1});
}
/** The branch, made in its place in the world and laid by, tiny, round a joint. */
void branch(Kit& k) {
  if (k.opt("perch") == "none") return;
  const double y = noted<Geo>(k.traits).perch, S = 1 / SMALL;
  const Skin sk = k.on("Perch");
  const Vec3 joint = v3(k.j("Perch"));
  const auto tiny = [&](const Vec3& p) { return p.clone().sub(joint).multiplyScalar(1 / SMALL).add(joint); };
  const auto limb = [&](const List<Vec3>& pts, const Fn<double(double f)>& r, int cols) {
    const Curve c = curve(mapped(pts, tiny));
    sweep(k.sink("bark"), filled(23, [&](int i) { return c(i / 22.0); }), [&](double f) { return r(f) * S; }, sk, {.cols = cols, .caps = true});
  };
  // the bough: thicker to its left, a knot where a twig left it, broken off at the end
  limb({{-0.56, y + 0.035, 0.0}, {-0.3, y - 0.006, 0.012}, {-0.05, y - 0.001, 0.018}, {0.14, y, 0.018}, {0.36, y + 0.022, 0.006}, {0.62, y + 0.065, -0.02}}, [](double f) { return 0.0185 + 0.013 * f + 0.0065 * knuckle(f, 0.24, 0.022) + 0.0085 * knuckle(f, 0.8, 0.03) + 0.0014 * sin(f * 47); }, 12);
  limb({{0.375, y + 0.03, 0.01}, {0.42, y + 0.085, 0.045}, {0.455, y + 0.165, 0.06}, {0.52, y + 0.215, 0.09}}, [](double f) { return lerp(0.0135, 0.0065, f); }, 8);
  limb({{-0.3, y - 0.004, 0.02}, {-0.35, y - 0.05, 0.045}, {-0.43, y - 0.08, 0.05}}, [](double f) { return lerp(0.0095, 0.0045, f); }, 8);
  const auto leafAt = [&](const Vec3& o, const Vec3& d, double len, double turn) {
    const Vec3 a = d.clone().normalize(), n0 = Vec3(sin(turn), 0.55, cos(turn)).normalize(), x = Vec3().crossVectors(a, n0).normalize(), n = Vec3().crossVectors(x, a);
    const auto wide = [&](double v) { return 0.27 * len * pow(sin(PI * pow(v, 0.72)), 0.85) + 0.0004; };
    const auto at = [&](double u, double v, double l) { return tiny(o.clone().addScaledVector(a, v * len).addScaledVector(x, u * wide(v)).addScaledVector(n, 0.32 * abs(u) * wide(v) - 0.22 * len * v * v + l)); };
    for (int f : {1, -1}) sheet(k.sink("leafy"), 9, 6, [&](double u, double v, Vec3& out) { out.copy(at(u * 2 - 1, v, f * 0.0016)); }, [&] { return sk; }, n.clone().multiplyScalar(f));
    for (int f : {1, -1}) sweep(k.sink("leafrib2"), filled(8, [&](int i) { return at(0, (i / 7.0) * 0.95, f * 0.002); }), [&](double v) { return lerp(0.0032, 0.0012, v) * S; }, sk, {.cols = 5});
  };
  leafAt({0.52, y + 0.213, 0.09}, {0.75, 0.35, 0.3}, 0.17, 0.3);
  leafAt({0.455, y + 0.16, 0.06}, {-0.55, 0.62, 0.5}, 0.145, -0.5);
  leafAt({0.43, y + 0.1, 0.05}, {0.65, -0.35, 0.65}, 0.125, 0.4);
  leafAt({-0.43, y - 0.08, 0.05}, {-0.8, -0.45, 0.25}, 0.15, 0.2);
  leafAt({-0.36, y - 0.052, 0.045}, {-0.1, -0.85, 0.5}, 0.11, 0.1);
}
void fruit(Kit& k) {
  const Vec3 c = v3(k.j("Fruit"));
  constexpr double S = 1 / SMALL;
  const Skin sk = k.on("Fruit");
  k.bead("fruit", c, 0.056 * S, sk, {.rows = 12, .cols = 18, .warp = [](Vec3& q) {
    const double r = hypot(q.x, q.z);
    if (q.y > 0) q.y -= 0.3 * exp(-pow(r / 0.3, 2));
    q.y *= 1.06;
    q.x *= 1 + 0.03 * sin(3 * atan2(q.z, q.x));
  }});
  k.cord("bark", {c.clone().add(Vec3(0, 0.038 * S, 0)), c.clone().add(Vec3(0.004 * S, 0.06 * S, 0)), c.clone().add(Vec3(0.016 * S, 0.078 * S, 0.004 * S))}, 0.0036 * S, sk);
  for (int f : {1, -1}) sheet(k.sink("leafy"), 6, 4, [&](double u, double v, Vec3& out) {
    const double a = u * 2 - 1, w = 0.017 * sin(PI * pow(v, 0.7)) + 0.0004;
    out.copy(c).add(Vec3((0.008 + 0.055 * v) * S, (0.062 + 0.018 * sin(v * 3) + 0.3 * abs(a) * w) * S, (a * w + 0.01 * v) * S)).addScaledVector(Y, f * 0.0012 * S);
  }, [&] { return sk; }, Vec3(0, f, 0));
}
void moth(Kit& k) {
  const Vec3 c = v3(k.j("Moth"));
  constexpr double S = 1 / SMALL;
  const Skin sk = k.on("Moth");
  k.bead("moth", c, {0.0105 * S, 0.0105 * S, 0.027 * S}, sk, {.rows = 8, .cols = 8, .warp = [](Vec3& q) {
    const double f = 1 - 0.35 * (q.z < 0 ? -q.z : 0);
    q.x *= f;
    q.y *= f;
  }});
  struct Wing { double z, len, wide, back; };
  k.sides([&](int s) {
    for (const Wing& w : {Wing{0.008, 0.062, 0.034, 0.2}, Wing{-0.008, 0.044, 0.028, -0.5}}) for (int f : {1, -1}) sheet(k.sink("mothwing"), 6, 6, [&](double u, double v, Vec3& out) {
      const double a = u * 2 - 1, wd = w.wide * pow(sin(PI * (0.12 + 0.72 * v)), 0.7) * (v > 0.99 ? 0.75 : 1);
      out.copy(c).add(Vec3(s * v * w.len * S, (0.006 + 0.42 * w.len * v + f * 0.0008) * S, (w.z + w.back * v * w.len + a * wd * 0.6) * S));
    }, [&] { return sk; }, Vec3(-0.4 * s, 1, 0).multiplyScalar(f));
    k.cord("moth", {c.clone().add(Vec3(0.004 * s * S, 0.004 * S, 0.024 * S)), c.clone().add(Vec3(0.012 * s * S, 0.012 * S, 0.038 * S)), c.clone().add(Vec3(0.026 * s * S, 0.014 * S, 0.044 * S))}, [&](double v) { return (0.0022 + 0.0016 * sin(v * 3)) * S; }, sk);
  });
}
void parts(Kit& k) {
  const Geo& G = noted<Geo>(k.traits);
  const bool slit = k.opt("pupil") == "slit";
  eyes(k, {.at = G.eye, .r = 0.0205 * G.hs * k.b("eyes"), .dir = {0.58, 0.12, 0.8}, .iris = 0.74, .pupil = slit ? 0.62 : 0.6, .shape = slit ? "slit" : "round", .lid = 10 + 11 * k.b("grim"), .slant = k.b("grim") * -15, .rim = 0.3, .glint = 0.3, .lash = 0.1, .low = 46});
  ears(k);
  nose(k);
  bite(k);
  coat(k);
  wings(k);
  places(k);
  branch(k);
  fruit(k);
  moth(k);
}

// ---- the coat -----------------------------------------------------------------------------------------------------------------------------------------------
/** The wing's skin: darker by the bones and at the edge, lighter where the light comes through. `ax` is how far out the place is, `a` how far along the body. */
void paintWing(Spot& p, const Rec<RGB>& c, const Traits& t, const Geo& g, double ax, double a) {
  const double sd = t.seed, n = cloud(p.x, p.y, p.z, 0.16, sd);
  p.set(c["wing"]).mix(c["web"], 0.55 * smoothstep(0.35, 0.75, n));
  const auto near = [&](const List<V3>& l) {
    double d = INFINITY;
    for (size_t i = 0; i + 1 < l.size(); i++) {
      const double x0 = l[i][0], z0 = l[i][2], dx = l[i + 1][0] - x0, dz = l[i + 1][2] - z0, f = clamp(((ax - x0) * dx + (a - z0) * dz) / (dx * dx + dz * dz), 0, 1);
      d = min(d, hypot(ax - x0 - f * dx, a - z0 - f * dz));
    }
    return d;
  };
  const Rec<Ray>& rays = g.rays;
  const double d = min(near(rays["F3"].pts), near(rays["F4"].pts), near(rays["F5"].pts), near({rays["Sail"].pts[0], rays["F3"].pts[0]}));
  if (t.pattern == "painted") p.mix(c["mark"], 1 - smoothstep(0.016, 0.034 + 0.02 * noise(p.x, p.y, p.z, 0.03, sd), d)).mix(c["mark"], 0.9 * (1 - smoothstep(0.12, 0.2, ax)));
  else p.mix(c["bone"], 0.55 * (1 - smoothstep(0.0, 0.05, d)));
  if (t.pattern == "spotted") p.mix(c["mark"], 0.8 * edge(cloud(p.x, p.y, p.z, 0.05, sd + 4), 0.66, 0.05));
  p.mix(c["coat"], 0.75 * (1 - smoothstep(0.02, 0.075, ax - 0.06 * g.size)) * smoothstep(-0.06, 0.02, a));
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Geo& g = noted<Geo>(t);
  const Str& pat = t.pattern;
  const Vec3 q = g.inv(Vec3(p.x, p.y, p.z));
  const V3 o = g.h(0, 0, 0);
  const double a = q.z, ax = abs(p.x), hs = g.hs, hy = (p.y - o[1]) / hs, hz = (p.z - o[2]) / hs, hx = ax / hs, sd = t.seed;
  if (p.cut == "lips") { p.set(c["mouth"]); return; }
  if (!p.cut.empty()) return;
  if (p.on == "wing") { paintWing(p, c, t, g, ax, a); return; }
  if (p.on == "finger") { p.set(pat == "painted" ? c["mark"] : c["bone"]); return; }
  if (p.on == "leaf") { p.set(c["leaf"]); return; }
  if (p.on == "tragus") { p.set(c["earIn"]).tone(0.88); return; }
  // how far up the ear it is
  const Vec3 root(g.h(0.052, 0.098, 0.012)[0], g.h(0, 0.098, 0)[1], g.h(0, 0, 0.012)[2]);
  const double er = Vec3(ax, p.y, p.z).distanceTo(root) / either(g.earTop - 0.098 * hs, 1);
  if (p.on == "ear") { p.set(c["ear"]).mix(c["coat"], 1 - smoothstep(0.12, 0.42, er)); return; }
  if (p.on == "earIn") { p.set(c["earIn"]).mix(c["ear"], 0.55 * smoothstep(0.55, 1, er)); return; }
  const bool lid = p.on == "lid", head = lid || p.part == "head" || p.part == "cheek" || p.part == "muzzle" || p.part == "chin", low = q.y < 0 && !head;
  const double n = noise(p.x, p.y, p.z, 0.035, sd);
  p.set(c["coat"]).mix(c["dark"], 0.35 * smoothstep(0.35, 0.8, cloud(p.x, p.y, p.z, 0.09, sd + 2)));
  if (p.part == "leg" || p.part == "arm" || p.part == "tail") {
    const double far = p.part == "tail" ? smoothstep(-0.03, -0.07, a) : p.part == "arm" ? smoothstep(0.1, 0.16, ax) : smoothstep(0.05, 0.095, ax);
    p.mix(pat == "painted" ? c["mark"] : c["bone"], far);
    if (far > 0.5) { p.on = "skin"; return; }
  }
  // paler underneath
  p.mix(c["belly"], 0.9 * smoothstep(0.006 + 0.012 * (n - 0.5), -0.022, q.y) * (head ? 0 : 1));
  if (head) {
    p.mix(c["belly"], 0.85 * smoothstep(0.022, 0.0, hy + 0.012 * (n - 0.5)) * smoothstep(0.1, 0.05, hz));
    // the bare face
    p.mix(c["face"], smoothstep(0.075, 0.112, hz + 0.018 * (n - 0.5) - 0.25 * max(0, hy - 0.07)));
    const double ed = hypot(ax - g.eye[0], p.y - g.eye[1], p.z - g.eye[2]) / hs;
    p.mix(c["face"], 0.9 * (1 - smoothstep(0.026, 0.044 + 0.01 * n, ed)));
    if (lid) { p.set(c["face"]); return; }
    if (hz > 0.105) p.on = "skin";
  }
  // a collar of another colour over the shoulders, which runs out on the back in points
  if (pat == "mantle") p.mix(c["mark"], smoothstep(0.155, 0.2, a + 0.05 * (n - 0.5) + (low ? 0.02 : 0)) * (head ? smoothstep(0.045, 0.0, hz + 0.6 * max(0, hy - 0.05)) : 1));
  if (pat == "frosted") p.mix(c["mark"], (p.on == "lock" ? 0.75 : 0.42) * edge(noise(p.x, p.y, p.z, 0.016, sd + 7), 0.5, 0.2) * (low || (head && hz > 0.06) ? 0.25 : 1));
  if (pat == "striped") {
    if (head) {
      // two white bands from the nose over the brow to the ear, and one from the corner of the mouth
      const bool brow = abs(hx - lerp(0.014, 0.04, smoothstep(0.12, 0.0, hz))) < 0.0085 && hy > 0.055 && hz < 0.14, side = abs(hy - lerp(0.026, 0.05, smoothstep(0.1, 0.0, hz))) < 0.0085 && hx > 0.03 && hz < 0.11;
      if (brow || side) p.set(c["mark"]);
    } else if (q.y > 0) p.mix(c["mark"], 1 - smoothstep(0.006, 0.0095, ax + 0.004 * (n - 0.5)));
  }
}

// ---- how it holds itself --------------------------------------------------------------------------------------------------------------------------------
Quat turnOf(const Vec3& axis, double deg) { return Quat().setFromAxisAngle(axis, deg * D); }
/** How a bone is turned so far. */
Quat turnOn(const APose& p, std::string_view bone) { const Quat* q = p.turns.get(bone); return q ? *q : Quat(); }
/** The leg length the solver has for a bat, which has no legs to stand on: how high its root is. */
double high(const APose& p) { return p.skel.at[0].y; }
/** The trunk laid in the world: how steeply its front points up (0 level, -90 head down), rolled about its own length (its left side up; 180 belly up), and turned to its left. */
Quat laid(double pitch, double roll = 0, double left = 0) { return turnOf(Y, left).multiply(turnOf(X, -pitch)).multiply(turnOf(Z, roll)).multiply(turnOf(X, REST)); }
void lay(APose& p, const Quat& q) { p.turns.set("Body", q); }
/** Where a bone's joint is and how it lies, by what the pose has turned so far. */
BoneAt bone(const APose& p, std::string_view name) {
  const Skel& s = p.skel;
  const double L = high(p);
  List<int> line;
  for (int i = s.index[name]; i >= 0; i = s.parent[i]) line.insert(line.begin(), i);
  BoneAt b{s.at[line[0]].clone().add(Vec3(p.x * L, p.y * L, p.z * L)), turnOf(Y, p.left).multiply(turnOf(X, -p.up)).multiply(turnOf(Z, p.roll)).multiply(turnOn(p, s.names[line[0]]))};
  for (size_t k = 1; k < line.size(); k++) {
    b.p.add(s.at[line[k]].clone().sub(s.at[line[k - 1]]).applyQuaternion(b.q));
    b.q.multiply(turnOn(p, s.names[line[k]]));
  }
  return b;
}
/** The bone a bone hangs on. */
const Str& before(const APose& p, std::string_view name) { return p.skel.names[p.skel.parent[p.skel.index[name]]]; }
Vec3 point(const APose& p, std::string_view name, const Pt& at) {
  const BoneAt b = bone(p, name);
  return v3(at).sub(p.skel.where(name)).applyQuaternion(b.q).add(b.p);
}
/** The root brought to where a place on a bone is at `to`. */
void moor(APose& p, std::string_view name, const Pt& at, const Vec3& to) {
  const Vec3 d = to.clone().sub(point(p, name, at)).multiplyScalar(1 / high(p));
  p.x += d.x;
  p.y += d.y;
  p.z += d.z;
}
/** The root put at a place in the world. */
void stand(APose& p, double x, double y, double z) {
  const Vec3& r = p.skel.at[0];
  const double L = high(p);
  p.x = (x - r.x) / L;
  p.y = (y - r.y) / L;
  p.z = (z - r.z) / L;
}
/** A bone turned to where the world wants it, `k` of the way. */
void aim(APose& p, const Str& name, const Quat& q, double k = 1) {
  const Quat own = bone(p, before(p, name)).q.invert().multiply(q);
  p.turns.set(name, turnOn(p, name).slerp(own, k));
}
/** The head as the world has it: round to its left, up, tilted; upside down with `over`. The neck takes its part of it. */
void face(APose& p, double left, double up, double tilt = 0, double k = 1, bool over = false) {
  const Quat want = turnOf(Y, left).multiply(turnOf(X, -up)).multiply(turnOf(Z, tilt + (over ? 180 : 0))), own = bone(p, before(p, "Neck1")).q.invert().multiply(want);
  p.turns.set("Neck1", turnOn(p, "Neck1").slerp(own, 0.42 * k));
  aim(p, "Head", want, k);
}

// ---- how the wings lie
/** Shut along its sides: the arm back, the forearm forward on it, the fingers back along that, their ends folded over. Wrapped round it from both sides, a cloak: the wrists at the chin, the fingers down the belly to the feet. Or spread, as it is modelled. */
enum Shape { FOLD, WRAP, SPREAD };
/** A bone of the left wing by the way it points and the way the skin's back looks, [out, out of the back, to the head]. */
struct Lie { V3 along, out; };
struct WingBone {
  const char* name;
  Lie fold, wrap;
  /** How much shorter it is then, 0 for not at all. The last bone of a finger is longer than the room there is for it. (Nobody sees it, but the end would stand up beside the ear.) */
  double folded = 0, wrapped = 0;
};
constexpr WingBone WING[] = {
  {"Arm", {{0.3, 0.12, -0.94}, {0.93, 0.2, 0.3}}, {{0.2, -0.14, -0.96}, {0.62, 0.78, 0.0}}, 0.12, 0.12},
  {"Forearm", {{0.02, -0.16, 0.98}, {0.98, 0.18, 0}}, {{-0.26, -0.33, 0.9}, {0.76, -0.64, 0.02}}},
  {"Hand", {{0.03, 0.02, -1}, {1, 0.1, 0.03}}, {{-0.02, -0.02, -1}, {0.3, -0.95, 0}}},
  {"Thumb", {{0.2, -0.55, 0.8}, {0.95, 0.1, -0.2}}, {{0.9, -0.42, 0.02}, {0.2, -0.9, -0.4}}},
  {"F2", {{0.05, 0.03, -1}, {1, 0.05, 0.05}}, {{-0.1, 0.0, -1}, {0.05, -1, 0}}},
  {"F3", {{0.045, 0.03, -1}, {1, 0.05, 0.05}}, {{-0.11, 0.0, -1}, {0.0, -1, 0}}},
  {"F3b", {{-0.05, -0.12, 0.99}, {1, 0.05, 0.02}}, {{0.02, 0.2, -0.98}, {0.0, -1, -0.1}}, 0.76, 0.7},
  {"F4", {{0.02, -0.03, -1}, {1, 0.05, 0.02}}, {{0.05, 0.02, -1}, {0.3, -0.95, 0}}},
  {"F4b", {{-0.05, -0.1, 1}, {1, 0.05, 0.02}}, {{0.0, 0.2, -0.98}, {0.3, -0.95, -0.1}}, 0.84, 0.78},
  {"F5", {{0.0, -0.09, -1}, {1, 0.0, 0}}, {{0.17, 0.09, -0.97}, {0.72, -0.7, 0}}},
  {"F5b", {{-0.06, -0.05, 1}, {1, 0.05, 0.02}}, {{-0.12, 0.2, -0.98}, {0.75, -0.65, -0.1}}, 0.86, 0.86},
  {"Sail", {{-0.1, -0.5, 0.86}, {1, 0.1, 0.1}}, {{0.02, 0.08, -1}, {1, -0.05, -0.05}}},
  {"Sail2", {{-0.1, -0.35, 0.93}, {1, 0.1, 0.1}}, {{-0.26, 0.05, -0.96}, {1, 0.05, -0.2}}},
};
/** The turn that brings +Z along `d` and +Y as near to `n` as it can be. */
Quat basis(const Vec3& d, const Vec3& n) {
  const Vec3 z = d.clone().normalize(), y = n.clone().addScaledVector(z, -n.dot(z)).normalize(), x = Vec3().crossVectors(y, z);
  return Quat().setFromRotationMatrix(Mat4().makeBasis(x, y, z));
}
/** How each bone of the left wing (as they stand in `WING`) is turned on the one before it when it is shut, and when it is wrapped. */
struct Lies { List<Quat> fold, wrap; };
List<Quat> liesOf(const Skel& s, Lie WingBone::*how) {
  const Geo& g = geoOf(s);
  // where a bone ends: at the next one, or at the end of its ray
  const auto end = [&](const Str& n) {
    if (n == "Thumb") return g.inv(s.where("LeftThumb")).add(Vec3(0.35, -0.12, 1));
    if (n == "Hand") return v3(g.rays["F3"].pts[1]);
    const Str next = n == "Arm" ? "Forearm" : n == "Forearm" ? "Hand" : n == "Sail" ? "Sail2" : n + "b";
    if (s.has("Left" + next)) return g.inv(s.where("Left" + next));
    return v3(g.rays[n == "Sail2" ? "Sail" : n.substr(0, 2)].pts.back());
  };
  Rec<Quat> whole;
  List<Quat> out;
  for (const WingBone& b : WING) {
    const Str n = b.name, left = "Left" + n;
    const Lie& lie = b.*how;
    const Vec3 d = end(n).sub(g.inv(s.where(left)));
    const Quat q = basis(v3(lie.along), v3(lie.out)).multiply(basis(d, Y).invert()), *up = whole.find(s.names[s.parent[s.index[left]]].substr(4));
    const Quat own = (up ? up->clone().invert() : Quat()).multiply(q);
    out.push_back(UP.clone().multiply(own).multiply(BACK));
    whole[n] = q;
  }
  return out;
}
/** (All of them from the same bones, worked out once for each animal.) */
const Lies& lies(const Skel& s) { return s.kept.get<Lies>([&] { return Lies{liesOf(s, &WingBone::fold), liesOf(s, &WingBone::wrap)}; }); }
Quat mirrored(const Quat& q) { return Quat(q.x, -q.y, -q.z, q.w); }
/** The sides that 'L', 'R' or neither of them (0: both) mean. */
List<Str> sidesOf(char side) { return side == 'L' ? List<Str>{"Left"} : side == 'R' ? List<Str>{"Right"} : List<Str>{"Left", "Right"}; }
/** Which bones of a wing go to a shape. */
enum Which { ALL, FINGERS, NOT_THUMB };
/** The wings brought `k` of the way from where they are to one of those shapes. */
void wingTo(APose& p, Shape to, double k, char side = 0, Which only = ALL) {
  if (k <= 0) return;
  const Lies& m = lies(p.skel);
  for (const Str& s : sidesOf(side)) for (size_t i = 0; i < std::size(WING); i++) {
    const WingBone& b = WING[i];
    const Str n = b.name;
    if (only == FINGERS ? n[0] != 'F' || n == "Forearm" : only == NOT_THUMB && n == "Thumb") continue;
    const Quat q = to == SPREAD ? Quat() : to == FOLD ? m.fold[i] : m.wrap[i];
    p.turns.set(s + n, turnOn(p, s + n).slerp(s == "Left" ? q : mirrored(q), k));
    if (b.folded) {
      const Str small = s + (n == "Arm" ? "Web" : n);
      const V3* was = p.scales.get(small);
      const double v = lerp(was ? (*was)[0] : 1, to == SPREAD ? 1 : to == FOLD ? b.folded : b.wrapped, k);
      p.scales.set(small, {v, v, v});
    }
  }
}
struct Bend { double up = 0, twist = 0, back = 0; };
/** A bone (of a pair) turned about the trunk's own lines: about its length (`up` over 0 the left wing up), about the way across (`twist` over 0 its front down), about the way out of its back (`back` over 0 the wing back). */
void bend(APose& p, const Str& name, const Bend& o, char side = 0) {
  for (const Str& s : sidesOf(side)) {
    const double g = s == "Left" ? 1 : -1;
    const Quat q = turnOf(Y, o.back * g).multiply(turnOf(Z, o.up * g)).multiply(turnOf(X, o.twist));
    p.turns.set(s + name, turnOn(p, s + name).premultiply(UP.clone().multiply(q).multiply(BACK)));
  }
}
/**
 * An arm or a leg brought to a place in the world: two bones and what is after them, bent towards `pole` (from the
 * middle of the way, in the world). `k` of the way from how it lies.
 */
void reach(APose& p, const std::array<Str, 3>& bones, const Vec3& to, const Vec3& pole, double k = 1) {
  if (k <= 0) return;
  const Vec3 &at0 = p.skel.where(bones[0]), &at1 = p.skel.where(bones[1]), &at2 = p.skel.where(bones[2]);
  const double a = at1.distanceTo(at0), b = at2.distanceTo(at1);
  const Vec3 root = bone(p, bones[0]).p, d = to.clone().sub(root);
  const double far = clamp(d.length(), abs(a - b) + 0.02, (a + b) * 0.985);
  const Vec3 dir = d.clone().normalize(), side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const double c = clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1);
  const Vec3 el = root.clone().addScaledVector(dir, a * c).addScaledVector(side, a * sqrt(1 - c * c)), end = root.clone().addScaledVector(dir, far);
  // how the plane of the limb lies, as it is modelled and as it is wanted
  Vec3 n0 = Vec3().crossVectors(at2.clone().sub(at0), at1.clone().sub(at0));
  const Vec3 n1 = Vec3().crossVectors(dir, side);
  if (n0.lengthSq() < 1e-10) n0.set(0, 0, 1);
  const Quat q1 = basis(el.clone().sub(root), n1).multiply(basis(at1.clone().sub(at0), n0).invert()), q2 = basis(end.clone().sub(el), n1).multiply(basis(at2.clone().sub(at1), n0).invert());
  aim(p, bones[0], q1, k);
  aim(p, bones[1], q2, k);
}
void wrist(APose& p, const Str& side, const Vec3& to, double k, const Vec3& pole) { reach(p, {side + "Arm", side + "Forearm", side + "Hand"}, to, pole, k); }
/** A foot by its toes: where they are, and how the foot lies there. */
void foot(APose& p, const Str& side, const Vec3& to, const Quat& lie, const Vec3& pole, double k = 1) {
  const Vec3 d = p.skel.where(side + "Toes").clone().sub(p.skel.where(side + "Foot")).applyQuaternion(lie);
  reach(p, {side + "Thigh", side + "Shin", side + "Foot"}, to.clone().sub(d), pole, k);
  aim(p, side + "Foot", lie, k);
}

/** One of a pair: `s` 1 on its left, -1 on its right. */
struct Half { const char* side; int s; };
constexpr Half HALVES[] = {{"Left", 1}, {"Right", -1}};

// ---- hanging
struct Hang {
  /** How far it hangs away from straight down to the front, and to its left; how far it is turned round to its left. */
  double swing = 0, side = 0, turn = 0;
  /** The back bent, belly inward, degrees; the legs drawn up, 0 to 1. */
  double bow = 0, draw = 0;
  /** For `cloak`: how far the wings are let go (0 to 1), where the head looks, and how full of breath it is. */
  double open = 0, left = 0, up = 0, tilt = 0, puff = 0;
};
/** How long a leg is, all of it. */
double legs(const Skel& s) {
  struct Length { double l; };
  return s.kept.get<Length>([&] {
    const Vec3 &hip = s.where("LeftThigh"), &knee = s.where("LeftShin"), &ankle = s.where("LeftFoot"), &toe = s.where("LeftToes");
    return Length{hip.distanceTo(knee) + knee.distanceTo(ankle) + ankle.distanceTo(toe)};
  }).l;
}
/** The branch there, `k` of its size. */
void bough(APose& p, double k = 1) { const double z = SMALL * max(0.0001, k); p.scales.set("Perch", {z, z, z}); }
/** Its toes over the branch, the trunk straight down with the belly to the front. */
void hang(APose& p, const Hang& o = {}) {
  const double perch = geoOf(p.skel).perch;
  const Quat under = turnOf(X, -o.swing).multiply(turnOf(Z, o.side));
  lay(p, under.clone().multiply(turnOf(Y, o.turn)).multiply(laid(-90, 180)));
  if (o.bow) p.turn("Chest", o.bow * 0.6).turn("Hips", -o.bow * 0.5);
  // the legs: from the hips up to the branch
  const double len = legs(p.skel) * (0.965 - 0.4 * o.draw);
  moor(p, "Hips", p.skel.j("Hips"), Vec3(0, perch, 0).addScaledVector(Vec3(0, -1, 0).applyQuaternion(under), len + 0.02));
  for (const auto& [side, s] : HALVES) {
    foot(p, side, Vec3(-s * 0.042, perch - 0.004, -0.012), turnOf(X, -o.swing * 0.4).multiply(laid(-90, 180)), Vec3(-s * 0.5, 0, -1));
    p.turn(Str(side) + "Toes", -48);
  }
  // (the tail lies on the belly, and does not stand up past the branch)
  p.turn("Tail1", -62).turn("Tail2", -70);
  bough(p);
}
/** Something that is seen in one clip only ("Fruit", "Moth"), fetched out of its belly to a place in the world: `size` 1 as big as it is, 0 not there. */
void prop(APose& p, const Str& name, const Vec3& at, double size, const Quat& q) {
  const BoneAt pole = bone(p, "Pole");
  const Vec3 d = at.clone().sub(pole.p);
  const double l = max(1e-4, d.length()), s = l / POLE, z = (SMALL * max(0.001, size)) / s;
  const Quat turn = Quat().setFromUnitVectors(Z, d.clone().multiplyScalar(1 / l).applyQuaternion(pole.q.clone().invert()));
  p.turns.set("Pole", turn);
  p.scales.set("Pole", {s, s, s});
  p.turns.set(name, pole.q.clone().multiply(turn).invert().multiply(q));
  p.scales.set(name, {z, z, z});
  // (the other one hangs on the same pole, and is not asked for)
  p.scales.set(name == "Fruit" ? "Moth" : "Fruit", {z * 1e-3, z * 1e-3, z * 1e-3});
}

// ---- in the air, and on the ground
/** One beat of the wings is this long, and the root is this high over the ground while they beat. */
constexpr double BEAT = 0.3, HIGH = 0.95;
/** How far the arm goes up and down, about which middle; how far the wing is shut on its way up; how far it goes forward, and how far up the hand is held. */
struct Beat { double amp = 50, mid = 8, fold = 0.4, sweep = 0, tip = 0; };
/** A beat of both wings at `u`, `k` of it: down with the hand open, up with the wrist folded and the fingers trailing. */
void beat(APose& p, double u, const Beat& o = {}, double k = 1) {
  const double amp = o.amp * k, mid = o.mid * k, f = u - floor(u), w = f < 0.54 ? f / 1.08 : 0.5 + (f - 0.54) / 0.92, up = o.fold * k * (0.5 + 0.5 * cos(TAU * (w - 0.77)));
  const auto c = [&](double at) { return cos(TAU * (w - at)); };
  wingTo(p, FOLD, up, 0, NOT_THUMB);
  bend(p, "Arm", {.up = mid + amp * 0.68 * c(0), .twist = 12 * k * sin(TAU * w), .back = (o.sweep + 7 * sin(TAU * w)) * -k});
  bend(p, "Forearm", {.up = amp * 0.12 * c(0.04)});
  bend(p, "Hand", {.up = amp * 0.34 * c(0.1) + o.tip * k});
  for (const Str n : {"F3b", "F4b", "F5b"}) bend(p, n, {.up = amp * 0.2 * c(0.2) - 5 * k});
  bend(p, "Sail", {.up = amp * 0.14 * c(0.25)});
}
struct Flight {
  double x = 0, y = HIGH, z = 0, pitch = 6, roll = 0, left = 0;
  /** The head: round to its left from the way it flies, tilted (with the trunk, a little, if nothing is said), up. */
  double look = 0;
  Opt<double> tilt;
  double head = 0;
};
/** In the air: the root at a place, the trunk laid, the head looking ahead whatever the trunk does. */
void fly(APose& p, const Flight& o) {
  lay(p, laid(o.pitch, o.roll, o.left));
  stand(p, o.x, o.y, o.z);
  face(p, o.left + o.look, o.head, o.tilt.value_or(o.roll * 0.35));
}
/** The legs trailing, a little up and down in turn, and the tail with them. */
void paddle(APose& p, double u, double k = 1) {
  const auto leg = [&](const Str& s, double g) { p.turn(s + "Thigh", 7 * k * wave(u + g)).turn(s + "Shin", -6 * k + 5 * k * wave(u + g + 0.2)); };
  leg("Left", 0);
  leg("Right", 0.5);
  p.turn("Tail1", 5 * k * wave(u)).turn("Tail2", 6 * k * wave(u - 0.15));
}
/** The tail kept off the ground: turned up at each joint as far as its end needs it. (The solver's own way lays it to one side and the other in turn as the body leaps.) */
void trail(APose& p) {
  const Skel& s = p.skel;
  const List<Str>& t = s.roles.tail;
  for (size_t i = 0; i < t.size(); i++) {
    const Str& n = t[i];
    const BoneAt b = bone(p, n);
    const Vec3 end = point(p, n, i + 1 < t.size() ? s.where(t[i + 1]) : s.where(n).clone().multiplyScalar(2).sub(s.where(t[0])));
    const double l = either(end.distanceTo(b.p), 1), low = (0.016 - b.p.y) / l, y = (end.y - b.p.y) / l;
    if (y >= low) continue;
    const Quat up = bone(p, before(p, n)).q;
    const Vec3 d = end.clone().sub(b.p).setY(0).normalize(), axis = Vec3().crossVectors(d, Y).normalize();
    const Quat q = turnOf(axis, (asin(clamp(low, -1, 1)) - asin(clamp(y, -1, 1))) / D);
    p.turns.set(n, up.clone().invert().multiply(q).multiply(up).multiply(turnOn(p, n)));
  }
}

/** Where a wrist and a foot stand on the ground, on its left (1) or its right (-1). */
Vec3 palm(int s, double x = 0.165, double z = 0.17, double y = 0.017) { return Vec3(s * x, y, z); }
Vec3 sole(int s, double x = 0.118, double z = -0.165, double y = 0.013) { return Vec3(s * x, y, z); }
struct Ground {
  double x = 0, y = 0.135, z = 0, pitch = 23, roll = 0, left = 0;
  /** Where the wrists and the feet are, the left one first (none: where they stand). */
  List<Vec3> hands, feet;
  /** How much each limb is held to its place: left and right wrist, left and right foot. */
  V4 on{1, 1, 1, 1};
  /** How far the wings are shut. */
  double shut = 1;
};
/** On the ground: on the wrists before it and the feet behind, the fingers folded back along the arms, the elbows high. */
void crouch(APose& p, const Ground& o) {
  lay(p, laid(o.pitch, o.roll, o.left));
  stand(p, o.x, o.y, o.z);
  wingTo(p, FOLD, o.shut);
  for (int i = 0; i < 2; i++) {
    const auto& [name, s] = HALVES[i];
    const Str side = name;
    const double hand = o.on[i], toes = o.on[i + 2];
    if (hand > 0) {
      wrist(p, side, o.hands.empty() ? palm(s) : o.hands[i], hand, Vec3(s * 0.75, 0.8, -0.55));
      p.turn(side + "Thumb", 26 * hand, 14 * s * hand);
    }
    if (toes > 0) {
      const Vec3 f = o.feet.empty() ? sole(s) : o.feet[i];
      foot(p, side, f, laid(5 + 24 * smoothstep(0.02, 0.12, f.y), 0, -s * 24), Vec3(s, 0.9, 0.1), toes);
      p.turn(side + "Toes", -4 * toes);
    }
  }
}
struct Pace { double z, y; };
/** One foot's step at `u`: how far ahead of its middle place it is and how high, for `length` a stride. */
Pace pace(double u, double at, double down, double length, double lift) {
  const double f = u - at - floor(u - at), h = (length * down) / 2;
  if (f < down) return {h - length * f, 0};
  const double g = (f - down) / (1 - down);
  return {lerp(-h, h, g - sin(TAU * g) / TAU * 0.85), lift * sin(PI * pow(g, 0.85))};
}
struct Crawl { double low = 0, much = 1, turn = 0; const char* gait = "walk"; };
void crawl(APose& p, double u, const A& a, const Crawl& o = {}) {
  const Gait& g = a.gaits[o.gait];
  const double st = g.stride * a.L * o.much, turn = o.turn;
  // a place on the ground gone back along the stride, or round about it
  const auto gone = [&](Vec3 v, double beat, double lift) {
    const Pace s = pace(u, beat, g.down, st, lift);
    if (turn) v.applyAxisAngle(Y, (s.z / either(st, 1)) * turn * D);
    else v.add(Vec3(0, 0, s.z));
    return v.add(Vec3(0, s.y, 0));
  };
  // it rows itself along: each wrist far out and forward, the shoulder over it as it bears, the trunk swung from side to side
  const double w = wave(u - 0.36);
  crouch(p, {.x = 0.018 * w, .y = 0.133 + 0.007 * wave(2 * u + 0.1) - 0.018 * o.low, .pitch = 21 + 3 * wave(2 * u) - o.low * 6, .roll = 7 * w, .left = turn ? 0 : 7 * wave(u - 0.1),
    .hands = {gone(palm(1, 0.175 - 0.02 * max(0, w)), 0.25, 0.062), gone(palm(-1, 0.175 + 0.02 * min(0, w)), 0.75, 0.062)}, .feet = {gone(sole(1), 0, 0.036), gone(sole(-1), 0.5, 0.036)}});
  face(p, turn ? turn * 0.35 : -3 * wave(u - 0.1), 4 - 8 * o.low + 2.5 * wave(2 * u + 0.3), 3 * w);
}
/** Ears: each turned by itself. */
void ear(APose& p, char side, double turn, double back = 0, double out = 0) { p.ears({.back = back, .out = out, .turn = turn}, side); }
/** How it hangs when nothing is the matter: in its wings, the head out at the bottom. */
void cloak(APose& p, const Hang& o) {
  hang(p, o);
  wingTo(p, WRAP, 1);
  if (o.puff) {
    bend(p, "Arm", {.up = -5 * o.puff});
    bend(p, "Forearm", {.up = 4 * o.puff});
  }
  if (o.open) wingTo(p, SPREAD, o.open);
  face(p, o.left, o.up, o.tilt, 1, true);
}
/** Where the root is as it hangs, `swing` away from straight down. */
Vec3 swung(const APose& p, double swing) {
  const double r = legs(p.skel) * 0.965 + 0.115;
  return Vec3(0, geoOf(p.skel).perch - r * cos(swing * D), r * sin(swing * D));
}
/** The mouth, in the world. */
Vec3 mouth(const APose& p, double on) { return point(p, "Head", geoOf(p.skel).h(0, 0.018, 0.15 + on)); }
/** Squeaks: the mouth thrown open so many times, for so long. */
double squeaks(double t, const List<double>& at, double len) {
  double m = 0;
  for (double a : at) m = max(m, hold(t, a, a + len * 0.25, a + len * 0.55, a + len));
  return m;
}
struct Cry { double open = 34, push = 1; bool nose = false; double wings = 0.1, shiver = 0; };
/** A voice: the moments it cries at, how long each cry is, and how. */
AnimalClip call(const Str& label, double length, const List<double>& at, double len, const Cry& o = {}) {
  return clip(label, "voice", length, false, [=](APose& p, double t) {
    // it draws in, throws its head at every cry, and turns an ear to what comes back
    const double k = hold(t, 0, 0.35, length - 0.6, length - 0.05), s = squeaks(t, at, len), sway = 20 * k * sin((TAU * (t - 0.3)) / (length * 0.62));
    cloak(p, {.swing = 9 * k * o.push + 3 * s, .turn = 0.4 * sway, .bow = 12 * k, .open = o.wings * k * (0.75 + 0.25 * s), .left = sway + o.shiver * wave(t * 9) * s, .up = -4 * k + 8 * s * o.push, .tilt = 4 * wave(t * 0.9) * k});
    p.jaw(o.nose ? 3 * s : o.open * s);
    p.turn("Tongue", o.nose ? 0 : -10 * s);
    ear(p, 'L', k * (16 * wave(t * 1.35) + 6), k * (-12 + 9 * wave(t * 1.8)));
    ear(p, 'R', k * (16 * wave(t * 1.35 + 0.31) - 6), k * (-12 + 9 * wave(t * 1.8 + 0.31)));
    p.blink(blinks(t, length * 0.55) + 0.2 * s);
  }, {.marks = {{"call", at[0]}}});
}
/** It goes down on its back with its wings let go, and one of them settles last. */
void died(APose& p, double t) {
  const double s = hold(t, 0.05, 0.3, 0.4, 0.7), r = ramp(t, 0.4, 1.15), l = ramp(t, 0.55, 0.9), f = ramp(t, 1.0, 1.7), d = 1 - r, e = ring(t - 1.15, 2.6, 0.7) * smoothstep(1.1, 1.2, t);
  crouch(p, {.x = 0.05 * r, .y = keys(t, {{0, 0.135}, {0.35, 0.18}, {0.5, 0.232}, {0.65, 0.252}, {0.85, 0.2}, {1.12, 0.108}, {1.3, 0.104}}) + 0.004 * e, .pitch = lerp(23 + 18 * s, 2, r), .roll = 176 * r,
    .feet = {sole(1, 0.118, -0.165, 0.013 + 0.12 * ramp(t, 0.45, 0.8)), sole(-1, 0.118, -0.165, 0.013 + 0.14 * ramp(t, 0.42, 0.75))}, .on = {clamp(1 - 3 * r, 0, 1), clamp(1 - 2 * r, 0, 1), 1 - ramp(t, 0.6, 0.9), 1 - ramp(t, 0.7, 1.05)}, .shut = lerp(1, 0.36, r)});
  bend(p, "Arm", {.up = lerp(0, 10, f) - 26 * hold(t, 0.5, 0.8, 1.0, 1.5) + 3 * e, .back = 16 * r}, 'L');
  bend(p, "Arm", {.up = lerp(0, 10, ramp(t, 1.2, 2.1)) - 40 * hold(t, 0.5, 0.8, 1.2, 2.0), .back = 6 * r}, 'R');
  for (const auto& [side, g] : HALVES) { const Str q = side; p.turn(q + "Thigh", -34 * l, 0, 6 * g * l).turn(q + "Shin", 40 * l).turn(q + "Toes", -46 * l); }
  p.turn("Neck1", 12 * r, 10 * r).turn("Head", 24 * r, 30 * r, 0);
  if (d > 0) face(p, 0, 4 + 14 * s, 0, d);
  p.jaw(22 * s + 9 * ramp(t, 1.0, 1.5));
  p.turn("Tongue", 6 * r);
  p.ears({.back = 26 * s + 20 * r, .out = 10 * r});
  p.blink(max(ramp(t, 0.9, 1.6), 0.5 * s));
}
/** Under every clip: where no branch is wanted, it is not there (it lies outside the body as soon as that moves); and the tail stays off the ground. */
AnimalClip held(const AnimalClip& c) {
  return c.with({.fn = [was = c.fn](APose& p, double t, double u, const A& a) {
    bough(p, 0);
    p.through = true;
    was(p, t, u, a);
    trail(p);
  }});
}
Clips clips() {
  Clips own{
    {"Idle", clip("Hang about", "stand", 11, true, [](APose& p, double t, double u) {
      // it breathes, sways as the branch does, looks out over its wrists, and an ear goes round
      const double l = hold(t, 3.2, 3.6, 5.0, 5.5), r = hold(t, 7.2, 7.6, 8.6, 9.1), e = hold(t, 1.4, 1.55, 1.9, 2.1), e2 = hold(t, 6.0, 6.12, 6.3, 6.45) + hold(t, 6.6, 6.7, 6.8, 6.95), h = hold(t, 9.4, 9.6, 9.75, 10.2);
      cloak(p, {.swing = 1.5 * wave(u * 2) - 5 * h, .side = 1.4 * wave(u), .turn = 4 * (l - r), .open = 0.05 * h, .left = 26 * l - 22 * r, .up = 7 * l - 4 * r + 1.4 * wave(u * 3), .tilt = 9 * l - 6 * r, .puff = 0.5 + 0.5 * wave(u * 3) + 2 * h});
      ear(p, 'L', 30 * e - 10 * l, -8 * e2);
      ear(p, 'R', -24 * e2 + 8 * r, -10 * e);
      p.blink(blinks(t, 0.9, 3.35, 5.2, 7.4, 9.9));
    })},
    {"Stand", clip("Stand on its wrists", "stand", 6, true, [](APose& p, double t, double u) {
      const double b = wave(u * 3), l = hold(t, 2.0, 2.3, 3.2, 3.6) - hold(t, 4.0, 4.3, 5.0, 5.5);
      crouch(p, {.x = 0.008 * wave(u), .y = 0.135 + 0.003 * b, .pitch = 23 + 1.2 * b, .roll = 1.5 * wave(u)});
      face(p, 24 * l, 3 + 1.5 * b + 5 * abs(l), -7 * l);
      ear(p, 'L', 18 * hold(t, 0.9, 1.05, 1.3, 1.5));
      ear(p, 'R', -20 * hold(t, 3.6, 3.75, 4.0, 4.2));
      p.blink(blinks(t, 1.2, 3.4, 5.3));
    })},
    {"LookAround", clip("Look about", "stand", 6.5, false, [](APose& p, double t) {
      // the head goes first, then the whole of it turns on its toes
      const double l = keys(t, {{0.2, 0}, {0.8, 1}, {2.1, 1}, {3.0, -1}, {4.6, -1}, {5.6, 0}}), b = keys(t, {{0.5, 0}, {1.2, 1}, {2.4, 1}, {3.4, -1}, {4.8, -1}, {6.0, 0}}), k = hold(t, 0, 0.6, 5.4, 6.3), n = hold(t, 1.2, 1.4, 1.7, 1.9) - hold(t, 3.6, 3.8, 4.1, 4.3);
      cloak(p, {.swing = 3 * k, .turn = 26 * b, .open = 0.07 * k, .left = 58 * l + 5 * n, .up = 9 * k + 4 * n, .tilt = 11 * l});
      ear(p, 'L', 14 * l + 16 * n, -8 * k);
      ear(p, 'R', 14 * l - 12 * n, -8 * k);
      p.look(8 * n, 0);
      p.blink(blinks(t, 0.35, 2.5, 5.2));
    })},
    {"Alert", clip("Listen", "stand", 4, true, [](APose& p, double t, double u) {
      // quite still, and the ears are not
      cloak(p, {.swing = 6 + 0.6 * wave(u), .bow = 10, .open = 0.1, .left = 5 * wave(u), .up = 10, .tilt = 8 * wave(u + 0.1)});
      ear(p, 'L', 24 * wave(u * 3), -16 + 8 * wave(u * 2));
      ear(p, 'R', 24 * wave(u * 3 + 0.34), -16 + 8 * wave(u * 2 + 0.4));
      p.blink(blinks(t, 2.6));
    })},
    {"Walk", clip("Crawl", "move", "walk", true, [](APose& p, double, double u, const A& a) { crawl(p, u, a); })},
    {"WalkBack", clip("Crawl backward", "move", "walk", true, [](APose& p, double, double u, const A& a) { crawl(p, 1 - u, a, {.much = 0.8}); }, {.speed = -0.05})},
    {"Sneak", clip("Creep", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      crawl(p, u, a, {.low = 1, .gait = "stalk"});
      ear(p, 'L', 8 * wave(u), 24);
      ear(p, 'R', 8 * wave(u), 24);
    })},
    {"Run", clip("Bound on its wrists", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      // a vampire's gait: it is thrown over its feet by its arms, lands on them, and swings the arms on for the next
      const auto& g = a.gaits["gallop"];
      const double st = g.stride * a.L, air = 0.4, off = 0.31, down = off + air, f = clamp((u - off) / air, 0, 1), arc = 4 * f * (1 - f), y = (9.81 * pow(g.time * air, 2)) / 8 * a.L * arc, press = 0.5 + 0.5 * cos(TAU * (u - 0.1)), arms = pulse(u, 0.52, 0.42);
      // where the hands are, and the feet, whose round begins later: on the ground they go back as it does
      const double hz = u < off ? 0.155 - st * u : keys(u, {{off, 0.155 - st * off}, {0.44, -0.1}, {0.8, 0.22}, {0.93, 0.2}, {1, 0.155}}), hy = u < off ? 0 : 0.1 * sin(PI * smoothstep(off, 1, u));
      const double v = u < 0.45 ? u + 1 : u;
      const bool stands = v >= down && v < down + 0.31;
      const double fz = stands ? -0.075 - st * (v - down - 0.12) : keys(v, {{0.45, -0.24}, {down, -0.075 + st * 0.12}, {down + 0.31, -0.075 - st * 0.19}, {1.15, -0.3}, {1.45, -0.24}}), fy = stands ? 0 : 0.012 * arc + 0.045 * pulse(u, 0.22, 0.2);
      crouch(p, {.y = 0.142 + y - 0.02 * press + 0.012 * pulse(u, 0.28, 0.14), .pitch = 20 + 15 * cos(TAU * (u - 0.34)), .hands = {palm(1, 0.16 + 0.05 * arms, hz, 0.017 + hy + y * 0.7), palm(-1, 0.16 + 0.05 * arms, hz, 0.017 + hy + y * 0.7)}, .feet = {sole(1, 0.118, fz, 0.013 + fy + y * 0.88), sole(-1, 0.118, fz, 0.013 + fy + y * 0.88)}});
      p.turn("Chest", 9 * cos(TAU * (u - 0.85)));
      face(p, 0, 4 + 4 * cos(TAU * (u - 0.5)));
      p.ears({.back = 26 + 10 * cos(TAU * (u - 0.6))});
    })},
    {"TurnLeft", clip("Turn left", "move", "walk", true, [](APose& p, double, double u, const A& a) { crawl(p, u, a, {.turn = 46}); }, {.speed = 0})},
    {"TurnRight", clip("Turn right", "move", "walk", true, [](APose& p, double, double u, const A& a) { crawl(p, u, a, {.turn = -46}); }, {.speed = 0})},
    {"Jump", clip("Leap", "move", 1.5, false, [](APose& p, double t, double, const A& a) {
      // the arms throw it: down over the wrists, up with the wings half open, and down on all four
      const double t0 = 0.42, T = 0.42, s = clamp((t - t0) / T, 0, 1), real = clamp(pow(a.leg / 0.5, 0.25), 0.55, 1.5) / a.manner.tempo.value_or(1), h = min(0.55, (9.81 * pow(T * real, 2)) / 8 / (a.leg / a.L)), y = 4 * h * s * (1 - s), up = hold(t, t0 - 0.06, t0 + 0.06, t0 + T - 0.1, t0 + T), c = hold(t, 0, 0.26, 0.32, t0 + 0.02), l = hold(t, t0 + T - 0.02, t0 + T + 0.07, t0 + T + 0.1, 1.4);
      crouch(p, {.y = 0.135 + y - 0.045 * c - 0.04 * l, .z = 0.02 * c, .pitch = 23 - 9 * c + 26 * up * (1 - s) - 6 * up * s - 6 * l, .feet = {sole(1, 0.112, -0.165 - 0.05 * up, 0.013 + y), sole(-1, 0.112, -0.165 - 0.05 * up, 0.013 + y)}, .on = {1 - up, 1 - up, 1, 1}, .shut = 1 - 0.55 * up});
      if (up) {
        bend(p, "Arm", {.up = (55 - 95 * s) * up});
        bend(p, "Hand", {.up = (20 - 40 * s) * up});
      }
      face(p, 0, 5 + 12 * up * (1 - s) - 8 * up * s - 6 * c);
      p.ears({.back = -8 * c + 28 * up});
      p.blink(blinks(t, t0 + T + 0.1));
    }, {.marks = {{"leave", 0.42}, {"land", 0.84}}})},
    {"Sleep", clip("Sleep in its wings", "rest", 6, true, [](APose& p, double, double u) {
      const double b = wave(u);
      cloak(p, {.swing = 1.2 * wave(u + 0.2), .up = -24 + 2 * b, .tilt = 5, .puff = 0.8 + 1.2 * b});
      p.turn("Chest", 4 + 1.2 * b);
      p.ears({.back = 34 + 2 * b, .out = 8});
      p.both("Ear2", -16, 0, 0);
      p.blink(1);
    })},
    {"FallAsleep", clip("Fall asleep", "rest", 5, false, [](APose& p, double t) {
      // the lids come down, open once more, and the ears go last
      const double k = keys(t, {{0.2, 0}, {1.5, 0.55}, {2.0, 0.3}, {3.8, 1}}), e = ramp(t, 2.6, 4.7), lid = keys(t, {{0.2, 0}, {1.3, 0.85}, {1.75, 0.35}, {2.3, 0.5}, {3.1, 1}});
      cloak(p, {.swing = lerp(0, 1.2 * wave(0.2), k), .up = -24 * k + 6 * hold(t, 1.5, 1.8, 2.0, 2.6), .tilt = 5 * k, .puff = lerp(0.5, 0.8, k) + 1.6 * hold(t, 1.4, 2.1, 2.3, 3.2)});
      p.turn("Chest", 4 * k);
      p.ears({.back = 34 * e, .out = 8 * e});
      p.both("Ear2", -16 * e, 0, 0);
      p.blink(lid);
    }, {.into = "Sleep"})},
    {"Eat", clip("Chew something it caught", "eat", 2.2, true, [](APose& p, double t, double u) {
      const double c = 0.5 + 0.5 * wave(u * 8 - 0.25);
      cloak(p, {.swing = 5, .bow = 12, .open = 0.06, .left = 6 * wave(u), .up = 4 + 2.5 * wave(u * 4), .tilt = 7 * wave(u)});
      p.jaw(17 * c);
      p.turn("Tongue", 8 * c);
      ear(p, 'L', 6 * wave(u * 2));
      ear(p, 'R', 6 * wave(u * 2 + 0.3));
      p.blink(blinks(t, 0.8) + 0.25);
    })},
    {"EatFruit", clip("Eat a fruit", "eat", 7, false, [](APose& p, double t) {
      // held before its mouth by both thumbs, turned, bitten, looked at
      const double k = hold(t, 0.1, 0.9, 6.1, 6.9), bite = squeaks(t, {1.4, 2.0, 3.5, 4.1}, 0.42), chew = (hold(t, 2.4, 2.55, 3.1, 3.3) + hold(t, 4.5, 4.7, 5.9, 6.1)) * (0.5 + 0.5 * wave(t * 3.2)), look = hold(t, 2.5, 2.7, 3.0, 3.3);
      cloak(p, {.swing = 7 * k, .bow = 16 * k, .left = 5 * wave(t * 0.4) * k, .up = 7 * k - 5 * bite + 5 * look, .tilt = 8 * look});
      Vec3 m = mouth(p, 0.05 - 0.028 * bite);
      const Quat q = turnOf(X, 180 + 26 * bite + 30 * wave(t * 0.14)).multiply(turnOf(Y, 70 * ramp(t, 2.6, 3.3)));
      m.y += 0.012;
      prop(p, "Fruit", m, 0.92 * k, q);
      for (const auto& [side, s] : HALVES) wrist(p, side, m.clone().add(Vec3(0.07 * s, 0.052, -0.012)), smoothstep(0, 1, k), Vec3(0.9 * s, -0.1, -0.35));
      p.jaw(30 * bite + 13 * chew);
      p.ears({.back = 12 * bite});
      p.blink(blinks(t, 0.5, 5.2) + 0.5 * bite);
    }, {.marks = {{"bite", 1.5}}})},
    {"Drink", clip("Drink", "eat", 3.2, true, [](APose& p, double t, double u) {
      const double l = 0.5 + 0.5 * wave(u * 8), up = hold(t, 2.2, 2.45, 2.75, 3.1);
      crouch(p, {.y = 0.112 + 0.016 * up, .z = -0.02, .pitch = 5 + 13 * up});
      face(p, 0, -46 + 58 * up);
      p.jaw(13 * (1 - up) + 5 * up * l);
      p.turn("Tongue", (16 * l + 6) * (1 - up));
      p.scales.set("Tongue", {1, 1, 1 + 0.55 * l * (1 - up)});
      p.ears({.back = 10 * (1 - up)});
      p.blink(blinks(t, 2.6));
    })},
    {"Sniff", clip("Sniff", "eat", 3, true, [](APose& p, double t, double u) {
      crouch(p, {.x = 0.02 * wave(u), .y = 0.12, .pitch = 12, .roll = 3 * wave(u)});
      face(p, 24 * wave(u), -24 + 6 * wave(u * 2) + 1.6 * wave(u * 12), 6 * wave(u));
      ear(p, 'L', 10 * wave(u * 2), -8);
      ear(p, 'R', 10 * wave(u * 2 + 0.4), -8);
      p.jaw(1.6 + 1.6 * wave(u * 12));
      p.blink(blinks(t, 1.5));
    })},
    {"Call", call("Squeak", 3.6, {0.55, 0.78, 1.01, 1.55, 1.78, 2.01, 2.24}, 0.2)},
    {"Yawn", clip("Yawn", "rest", 3.2, false, [](APose& p, double t) {
      const double k = hold(t, 0.2, 1.0, 1.7, 2.3), w = hold(t, 0.5, 1.3, 2.0, 2.9), c = hold(t, 2.3, 2.45, 2.5, 2.65) + hold(t, 2.7, 2.82, 2.86, 3.0);
      cloak(p, {.swing = 4 * k, .bow = -10 * k, .open = 0.13 * w, .up = 14 * k, .tilt = 9 * w, .puff = 2 * k});
      p.jaw(48 * k + 8 * c);
      p.turn("Tongue", -14 * k);
      p.scales.set("Tongue", {1, 1, 1 + 0.35 * k});
      p.ears({.back = 34 * k, .out = 8 * k});
      p.blink(max(k, blinks(t, 2.75)));
    })},
    {"Happy", clip("Swing for joy", "feel", 3.2, true, [](APose& p, double t, double u) {
      // to and fro like a child on a bar, the wings let go at each end of it
      const double s = wave(u * 2), e = abs(wave(u * 2)), c = wave(u * 2 + 0.25);
      cloak(p, {.side = 17 * s, .turn = -10 * c, .open = 0.13 + 0.14 * e, .left = 16 * c, .up = 5 + 5 * e, .tilt = -13 * s});
      p.jaw(10 + 6 * e);
      ear(p, 'L', 14 * c, -8);
      ear(p, 'R', 14 * c, -8);
      p.blink(blinks(t, 0.8, 2.4) + 0.25 * e);
    })},
    {"Scared", clip("Afraid", "feel", 2.4, true, [](APose& p, double t, double u) {
      // small, in its wings to the eyes
      const double j = 0.6 * wave(u * 26);
      cloak(p, {.swing = -4 + j * 0.4, .side = j * 0.6, .draw = 0.55, .left = 14 * wave(u) + j, .up = -7, .tilt = j, .puff = -1.5});
      p.turn("Chest", 10);
      p.ears({.back = 42 + 3 * wave(u * 6), .out = 12});
      p.look(12 * wave(u + 0.15), 6);
      p.blink(blinks(t, 0.7, 0.95));
    })},
    {"Startle", clip("Startle", "feel", 2.2, false, [](APose& p, double t) {
      // the wings fly open before it has thought, and are gathered in again
      const double j = hold(t, 0.1, 0.2, 0.42, 1.0), w = hold(t, 0.12, 0.27, 0.7, 1.7), r = ring(t - 0.2, 1.9, 1.5);
      cloak(p, {.swing = 16 * j - (t > 0.2 ? 9 * r * smoothstep(0.2, 0.5, t) : 0), .bow = 16 * j, .draw = 0.4 * j, .open = 0.5 * w, .left = 22 * hold(t, 0.8, 1.0, 1.4, 1.8), .up = 12 * j});
      bend(p, "Arm", {.up = 24 * w * (1 + 0.3 * wave(t * 3))});
      p.jaw(24 * j);
      p.ears({.back = 30 * hold(t, 0.08, 0.16, 0.3, 0.55) - 16 * hold(t, 0.4, 0.7, 1.4, 2.0)});
      p.blink(blinks(t, 0.12, 1.2));
    })},
    {"ShakeOff", clip("Shake itself", "feel", 2, false, [](APose& p, double t) {
      const double k = hold(t, 0.15, 0.4, 1.0, 1.55), s = wave(t * 4.2) * k, c = wave(t * 4.2 - 0.16) * k, d = wave(t * 4.2 - 0.32) * k;
      cloak(p, {.turn = 15 * d, .open = 0.34 * k, .left = 34 * s, .up = 4 * k, .tilt = 16 * c});
      bend(p, "Arm", {.up = 10 * d});
      p.ears({.out = 20 * k, .turn = 26 * c});
      p.blink(k);
    })},
    {"Stretch", clip("Stretch", "feel", 5.4, false, [](APose& p, double t) {
      // one wing to its last finger, then the other, then both and the back
      const double l = hold(t, 0.2, 1.1, 1.6, 2.4), r = hold(t, 1.7, 2.6, 3.0, 3.7), b = hold(t, 3.5, 4.1, 4.5, 5.2);
      cloak(p, {.side = -5 * l + 5 * r, .turn = 9 * l - 9 * r, .bow = -16 * b, .left = 18 * l - 18 * r, .up = 8 * (l + r) + 16 * b, .tilt = 7 * l - 7 * r});
      wingTo(p, SPREAD, max(l, b), 'L');
      wingTo(p, SPREAD, max(r, b), 'R');
      bend(p, "Arm", {.up = -14 * l + 18 * b, .twist = -10 * l}, 'L');
      bend(p, "Arm", {.up = -14 * r + 18 * b, .twist = -10 * r}, 'R');
      p.jaw(20 * b);
      p.ears({.back = 24 * b});
      p.blink(max(0.7 * l, 0.7 * r, b));
    })},
    {"Threaten", clip("Threaten", "fight", 2.6, true, [](APose& p, double t, double u) {
      // up on its feet with its wings held out, bigger than it is; it hisses and shoves
      const double s = pow(0.5 + 0.5 * wave(u * 2), 2), b = wave(u);
      crouch(p, {.y = 0.185 + 0.006 * wave(u * 2), .z = -0.03 + 0.03 * s, .pitch = 50 + 4 * s, .roll = 3 * b, .on = {0, 0, 1, 1}, .shut = 0.34});
      bend(p, "Arm", {.up = 26 + 5 * s, .back = 12});
      bend(p, "Hand", {.up = -14});
      face(p, 5 * b, -4 + 5 * s, 4 * b);
      p.jaw(26 + 14 * s + 1.5 * wave(u * 20));
      p.ears({.back = 34 + 8 * s, .out = 6});
      p.blink(blinks(t, 1.9));
    })},
    {"Attack", clip("Bite", "fight", 1.3, false, [](APose& p, double t) {
      const double w = hold(t, 0, 0.34, 0.4, 0.52), s = hold(t, 0.4, 0.52, 0.62, 1.1), up = hold(t, 0.16, 0.36, 0.6, 0.98);
      crouch(p, {.y = 0.135 + 0.03 * w - 0.02 * s, .z = -0.045 * w + 0.13 * s, .pitch = 23 + 22 * w - 14 * s, .on = {1 - up, 1 - up, 1, 1}, .shut = 1 - 0.38 * up});
      bend(p, "Arm", {.up = 30 * up - 34 * s * up, .back = 10 * w - 24 * s * up});
      face(p, 0, 5 * w - 6 * s, 14 * s);
      p.jaw(44 * hold(t, 0.32, 0.47, 0.52, 0.57) + 9 * hold(t, 0.57, 0.62, 0.8, 1.0));
      p.ears({.back = 40 * max(w, s)});
      p.blink(0.35 * s);
    }, {.marks = {{"bite", 0.54}}})},
    {"Hurt", clip("Hurt", "fight", 1.1, false, [](APose& p, double t) {
      const double k = hold(t, 0, 0.09, 0.2, 0.85), r = ring(t - 0.09, 4, 0.7) * smoothstep(0.05, 0.12, t);
      crouch(p, {.y = 0.135 - 0.03 * k, .z = -0.055 * k, .pitch = 23 + 9 * k, .roll = 11 * k * (0.6 + 0.4 * r)});
      face(p, 26 * k, 12 * k, 16 * k + 7 * r * k);
      p.jaw(30 * hold(t, 0.03, 0.12, 0.3, 0.6));
      p.ears({.back = 42 * k, .out = 10 * k});
      p.blink(hold(t, 0.02, 0.08, 0.4, 0.8));
    })},
    {"Die", clip("Die", "fight", 2.6, false, [](APose& p, double t) { died(p, t); }, {.into = "Dead"})},
    {"Dead", clip("Dead", "rest", 4, true, [](APose& p) { died(p, 9); })},

    {"TakeOff", clip("Let go and fly", "air", 1.75, false, [](APose& p, double t) {
      // the wings come off it, a swing back and one forward with the first beat, and it lets go, rolls over and is flying
      const double off = 0.92, v = t / BEAT, s = keys(t, {{0.12, 0}, {0.5, -14}, {off, 42}, {off + 0.001, 42}}), open = ramp(t, 0.12, 0.62);
      if (t < off) {
        hang(p, {.swing = s, .bow = -10 * ramp(t, 0.5, off)});
        wingTo(p, WRAP, 1);
        wingTo(p, SPREAD, open);
        face(p, 0, 26 * ramp(t, 0.45, off), 0, 1, true);
      } else {
        const double w = smoothstep(off, off + 0.46, t), f = (t - off) / (1.75 - off), k0 = smoothstep(-0.18, 1, 0);
        const Vec3 from = swung(p, 42), to = Vec3(0, HIGH - 0.025 * sin(TAU * mod(1.75 / BEAT, 1)), 0);
        const Vec3 pos = Vec3().lerpVectors(from, to, (smoothstep(-0.18, 1, f) - k0) / (1 - k0)).add(Vec3(0, 0.1 * sin(PI * f), 0));
        lay(p, laid(keys(t, {{off, -48}, {off + 0.3, -4}, {off + 0.55, 16}, {1.75, 6}}), 180 * (1 - w)));
        stand(p, pos.x, pos.y, pos.z);
        face(p, 0, lerp(26, 0, w), 180 * (1 - w), 1);
        bough(p, 1 - ramp(t, off + 0.2, off + 0.6));
        for (const Str q : {"Left", "Right"}) p.turn(q + "Toes", -48 * (1 - w));
        p.turn("Tail1", -62 * (1 - w)).turn("Tail2", -70 * (1 - w));
        paddle(p, v, w);
      }
      beat(p, v + 0.17, {.amp = 52, .mid = 8}, ramp(t, 0.4, 0.75));
      p.ears({.back = 16 * ramp(t, 0.6, 1.0)});
    }, {.into = "Fly", .marks = {{"leave", 0.92}}})},
    {"Fly", clip("Fly", "air", BEAT, true, [](APose& p, double, double u) {
      fly(p, {.y = HIGH - 0.025 * wave(u), .pitch = 7 + 3 * wave(u + 0.1)});
      beat(p, u);
      paddle(p, u);
      p.ears({.back = 16});
    }, {.speed = 3.5})},
    {"Glide", clip("Glide", "air", 5, true, [](APose& p, double t, double u) {
      const double s = wave(u), c = wave(u * 2 + 0.1);
      fly(p, {.x = 0.05 * wave(u - 0.25), .y = HIGH + 0.02 * c, .pitch = 5 + 2 * c, .roll = 11 * s, .left = 4 * wave(u - 0.12), .look = 3 * s});
      bend(p, "Arm", {.up = 9 + 3 * c, .twist = 3 * s});
      bend(p, "Hand", {.up = 7 + 3 * wave(u * 2 - 0.05)});
      for (const Str n : {"F3b", "F4b", "F5b"}) bend(p, n, {.up = 7 + 2.5 * wave(u * 6)});
      wingTo(p, FOLD, 0.05 + 0.05 * s, 'L');
      wingTo(p, FOLD, 0.05 - 0.05 * s, 'R');
      paddle(p, u * 2, 0.5);
      p.ears({.back = 14});
      p.blink(blinks(t, 2.2));
    }, {.speed = 3.2})},
    {"Flutter", clip("Flutter on the spot", "air", BEAT * 4, true, [](APose& p, double t, double u) {
      // stood up in the air, the wings beating to the front and back
      const double v = mod(u * 4, 1), s = wave(u);
      fly(p, {.x = 0.045 * s, .y = HIGH - 0.03 * wave(v) + 0.02 * wave(u), .pitch = 56 + 4 * wave(v), .roll = -5 * wave(u + 0.2), .left = 8 * wave(u - 0.1), .look = 10 * s, .head = 2});
      beat(p, v, {.amp = 58, .mid = 2, .fold = 0.46, .sweep = 6});
      paddle(p, v, 0.6);
      for (const Str q : {"Left", "Right"}) p.turn(q + "Thigh", -22);
      ear(p, 'L', 14 * wave(u * 2), -6);
      ear(p, 'R', 14 * wave(u * 2 + 0.3), -6);
      p.blink(blinks(t, 0.7));
    })},
    {"Bank", clip("Turn on a wing tip", "air", BEAT * 8, false, [](APose& p, double t) {
      const double v = t / BEAT, k = hold(t, 0.15, 0.7, 1.5, 2.15);
      fly(p, {.x = 0.08 * k, .y = HIGH - 0.025 * wave(v) + 0.05 * k, .pitch = 7 + 3 * wave(v + 0.1) + 10 * k, .roll = 62 * k, .left = 0, .look = 26 * k, .tilt = 24 * k});
      beat(p, v, {.amp = lerp(50, 36, k), .mid = lerp(8, 2, k)});
      wingTo(p, FOLD, 0.2 * k, 'R');
      paddle(p, v);
      p.ears({.back = 16});
    }, {.speed = 3.5, .into = "Fly"})},
    {"Loop", clip("Loop the loop", "air", BEAT * 7, false, [](APose& p, double t) {
      // it gathers speed, pulls up and over, and comes out where it went in
      const double T = BEAT * 7, v = t / BEAT, f = clamp((t - 0.38) / (T - 0.75), 0, 1), g = f - (sin(TAU * f) / TAU) * 0.45, q = 360 * g, r = 0.36, dive = hold(t, 0, 0.3, 0.36, 0.6), k = hold(t, 0.3, 0.6, T - 0.55, T - 0.2);
      lay(p, laid(q + 7 * (1 - k) - 14 * dive + 3 * wave(v + 0.1) * (1 - k)));
      stand(p, 0, HIGH - 0.025 * wave(v) - 0.05 * dive + r * (1 - cos(q * D)), r * sin(q * D) * 0.8);
      p.turn("Chest", -8 * k).turn("Neck1", -14 - 6 * k).turn("Head", -21 - 6 * k);
      beat(p, v, {.amp = lerp(50, 26, k), .mid = lerp(8, 14, k), .fold = lerp(0.4, 0.22, k)});
      paddle(p, v, 1 - k);
      p.ears({.back = 16 + 16 * k});
    }, {.speed = 3.5, .into = "Fly"})},
    {"CatchMoth", clip("Catch a moth", "air", BEAT * 9, false, [](APose& p, double t) {
      // it hears it, turns on it, scoops it out of the air with a wing and has it in its mouth
      const double T = BEAT * 9, v = t / BEAT, at = 1.55, near = hold(t, 0.9, at, at + 0.1, at + 0.75), k = hold(t, 0.3, 0.9, at + 0.1, at + 0.8), scoop = hold(t, at - 0.3, at - 0.06, at + 0.05, at + 0.35), side = 16 * k * wave(t * 0.75);
      fly(p, {.x = 0.05 * k * wave(t * 0.75), .y = HIGH - 0.025 * wave(v) + 0.05 * near, .z = 0.13 * near, .pitch = 7 + 3 * wave(v + 0.1) + 30 * k, .roll = -14 * scoop + 0.5 * side, .look = side, .head = 12 * k});
      beat(p, v, {.amp = lerp(50, 60, k), .mid = 8});
      bend(p, "Arm", {.up = -12 * scoop, .back = -34 * scoop}, 'L');
      bend(p, "Hand", {.up = -34 * scoop}, 'L');
      paddle(p, v, 1 - k);
      const Vec3 m = mouth(p, 0.012);
      const Vec3 way = Vec3(0.16 * wave(t * 0.9) - 0.05, HIGH + 0.2 + 0.07 * wave(t * 1.7), 0.62 + 0.06 * wave(t * 2.3)).lerp(m, smoothstep(at - 0.34, at, t));
      prop(p, "Moth", way, 1.8 * hold(t, 0, 0.3, at + 0.02, at + 0.07), turnOf(Y, 200 + 60 * wave(t * 1.1)).multiply(turnOf(X, -20)).multiply(turnOf(Z, 26 * wave(t * 9))));
      p.jaw(32 * hold(t, at - 0.24, at - 0.06, at - 0.02, at + 0.04) + 15 * hold(t, at + 0.12, at + 0.2, T - 0.4, T - 0.1) * (0.5 + 0.5 * wave(t * 5)));
      p.ears({.back = 16 - 26 * k});
      p.blink(0.4 * scoop);
    }, {.speed = 3, .into = "Fly", .marks = {{"bite", 1.55}}})},
    {"Land", clip("Land on the branch", "air", 2.6, false, [](APose& p, double t) {
      // it brakes, turns over under the branch and throws its feet up at it; then it swings out and puts its wings on
      const double grab = 0.95, v = t / BEAT, from = 58, s = from * ring(t - grab, 1.25, 1.7), w = smoothstep(0.42, grab - 0.02, t), shut = ramp(t, 1.35, 2.35);
      if (t < grab) {
        const double k = smoothstep(0.2, grab, t);
        lay(p, laid(keys(t, {{0, 7}, {0.4, 30}, {grab, -90 + from}}), 180 * w));
        const Vec3 q = Vec3(0, HIGH - 0.025 * wave(v), 0).lerp(swung(p, from), k);
        stand(p, q.x, q.y, q.z);
        face(p, 0, 8 * k, 180 * w, 1);
        bough(p, ramp(t, 0.1, 0.5));
        for (const auto& [side, s] : HALVES) {
          foot(p, side, Vec3(-s * 0.042, geoOf(p.skel).perch - 0.004, -0.012), turnOf(X, -from * 0.4).multiply(laid(-90, 180)), Vec3(-s * 0.5, 0, -1), smoothstep(grab - 0.22, grab, t));
          p.turn(Str(side) + "Toes", -48 * w);
        }
        p.turn("Tail1", -62 * w).turn("Tail2", -70 * w);
      } else {
        hang(p, {.swing = s});
        wingTo(p, WRAP, shut);
        face(p, 0, lerp(8 * (1 - shut), 0, shut), 0, 1, true);
      }
      beat(p, v, {.amp = 56}, 1 - ramp(t, grab - 0.1, grab + 0.4));
      if (t > grab) bend(p, "Arm", {.up = 20 * hold(t, grab, grab + 0.25, 1.4, 2.0)});
      p.ears({.back = 16 * (1 - ramp(t, 1.2, 1.8))});
      p.blink(blinks(t, 1.1, 2.3));
    }, {.into = "Idle", .marks = {{"land", 0.95}}})},
    {"TouchDown", clip("Land on the ground", "air", 1.7, false, [](APose& p, double t) {
      const double v = t / BEAT, on = 1.0, k = ramp(t, on - 0.32, on - 0.04), y = keys(t, {{0, HIGH}, {0.35, 0.8}, {0.8, 0.4}, {on, 0.185}, {on + 0.12, 0.125}, {on + 0.4, 0.135}}), up = hold(t, 0.1, 0.55, 0.85, on + 0.12), shut = ramp(t, on, on + 0.45);
      crouch(p, {.y = y - 0.02 * wave(v) * (1 - k), .pitch = lerp(7, 23, ramp(t, 0.6, on)) + 36 * up, .feet = {sole(1, 0.118, -0.165, 0.013 + max(0, y - 0.2) * 0.9), sole(-1, 0.118, -0.165, 0.013 + max(0, y - 0.2) * 0.9)}, .on = {shut, shut, k, k}, .shut = shut});
      face(p, 0, 4 * k - 10 * up);
      beat(p, v, {.amp = 58, .sweep = 4}, 1 - ramp(t, on - 0.1, on + 0.2));
      paddle(p, v, 1 - k);
      p.ears({.back = 14 * (1 - k)});
      p.blink(blinks(t, on + 0.05));
    }, {.into = "Stand", .marks = {{"land", 1.0}}})},
    {"Launch", clip("Fly up from the ground", "air", 1.5, false, [](APose& p, double t) {
      // it presses itself up off its wrists, and the first beat begins over its head
      const double off = 0.42, v = (t - 1.5) / BEAT, c = hold(t, 0, 0.28, 0.33, off), up = ramp(t, off - 0.06, off + 0.12), y = keys(t, {{0, 0.135}, {0.3, 0.1}, {off, 0.17}, {off + 0.2, 0.45}, {1.1, 0.88}, {1.5, HIGH}});
      crouch(p, {.y = y - 0.025 * wave(v) * ramp(t, 0.9, 1.4), .pitch = keys(t, {{0, 23}, {0.3, 13}, {off, 40}, {0.8, 48}, {1.5, 7}}), .feet = {sole(1, 0.11, -0.165, 0.013 + max(0, y - 0.2)), sole(-1, 0.11, -0.165, 0.013 + max(0, y - 0.2))}, .on = {1 - up, 1 - up, 1 - ramp(t, off + 0.1, off + 0.4), 1 - ramp(t, off + 0.1, off + 0.4)}, .shut = 1 - ramp(t, off - 0.04, off + 0.2)});
      beat(p, v, {.amp = lerp(62, 50, ramp(t, 1, 1.5))}, up);
      face(p, 0, 4 - 8 * c + 10 * hold(t, off, 0.6, 0.8, 1.3));
      paddle(p, v, ramp(t, 0.8, 1.4));
      p.ears({.back = lerp(-8 * c, 16, up)});
    }, {.into = "Fly", .marks = {{"leave", 0.42}}})},

    {"Unwrap", clip("Open its cloak", "tricks", 4.4, false, [](APose& p, double t) {
      // slowly, a finger at a time, and all of it held out; then it is thrown shut
      const double k = keys(t, {{0.2, 0}, {0.8, 0.16}, {1.7, 1}, {2.9, 1}, {3.15, 1.0}, {3.6, 0}}), f = hold(t, 1.7, 1.9, 2.7, 3.0), h = wave(t * 1.4) * f;
      cloak(p, {.swing = 5 * k, .bow = -9 * k, .open = k * 0.97, .left = 14 * hold(t, 2.0, 2.2, 2.6, 2.9), .up = 10 * k, .tilt = 6 * k});
      bend(p, "Arm", {.up = 14 * k + 5 * h, .twist = -6 * k});
      bend(p, "Hand", {.up = 8 * k + 7 * h});
      for (const Str n : {"F3b", "F4b", "F5b"}) bend(p, n, {.up = 8 * k + 6 * wave(t * 1.4 - 0.15) * f});
      p.jaw(12 * hold(t, 1.8, 2.0, 2.6, 2.9));
      p.ears({.back = -8 * k, .turn = 6 * h});
      p.blink(blinks(t, 0.6, 3.6) + 0.3 * hold(t, 2.0, 2.2, 2.6, 2.8));
    })},
    {"GroomWing", clip("Wash a wing", "tricks", 6, false, [](APose& p, double t) {
      // the left wing drawn across its face, licked along the bone, and a wipe over the ear with the wrist
      const double k = hold(t, 0.2, 1.0, 3.6, 4.2), l = k * (0.5 + 0.5 * wave(t * 2.4)), slide = ramp(t, 1.1, 3.5), w = hold(t, 4.0, 4.4, 5.2, 5.7), wipe = wave(t * 1.9) * w;
      cloak(p, {.swing = 4 * k, .bow = 14 * k, .open = 0.05 * k, .left = 14 * k + 12 * w, .up = 4 * k - 14 * w + 6 * l, .tilt = 12 * k - 10 * w});
      wingTo(p, SPREAD, 0.22 * k, 'L', FINGERS);
      const Vec3 m = mouth(p, 0.03);
      wrist(p, "Left", m.clone().add(Vec3(lerp(-0.035, 0.05, slide), lerp(0.03, 0.09, slide), 0.012 + 0.008 * l)), 0.96 * k, Vec3(1, 0.5, 0.2));
      Vec3 e = point(p, "Head", geoOf(p.skel).h(0.075, 0.09 + 0.035 * wipe, 0.075));
      wrist(p, "Left", e.add(Vec3(0.02, 0.0, 0.02)), 0.96 * w, Vec3(1, 0.7, 0));
      p.jaw(11 * l);
      p.turn("Tongue", -6 * l);
      p.scales.set("Tongue", {1, 1, 1 + 0.6 * l});
      ear(p, 'L', 0, 26 * w + 12 * wipe, 14 * w);
      p.blink(max(0.55 * k, w));
    })},
    {"Fan", clip("Fan itself", "tricks", 3.6, true, [](APose& p, double t, double u) {
      // too warm: one wing let down and waved, the other kept on
      const double s = wave(u * 4), c = wave(u * 4 - 0.14);
      cloak(p, {.side = -3, .turn = 6 + 2 * s, .bow = -4, .left = 16, .up = 7, .tilt = 7});
      wingTo(p, SPREAD, 0.8, 'L');
      bend(p, "Arm", {.up = -26 + 18 * s, .twist = -8}, 'L');
      bend(p, "Hand", {.up = 12 * c}, 'L');
      for (const Str n : {"F3b", "F4b", "F5b"}) bend(p, n, {.up = 12 * wave(u * 4 - 0.26)}, 'L');
      p.jaw(9 + 3 * wave(u * 8));
      p.turn("Tongue", 5);
      ear(p, 'L', 6 * s);
      ear(p, 'R', 4 * s);
      p.blink(0.35 + blinks(t, 1.9));
    })},
    {"CrawlUp", clip("Climb a wall", "tricks", "stalk", true, [](APose& p, double, double u, const A& a) {
      // straight up, hand over hand, by the thumbs and the toes; the wall is before it
      const auto& g = a.gaits["stalk"];
      const double w = wave(u - 0.36), wall = 0.075, y0 = 0.36;
      lay(p, laid(82 + 3 * wave(2 * u), 7 * w, 0));
      stand(p, 0.012 * w, y0, -0.035);
      wingTo(p, FOLD, 1);
      for (const auto& [name, s] : HALVES) {
        const Str side = name;
        const Pace f = pace(u, s > 0 ? 0.25 : 0.75, g.down, 0.2, 0.05), h = pace(u, s > 0 ? 0 : 0.5, g.down, 0.2, 0.035);
        wrist(p, side, Vec3(s * 0.16, y0 + 0.17 + f.z, wall - f.y), 1, Vec3(s, -0.4, -0.7));
        p.turn(side + "Thumb", 30);
        foot(p, side, Vec3(s * 0.12, y0 - 0.245 + h.z, wall - h.y * 0.7), laid(80), Vec3(s, 0.3, -0.5));
      }
      face(p, 12 * w, 46 + 4 * wave(2 * u), 5 * w);
      ear(p, 'L', 8 * w);
      ear(p, 'R', 8 * w);
    })},
  };
  for (auto& [name, c] : own) c = held(c);
  return own;
}

// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------------------
List<Vec3> ringOf(int n, const Fn<Vec3(double a)>& f) { return filled(n, [&](int i) { return f((double(i) / n) * TAU); }); }
/** Cloth along a line on the head, and the fur under it pressed down. */
void strapOn(Kit& k, std::string_view channel, const Edges& line, double wide, double thick, double near) {
  tape(k, channel, line, wide, thick);
  const auto nor = mapped(line, [](const Edge& e) { return e.n; });
  k.press(mapped(line, [](const Edge& e) { return e.p; }), near, {.nor = &nor, .band = true});
}
/** The strap that keeps a hat there upside down: from beside its brow band down before the ears and under the chin. */
Edges chin(Kit& k, std::string_view channel, double wide, double thick) {
  const HeadAt& h = noted<Geo>(k.traits).h;
  const Kit::Crown a = k.crown();
  List<Vec3> pts{Vec3(a.r * 0.96, a.at.y - 0.002, a.at.z), v3(h(0.075, 0.085, 0.043)), v3(h(0.09, 0.045, 0.034)), v3(h(0.062, 0.0, 0.026)), v3(h(0, -0.03, 0.018))};
  for (int i = 3; i >= 0; i--) pts.push_back(Vec3(-pts[i].x, pts[i].y, pts[i].z));
  Edges line = along(k, pts, 0.0015, 40);
  for (Edge& e : line) e.skin = k.on("Head");
  strapOn(k, channel, line, wide, thick, max(0.016, wide * 2));
  return line;
}
/** Places beside an eye, by the angle round it, on its left (1) or its right (-1). */
struct Rounds {
  V3 eye;
  double r;
  explicit Rounds(const Kit& k) : eye(noted<Geo>(k.traits).eye), r(0.0205 * noted<Geo>(k.traits).hs * k.b("eyes")) {}
  /** Which way the eye looks. */
  Vec3 way(int s) const { return Vec3(0.58 * s, 0.12, 0.8).normalize(); }
  /** `R` in radii of the eye, `l` out from its front. */
  Vec3 at(int s, double a, double R = 1, double l = 0) const {
    const Vec3 z = way(s), x = Y.clone().cross(z).normalize().multiplyScalar(s), y = Y.clone().addScaledVector(z, -z.y).normalize();
    return Vec3(eye[0] * s, eye[1], eye[2]).addScaledVector(z, r * 0.92 + l).addScaledVector(x, cos(a) * r * R).addScaledVector(y, sin(a) * r * R);
  }
};
/** A strap from beside the left eye (`a`) round the back of the head, under the ears, to beside the right one. */
Edges behind(Kit& k, std::string_view channel, const Vec3& a, const Vec3& b, double wide, double thick) {
  const HeadAt& h = noted<Geo>(k.traits).h;
  Edges line = along(k, {a, v3(h(0.084, 0.062, 0.04)), v3(h(0.088, 0.05, 0.0)), v3(h(0.05, 0.046, -0.055)), v3(h(0, 0.046, -0.07)), v3(h(-0.05, 0.046, -0.055)), v3(h(-0.088, 0.05, 0.0)), v3(h(-0.084, 0.062, 0.04)), b}, 0.002, 46);
  const int n = int(line.size()) - 1;
  for (int i = 0; i <= n; i++) {
    line[i].skin = k.on("Head");
    const int t = min(i, n - i);
    if (t < 4) line[i].p.lerp(i < n / 2.0 ? a : b, 1 - t / 4.0);
  }
  strapOn(k, channel, line, wide, thick, wide * 1.7);
  return line;
}
/** The fur that grows before a line across the trunk (`a` along it) and hangs over it, cut short there: half under a hem it would come out through the cloth. */
void trim(Kit& k, double a) {
  if (!k.fur) return;
  const Geo& g = noted<Geo>(k.traits);
  for (const Kit::Tag& t : k.tags) {
    Sink* s = t.on == "lock" && t.at ? Kit::drawnIn(*k.fur, t.sink) : nullptr;
    if (!s) continue;
    const Vec3 at = t.at;
    const double root = g.inv(at).z;
    if (root < a) continue;
    double least = root;
    Vec3 p;
    for (int i = t.from; i < t.to; i++) least = min(least, g.inv(p.fromArray(s->pos, i * 3)).z);
    if (least >= a) continue;
    const double f = max(0.12, (root - a) / (root - least));
    for (int i = t.from; i < t.to; i++) p.fromArray(s->pos, i * 3).sub(at).multiplyScalar(f).add(at).toArray(s->pos, i * 3);
  }
}

void tophat(Kit& k) {
  const Kit::Crown a = k.crown();
  const Skin s = k.on("Head");
  const double r = a.r, hh = r * 2.1 + a.dome;
  const Mat4 m = a.m.clone().multiply(Mat4().makeRotationZ(-5 * D));
  // the brim goes up at the sides
  const auto side = [&](Vec3& p) {
    const double q = hypot(p.x, p.z);
    if (q <= r * 1.15) return;
    const double f = (q - r) / (r * 0.75);
    p.x *= 1 - 0.2 * f;
    p.y += r * 0.42 * f * pow(p.x / q, 2) - r * 0.1 * f * pow(p.z / q, 2);
  };
  turned(k, "silk", {{r * 0.98, r * 0.1}, {r * 1.75, r * 0.06}, {r * 1.82, r * 0.12}, {r * 1.75, r * 0.2}, {r * 1.1, r * 0.22}, {r * 0.99, r * 0.34}, {r * 0.95, r * 0.9}, {r * 1.02, r * 1.5}, {r * 1.14, hh}, {r * 1.09, hh + r * 0.09}, {r * 0.6, hh + r * 0.05}, {0.0002, hh + r * 0.04}}, m, s, 34, side);
  turned(k, "lining", {{r * 0.99, r * 0.09}, {r * 0.9, r * 0.12}, {0.0002, r * 0.3}}, m, s, 20);
  turned(k, "band", {{r * 1.0, r * 0.26}, {r * 1.05, r * 0.3}, {r * 1.02, r * 0.72}, {r * 0.95, r * 0.76}}, m, s, 34);
  sweep(k.sink("silk"), ringOf(44, [&](double q) { Vec3 p(sin(q) * r * 1.8, r * 0.13, cos(q) * r * 1.8); side(p); return p.applyMatrix4(m); }), r * 0.075, s, {.closed = true, .cols = 7});
  bow(k, "band", Vec3(r * 1.03, r * 0.5, r * 0.14).applyMatrix4(m), Vec3(1, 0, 0.12).transformDirection(m), r * 0.62, s, {.ends = 0.7, .up = Vec3(0, 1, 0).transformDirection(m)});
  k.bead("pin", Vec3(r * 1.15, r * 0.5, r * 0.16).applyMatrix4(m), r * 0.13, s, {.rows = 6, .cols = 9});
  k.cap(a.at, r * 1.8);
  chin(k, "band", r * 0.1, 0.0022);
}
void witchhat(Kit& k) {
  const Kit::Crown a = k.crown();
  const Skin s = k.on("Head");
  const double r = a.r, hh = r * 3.9;
  const Mat4& m = a.m;
  // its point hangs over backwards, and its brim is in waves
  const auto droop = [&](Vec3& p) {
    const double f = clamp((p.y - r * 0.5) / hh, 0, 1);
    p.x += r * 1.0 * f * f + r * 0.07 * sin(f * 17);
    p.z -= r * 1.5 * f * f;
    p.y -= r * 1.5 * f * f * f;
  };
  const auto brim = [&](Vec3& p) {
    const double q = hypot(p.x, p.z);
    if (q <= r * 1.1) return;
    const double f = (q - r) / r;
    p.y += r * 0.5 * f * pow(p.x / q, 2) + r * 0.09 * f * sin(3 * atan2(p.x, p.z) + 0.6) - r * 0.14 * f;
    p.x *= 1 - 0.2 * f;
  };
  turned(k, "felt", {{r * 0.98, r * 0.1}, {r * 1.95, r * 0.09}, {r * 2.02, r * 0.15}, {r * 1.95, r * 0.21}, {r * 1.12, r * 0.25}, {r * 1.0, r * 0.4}}, m, s, 36, brim);
  turned(k, "felt", {{r * 1.0, r * 0.3}, {r * 0.98, r * 0.8}, {r * 0.9, r * 1.15}, {r * 0.78, r * 1.45}, {r * 0.74, r * 1.62}, {r * 0.6, r * 2.05}, {r * 0.45, r * 2.5}, {r * 0.4, r * 2.68}, {r * 0.26, r * 3.2}, {r * 0.12, r * 3.7}, {0.0002, hh}}, m, s, 24, droop);
  turned(k, "felt", {{r * 0.99, r * 0.1}, {r * 0.9, r * 0.13}, {0.0002, r * 0.32}}, m, s, 20);
  sweep(k.sink("felt"), ringOf(48, [&](double q) { Vec3 p(sin(q) * r * 1.98, r * 0.15, cos(q) * r * 1.98); brim(p); return p.applyMatrix4(m); }), r * 0.07, s, {.closed = true, .cols = 7});
  turned(k, "band", {{r * 1.0, r * 0.32}, {r * 1.07, r * 0.36}, {r * 1.05, r * 0.8}, {r * 0.96, r * 0.85}}, m, s, 30, droop);
  const Vec3 at = Vec3(0, r * 0.58, r * 1.09).applyMatrix4(m), n = Vec3(0, 0.05, 1).transformDirection(m);
  buckle(k, "buckle", {at, n}, r * 0.72, Vec3(1, 0, 0), s);
  k.cord("buckle", {at.clone().add(Vec3(-r * 0.32, 0, r * 0.02)), at.clone().add(Vec3(0, 0, r * 0.06)), at.clone().add(Vec3(r * 0.1, 0, r * 0.04))}, r * 0.06, s, {.cols = 6});
  // a patch, sewn on by somebody in a hurry
  const auto on = [&](double u, double v, double l) {
    const double q = 2.5 + u * 0.42, y = r * (1.35 + 0.36 * v), R = lerp(r * 0.93, r * 0.6, clamp((y - r * 1.1) / (r * 0.95), 0, 1)) + l;
    Vec3 p(sin(q) * R, y, cos(q) * R);
    droop(p);
    return p.applyMatrix4(m);
  };
  sheet(k.sink("patch"), 5, 5, [&](double u, double v, Vec3& o) { o.copy(on(u * 2 - 1, v * 2 - 1, r * 0.05)); }, [&] { return s; }, Vec3(sin(2.5), 0.3, cos(2.5)).transformDirection(m));
  for (int i = 0; i < 12; i++) {
    const int side = i / 3;
    const double t = (i % 3 - 1) * 0.62, out = side < 2 ? 1 : -1;
    const bool across = side % 2 == 0;
    const double u = across ? t : out, v = across ? out : t, du = across ? 0 : 0.3 * out, dv = across ? 0.3 * out : 0;
    k.cord("thread", {on(u - du * 0.6, v - dv * 0.6, r * 0.07), on(u, v, r * 0.1), on(u + du * 0.6, v + dv * 0.6, r * 0.05)}, r * 0.028, s, {.cols = 4});
  }
  k.cap(a.at, r * 1.9);
  chin(k, "band", r * 0.075, 0.002);
}
void watchcap(Kit& k) {
  const Kit::Crown a = k.crown();
  const Skin s = k.on("Head");
  const double r = a.r * 1.02;
  const Mat4& m = a.m;
  // the top of it is tipped up before
  const auto tip = [&](Vec3& p) {
    const double f = smoothstep(r * 0.45, r * 1.5, p.y);
    p.y += f * (p.z * 0.26 + r * 0.05);
    p.z += f * r * 0.12;
    p.x *= 1 - 0.1 * f;
  };
  turned(k, "cloth", {{r * 0.98, r * 0.06}, {r * 1.05, r * 0.1}, {r * 1.05, r * 0.62}, {r * 1.12, r * 0.74}, {r * 1.42, r * 1.12}, {r * 1.46, r * 1.2}, {r * 1.38, r * 1.3}, {r * 0.8, r * 1.38 + a.dome * 0.3}, {0.0002, r * 1.4 + a.dome * 0.3}}, m, s, 34, tip);
  sweep(k.sink("braid"), ringOf(44, [&](double q) { Vec3 p(sin(q) * r * 1.45, r * 1.2, cos(q) * r * 1.45); tip(p); return p.applyMatrix4(m); }), r * 0.05, s, {.closed = true, .cols = 6});
  turned(k, "braid", {{r * 1.04, r * 0.26}, {r * 1.09, r * 0.28}, {r * 1.09, r * 0.5}, {r * 1.04, r * 0.52}}, m, s, 34);
  // the visor: a stiff half moon that dips over the brows
  const auto visor = [&](double u, double v, double l) {
    const double q = (u - 0.5) * 2 * 1.15, R = r * (1.0 + 0.72 * v * pow(cos(q * 1.18), 0.6));
    return Vec3(sin(q) * R, r * (0.2 - 0.34 * v * pow(max(0, cos(q * 1.18)), 0.6)) + l, cos(q) * R).applyMatrix4(m);
  };
  for (int f : {1, -1}) sheet(k.sink("visor"), 5, 18, [&](double u, double v, Vec3& o) { o.copy(visor(u, v, f * r * 0.035)); }, [&] { return s; }, Vec3(0, f, 0.2 * f));
  sweep(k.sink("visor"), filled(23, [&](int i) { return visor(i / 22.0, 1, 0); }), r * 0.055, s, {.cols = 6, .caps = true});
  k.cord("braid", filled(9, [&](int i) { const double q = (i / 8.0 - 0.5) * 2.3; return Vec3(sin(q) * r * 1.12, r * (0.3 - 0.07 * cos(q)), cos(q) * r * 1.12).applyMatrix4(m); }), r * 0.055, s, {.cols = 6});
  k.sides([&](int g) { k.bead("badge", Vec3(sin(1.15) * r * 1.13 * g, r * 0.3, cos(1.15) * r * 1.13).applyMatrix4(m), r * 0.1, s, {.rows = 6, .cols = 8}); });
  // a moon on it, for the trade
  const auto moon = [&](double u, double v, double l) {
    const double q = 0.6 + u * (TAU - 1.2), R = r * 0.3, e = lerp(-1, 1, v) * r * 0.115 * pow(sin(PI * u), 0.8);
    return Vec3(cos(q) * (R * 0.8 + e), r * 0.94 + sin(q) * (R * 0.8 + e), r * 1.36 + l + 0.4 * (sin(q) * R * 0.8)).applyMatrix4(m);
  };
  for (int f : {1, -1}) sheet(k.sink("badge"), 3, 20, [&](double u, double v, Vec3& o) { o.copy(moon(u, v, f * r * 0.05 + r * 0.05 * sin(PI * v))); }, [&] { return s; }, Vec3(0, 0, f));
  k.cap();
  chin(k, "visor", r * 0.075, 0.002);
}
void helmet(Kit& k) {
  const Kit::Crown a = k.crown();
  const Skin s = k.on("Head");
  const double r = a.r * 1.12, top = max(r * 1.15, a.dome + r * 0.55);
  const Mat4& m = a.m;
  turned(k, "shell", {{r * 0.98, r * 0.02}, {r * 1.34, r * 0.04}, {r * 1.36, r * 0.1}, {r * 1.12, r * 0.17}, {r * 1.06, r * 0.3}, {r * 0.98, top * 0.55}, {r * 0.74, top * 0.84}, {r * 0.4, top * 0.97}, {0.0002, top}}, m, s, 32, [&](Vec3& p) {
    if (hypot(p.x, p.z) <= r * 1.12) return;
    p.x *= 0.9;
    p.z *= p.z > 0 ? 1.1 : 1;
  });
  // three ribs over it, and the edge
  for (double x : {-0.42, 0.0, 0.42}) k.cord("shell", filled(9, [&](int i) {
    const double q = lerp(-1.3, 1.3, i / 8.0), c = sqrt(1 - x * x);
    return Vec3(x * r, r * 0.12 + (top - r * 0.12) * cos(q) * (1 - 0.28 * x * x) + r * 0.025, sin(q) * r * 1.02 * c).applyMatrix4(m);
  }), Girth(r * 0.1, r * 0.055), s, {.cols = 7});
  sweep(k.sink("rim"), ringOf(44, [&](double q) { return Vec3(sin(q) * r * 1.36 * 0.9, r * 0.06, cos(q) * r * 1.36 * (cos(q) > 0 ? 1.1 : 1)).applyMatrix4(m); }), r * 0.06, s, {.closed = true, .cols = 6});
  turned(k, "strap", {{r * 1.03, r * 0.24}, {r * 1.1, r * 0.26}, {r * 1.09, r * 0.44}, {r * 1.0, r * 0.46}}, m, s, 32);
  // the lamp: a can on a bracket, a ring round the glass, a switch, the flex to its battery behind
  const Mat4 l = m.clone().multiply(Mat4().makeTranslation(0, r * 0.4, r * 0.98)).multiply(Mat4().makeRotationX(84 * D)).multiply(Mat4().makeScale(0.86, 0.86, 0.86));
  turned(k, "metal", {{r * 0.24, -r * 0.1}, {r * 0.3, 0}, {r * 0.34, r * 0.3}, {r * 0.46, r * 0.42}, {r * 0.48, r * 0.56}, {r * 0.4, r * 0.58}, {r * 0.38, r * 0.46}}, l, s, 22);
  turned(k, "light", {{r * 0.4, r * 0.47}, {r * 0.3, r * 0.56}, {r * 0.14, r * 0.61}, {0.0002, r * 0.62}}, l, s, 18);
  k.cord("metal", {Vec3(0, r * 0.12, -r * 0.3).applyMatrix4(l), Vec3(0, r * 0.14, -r * 0.42).applyMatrix4(l), Vec3(0, r * 0.2, -r * 0.46).applyMatrix4(l)}, r * 0.05, s, {.cols = 5});
  k.cord("rim", mapped(List<Vec3>{{r * 0.26, r * 0.5, r * 1.04}, {r * 0.8, r * 0.52, r * 0.7}, {r * 1.03, r * 0.5, 0}, {r * 0.74, r * 0.48, -r * 0.82}, {r * 0.2, r * 0.44, -r * 1.08}}, [&](const Vec3& p) { return p.clone().applyMatrix4(m); }), r * 0.045, s, {.cols = 6});
  const Vec3 b(0, r * 0.38, -r * 1.16);
  sheet(k.sink("rim"), 8, 20, [&](double u, double v, Vec3& o) {
    const double q = u * TAU, w = pow(sin(PI * clamp(v, 0.02, 0.98)), 0.35), y = cos(PI * v);
    o.set(b.x + sign(cos(q)) * pow(abs(cos(q)), 0.5) * r * 0.36 * w, b.y + y * r * 0.2, b.z + sign(sin(q)) * pow(abs(sin(q)), 0.5) * r * 0.17 * w).applyMatrix4(m);
  }, [&] { return s; }, [&](const Vec3& p) { return p.clone().sub(b.clone().applyMatrix4(m)); }, true);
  k.cap(a.at, r * 1.4);
  const Edges line = chin(k, "strap", r * 0.1, 0.0026);
  const Edge& e = line[31];
  buckle(k, "metal", {e.p.clone().addScaledVector(e.n, 0.004), e.n}, r * 0.34, line[32].p.clone().sub(line[30].p), s);
}
void headphones(Kit& k) {
  const Geo& G = noted<Geo>(k.traits);
  const HeadAt& h = G.h;
  const double hs = G.hs, z = 0.046, R = 0.031 * hs;
  const Skin s = k.on("Head");
  const Onto at = k.flesh.onto(h(0.09, 0.062, z));
  const Vec3 n = at.n.clone().setY(at.n.y * 0.3).normalize();
  const Vec3 top = k.flesh.hit(h(0, 0.08, z), {0, 1, 0.12}, 0.3).value_or(v3(h(0, 0.13, z)));
  k.sides([&](int g) {
    const Vec3 out(n.x * g, n.y, n.z), cup(at.p.x * g, at.p.y, at.p.z);
    const Mat4 m = Mat4().makeRotationFromQuaternion(Quat().setFromUnitVectors(Y, out)).setPosition(cup);
    turned(k, "pad", {{R * 0.4, -R * 0.12}, {R * 0.95, -R * 0.1}, {R * 1.12, R * 0.12}, {R * 1.08, R * 0.38}, {R * 0.9, R * 0.46}}, m, s, 24);
    turned(k, "cup", {{R * 0.98, R * 0.38}, {R * 1.0, R * 0.62}, {R * 0.86, R * 0.82}, {R * 0.5, R * 0.86}, {R * 0.46, R * 0.78}, {0.0002, R * 0.8}}, m, s, 24);
    turned(k, "metal", {{R * 0.3, R * 0.78}, {R * 0.28, R * 0.92}, {0.0002, R * 0.95}}, m, s, 14);
    // the fork that holds the cup
    k.cord("metal", {cup.clone().addScaledVector(out, R * 0.62).add(Vec3(0, R * 0.98, 0)), v3(h(0.094 * g, 0.108, z - 0.004)), v3(h(0.082 * g, 0.127, z - 0.004))}, 0.0042 * hs, s, {.cols = 6});
  });
  // the band over the crown, before the ears: hard outside, padded inside
  const auto arch = [&](double l) {
    return filled(21, [&](int i) { const double q = lerp(-1.28, 1.28, i / 20.0); return Vec3(sin(q) * (0.087 * hs + l), lerp(h(0, 0.1, 0)[1], top.y + 0.007 * hs + l, pow(max(0, cos(q)), 0.75)), h(0, 0, z - 0.004)[2]); });
  };
  sweep(k.sink("band"), arch(0.0035 * hs), Girth(0.0125 * hs, 0.0034 * hs), s, {.cols = 10, .caps = true, .up = Vec3(0, 0, 1)});
  const List<Vec3> under = arch(-0.0015 * hs);
  sweep(k.sink("pad"), List<Vec3>(under.begin() + 4, under.begin() + 17), [&](double f) { return Girth(0.0105 * hs * (0.7 + 0.3 * sin(PI * f)), 0.005 * hs); }, s, {.cols = 9, .caps = true, .up = Vec3(0, 0, 1)});
  k.press(arch(-0.006 * hs), 0.02 * hs);
}
void sleepmask(Kit& k) {
  const Rounds e(k);
  const Geo& G = noted<Geo>(k.traits);
  const double hs = G.hs, R = max(1.55, 0.034 * hs / e.r), up = 0.36;
  const Skin s = k.on("Head");
  // two cushions over the eyes that meet over the nose
  const auto half = [&](int g, double u, double v, double l) { return e.at(g, u * TAU, R * v, l + e.r * up * sqrt(max(0, 1 - v * v * 0.94)) - e.r * 0.62 * v * v); };
  k.sides([&](int g) {
    sheet(k.sink("satin"), 7, 30, [&](double u, double v, Vec3& o) { o.copy(half(g, u, max(0.01, v), 0.003)); }, [&] { return s; }, e.way(g), true);
    sweep(k.sink("edge"), ringOf(36, [&](double a) { return half(g, a / TAU, 1.0, 0.002); }), 0.0052 * hs, s, {.closed = true, .cols = 7});
    // an eye, asleep: a bow and three lashes
    const auto arc = [&](double a, double r) { return half(g, (PI * 1.5 + a) / TAU, r, 0.0048 * hs); };
    k.cord("thread", filled(9, [&](int i) { return arc(lerp(-0.95, 0.95, i / 8.0), 0.52); }), 0.0032 * hs, s, {.cols = 6});
    for (double a : {-0.8, -0.27, 0.27, 0.8}) k.cord("thread", {arc(a, 0.52), arc(a * 1.08, 0.64), arc(a * 1.22, 0.74)}, [&](double f) { return lerp(0.003, 0.0014, f) * hs; }, s, {.cols = 5});
  });
  const Vec3 inner = e.at(1, PI, 1);
  const Vec3 bridge = k.flesh.hit({0, inner.y - 0.03, inner.z}, {0, 1, 0.4}, 0.3).value_or(v3(G.h(0, 0.08, 0.1)));
  const Vec3 l = e.at(1, PI, R * 0.8, 0.002), r = e.at(-1, PI, R * 0.8, 0.002);
  Vec3 mid = l.clone().lerp(r, 0.5);
  mid.y = max(mid.y, bridge.y + 0.006);
  mid.z = max(mid.z, bridge.z + 0.003);
  sweep(k.sink("satin"), {l, l.clone().lerp(mid, 0.6), mid, r.clone().lerp(mid, 0.6), r}, Girth(0.019 * hs, 0.0055 * hs), s, {.cols = 9, .up = Vec3(0, 1, 0.4)});
  behind(k, "elastic", e.at(1, 0.05, R * 0.97, -e.r * 0.45), e.at(-1, 0.05, R * 0.97, -e.r * 0.45), 0.0085 * hs, 0.003);
}
void goggles(Kit& k) {
  const Rounds e(k);
  const double hs = noted<Geo>(k.traits).hs, R = max(1.42, 0.029 * hs / e.r);
  const Skin s = k.on("Head");
  k.sides([&](int g) {
    // a ring round the eye by its profile: [how far from the middle, how far out]
    const auto rim = [&](std::string_view channel, const List<V2>& prof) {
      const int n = int(prof.size()) - 1;
      sheet(k.sink(channel), n, 30, [&](double u, double v, Vec3& o) { const V2& q = prof[toInt(round(v * n))]; o.copy(e.at(g, u * TAU, q[0] * R, q[1] * e.r)); }, [&] { return s; }, [&](const Vec3& p) { return p.clone().sub(e.at(g, 0, 0, -0.3 * e.r)); }, true);
    };
    rim("pad", {{1.02, -1.0}, {1.22, -0.75}, {1.2, -0.3}, {1.05, -0.12}});
    rim("brass", {{1.08, -0.3}, {1.13, -0.05}, {1.12, 0.2}, {1.02, 0.3}, {0.92, 0.24}, {0.9, 0.0}});
    sheet(k.sink("lens"), 3, 24, [&](double u, double v, Vec3& o) { o.copy(e.at(g, u * TAU, 0.95 * R * max(0.01, v), (0.12 + 0.12 * (1 - v * v)) * e.r)); }, [&] { return s; }, e.way(g), true);
    for (int i = 0; i < 4; i++) k.bead("brass", e.at(g, i * 1.571 + 0.78, 1.1 * R, 0.14 * e.r), 0.0042 * hs, s, {.rows = 5, .cols = 7});
  });
  const Vec3 l = e.at(1, PI, 1.08 * R, 0.05 * e.r), r = e.at(-1, PI, 1.08 * R, 0.05 * e.r);
  Vec3 mid = l.clone().lerp(r, 0.5).add(Vec3(0, 0.004 * hs, 0.002));
  const Opt<Vec3> bridge = k.flesh.hit({0, mid.y - 0.04, mid.z}, {0, 1, 0}, 0.3);
  if (bridge && bridge->y + 0.006 > mid.y) mid.y = bridge->y + 0.006;
  k.cord("brass", {l, mid, r}, 0.0058 * hs, s, {.cols = 8});
  k.cord("brass", {l.clone().add(Vec3(0, 0.009 * hs, 0)), mid.clone().add(Vec3(0, 0.011 * hs, 0)), r.clone().add(Vec3(0, 0.009 * hs, 0))}, 0.0034 * hs, s, {.cols = 6});
  const Edges line = behind(k, "leather", e.at(1, 0.05, 1.12 * R, -0.25 * e.r), e.at(-1, 0.05, 1.12 * R, -0.25 * e.r), 0.0095 * hs, 0.0034);
  const Edge& b = line[13];
  buckle(k, "brass", {b.p.clone().addScaledVector(b.n, 0.005), b.n}, 0.021 * hs, line[14].p.clone().sub(line[12].p), s);
}
void bowtie(Kit& k) {
  const Anchor a = k.need("neck");
  const Geo& g = noted<Geo>(k.traits);
  const auto collar = k.strap("collar", a.at, a.ahead, {.wide = 0.032, .thick = 0.007, .off = 0.002, .skin = k.neckAt});
  const RingPoint& low = collar[toInt(round(double(collar.size()) / 2))];
  const Skin s = k.neckAt(low.p);
  const Vec3 up = g.way(0, 0, 1), front = low.n.clone().add(Vec3(0, 0.1, 0.35)).normalize();
  bow(k, "bow", low.p.clone().addScaledVector(front, 0.006), front, 0.085, s, {.ends = 0, .up = up});
  // two wings of the collar, turned down over the bow
  for (int q : {1, -1}) {
    Edges e = along(k, mapped(List<double>{0.01, 0.034, 0.06}, [&](double x) { return low.p.clone().add(Vec3(x * q, 0, 0)).addScaledVector(up, 0.012 - x * 0.32); }), 0.009, 5);
    for (Edge& c : e) c.skin = s;
    tape(k, "collar", e, [](double f) { return 0.017 * (1.05 - 0.75 * f); }, 0.004);
  }
  for (int i : {1, 2}) {
    const Opt<Vec3> on = k.flesh.hit(g.R(0, 0, 0.268 - 0.036 * i - 0.014), g.way(0, -1, 0), 0.3, true);
    if (!on) continue;
    const Vec3 n = k.flesh.normal(*on), p = on->clone().addScaledVector(n, 0.012);
    button(k, "button", {p, n, k.trunkAt(p)}, 0.0085);
  }
}
void scarf(Kit& k) {
  const Anchor a = k.need("neck");
  const Geo& g = noted<Geo>(k.traits);
  constexpr double w = 0.046, th = 0.012;
  k.strap("silk", a.at.clone().addScaledVector(a.ahead, -0.01), a.ahead.clone().add(Vec3(0.06, 0, 0)), {.wide = w, .thick = th, .off = 0.003, .round = true, .skin = k.neckAt});
  k.strap("silk", a.at.clone().addScaledVector(a.ahead, 0.012), a.ahead.clone().add(Vec3(-0.12, 0, 0)), {.wide = w * 0.8, .thick = th * 1.1, .off = 0.008, .round = true, .skin = k.neckAt});
  const RingPoint knot = k.ring(a.at, a.ahead, 40, 0.017)[2];
  k.bead("silk", knot.p.clone().addScaledVector(knot.n, 0.011), {w * 0.62, w * 0.42, w * 0.5}, k.neckAt(knot.p), {.rows = 8, .cols = 12});
  // (no fur stands half under it on the shoulders)
  tuck(k, [&](const Vec3& p, std::string_view part) { const Vec3 q = g.inv(p); return (part == "trunk" || part == "arm") && q.y > 0 ? min(q.z - 0.2, 0.3 - q.z) : -1.0; });
  // two ends that blow back over its shoulders, clear of the wings
  struct End { double x, len, lift; };
  for (const End& o : {End{0.03, 0.2, 0.012}, End{-0.022, 0.15, 0.026}}) {
    const auto pts = mapped(List<double>{0, 0.33, 0.66, 1}, [&](double f) {
      const Vec3 p = v3(g.R(o.x * (0.35 + 0.65 * f) + 0.012, 0.0, 0.25 - o.len * f));
      const Vec3 q = k.flesh.hit(p, g.way(0, 1, 0), 0.3, true).value_or(p);
      const Vec3 n = k.flesh.normal(q);
      return RingPoint{f ? q.clone().addScaledVector(n, o.lift + 0.008 * sin(f * 7 + o.x * 90)) : knot.p.clone().addScaledVector(knot.n, 0.004), n};
    });
    const Curve c = curve(mapped(pts, [](const RingPoint& q) { return q.p; }));
    const Edges l = filled(20, [&](int i) { const double f = i / 19.0; const Vec3 p = c(f); return Edge{p, pts[toInt(min(3, round(f * 3)))].n, k.trunkAt(p)}; });
    const int end = int(l.size()) - 1;
    tape(k, "silk", l, [&](double f) { return w * (0.3 + 0.24 * f); }, 0.0055);
    for (int i : {end - 5, end - 2}) tape(k, "stripe", mapped(Edges{l[i - 1], l[i]}, [](const Edge& e) { return Edge{e.p.clone().addScaledVector(e.n, 0.0012), e.n, e.skin}; }), w * 0.545, 0.0062);
    const auto nor = mapped(l, [](const Edge& e) { return e.n; });
    k.press(mapped(l, [](const Edge& e) { return e.p.clone().addScaledVector(e.n, -0.006); }), w * 0.62, {.nor = &nor});
    // a fringe
    const Edge& e = l[end];
    const Vec3 d = e.p.clone().sub(l[end - 1].p).normalize(), y = Vec3().crossVectors(d, e.n);
    for (int i = 0; i < 6; i++) k.lock(e.p.clone().addScaledVector(y, ((i + 0.5) / 6 - 0.5) * w * 0.95), d, {.len = 0.026, .wide = 0.0042, .thick = 0.8, .skin = e.skin, .sink = i % 2 ? "stripe" : "silk"});
  }
}
void jumper(Kit& k) {
  const Geo& g = noted<Geo>(k.traits);
  constexpr double th = 0.0095, end = 0.028, top = 0.262;
  const Vec3 sh = g.inv(v3(k.j("LeftArm")));
  // how far a place is from the arm, from the neck and before the hips, in the trunk's own measure
  const auto f = [&](const Vec3& p, std::string_view part) -> double {
    if (part != "trunk") return -1;
    const Vec3 q = g.inv(p);
    const double arm = hypot(q.y - sh.y, q.z - sh.z + 0.012) - 0.047 + 0.55 * max(0, 0.056 * g.size - abs(q.x));
    return min(q.z - end, top - q.z - (q.y < 0 ? 0.02 * smoothstep(0.05, 0, abs(q.x)) : 0), arm);
  };
  trim(k, top + 0.004);
  const auto lines = k.shell("wool", th, f, {.even = 2, .also = {.channel = "stripe", .where = [&](const Vec3& p) {
    const double a = g.inv(p).z;
    return max(0.0085 - abs(a - 0.095), 0.0085 - abs(a - 0.135), 0.0085 - abs(a - 0.055));
  }}});
  // (the ruff over it too, which would lie half in the wool)
  tuck(k, [&](const Vec3& p, std::string_view part) -> double {
    if (part != "trunk" && part != "arm") return -1;
    const Vec3 q = g.inv(p);
    return q.y < -0.01 ? f(p, part) + 0.014 : min(q.z - end, top + 0.004 - q.z);
  });
  for (const auto& l : lines) k.hem("rib", l, {0.0085, 0.0085});
  // it opens on the breast, with three buttons
  const Edges line = filled(29, [&](int i) {
    const double a = lerp(0.165, 0.243, i / 28.0);
    const Vec3 o = v3(g.R(0, 0, a));
    const Vec3 p = k.flesh.hit(o, v3(g.R(0, -1, a)).sub(o), 0.5, true).value_or(o);
    const Vec3 n = k.flesh.normal(p);
    return Edge{p.clone().addScaledVector(n, th + 0.002), n, k.trunkAt(p)};
  });
  tape(k, "rib", line, 0.0125, 0.0035);
  for (int i : {4, 13, 22}) button(k, "button", {line[i].p.clone().addScaledVector(line[i].n, 0.0045), line[i].n, line[i].skin}, 0.0088, "rib");
}
void postbag(Kit& k) {
  const Geo& g = noted<Geo>(k.traits);
  const auto back = [&](double x, double a) { return k.flesh.hit(g.R(x, 0, a), g.way(0, 1, 0), 0.3, true).value_or(v3(g.R(x, 0.05, a))); };
  const Vec3 c = back(0, 0.105);
  const Mat4 m = Mat4().makeRotationX(-REST * D).setPosition(c);
  const auto at = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); };
  const Skin s = k.trunkAt(c);
  const double W = 0.062 * sqrt(g.size), L = 0.05, H = 0.044;
  // a soft box, its underside on the back
  const auto box = [&](double u, double v, double l) {
    const auto square = [](double n) { return sign(n) * pow(abs(n), 0.45); };
    const double q = u * TAU, r = pow(sin(PI * clamp(v, 0.001, 0.999)), 0.4), x = square(cos(q)) * r * (W + l), z = square(sin(q)) * r * (L + l), y = lerp(-0.016, H, (1 - cos(PI * v)) / 2) + l * (v - 0.5) * 2 - 0.16 * x * x / W;
    return at(x, y, z);
  };
  sheet(k.sink("canvas"), 14, 36, [&](double u, double v, Vec3& o) { o.copy(box(u, v, 0)); }, [&] { return s; }, [&](const Vec3& p) { return p.clone().sub(at(0, H * 0.4, 0)); }, true);
  sweep(k.sink("canvas"), ringOf(40, [&](double q) { return box(q / TAU, 0.28, 0.0012); }), 0.0026, s, {.closed = true, .cols = 5});
  // the flap comes over its top from the head end and down the tail end
  const auto lid = [&](double u, double v, double l) {
    const double x = (u * 2 - 1) * (W + 0.004), f = v * 2.05, hollow = 0.16 * x * x / W;
    if (f < 1.35) return at(x, H + 0.0015 - 0.006 * pow(abs(f / 1.35 * 2 - 1), 4) - hollow + l, lerp(L + 0.003, -L - 0.004, f / 1.35));
    return at(x, H - 0.008 - (f - 1.35) * 0.045 * (1 - 0.25 * pow(u * 2 - 1, 2)) - hollow, -L - 0.005 - l);
  };
  for (int q : {1, -1}) sheet(k.sink("flap"), 14, 10, [&](double u, double v, Vec3& o) { o.copy(lid(u, v, q > 0 ? 0.0045 : 0.0005)); }, [&] { return s; }, [&](const Vec3& p) { return p.clone().sub(at(0, 0, 0)).multiplyScalar(q); });
  List<Vec3> rim;
  for (int i = 0; i < 14; i++) rim.push_back(lid(0, i / 13.0, 0.0025));
  for (int i = 0; i < 9; i++) rim.push_back(lid((i + 1) / 10.0, 1, 0.0025));
  for (int i = 0; i < 14; i++) rim.push_back(lid(1, 1 - i / 13.0, 0.0025));
  sweep(k.sink("flap"), rim, 0.0034, s, {.cols = 6, .caps = true});
  const Vec3 shut = lid(0.5, 0.93, 0.0055);
  buckle(k, "metal", {shut, Vec3(0, 0.1, -1).transformDirection(m)}, 0.022, Vec3(1, 0, 0), s);
  k.bead("metal", shut, 0.004, s, {.rows = 5, .cols = 7});
  // three letters that do not go in; one has a seal
  struct Letter { double x, z, tilt, up; bool sealed; };
  for (const Letter& o : {Letter{-0.018, 0.047, -9, 0.066, false}, Letter{0.014, 0.051, 7, 0.06, true}, Letter{0.03, 0.044, 15, 0.052, false}}) {
    const Mat4 M = m.clone().multiply(Mat4().makeTranslation(o.x, o.up * 0.55, o.z)).multiply(Mat4().makeRotationZ(-o.tilt * D));
    const double hw = 0.021, hl = 0.03;
    for (int q : {1, -1}) sheet(k.sink("paper"), 2, 2, [&](double u, double v, Vec3& out) { out.set((u * 2 - 1) * hw, (v * 2 - 1) * hl, q * 0.0022).applyMatrix4(M); }, [&] { return s; }, Vec3(0, 0, q).transformDirection(M));
    const List<Vec3> corners{{-hw, -hl, 0}, {-hw, hl, 0}, {hw, hl, 0}, {hw, -hl, 0}};
    List<Vec3> edge;
    for (int i = 0; i < 3; i++) for (double f : {0.0, 0.34, 0.67}) edge.push_back(corners[i].clone().lerp(corners[i + 1], f).applyMatrix4(M));
    edge.push_back(corners[3].clone().applyMatrix4(M));
    sweep(k.sink("paper"), edge, 0.0023, s, {.cols = 5});
    for (int q : {1, -1}) k.cord("strap", {Vec3(-hw, hl, 0.0026 * q).applyMatrix4(M), Vec3(0, hl * 0.35, 0.003 * q).applyMatrix4(M), Vec3(hw, hl, 0.0026 * q).applyMatrix4(M)}, 0.0008, s, {.cols = 4});
    if (o.sealed) k.bead("wax", Vec3(0, hl * 0.38, 0.0032).applyMatrix4(M), {0.0052, 0.0052, 0.002}, s, {.rows = 5, .cols = 9});
  }
  // one strap round the breast behind the arms, one over the shoulder and across
  const auto girth = k.strap("strap", g.R(0, -0.004, 0.118), g.way(0, 0, 1), {.wide = 0.0145, .thick = 0.0045, .off = 0.004, .skin = k.trunkAt, .lie = true});
  const RingPoint& b = girth[toInt(round(double(girth.size()) * 0.42))];
  buckle(k, "metal", {b.p.clone().addScaledVector(b.n, 0.002), b.n}, 0.019, Vec3().crossVectors(b.n, g.way(0, 0, 1)), k.trunkAt(b.p));
  for (int q : {1, -1}) {
    const auto onto = [&](double x, double d, double a) { return k.flesh.onto(g.R(x * q * g.size, d, a), true).p; };
    List<Vec3> pts{at(W * 0.7 * q, 0.012, L * 0.85)};
    pts.push_back(back(0.045 * q * g.size, 0.19).add(Vec3(0, 0.004, 0)));
    pts.push_back(onto(0.036, 0.04, 0.252).add(Vec3(0, 0.005, 0)));
    pts.push_back(onto(0.045, -0.05, 0.25).add(Vec3(0, -0.002, 0.004)));
    pts.push_back(onto(0.03, -0.09, 0.19).add(Vec3(0, -0.004, 0)));
    pts.push_back(onto(0.02, -0.09, 0.125).add(Vec3(0, -0.004, 0)));
    k.cord("strap", pts, Girth(0.0066, 0.0026), k.trunkAt, {.cols = 7});
  }
}
void socks(Kit& k) {
  const Vec3 kn = v3(k.j("LeftShin")), ak = v3(k.j("LeftFoot")), to = v3(k.j("LeftToes")), d = ak.clone().sub(kn);
  const double l = d.length(), end = l + ak.distanceTo(to) * 0.92;
  // how far down the leg a place is, from the knee over the ankle to the toes
  const auto on = [&](const Vec3& p) {
    Vec3 q(abs(p.x), p.y, p.z);
    const double f = q.clone().sub(kn).dot(d) / (l * l);
    return f < 1 ? f * l : l + q.sub(ak).dot(to.clone().sub(ak).normalize());
  };
  const auto lines = k.shell("wool", 0.0052, [&](const Vec3& p, std::string_view part) { return part == "leg" ? min(on(p) - l * 0.3, end - on(p)) : -1.0; }, {.even = 1, .also = {.channel = "stripe", .where = [&](const Vec3& p) { return 0.0062 - abs(mod(on(p) - l * 0.3, 0.0245) - 0.0165); }}});
  for (const auto& g : lines) k.hem("rib", g, {0.0052, 0.0052});
}

List<WearDef> wardrobe() {
  return {
    {.id = "bat-tophat", .label = "Top hat", .about = "It stays on upside down. That is what the ribbon is for, and the only thing anybody asks.", .slot = "head",
     .channels = {{"silk", {"cloth", "#2b2733"}}, {"band", {"cloth", "#a3283a"}}, {"lining", {"cloth", "#7c6a86"}}, {"pin", {"metal", "#e0b64a"}}}, .build = tophat},
    {.id = "bat-witchhat", .label = "Witch's hat", .about = "She has a cat for the broom. The bat came with the attic.", .slot = "head",
     .channels = {{"felt", {"cloth", "#3a2c4d"}}, {"band", {"leather", "#e08a2c"}}, {"buckle", {"metal", "#e8c55a"}}, {"patch", {"check", "#6f9440"}}, {"thread", {"cloth", "#f0dfb0", {}, false}}}, .build = witchhat},
    {.id = "bat-watchcap", .label = "Night watchman's cap", .about = "Ten o'clock and all is well. It says so every quarter of an hour, too high for anybody to hear.", .slot = "head",
     .channels = {{"cloth", {"cloth", "#2c4566"}}, {"visor", {"leather", "#23201f"}}, {"braid", {"cloth", "#d9b24c"}}, {"badge", {"metal", "#efd27a"}}}, .build = watchcap},
    {.id = "bat-helmet", .label = "Caver's helmet", .about = "The lamp is for the visitors.", .slot = "head",
     .channels = {{"shell", {"plastic", "#e3a32a"}}, {"rim", {"rubber", "#3b3a3c"}}, {"strap", {"leather", "#4a3a2e"}}, {"metal", {"metal", "#c9cdd0"}}, {"light", {"glow", "#fff0a8"}}}, .build = helmet},
    {.id = "bat-headphones", .label = "Headphones", .about = "To hear less. You try it, with ears like that.", .slot = "head",
     .channels = {{"band", {"plastic", "#e8e2d6"}}, {"pad", {"leather", "#3c3a44"}}, {"cup", {"plastic", "#d1495b"}}, {"metal", {"metal", "#c4c8cc"}}}, .build = headphones},
    {.id = "bat-sleepmask", .label = "Sleep mask", .about = "Do not disturb before dusk. The eyes on it are shut too, to be on the safe side.", .slot = "face",
     .channels = {{"satin", {"cloth", "#6d5a9c"}}, {"edge", {"cloth", "#d9c7ee"}}, {"thread", {"cloth", "#2f2542", {}, false}}, {"elastic", {"cloth", "#4c3f70"}}}, .build = sleepmask},
    {.id = "bat-goggles", .label = "Flying goggles", .about = "For the wind, and for looking like somebody who is on the way to somewhere.", .slot = "face",
     .channels = {{"brass", {"metal", "#c98f3c"}}, {"lens", {"glass", "#4f7f78", 0.12, false}}, {"leather", {"leather", "#6b3f27"}}, {"pad", {"leather", "#3d2a20"}}}, .build = goggles},
    {.id = "bat-bowtie", .label = "Bow tie", .about = "No cape. It was asked about the cape once too often.", .slot = "neck",
     .channels = {{"collar", {"cloth", "#f7f2e6"}}, {"bow", {"cloth", "#b5243a"}}, {"button", {"plastic", "#2e2a2c"}}}, .build = bowtie},
    {.id = "bat-scarf", .label = "Flying scarf", .about = "White silk, and long enough to be seen from the ground when it loops.", .slot = "neck",
     .channels = {{"silk", {"cloth", "#f3ead6"}}, {"stripe", {"cloth", "#c8433a"}}}, .build = scarf},
    {.id = "bat-jumper", .label = "Knitted vest", .about = "By its aunt, who had never seen one the right way up. It fits very well.", .slot = "body",
     .channels = {{"wool", {"knit", "#3f7a6b"}}, {"stripe", {"knit", "#f0d9a0"}}, {"rib", {"knit", "#2c5a50"}}, {"button", {"plastic", "#c8602e"}}}, .build = jumper},
    {.id = "bat-postbag", .label = "Night post", .about = "Letters by air, no light needed. Parcels up to one gram.", .slot = "back",
     .channels = {{"canvas", {"cloth", "#9a7b4a"}}, {"flap", {"leather", "#7a3f28"}}, {"strap", {"leather", "#4c3322"}}, {"metal", {"metal", "#d8bb6a"}}, {"paper", {"cloth", "#f6efdf"}}, {"wax", {"plastic", "#b8283c"}}}, .build = postbag},
    {.id = "bat-socks", .label = "Striped socks", .about = "Cold feet, all day, over your head: you would, too. The toes are out, for the branch.", .slot = "feet",
     .channels = {{"wool", {"knit", "#d1495b"}}, {"stripe", {"knit", "#f6ecd6"}}, {"rib", {"knit", "#8f2f40"}}}, .build = socks},
  };
}

SpeciesDef bat() {
  // Voices of their own. The big fruit bats have no sonar worth the name and quarrel instead; the rest shout at things and listen.
  const AnimalClip bicker = held(call("Bicker", 4.2, {0.5, 0.72, 0.9, 1.5, 1.66, 1.82, 1.98, 2.75, 3.05}, 0.24, {.open = 30, .push = 1.5, .wings = 0.34, .shiver = 5}));
  const AnimalClip hiss = held(call("Hiss", 3.0, {0.45, 1.5}, 0.95, {.open = 40, .push = 1.7, .wings = 0.16, .shiver = 2.5}));
  const AnimalClip hoot = held(call("Hoot through its nose", 3.8, {0.5, 1.15, 1.8, 2.45}, 0.5, {.push = 0.6, .nose = true}));
  const AnimalClip purr = held(call("Purr and chirp", 3.4, {0.5, 1.7, 1.9}, 0.2, {.open = 16, .push = 0.5, .shiver = 3}));
  const AnimalClip whisper = held(call("Whisper", 3.8, {0.6, 1.0, 1.4, 1.8, 2.2, 2.6}, 0.13, {.open = 12, .push = 0.35}));
  const AnimalClip cry = held(call("Cry for its mother", 3.6, {0.4, 1.15, 1.9, 2.5}, 0.6, {.open = 38, .push = 1.3, .wings = 0.22, .shiver = 9}));
  return {
    .id = "bat",
    .label = "Bat",
    .about = "Hands for wings and a voice for eyes. It hangs by its toes, which are where its branch is; the origin lies on the ground under them.",
    .group = "air",
    .plan = "bat",
    .scale = 0.09,
    .sliders = {
      {"bulk", {"Bulk", 0.75, 1.4}}, {"span", {"Wing span", 0.65, 1.3}}, {"broad", {"Wing depth", 0.75, 1.2}}, {"scallop", {"Scalloped edge", 0.2, 1.8}}, {"legs", {"Legs", 0.8, 1.3}}, {"thumb", {"Thumb claws", 0.5, 1.8}}, {"tail", {"Tail", 0.5, 1.4}}, {"fur", {"Fur", 0.4, 1.7}},
      {"head", {"Head", 0.8, 1.5}}, {"snout", {"Snout", 0.55, 2.2}}, {"muzzle", {"Muzzle width", 0.7, 1.4}}, {"cheeks", {"Cheeks", 0.7, 1.35}}, {"eyes", {"Eyes", 0.6, 1.7}}, {"grim", {"Grim look", 0, 2, 0}}, {"ears", {"Ears", 0.5, 2.6}}, {"earwide", {"Ear width", 0.6, 1.4}}, {"fangs", {"Fangs", 0.4, 2.2}}, {"leafsize", {"Nose leaf", 0.4, 1.8}},
    },
    .options = {{"ear", {"Ears", {"blunt", "pointed", "long", "fox"}}}, {"leaf", {"On its nose", {"none", "spear", "horseshoe"}}}, {"tail", {"Tail", {"skin", "none"}}}, {"mantle", {"Mantle", {"no", "yes"}}}, {"pupil", {"Pupils", {"round", "slit"}}}, {"perch", {"What it hangs from", {"branch", "none"}}}},
    .patterns = {"plain", "mantle", "frosted", "striped", "painted", "spotted"},
    .colors = {{"coat", "#7a5538"}, {"dark", "#5a3b26"}, {"belly", "#b08a62"}, {"face", "#3a2a24"}, {"ear", "#3d2c26"}, {"earIn", "#7d574c"}, {"wing", "#6e4d42"}, {"web", "#86604f"}, {"bone", "#3b2a24"}, {"vein", "#4a332b"}, {"leaf", "#a8746a"}, {"mark", "#d99a4a"}, {"eyes", "#3a2416"}, {"mouth", "#8f3b40"}, {"branch", "#7a5f46"}, {"leafy", "#6f9440"}, {"fruit", "#e08a2c"}},
    .breeds = {
      {"pipistrelle", {.label = "Pipistrelle", .about = "It weighs as much as a coin and eats three thousand midges a night.", .body = {{"ears", 0.78}, {"snout", 0.8}, {"earwide", 1.1}}}},
      {"flyingfox", {.label = "Flying fox", .about = "A fox by the face, an umbrella by the rest. It smells figs a valley away and is out all night for them.", .size = 5.5, .body = {{"bulk", 1.06}, {"span", 1.12}, {"head", 0.94}, {"snout", 2.0}, {"muzzle", 0.88}, {"cheeks", 0.86}, {"eyes", 1.18}, {"ears", 0.62}, {"earwide", 0.86}, {"legs", 1.06}, {"thumb", 1.5}, {"fur", 1.12}, {"scallop", 1.15}, {"fangs", 0.8}}, .options = {{"ear", "fox"}, {"tail", "none"}, {"mantle", "yes"}}, .pattern = "mantle", .colors = {{"coat", "#3b2a22"}, {"dark", "#241915"}, {"belly", "#5a3b28"}, {"face", "#2b201c"}, {"ear", "#241a17"}, {"earIn", "#4a352e"}, {"wing", "#3c302d"}, {"web", "#4c3c37"}, {"bone", "#1f1715"}, {"vein", "#271d1a"}, {"mark", "#d08a3a"}, {"eyes", "#c9772a"}}, .clips = {{"Call", bicker}}}},
      {"vampire", {.label = "Vampire bat", .about = "Two teeth like razors, very good manners, and it runs. It shares supper with the neighbours.", .size = 1.7, .body = {{"bulk", 1.12}, {"span", 0.94}, {"legs", 1.2}, {"thumb", 1.8}, {"head", 1.05}, {"snout", 0.62}, {"muzzle", 1.24}, {"cheeks", 1.08}, {"eyes", 0.92}, {"grim", 1.3}, {"ears", 0.92}, {"earwide", 0.94}, {"fangs", 2.1}, {"leafsize", 0.55}, {"fur", 0.75}}, .options = {{"ear", "pointed"}, {"leaf", "spear"}, {"tail", "none"}}, .colors = {{"coat", "#5b3a34"}, {"dark", "#3d2523"}, {"belly", "#9c7a68"}, {"face", "#8a5a52"}, {"ear", "#6b433d"}, {"earIn", "#a06a60"}, {"wing", "#4b3231"}, {"web", "#5f403c"}, {"bone", "#2d1d1d"}, {"vein", "#331f1f"}, {"leaf", "#a8655c"}, {"eyes", "#3a1512"}}, .clips = {{"Call", hiss}}}},
      {"longeared", {.label = "Long-eared bat", .about = "It hears a moth walk on a leaf. When it sleeps it tucks its ears under its arms.", .size = 1.1, .body = {{"bulk", 0.94}, {"head", 0.98}, {"snout", 0.86}, {"eyes", 1.06}, {"ears", 2.35}, {"earwide", 0.98}, {"broad", 1.1}, {"fur", 1.1}}, .options = {{"ear", "long"}}, .colors = {{"coat", "#a58a6b"}, {"dark", "#7d6549"}, {"belly", "#e2d3b8"}, {"face", "#a77f6d"}, {"ear", "#a9836f"}, {"earIn", "#d8ab96"}, {"wing", "#8d7061"}, {"web", "#a98a78"}, {"bone", "#5f473c"}, {"vein", "#6d5347"}, {"eyes", "#2b1d16"}}, .clips = {{"Call", whisper}}}},
      {"tent", {.label = "White tent bat", .about = "A ball of cotton wool that folds itself a tent out of a leaf, and sleeps in it with its friends.", .size = 0.95, .body = {{"bulk", 1.14}, {"span", 0.84}, {"head", 1.12}, {"snout", 0.6}, {"muzzle", 1.1}, {"cheeks", 1.16}, {"eyes", 1.12}, {"ears", 0.8}, {"earwide", 1.16}, {"leafsize", 1.1}, {"fur", 1.3}, {"fangs", 0.6}}, .options = {{"ear", "blunt"}, {"leaf", "spear"}, {"tail", "none"}}, .colors = {{"coat", "#f4eedf"}, {"dark", "#dccfb4"}, {"belly", "#fffaf0"}, {"face", "#f2c46a"}, {"ear", "#e79b34"}, {"earIn", "#f7c463"}, {"wing", "#5d534c"}, {"web", "#796c62"}, {"bone", "#eaa13c"}, {"vein", "#3f3732"}, {"leaf", "#ec9a36"}, {"eyes", "#2a1b14"}}, .clips = {{"Call", purr}}}},
      {"horseshoe", {.label = "Horseshoe bat", .about = "It shouts through its nose, and has grown a horn to do it with.", .size = 1.2, .body = {{"bulk", 0.96}, {"head", 0.98}, {"snout", 0.62}, {"muzzle", 1.12}, {"eyes", 0.66}, {"ears", 1.12}, {"earwide", 1.05}, {"leafsize", 1.25}, {"broad", 1.14}, {"tail", 0.8}, {"fangs", 0.6}}, .options = {{"ear", "pointed"}, {"leaf", "horseshoe"}}, .colors = {{"coat", "#a0887a"}, {"dark", "#77604f"}, {"belly", "#d9c8b4"}, {"face", "#8d6a5f"}, {"ear", "#8a6a60"}, {"earIn", "#b98f82"}, {"wing", "#75594f"}, {"web", "#8f7063"}, {"bone", "#4c3831"}, {"vein", "#574138"}, {"leaf", "#cf8f80"}, {"eyes", "#1c1210"}}, .clips = {{"Call", hoot}}}},
      {"striped", {.label = "Striped fruit bat", .about = "White lines on its face and one down its back: it shines like a leaf with the moon on it.", .size = 1.9, .body = {{"bulk", 1.12}, {"head", 1.04}, {"snout", 0.78}, {"muzzle", 1.06}, {"cheeks", 1.06}, {"eyes", 1.45}, {"ears", 0.76}, {"earwide", 1.04}, {"leafsize", 1.35}, {"fur", 0.95}}, .options = {{"ear", "pointed"}, {"leaf", "spear"}, {"tail", "none"}}, .pattern = "striped", .colors = {{"coat", "#8a5f3f"}, {"dark", "#643f29"}, {"belly", "#c7a27a"}, {"face", "#6b4733"}, {"ear", "#8a5f3a"}, {"earIn", "#d2a05a"}, {"wing", "#4c372f"}, {"web", "#63493d"}, {"bone", "#8d6a46"}, {"vein", "#38281f"}, {"leaf", "#b67b4d"}, {"mark", "#fbf3df"}, {"eyes", "#5a2f16"}}, .clips = {{"Call", purr}}}},
      {"painted", {.label = "Painted bat", .about = "Orange and black, as a dead leaf is and as a butterfly is. Somebody could not decide.", .size = 0.9, .body = {{"bulk", 0.9}, {"head", 1.02}, {"snout", 0.76}, {"eyes", 0.78}, {"ears", 0.96}, {"earwide", 1.12}, {"broad", 1.08}, {"scallop", 1.3}, {"fur", 1.45}}, .options = {{"ear", "blunt"}}, .pattern = "painted", .colors = {{"coat", "#e8792a"}, {"dark", "#b8541c"}, {"belly", "#f7b46a"}, {"face", "#d9763f"}, {"ear", "#d96b2a"}, {"earIn", "#f4a763"}, {"wing", "#1f1a1b"}, {"web", "#2d2627"}, {"bone", "#e8762a"}, {"vein", "#c25c22"}, {"mark", "#f08432"}, {"eyes", "#20130f"}}}},
      {"pup", {.label = "Pup", .about = "All ears and thumbs. It has flown once, downwards.", .size = 0.62, .body = {{"bulk", 0.92}, {"span", 0.72}, {"broad", 0.86}, {"scallop", 0.6}, {"head", 1.42}, {"snout", 0.62}, {"cheeks", 1.16}, {"eyes", 1.5}, {"ears", 0.74}, {"earwide", 1.16}, {"legs", 0.94}, {"thumb", 1.3}, {"tail", 0.8}, {"fur", 0.62}, {"fangs", 0.4}}, .options = {{"ear", "blunt"}}, .pattern = "frosted", .colors = {{"coat", "#8e7f78"}, {"dark", "#6d5f59"}, {"belly", "#cbb9ac"}, {"face", "#a88278"}, {"ear", "#8c6b63"}, {"earIn", "#d3a297"}, {"wing", "#8a6c64"}, {"web", "#a28379"}, {"bone", "#5d463f"}, {"vein", "#6c524a"}, {"mark", "#d9d0c8"}, {"eyes", "#241713"}}, .clips = {{"Call", cry}}, .gaits = {{"gallop", {.time = 2.15}}}}},
    },
    .skeleton = skeleton,
    .jawOpen = JAW,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.026, .gap = 0.0105, .much = 0.5},
    .parts = parts,
    .channels = {
      {"vein", {"skin", "vein", {}, false}}, {"rib", {"skin", "ear", {}, false}}, {"leafrib", {"skin", "leaf"}}, {"hole", {"rubber", "#17100e", {}, false}}, {"lash", {"rubber", "#1d1512"}}, {"nose", {"rubber", "face"}}, {"claw", {"leather", "#2a211d"}},
      {"bark", {"leather", "branch"}}, {"leafy", {"skin", "leafy"}}, {"leafrib2", {"skin", "#4c6b2b", {}, false}}, {"fruit", {"skin", "fruit"}}, {"moth", {"skin", "#c9b79a"}}, {"mothwing", {"skin", "#e6d8b8"}},
    },
    .fine = [](double x, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > k.j("Head")[1] - 0.02 && abs(x) < 0.12 ? 1.9 : 1; },
    .gaits = {{"walk", {.time = 1.9, .stride = 0.95, .down = 0.64}}, {"stalk", {.time = 3.4, .stride = 0.75, .down = 0.72}}, {"gallop", {.time = 1.75, .stride = 3.1, .down = 0.31}}},
    .wear = wardrobe(),
    .bare = {"tail"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_bat() {
  animals::registerPlan("bat", animals::clips());
  animals::registerSpecies(animals::bat());
}
}  // namespace fx
