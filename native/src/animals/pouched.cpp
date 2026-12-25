#include "pouched.h"

#include "../core/builder.h"
#include "../core/prims.h"

namespace fx::animals::pouched {

using namespace quadruped_clips;
using prowlers::Face;
using prowlers::Now;

namespace {

V3 mid(const V3& a, const V3& b, double v) { return {lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)}; }
V3 plus(const V3& a, double x, double y, double z) { return {a[0] + x, a[1] + y, a[2] + z}; }

/** Where five toes stand before the ball of a foot, and where four do. */
const List<V2> FIVE{{-0.0285, 0.013}, {-0.0155, 0.026}, {0, 0.031}, {0.0155, 0.026}, {0.0285, 0.013}}, FOUR{{-0.0215, 0.017}, {-0.0075, 0.0285}, {0.0075, 0.0285}, {0.0215, 0.017}};
/** A heel higher than this is in the air, and what is under it stands on its toes (between a runner's on short legs and a climber's on long ones). */
constexpr double TOES = 0.058;

void foot(Flesh& f, const V3& at, const Str& bone, double u, bool hand, bool dog) {
  const double x = at[0], z = at[2], top = max(0.0185 * sqrt(u), at[1] * 0.9);
  if (hand) return f.ball({.part = "paw", .bone = bone, .at = {x, top * 0.92, z + 0.001}, .r = {0.027 * u, top * 0.9, 0.028 * u}, .k = 0.012});
  f.ball({.part = "paw", .bone = bone, .at = {x, top * 0.92, z - 0.002}, .r = {(dog ? 0.027 : 0.031) * u, top * (dog ? 1.05 : 0.9), 0.03 * u}, .k = 0.012});
  for (const V2& d : dog ? FOUR : FIVE) f.ball({.part = "paw", .bone = bone, .at = {x + d[0] * u, top * 0.66, z + d[1] * u}, .r = {(dog ? 0.0105 : 0.0088) * u, min(top * 0.64, 0.0155 * u), 0.0175 * u}, .k = 0.0035});
}

}  // namespace

// ---- the body --------------------------------------------------------------------------------------------------------------------------------------
void frame(Kit& k, const Build& m, const FrameLook& o) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), fat = o.fat;
  f.cell = o.cell;
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = mapped(o.bands, [&](const Band& e) {
    const V3 j = k.j(e.joint);
    const double y = j[1], a = y + e.over + fat, b = max(0.04, y - e.under * (0.6 + 0.4 * w) - fat * 0.7);
    return TubeKey{{0, (a + b) / 2, j[2] + e.ahead}, {e.wide * w + fat, (a - b) / 2}};
  }), .k = 0.04});
  const List<Str>& N = k.skel.roles.neck;
  const V3 n0 = k.j(N[0]), n1 = k.j(N.back()), c = k.j("Chest");
  const auto wide = [&](const V3& r, double more = 1) { return Radius(r[0] * (0.5 + 0.5 * w) + fat * more, r[1] + fat * more * 0.7, r[2] * (0.6 + 0.4 * w) + fat * more); };
  const V3& nape = o.neck[2];
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", N, "Head"), .keys = {
    {{0, lerp(c[1], n0[1], 0.6) - 0.02, lerp(c[2], n0[2], 0.6)}, wide(o.neck[0])},
    {{0, lerp(n0[1], n1[1], 0.5) - 0.008, lerp(n0[2], n1[2], 0.5)}, wide(o.neck[1], 1.2)},
    {m.h(0, m.F.at[0] * 0.45, 0), {nape[0] * m.hs, nape[1] * m.hs, nape[2] * m.hs}},
  }, .k = 0.04});
  if (!o.headless) prowlers::head(k, m);
  legs(k, {.leg = o.leg, .muscle = o.muscle, .paw = o.paw, .fat = o.fat, .hands = o.hands, .haunch = o.haunch});
  f.finer('y', 0, 0.05, 1.5);
  f.finer('y', m.h(0, -0.05, 0)[1], m.h(0, 0.1, 0)[1], 1.5);
  f.finer('z', m.h(0, 0, m.F.base - 0.035)[2], m.h(0, 0, m.z(1) + 0.02)[2], 1.7);
  const List<Str>& tail = k.skel.roles.tail;
  const V3 hips = k.j("Hips");
  const YZ root = m.q.tail[0], last = m.q.tail.back();
  const double T = double(m.q.tail.size()) - 1;
  f.limb("tail", 0.022, [&] {
    List<TubeKey> keys{{{0, lerp(hips[1], root[0], 0.7), lerp(hips[2], root[1], 0.72)}, o.tail(0)}};
    for (size_t i = 0; i < tail.size(); i++) keys.push_back({k.j(tail[i]), o.tail(i / T)});
    keys.push_back({{0, last[0], last[1]}, o.tail(1)});
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.016});
  });
}

void legs(Kit& k, const LegLook& o) {
  Flesh& f = k.flesh;
  const double u = o.leg, w = o.muscle, fat = o.fat, pw = o.paw, H = o.haunch;
  f.both([&] {
    const V3 bl = k.j("LeftBlade"), sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw");
    const V3 hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    const bool toes = ho[1] > TOES;
    f.limb("fore", 0.035, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {{bl[0] * 0.82, lerp(sh[1], bl[1], 0.6), lerp(sh[2], bl[2], 0.6)}, {0.032 * w * u + fat, 0.062 * u}},
        {{sh[0] * 0.96, sh[1] + 0.008, sh[2] - 0.022 * u}, {0.043 * w * u + fat, 0.058 * u + fat * 0.5}},
        {plus(el, 0, 0.012 * u, 0.008 * u), {0.036 * u + fat * 0.7, 0.042 * u, 0.046 * u + fat * 0.6}},
        {plus(mid(el, wr, 0.45), 0, 0, 0.004), {0.0275 * u + fat * 0.4, 0.03 * u, 0.0315 * u + fat * 0.4}},
        {plus(wr, 0, 0.006, 0), {0.0205 * u * (0.7 + 0.3 * pw), 0.021 * u}},
        {{ba[0], max(ba[1] + 0.012 * u, 0.026 * u), ba[2] - 0.016 * u}, {0.0245 * u * pw, 0.0195 * u}},
      }, .k = 0.016, .side = {1, 0, 0}});
      foot(f, ba, "LeftPaw", u * pw, o.hands, toes);
    });
    f.limb("hind", 0.04, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot"}, .keys = {
        {{hp[0] * 0.8, hp[1] + 0.01, hp[2] + 0.002}, {0.046 * w * u + fat, 0.078 * u * H, 0.08 * u * H}},
        {plus(mid(hp, kn, 0.6), 0.002, 0, -0.022 * u), {0.052 * w * u * (0.5 + 0.5 * H) + fat, 0.066 * u * H, 0.074 * u * H + fat * 0.6}},
        {plus(mid(kn, ho, 0.28), 0.003, 0, 0.004), {0.038 * u + fat * 0.6, 0.043 * u, 0.047 * u + fat * 0.6}},
        {mid(kn, ho, 0.72), {0.025 * u + fat * 0.2, 0.029 * u, 0.03 * u}},
        {plus(ho, 0, 0.004, 0.006), {0.0205 * u, 0.0225 * u, 0.025 * u}},
      }, .k = 0.016, .side = {1, 0, 0}});
      if (toes) f.tube({.part = "paw", .bones = {"LeftFoot", "LeftToe"}, .keys = {
        {plus(ho, 0, 0.002, 0.002), {0.0185 * u, 0.0215 * u, 0.0245 * u}},
        {mid(ho, bt, 0.5), {0.0165 * u, 0.0185 * u}},
        {{bt[0], max(bt[1], 0.026 * u), bt[2] - 0.008 * u}, {0.022 * u * pw, 0.0185 * u}},
      }, .k = 0.014, .side = {1, 0, 0}});
      // the sole, from the heel to the ball
      else f.tube({.part = "paw", .bones = {"LeftFoot", "LeftToe"}, .keys = {
        {{ho[0], min(ho[1], 0.024 * u), ho[2] + 0.002}, {0.0185 * u * pw, 0.0215 * u}},
        {{lerp(ho[0], bt[0], 0.55), 0.022 * u, lerp(ho[2], bt[2], 0.55)}, {0.021 * u * pw, 0.0215 * u}},
        {{bt[0], 0.02 * u, bt[2] - 0.004}, {0.0265 * u * pw, 0.0195 * u}},
      }, .k = 0.012, .side = {1, 0, 0}});
      foot(f, bt, "LeftToe", u * pw * 0.96, false, toes);
    });
    f.crease({plus(bl, 0.02, -0.01, -0.05 * u), {sh[0] + 0.03, lerp(bl[1], sh[1], 0.55), sh[2] - 0.095 * u}, plus(el, 0.03, 0.03 * u, -0.045 * u)}, 0.013 * u, 0.0075 * u);
    f.crease({plus(hp, 0.01, 0.075 * u * H, 0.066 * u * H), plus(hp, 0.03, -0.03 * u, 0.1 * u * H), plus(kn, 0.03, 0.03 * u, 0.034 * u)}, 0.014 * u, 0.0085 * u);
    if (toes) f.crease({plus(ho, 0.012, 0.085, 0.004), plus(ho, 0.015, 0.03, -0.004), plus(ho, 0.012, 0.0, 0.006)}, 0.007, 0.0045);
  });
}

void talons(Kit& k, double u, double len, const TalonLook& o) {
  const bool dog = k.j("LeftFoot")[1] > TOES;
  for (const Str bone : {"Paw", "Toe"}) {
    const bool fore = bone == "Paw";
    if (fore && o.hands) continue;
    const V3 j = k.j("Left" + bone);
    const double s = fore ? u : 0.96 * u, l = len * (fore ? o.fore : o.hind), top = max(0.0185 * sqrt(u), j[1] * 0.9);
    if (l > 0) k.claws(bone, mapped(dog ? FOUR : FIVE, [&](const V2& d) { return V3{j[0] + d[0] * s, top * 0.62, j[2] + (d[1] + 0.0125) * s}; }), l, o.thick * sqrt(s), {.drop = 0.5});
  }
}

// ---- faces -----------------------------------------------------------------------------------------------------------------------------------------
void visage(Kit& k, const Build& m, const Visage& o) {
  const Face& F = m.F;
  const V3& L = F.lips;
  const Face::Snout &first = F.muzzle[0], &tip = F.muzzle.back();
  const double hs = m.hs, q = F.nose[1] * hs;
  const Skin hd = k.on("Head");
  const auto h = [&](double x, double y, double z) { return m.h(x, y, z); };
  const auto z = [&](double f) { return m.z(f); };
  k.eye({.at = k.j("LeftEye"), .r = F.eyeR * hs * k.b("eyes"), .dir = F.dir, .iris = o.iris, .pupil = o.pupil, .shape = o.shape, .lid = F.lid, .slant = F.slant, .rim = o.rim, .glint = o.glint});
  shells(k, m, o.ears);
  // (a long snout ends elsewhere than the kit looks for it, and it is the end that has to come down to the food)
  k.anchor("nose", {.bone = "Head", .at = h(0, tip.up - 0.35 * tip.under, z(1) + 0.004), .up = {0, 0.3, 1}, .ahead = {0, 0, 1}, .r = tip.wide * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = h(0, L[2] - 0.004, z(0.78)), .r = tip.wide * hs});
  k.bead("nose", h(0, F.nose[0], z(1) + F.nose[2]), {q, q * 0.78, q * 0.8}, hd, {.rows = 10, .cols = 16, .warp = [](Vec3& p) {
    p.x *= 1 + 0.24 * p.y;
    if (p.z > 0) p.z -= 0.45 * exp(-pow((abs(p.x) - 0.54) / 0.2, 2) - pow((p.y + 0.08) / 0.28, 2)) + 0.15 * exp(-pow(p.x / 0.1, 2)) * (p.y < 0.1 ? 1 : 0);
  }});
  const auto y = [&](double f) { return lerp(L[1], L[2], (f - L[0]) / (1 - L[0])); };
  const auto gap = [&](double f) { return 0.0787 * m.long_ * max(0.0, f - L[0]); };
  const auto wide = [&](double f) { return lerp(first.wide, tip.wide, f); };
  k.teeth({h(tip.wide * 0.72, y(0.9) + 0.002 + gap(0.9) * 0.6, z(0.86)), h(wide(0.6) * 0.82, y(0.35) + 0.002, z(0.3))}, o.many, [&](double f) { return hs * (f < 0.1 ? 0.0085 * o.fang : 0.0038 * o.teeth); }, {0, -1, 0}, "Head");
  k.teeth({h(tip.wide * 0.6, y(0.84) - 0.003 - gap(0.84) * 0.6, z(0.8)), h(wide(0.6) * 0.72, y(0.35) - 0.002, z(0.3))}, o.many, [&](double f) { return hs * (f < 0.1 ? 0.0075 * o.fang : 0.0036 * o.teeth); }, {0, 1, 0}, "Jaw");
  k.cord("tongue", {h(0, y(L[0]) - 0.004, z(L[0] + 0.04)), h(0, y(0.45) - 0.005 - gap(0.45) * 0.4, z(0.45)), h(0, y(0.85) - 0.006 - gap(0.85) * 0.5, z(0.8))}, Girth(0.0035 * hs, tip.wide * 0.75 * hs), k.chain({"Jaw", "Tongue"}));
  if (o.whiskers > 0) k.sides([&](int s) {
    struct Hair { double at, up, len; };
    const Hair hairs[] = {{0.78, 0.22, 0.95}, {0.72, 0.02, 1.1}, {0.66, -0.2, 1}};
    for (int i = 0; i < 3; i++) {
      const Hair& e = hairs[i];
      const V3 a = h(s * wide(e.at) * 0.95, y(e.at) + 0.0105 - 0.003 * i, z(e.at));
      const auto on = [&](double f, double d) { return Vec3(a[0] + s * 0.085 * e.len * o.whiskers * hs * f, a[1] + 0.085 * e.len * o.whiskers * hs * (e.up * f - d), a[2] - 0.085 * e.len * o.whiskers * hs * (0.3 * f * f)); };
      sweep(k.sink("whisker"), {on(0, 0), on(0.4, 0.02), on(0.75, 0.09), on(1, 0.2)}, [&](double f) { return Girth(0.0016 * hs * (1 - 0.8 * f)); }, hd, {.cols = 4, .caps = true});
    }
  });
}

void shells(Kit& k, const Build& m, const Shells& o) {
  const Face::Ear& e = m.F.ear;
  const double hs = m.hs, big = k.b("ears"), W = e.wide * big * hs, sharp = min(1.0, e.tip);
  const auto at = [&](double f, double d = 0) { return m.h(e.at[0] + e.way[0] * e.len * big * f, e.at[1] + e.way[1] * e.len * big * f, e.at[2] + e.way[2] * e.len * big * f + d); };
  k.ear({
    .line = {at(-0.28), at(0.45, -0.004), at(1, -0.001)},
    .face = e.face,
    .wide = [=](double v) { return W * lerp(pow(sin(PI * (0.2 + 0.77 * v)), 0.55), pow(1 - v, 0.8) * (0.8 + 1.0 * v) + 0.03, sharp); },
    .cup = o.cup,
    .thick = o.thick * hs,
    .rows = e.len > 0.07 ? 16 : 10,
  });
}

void longer(Kit& k, const Str& on, const Fn<double(const ShagAt& p)>& where, double len, const LongerWay& o) {
  ShagOptions s{.len = len, .wide = o.wide, .thick = 0.34, .droop = 0.12, .points = 4, .on = on, .belly = 0.4, .gap = o.gap, .rise = o.rise, .seed = o.seed, .way = o.way, .vary = 0.5};
  if (!s.way) s.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.35, -1, 0.1); };
  k.shag(where, s);
}

// ---- a skin to glide on ----------------------------------------------------------------------------------------------------------------------------
void sailBones(Skel& s, double w) {
  const V3 c = s.j("Chest"), b = s.j("Body"), l = s.j("Loin"), h = s.j("Hips");
  s.pair("SailA", "Chest", {w * 0.92, c[1] - 0.04, c[2] - 0.01}).pair("SailB", "Body", {w, b[1] - 0.046, lerp(c[2], h[2], 0.5)}).pair("SailC", "Loin", {w * 0.98, l[1] - 0.05, lerp(l[2], h[2], 0.6)});
}

namespace {
/** A curve asked for by its points (at 2 it is at the third of them), and not by its length. */
class Through {
  Curve c;
  Doubles run{0};
 public:
  explicit Through(const List<Vec3>& pts) : c(pts) { for (size_t i = 1; i < pts.size(); i++) run.push_back(run.back() + pts[i].distanceTo(pts[i - 1])); }
  Vec3 operator()(double q) const {
    const int n = min(int(run.size()) - 2, int(floor(q)));
    return c(lerp(run[n], run[n + 1], q - n) / run.back());
  }
};
}  // namespace

void sail(Kit& k) {
  if (!k.skel.has("LeftSailA")) return;
  constexpr int R = 29, C = 8;
  static const Str bones[] = {"Hand", "SailA", "SailB", "SailC", "Foot"};
  k.sides([&](int s, const Str& side) {
    const auto at = [&](const Str& n, double x, double y, double z) { const V3 j = k.j(side + n); return Vec3(j[0] + x * s, j[1] + y, j[2] + z); };
    // (both are at their points when the bones are at full weight)
    const Through root({at("UpperArm", 0.01, -0.01, -0.014), at("SailA", -0.008, 0.012, 0), at("SailB", -0.008, 0.014, 0), at("SailC", -0.006, 0.012, 0), at("Thigh", 0.026, 0, -0.036)});
    const Through rim({at("Hand", 0.01, 0.008, -0.008), at("SailA", 0.008, -0.028, -0.004), at("SailB", 0.01, -0.028, 0), at("SailC", 0.01, -0.028, 0), at("Foot", 0.01, 0.012, 0.004)});
    for (int face : {1, -1}) {
      Floats P, H;
      List<Skin> skins;
      for (int i = 0; i < R; i++) {
        const double q = (i / (R - 1.0)) * 4;
        const Vec3 a = root(q), b = rim(q);
        const int n = min(3, int(floor(q)));
        const double f = q - n, m = lerp(f, f * f * (3 - 2 * f), 0.6), limb = max(0.0, 1 - min(q, 4 - q));
        const Skin own = k.skinAt(a), out = k.skel.skin({{side + bones[n], 1 - m}, {side + bones[n + 1], m}});
        for (int j = 0; j < C; j++) {
          const double v = j / (C - 1.0), w = lerp(min(1.0, v * 2.2), v, limb);
          const Vec3 e = a.clone().lerp(b, v);
          for (double x : {e.x + s * (0.006 * sin(PI * v) + face * 0.002 * (v < 1 ? 1 : 0.2)), e.y, e.z}) P.push_back(float(x));
          for (int x : {s * face, 0, 0}) H.push_back(float(x));
          Skin both = own;
          for (size_t l = 0; l < both.size(); l++) both[l] = float(lerp(own[l], out[l], w));
          skins.push_back(both);
        }
      }
      k.coat(face > 0 ? "sail" : "under", [&](Sink& sink) { addGrid(sink, R, C, P, [&](int i, int j) -> const Skin& { return skins[i * C + j]; }, {.hint = &H}); });
    }
  });
}

void spread(APose& p, double k, double flap) {
  if (k <= 0.01) return;
  struct Third { const char* name; double much; };
  for (const Str side : {"Left", "Right"}) for (const Third& t : {Third{"SailA", 4.2}, Third{"SailB", 4.8}, Third{"SailC", 4}}) {
    const Str bone = side + t.name;
    if (!p.skel.has(bone)) continue;
    p.turn(bone, 0, 0, (side == "Left" ? 1 : -1) * (74 * k + flap));
    p.scales.set(bone, V3{1, 1 + t.much * k, 1});
  }
}

// ---- little ones that ride along -------------------------------------------------------------------------------------------------------------------
namespace {
/** A rider's own frame: its places on the animal it rides on. */
struct RiderFrame {
  Quat q;
  double size;
  Vec3 o;
  explicit RiderFrame(const Rider& r) : q(Quat().setFromAxisAngle(UP, r.left * DEG).multiply(Quat().setFromAxisAngle({1, 0, 0}, -r.up * DEG))), size(r.size), o(v3(r.at)) {}
  Vec3 operator()(double x, double y, double z) const { return Vec3(x, y, z).multiplyScalar(size).applyQuaternion(q).add(o); }
};
}  // namespace

void riderBones(Skel& s, const List<Rider>& all) {
  for (size_t i = 0; i < all.size(); i++) {
    const Rider& r = all[i];
    const Str n = std::to_string(i + 1);
    const Vec3 head = RiderFrame(r)(0, 0.016, 0.042);
    s.bone("Young" + n, r.on, r.at).bone("YoungHead" + n, "Young" + n, {head.x, head.y, head.z});
  }
}

void riders(Kit& k, const List<Rider>& all) {
  for (int i = 0; i < int(all.size()); i++) {
    const Rider& r = all[i];
    const RiderFrame at(r);
    const Str name = std::to_string(i + 1);
    const double z = r.size;
    const Skin b = k.on("Young" + name), hd = k.on("YoungHead" + name);
    const Vec3 o = at(0, 0, 0);
    const auto form = [&](const Vec3& c, const V3& rad, const Skin& skin, std::string_view on, const Fn<void(Vec3& p)>& warp = {}) {
      const Vec3 X = at(1, 0, 0).sub(o).multiplyScalar(rad[0]), Y = at(0, 1, 0).sub(o).multiplyScalar(rad[1]), Z = at(0, 0, 1).sub(o).multiplyScalar(rad[2]);
      k.coat(on, [&](Sink& sink) { ball(sink, Mat4().makeBasis(X, Y, Z).setPosition(c), skin, {.rows = 9, .cols = k.n(13), .warp = warp}); });
    };
    form(at(0, 0, -0.012), {0.031, 0.027, 0.046}, b, "young");
    form(at(0, 0.02, 0.05), {0.0235, 0.0215, 0.024}, hd, "youngFace");
    form(at(0, 0.0135, 0.07), {0.0125, 0.0105, 0.024}, hd, "youngFace", [](Vec3& p) { const double n = 1 - 0.55 * smoothstep(-0.2, 1, p.z); p.x *= n; p.y *= n; });
    // its fur, and four hands in the fur it rides on
    for (int j = 0; j < 26; j++) {
      const double a = hash(j * 3.1 + i) * 6.28, f = lerp(-1, 0.5, hash(j * 1.7 + i * 5)), c = sqrt(1 - f * f * 0.8), u = cos(a);
      k.lock(at(sin(a) * 0.029 * c, abs(u) * 0.025 * c + 0.002, -0.012 + f * 0.042), at(sin(a) * 0.5, 0.35 * abs(u), -1).sub(o), {.len = 0.03 * z, .wide = 0.0082 * z, .thick = 0.36, .droop = 0.15, .skin = b, .points = 4, .on = "young"});
    }
    for (int s : {1, -1}) {
      for (const V2& hand : {V2{0.02, 0.034}, V2{-0.034, 0.032}}) k.cord("youngEar", {at(s * 0.02, 0.0, hand[0]), at(s * 0.036, -0.012, hand[0] + 0.008), at(s * hand[1] * 1.15, -0.026, hand[0] + 0.014)}, 0.0062 * z, b, {.cols = 6});
      k.bead("youngEar", at(s * 0.0185, 0.0405, 0.042), {0.0105 * z, 0.0115 * z, 0.0035 * z}, hd, {.rows = 7, .cols = 12, .turn = {0, r.left + 24 * s, -s * 24.0}});
      k.bead("youngEye", at(s * 0.0125, 0.0235, 0.0685), 0.0042 * z, hd, {.rows = 6, .cols = 8});
      k.bead("youngGlint", at(s * 0.0125 + 0.0012, 0.0252, 0.072), 0.0011 * z, hd, {.rows = 4, .cols = 6});
    }
    k.bead("youngNose", at(0, 0.0138, 0.0935), 0.0042 * z, hd, {.rows = 6, .cols = 8});
    // a tail that has got hold of the nearest thing
    k.cord("youngEar", {at(0, -0.002, -0.055), at(0.012, 0.004, -0.08), at(0.034, -0.012, -0.088), at(0.042, -0.028, -0.07)}, 0.0042 * z, b, {.cols = 6});
  }
}

// ---- up on two legs --------------------------------------------------------------------------------------------------------------------------------
void erect(APose& p, const ClipContext& a, double k, double up, double crouch, double ahead, double tip) {
  const Skel& s = p.skel;
  const V3 hip = s.j("LeftThigh"), kn = s.j("LeftShin"), ho = s.j("LeftFoot"), bt = s.j("LeftToe");
  const double long_ = hypot(hip[1] - kn[1], hip[2] - kn[2]) + hypot(kn[1] - ho[1], kn[2] - ho[2]), high = sin(tip * DEG);
  p.up += up * k;
  const Vec3 now = Now(p, a).at("LeftThigh");
  const double y = lerp(hip[1], ho[1] * 0.6 + hypot(ho[1] - bt[1], ho[2] - bt[2]) * high + (0.965 - 0.4 * crouch) * long_, k), z = lerp(hip[2], lerp(ho[2], bt[2], 0.42 + 0.45 * high) + ahead * a.L, k);
  p.y += (y - now.y) / a.L;
  p.z += (z - now.z) / a.L;
  p.shift("H", {.tip = tip * k});
  p.leg("H", {.lay = k * (1 - min(1.0, tip / 24))});
}

void prop(APose& p, const ClipContext& a, double k, double behind, double left) {
  const Skel& s = p.skel;
  const List<Str>& t = s.roles.tail;
  if (t.empty() || k <= 0) return;
  const Vec3 root = Now(p, a).at(t[0]);
  const V3 rest = s.j(t[0]), end = s.j(t.back());
  const double was = atan2(end[1] - rest[1], rest[2] - end[2]) / DEG, to = atan2(0.02 - root.y, behind * a.L) / DEG;
  // (turned by what is between the way it goes and the way it is to go, the trunk's own turn taken off it)
  double up = p.up;
  for (const Str& b : s.roles.back) if (const Quat* q = p.turns.get(b)) up -= (2 * atan2(q->x, q->w)) / DEG;
  p.tail({.up = k * (to - was + up), .left = left * k});
}

void onBody(APose& p, const ClipContext& a, std::string_view id, std::string_view bone, const V3& at, double k, const HandWay& o) {
  prowlers::reach(p, a, id, Now(p, a).at(bone, at), k, {.curl = o.curl * k, .splay = o.splay * k});
}

// ---- voices ----------------------------------------------------------------------------------------------------------------------------------------
AnimalClip call(const Voice& voice) {
  return prowlers::clip(voice.label, "voice", voice.end + 0.45, false, [v = voice](APose& p, double t, double, const ClipContext& a) {
    carried(p, a);
    const double k = hold(t, 0.05, 0.28, v.end, v.end + 0.42), low = max(0.0, -v.up);
    double b = 0;
    for (const V2& e : v.beats) { const double at = e[0], len = e[1]; b = max(b, hold(t, at, at + min(0.07, len * 0.4), at + len * 0.7, at + len)); }
    p.up += (v.up * 0.18 + v.jerk * 0.35 * b) * k;
    p.y -= 0.004 * low * k;
    p.neck({.up = (v.up * 0.55 + v.jerk * b) * k}).head({.up = (v.up * 0.5 + 6 * b) * k + v.shake * wave(t * 11) * b, .left = v.shake * 0.6 * wave(t * 8.3) * b});
    p.spine({.arch = (4 - v.jerk * 1.4 * b) * k});
    p.jaw(v.gape * b + 0.35 * v.gape * wave(t * 13) * 0.2 * b);
    p.turn("Tongue", -0.2 * v.gape * b);
    p.ears({.back = v.ears * k + 6 * b});
    p.tail({.up = 5 * k + 4 * b});
    p.blink(0.45 * b * k);
  }, {.marks = {{"call", voice.beats[0][0]}}});
}

List<V2> beats(int n, double first, double gap, double len) { return filled(n, [&](int i) { return V2{first + i * gap, len}; }); }

}  // namespace fx::animals::pouched
