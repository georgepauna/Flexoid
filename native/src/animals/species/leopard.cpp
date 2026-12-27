#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../felids.h"
#include "../gait.h"
#include "../kit.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;
using namespace felids;

CatForm formOf(const Traits& t) {
  const double brush = t.body["brush"];
  return formed(t, {.head = 1.18, .muzzle = 0.88, .wide = 0.93, .deep = 0.94, .dome = 1.05, .cheek = 0.98, .neck = 0.92, .chest = 0.94, .bone = 0.98, .paw = 1.14, .tail = {1.02 * brush, 1.12 * brush}});
}

/** How the marks lie, by pattern: small and solid on the head and the legs, rosettes over the trunk, big spots under it. */
const Sow& sowing(const Traits& t) {
  return t.kept.get<Sow>([&]() -> Sow {
    const CatForm F = formOf(t);
    const V3 head = headSpace(t, F).h(0, 0, 0);
    const double hy = head[1], hz = head[2], knee = layOf(t, F).knee;
    const Str pat = t.pattern;
    const double small = pat == "jaguar" ? 1.25 : pat == "snow" ? 1.2 : pat == "cheetah" ? 0.95 : pat == "faint" ? 0.8 : 1;
    const Sown rose = pat == "jaguar" ? Sown{.gap = 0.076, .r = 0.0345, .kind = 2, .fill = 0.0062} : pat == "snow" ? Sown{.gap = 0.074, .r = 0.031, .kind = 3, .fill = 0.0055} : Sown{.gap = 0.0565, .r = 0.0252, .kind = 1, .fill = 0.0055};
    const auto dot = [](double gap, double r, int kind = 0) { return Opt<Sown>(Sown{.gap = gap, .r = r, .kind = kind}); };
    return [=](const Bare& q) -> Opt<Sown> {
      const bool leg = q.part == "foreleg" || q.part == "hindleg";
      if (q.part == "chin") return {};
      if (q.part == "muzzle") return q.y > hy + 0.02 && q.z < hz + 0.13 ? dot(0.017, 0.0042) : Opt<Sown>();
      if (q.part == "head") return q.z > hz + 0.125 ? Opt<Sown>() : dot(0.0195 * small, 0.0056 * small);
      if (pat == "cheetah") {
        if (q.part == "paw") return {};
        if (leg) return dot(0.03, 0.0095);
        if (q.part == "neck") return dot(0.024, 0.0072);
        if (q.part == "tail") return q.s > 0.6 ? Opt<Sown>() : dot(0.026, 0.0085);
        return q.round < -30 ? Opt<Sown>() : dot(0.031, 0.0106);
      }
      if (pat == "faint") return q.part == "paw" || q.part == "tail" ? Opt<Sown>() : leg ? dot(0.034, 0.0088) : dot(0.04, 0.0088);
      if (q.part == "paw") return dot(0.026 * small, 0.0065 * small);
      if (leg) return q.y < knee + 0.05 || q.n[0] * sign(q.x) < -0.2 ? dot(0.037 * small, 0.0118 * small) : Opt<Sown>(rose);
      if (q.part == "neck") return q.s > 0.5 ? dot(0.031 * small, 0.0092 * small) : dot(0.043 * small, 0.0145 * small, pat == "rosettes" ? 1 : pat == "snow" ? 3 : 0);
      if (q.part == "tail") return q.s > 0.55 ? Opt<Sown>() : pat == "snow" ? dot(0.06, 0.023, 3) : dot(0.038, 0.0135);
      return q.round < -30 ? dot(0.05, 0.0155) : Opt<Sown>(rose);
    };
  });
}
double pale(const Spot& p, double wob) {
  if (p.part == "foreleg" || p.part == "hindleg") return 0.9 * edge(-p.nx * p.side + wob * 0.012, 0.35, 0.15);
  if (p.part == "tail") return 0.85 * p.under(-32, 14);
  return p.part == "trunk" || p.part == "neck" ? p.under(-30 + wob * 0.6, 10) : 0;
}

void parts(Kit& k) {
  const CatForm F = formOf(k.traits);
  sowOn(k);
  catParts(k, F, {.ear = k.opt("ears") == "tufted" ? "tufted" : "round"});
  catFur(k, F, k.b("fur") * 0.85, {.tail = max(0, k.b("brush") - 1) * 1.1, .cheeks = k.opt("ruff") == "cheeks" ? 1.15 : k.b("fur") > 1.2 ? 0.45 : 0});
  combed(k);
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const CatForm F = formOf(t);
  const HeadSpace& at = headSpace(t, F);
  const auto& h = at.h;
  const double hs = at.hs, wob = 24 * (noise(p.x, p.y, p.z, 0.05, t.seed) - 0.5);
  const bool head = p.part == "head" || p.part == "muzzle" || p.part == "chin";
  const Str& tail = t.options["tail"];
  p.set(c["coat"]);
  if (!head) p.mix(c["back"], 0.6 * edge(p.round + wob, 56, 16) * (p.part == "trunk" || p.part == "neck" ? 1 : 0)).mix(c["light"], pale(p, wob));
  if (p.on == "fur" || p.on == "ruff") {
    const bool ruff = p.on == "ruff", coat = p.y > layOf(t, F).low + 0.085 && !(ruff && noise(p.x, p.y, p.z, 0.03, 4) > 0.36);
    return void(p.set(coat ? c["coat"] : c["light"]).mix(c["dark"], ruff && abs(p.z - h(0, 0, 0.022)[2]) < 0.0055 * hs && p.y < h(0, 0.03, 0)[1] ? 0.8 : 0));
  }
  if (p.on == "ear") return void(p.set(c["dark"]).mix(c["light"], 1 - edge(hypot(abs(p.x) / hs - 0.07, (p.y - h(0, 0.112, 0)[1]) / hs), 0.0095, 0.003)));
  if (catTags(p, c)) return;
  if (t.pattern != "plain" && p.cut.empty()) {
    const auto [ring, mid] = marks(p, t, sowing(t));
    p.mix(c["middle"], 0.8 * mid * (1 - pale(p, wob))).mix(c["spot"], ring);
    if (p.part == "tail" && tail == "banded" && p.s > 0.6) p.mix(c["spot"], tailRings(p, 11, 0.55, 0.86));
    if (p.part == "tail" && tail == "plain" && p.s > 0.55) p.mix(c["spot"], tailRings(p, 9, 0.5, 0.93));
  }
  if (p.part == "tail" && tail == "black tip") p.mix(c["dark"], edge(p.s + 0.02 * wob / 24, t.body["tail"] < 0.5 ? 0.62 : 0.9, 0.03));
  catFace(p, c, at, F, {.tear = 0.9, .tearTo = t.options["tears"] == "short" ? "nose" : "mouth", .brow = 0.7});
}

OwnClips clips() {
  const Clips own{
    {"Call", clipOf("Call: a saw, a chirp", "voice", 3.2, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      if (a.options["tears"] == "to the mouth") {
        // a cheetah does not roar: it chirps like a bird, with its whole chin
        const double k = hold(t, 0.1, 0.4, 2.6, 3);
        double c = 0;
        for (const double s : {0.5, 0.95, 1.65, 2.1}) c += hold(t, s, s + 0.07, s + 0.11, s + 0.24);
        p.neck({.up = 10 * k + 3 * c, .left = 14 * keys(t, {{0, 0}, {1.2, 0}, {1.5, 1}, {2.6, 1}, {3.1, 0}})}).head({.up = 6 * k + 5 * c});
        p.jaw(4 * k + 22 * c);
        p.spine({.arch = 5 * c});
        p.ears({.back = 8 * k + 8 * c});
        p.blink(0.35 * c);
        flick(p, 20 * k * wave(t), 0);
        return;
      }
      // like a saw through wood: a stroke out, a stroke in, six times, the head going with it
      const double k = hold(t, 0.1, 0.5, 2.6, 3.1), s = wave((t - 0.45) * 2.4) * hold(t, 0.35, 0.6, 2.4, 2.7);
      p.neck({.up = -13 * k + 3 * s}).head({.up = 6 * k + 7 * s});
      p.jaw(15 * k + 11 * s);
      p.spine({.arch = 5 * k + 7 * s});
      p.z += 0.02 * s;
      p.y -= 0.05 * k;
      p.turn("Tongue", -8 * k - 6 * s);
      p.ears({.back = 24 * k + 5 * s, .out = 8 * k});
      p.blink(0.4 * k);
      p.tail({.up = 10 * k, .sweep = 18 * k * wave(t * 0.5)});
      flick(p, 30 * k * wave(t), 0);
    }, {.marks = {{"call", 0.5}}})},
    {"Sprint", clipOf("Sprint", "move", "sprint", true, [](APose& p, double, double u, const ClipContext& a) {
      carried(p, a, 1);
      p.neck({.up = -14});
      stride(p, a.gaits["sprint"], u);
      openStride(p, u, 0.09);
      // the head flies on level through all of it, the tail goes against the hips
      p.level(1).head({.up = 3});
      p.tail({.up = 4, .sweep = 12 * wave(u), .at = u + 0.1, .turns = 0.4, .dip = 14});
      p.ears({.back = 44});
      p.jaw(13);
    })},
    {"Climb", clipOf("Climb a trunk", "tricks", 1.5, true, [](APose& p, double, double u, const ClipContext& a) {
      carried(p, a);
      // both forepaws reach and take hold, then the hind legs come up under it and push
      const auto reach = [&](double v) { return keys(v, {{0, 0}, {0.3, 1}, {0.42, 1}, {0.9, 0}, {1, 0}}); };
      const auto push = [&](double v) { return keys(v, {{0, 1}, {0.12, 1}, {0.45, 0}, {0.55, 0}, {1, 1}}); };
      const auto round = [&](double late) { return mod(mod(u - late, 1) + 1, 1); };
      rear(p, a, 80, 0);
      p.y += 0.62 + 0.22 * keys(u, {{0, 0.5}, {0.3, 0.86}, {0.45, 0.6}, {0.55, 0.4}, {1, 0.5}});
      p.spine({.arch = 22 - 30 * reach(u) * push(u)});
      for (const auto& [id, late] : {std::pair{"FL", 0.05}, std::pair{"FR", -0.05}}) {
        const double r = reach(round(late));
        p.leg(id, {.splay = 15, .free = 1, .joints = {40 + 38 * r, 52 - 34 * r, -16 + 6 * r, -28}});
      }
      for (const auto& [id, late] : {std::pair{"HL", -0.04}, std::pair{"HR", 0.04}}) {
        const double q = push(round(late));
        p.leg(id, {.splay = 17, .free = 1, .joints = {-6 - 54 * q, -34 + 34 * q, 26 - 16 * q, 24 - 20 * q}});
      }
      p.neck({.up = -30}).head({.up = -8, .left = 5 * wave(u)});
      p.ears({.back = 18});
      p.jaw(7);
      p.tail({.up = 46, .curl = 34, .sweep = 16 * wave(u), .wave = 5, .at = u});
    })},
    {"Drape", clipOf("Hang over a branch", "rest", 8, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // flat on its belly along a branch that is a leg's length up, all four legs and the tail hanging down beside it
      p.lie = 1;
      p.sink = -1.5;
      p.breathe(u * 2, 1.4);
      p.spine({.arch = 7, .left = 5});
      const double s = wave(u), q = wave(u + 0.3);
      p.leg("FL", {.splay = 13, .free = 1, .joints = {18 + 4 * s, -24 + 3 * q, -8, -34}}).leg("FR", {.splay = 11, .free = 1, .joints = {42 - 3 * s, -36 - 4 * q, -12, -34}});
      p.leg("HL", {.splay = 14, .free = 1, .joints = {-32 + 3 * q, 66, -52, -34}}).leg("HR", {.splay = 13, .free = 1, .joints = {-12 - 4 * s, 44, -46, -36}});
      const double up = hold(t, 2.6, 3.2, 5, 5.9);
      p.neck({.up = -40 + 34 * up, .left = 16 - 22 * up}).head({.up = 9 * (1 - up), .left = 12 - 20 * up, .tilt = 13 * (1 - up)});
      p.tail({.up = -38, .curl = -20, .sweep = 12 * wave(u * 2), .wave = 5, .at = u * 2});
      flick(p, 26 * hold(t, 1, 1.3, 1.4, 1.9) - 22 * hold(t, 6, 6.3, 6.4, 7), 10);
      p.ears({.turn = 16 * hold(t, 2.4, 2.6, 3.4, 3.8)}, 'L').ears({.back = 14 * hold(t, 6.4, 6.5, 6.6, 6.8)}, 'R');
      p.blink(max(1 - 0.85 * up, blinks(t, 3.8)));
    })},
  };
  OwnClips all = CAT_CLIPS();
  all.take(bigCat());
  for (const auto& [name, clip] : own) all[name] = withBlades(clip);
  return all;
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------
/** A profile of a `lathe` in its own units. */
List<V2> scaled(const List<V2>& profile, double r) { return mapped(profile, [&](const V2& p) { return V2{p[0] * r, p[1] * r}; }); }
/** How long a closed ring of points is. */
double lengthOf(const List<RingPoint>& ring) {
  double x = 0;
  for (size_t i = 0; i < ring.size(); i++) x += ring[i].p.distanceTo(ring[(i + 1) % ring.size()].p);
  return x;
}

void feathers(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 0.78;
  const Mat4 m = seat(k, r * 0.86, {.ahead = -a.r * 0.06, .tilt = -14, .up = -r * 0.05});
  const Skin s = k.on(a.bone);
  const auto P = [&](double q, double y, double o = 0) { return Vec3(sin(q) * (r + o), y * r, cos(q) * (r + o)).applyMatrix4(m); };
  const auto out = [&](double q) { return Vec3(sin(q), 0, cos(q)).transformDirection(m); };
  const Vec3 up = Vec3(0, 1, 0).transformDirection(m), face = Vec3(0, 0, 1).transformDirection(m);
  lathe(k.sink("band"), scaled({{0.94, 0}, {1, 0.0}, {1.05, 0.16}, {1.0, 0.34}, {0.93, 0.34}, {0.94, 0}}, r), m, s, {.cols = k.n(28)});
  for (int i = 0; i < 30; i++) {
    const double q = (i / 30.0) * PI * 2;
    k.bead(i % 3 ? "bead" : "bead2", P(q, 0.06, r * 0.055), r * 0.062, s, {.rows = 4, .cols = 6});
    k.bead(i % 3 == 1 ? "bead" : "bead2", P(q, 0.28, r * 0.055), r * 0.062, s, {.rows = 4, .cols = 6});
  }
  gem(k, {P(0, 0.17, r * 0.07), out(0)}, r * 0.17, s, {.set = "bead2", .stone = "bead"});
  // the fan: from ear to ear over the back of the band, the longest in the middle
  const int n = 9;
  for (int i = 0; i < n; i++) {
    const double f = (double(i) / (n - 1)) * 2 - 1, len = r * (2.35 - 0.95 * f * f);
    const Vec3 b = P(PI - f * 1.75, 0.2, -r * 0.03), d = up.clone().multiplyScalar(cos(f * 0.95)).add({sin(f * 0.95), 0, 0}).addScaledVector(out(PI), 0.16).normalize();
    const Vec3 side = Vec3().crossVectors(d, face).normalize(), bow = out(PI).multiplyScalar(len * 0.12);
    const Curve way = curve(List<Vec3>{b, b.clone().addScaledVector(d, len * 0.5).addScaledVector(bow, -0.6), b.clone().addScaledVector(d, len).addScaledVector(bow, 0.8)});
    const auto shape = [&](double e) { return r * 0.34 * pow(max(0, sin(PI * min(1, 0.1 + 0.88 * pow(e, 0.85)))), 0.6); };
    const auto piece = [&](std::string_view c, double from, double to) {
      sweep(k.sink(c), filled(8, [&](int j) { return way(lerp(from, to, j / 7.0)); }), [&](double e) { return Girth(r * 0.045, max(r * 0.02, shape(lerp(from, to, e)))); }, s, {.cols = 6, .caps = true, .up = face});
    };
    piece(i % 2 ? "feather2" : "feather", 0.12, 0.78);
    piece("tip", 0.76, 1);
    sweep(k.sink("band"), mapped(List<double>{0.1, 0.4, 0.7, 0.92}, [&](double e) { return way(e).addScaledVector(face, r * 0.03); }), r * 0.022, s, {.cols = 5, .caps = true});
    for (const int g : {1, -1, 0}) k.lock(b.clone().addScaledVector(face, r * 0.05), d.clone().addScaledVector(side, g * 0.42), {.len = r * 0.62, .wide = r * 0.12, .thick = 0.4, .skin = s, .points = 4, .sink = "down", .belly = 0.5});
  }
  // two strings of beads down before the ears
  k.sides([&](int x) {
    const Vec3 c = P(x * 1.12, 0.05, r * 0.08);
    for (int i = 0; i < 6; i++) k.bead(i % 2 ? "bead" : "bead2", c.clone().add({x * r * 0.03 * i, -r * 0.115 * (i + 0.6), 0}), r * 0.062, s, {.rows = 4, .cols = 6});
    for (const double g : {0.0, 0.35}) k.lock(c.clone().add({x * r * 0.18, -r * 0.76, 0}), {x * 0.15, -1, g - 0.2}, {.len = r * 0.5, .wide = r * 0.085, .thick = 0.35, .skin = s, .sink = g != 0 ? "tip" : "feather"});
  });
}

void chain(Kit& k) {
  const Anchor& a = k.need("neck");
  const Vec3 z = a.ahead;
  const double big = a.r * 0.33, wire = big * 0.23;
  const auto ring = k.ring(a.at, z, 48, wire * 1.4);
  const int n = max(10, toInt(fx::round(lengthOf(ring) / (big * 1.32) / 2)) * 2);
  pressed(k, a.at, z, big * 1.3, ring);
  const auto link = [&](const Vec3& p, const Vec3& d, const Vec3& side, const Skin& s, double gap = 0) {
    const auto pts = filled(14, [&](int j) { const double q = (gap / 2 + (j / (gap != 0 ? 13.0 : 14.0)) * (1 - gap)) * PI * 2; return p.clone().addScaledVector(d, cos(q) * big).addScaledVector(side, sin(q) * big * 0.62); });
    sweep(k.sink("iron"), pts, wire, s, {.closed = gap == 0, .cols = 7, .caps = gap != 0});
  };
  for (int i = 0; i < n; i++) {
    const double f = double(i) / n;
    const RingPoint q = ringAt(ring, f);
    const Vec3 d = ringAt(ring, f + 0.01).p.sub(ringAt(ring, f - 0.01).p).normalize(), flat = Vec3().crossVectors(d, q.n).normalize();
    const Vec3 side = i % 2 ? flat.clone().multiplyScalar(0.94).addScaledVector(q.n, 0.34).normalize() : flat.clone().multiplyScalar(0.34).addScaledVector(q.n, -0.94).normalize();
    link(q.p.clone().addScaledVector(q.n, i % 2 ? 0 : wire * 0.8), d, side, k.skinAt(q.p));
  }
  // the padlock on the breast, and what is left of the chain
  const RingPoint low = ringAt(ring, 0.5);
  const Skin s = k.skinAt(low.p);
  const Vec3 down = Vec3(0, -1, 0).addScaledVector(low.n, 0.18).normalize(), x(1, 0, 0), c = low.p.clone().addScaledVector(low.n, wire * 2.2).addScaledVector(down, big * 1.25);
  const Mat4 m = facing(c, low.n.clone().add({0, 0.25, 0.3}));
  box(k.sink("lock"), m, {big * 1.5, big * 1.35, big * 0.6}, s);
  hoop(k, "lock", filled(16, [&](int i) { const double q = (i / 16.0) * PI * 2; return Vec3(cos(q) * big * 0.76, sin(q) * big * 0.68, 0).applyMatrix4(m); }), big * 0.07, s);
  k.cord("iron", mapped(List<V2>{{-0.45, 0.6}, {-0.45, 1.05}, {-0.25, 1.3}, {0, 1.38}, {0.25, 1.3}, {0.45, 1.05}, {0.45, 0.6}}, [&](const V2& q) { return Vec3(q[0] * big, q[1] * big, 0).applyMatrix4(m); }), wire * 0.95, s, {.cols = 7});
  ball(k.sink("hole"), m.clone().multiply(Mat4().makeTranslation(0, big * 0.12, big * 0.3)).multiply(Mat4().makeScale(big * 0.17, big * 0.17, big * 0.05)), s, {.rows = 4, .cols = 8});
  box(k.sink("hole"), m.clone().multiply(Mat4().makeTranslation(0, -big * 0.15, big * 0.3)), {big * 0.13, big * 0.36, big * 0.06}, s);
  const Vec3 side = low.p.clone().add({-big * 1.5, big * 0.1, 0}).addScaledVector(low.n, wire * 1.5);
  for (int i = 0; i < 3; i++) link(side.clone().addScaledVector(down, big * (0.75 + 1.4 * i)).addScaledVector(x, -big * 0.05 * i), down, i % 2 ? x : low.n, s, i == 2 ? 0.2 : 0);
}

void anklets(Kit& k) {
  const double off = 0.004 + 0.004 * k.b("fur"), size = 0.0118;
  for (const Cuff& c : listOf<Cuff>(cuffs(k, "fore", 1, 0.86), cuffs(k, "hind", 2, 0.66))) {
    const Skin s = k.skinAt(c.p);
    k.strap("cord", c.p, c.d, {.wide = size * 3.4, .thick = 0.004, .off = off - 0.002, .cols = 20, .limbs = true, .skin = [&](const Vec3&) { return s; }});
    for (const int row : {0, 1}) {
      const auto ring = k.ring(c.p.clone().addScaledVector(c.d, (row ? -1 : 1) * size * 1.15), c.d, 24, off + size * 0.45, true);
      const int n = max(10, toInt(fx::round(lengthOf(ring) / (size * 2.1))));
      for (int i = 0; i < n; i++) k.bead((i + row) % 3 ? "bead" : "bead2", ringAt(ring, (i + 0.5 * row) / n).p, {size, size * 0.95, size}, s, {.rows = 4, .cols = 6});
    }
    const auto low = k.ring(c.p.clone().addScaledVector(c.d, -size * 2.6), c.d, 24, off + size * 0.9, true);
    for (int i = 0; i < 10; i++) {
      const RingPoint q = ringAt(low, i / 10.0);
      const Vec3 p = q.p.clone().add({0, -size * 0.7, 0});
      if (i % 2) {
        ball(k.sink("shell"), facing(p, q.n, {size * 0.8, size * 1.35, size * 0.6}), s, {.rows = 6, .cols = 8});
        ball(k.sink("cord"), facing(p.clone().addScaledVector(q.n, size * 0.5), q.n, {size * 0.12, size * 0.85, size * 0.16}), s, {.rows = 4, .cols = 5});
      } else {
        k.bead("bell", p, size * 0.95, s, {.rows = 5, .cols = 8});
        k.bead("cord", p.clone().add({0, -size * 0.8, 0}), size * 0.3, s, {.rows = 3, .cols = 5});
      }
    }
  }
}

void racer(Kit& k) {
  const Anchor& g = k.need("girth");
  const double t = g.r * 0.045, fur = 0.005 * k.b("fur");
  const Sheet grid = over(k, [&] { return k.cover("cloth", topLine(k, 0.33, 0.8, 8), {.reach = [&](double f) { return g.r * (1.7 + 0.35 * f); }, .off = t * 0.5 + fur, .thick = t * 0.7, .rows = 16, .cols = 26, .hang = false, .hem = "hem"}); });
  const int R = static_cast<int>(grid.size()) - 1, C = static_cast<int>(grid[0].size()) - 1;
  const auto s = k.strap("strap", g.at, {0, 0, 1}, {.wide = g.r * 0.2, .thick = t, .off = t * 0.3 + fur, .arc = V2{104, 256}});
  const RingPoint& b = s[toInt(fx::round((double(s.size()) - 1) * 0.2))];
  buckle(k, "metal", b, g.r * 0.22, {0, 1, 0}, k.trunkAt(b.p));
  breastband(k, "strap", k.j("Chest")[1] - g.r * 0.05, 128, {.wide = g.r * 0.17, .thick = t, .off = t * 0.4 + fur});
  const int middle = toInt(fx::round(C / 2.0));
  double high = 0;
  for (int i = 1; i <= C; i++) high += grid[0][i].distanceTo(grid[0][i - 1]);
  const double long_ = grid[0][middle].distanceTo(grid[R][middle]), w = g.r * 0.56, U = w / long_, V = w / high;
  // the number lies on the cloth: a round patch and a 7 drawn on it
  k.sides([&](int x) {
    const auto at = [&](double u, double v, double up) {
      const double f = R * 0.36 + u * R, c = x > 0 ? C * 0.235 + v * C : C * 0.765 - v * C;
      const int i = toInt(clamp(floor(f), 0, R - 1)), j = toInt(clamp(floor(c), 0, C - 1));
      const double a = clamp(f - i, 0, 1), e = clamp(c - j, 0, 1);
      const Vec3 p = grid[i][j].clone().lerp(grid[i + 1][j], a).lerp(grid[i][j + 1].clone().lerp(grid[i + 1][j + 1], a), e);
      Vec3 n = (grid[i + 1][j] - grid[i][j]).cross(grid[i][j + 1] - grid[i][j]).normalize();
      if (n.x * x < 0) n.negate();
      return p.clone().addScaledVector(n, up);
    };
    const Vec3 side(x, 0.1, 0);
    sheet(k.sink("patch"), 5, 28, [&](double u, double v, Vec3& o) { const double q = u * PI * 2; o = at(cos(q) * U * v, sin(q) * V * v, t * (0.9 - 0.7 * smoothstep(0.9, 1, v))); }, [&](const Vec3& p) { return k.trunkAt(p); }, side, true);
    // (it is read from left to right on both sides)
    const auto line = mapped(List<V2>{{-0.42, 0.5}, {0, 0.52}, {0.42, 0.5}, {0.14, 0.02}, {-0.08, -0.58}}, [&](const V2& q) { return at(-q[0] * x * U, q[1] * V, t * 1.05); });
    for (const auto& part : {List<Vec3>(line.begin(), line.begin() + 3), List<Vec3>(line.begin() + 2, line.end())}) k.cord("number", part, Girth(t * 0.3, w * 0.11), k.trunkAt, {.cols = 6, .up = side});
    hoop(k, "hem", filled(28, [&](int i) { const double q = (i / 28.0) * PI * 2; return at(cos(q) * U, sin(q) * V, t * 0.5); }), t * 0.4, k.trunkAt);
  });
}

void goggles(Kit& k) {
  const Vec3 e = v3(k.j("LeftEye")), H = v3(k.j("Head"));
  const Skin s = k.on("Head");
  const double eyes = e.x * 0.86, gap = e.z - H.z;
  List<Vec3> inner;
  k.sides([&](int x) {
    const Vec3 c(e.x * x, e.y + eyes * 0.02, e.z), d = Vec3(0.42 * x, 0.12, 1).normalize();
    const Opt<Vec3> far = k.flesh.hit(c, d, 0.2);
    const double r = eyes * 0.8;
    const Mat4 m = facing(c.clone().addScaledVector(d, max(0.2 * eyes, far ? far->distanceTo(c) - 0.35 * eyes : 0)), d, 1).multiply(Mat4().makeRotationX(PI / 2));
    lathe(k.sink("leather"), scaled({{1.2, -0.75}, {1.16, -0.2}, {1.04, 0.3}, {0.9, 0.3}, {0.9, -0.3}}, r), m, s, {.cols = k.n(20)});
    lathe(k.sink("brass"), turned(scaled({{0.86, 0.3}, {0.88, 0.62}, {1.0, 0.7}, {1.13, 0.58}, {1.14, 0.28}, {1.0, 0.2}}, r)), m, s, {.cols = k.n(22)});
    lathe(k.sink("glass"), turned(scaled({{0, 0.68}, {0.45, 0.63}, {0.89, 0.46}}, r)), m, s, {.cols = k.n(16)});
    for (int i = 0; i < 6; i++) {
      const double q = ((i + 0.5) / 6) * PI * 2;
      k.bead("brass", Vec3(cos(q) * r * 1.15, r * 0.45, sin(q) * r * 1.15).applyMatrix4(m), r * 0.1, s, {.rows = 4, .cols = 6});
    }
    const Vec3 middle = Vec3(0, 0, 0).applyMatrix4(m);
    inner.push_back(middle.clone().add({-x * r * 0.86, r * 0.1, r * 0.35}));
    const Vec3 out = middle.clone().add({x * r * 1.0, 0, -r * 0.3});
    if (const Opt<Vec3> hold = k.flesh.hit({0, e.y, e.z - gap * 0.36}, {double(x), 0, 0}, 0.5))
      k.cord("brass", {out, out.clone().lerp(*hold, 0.5).add({x * r * 0.12, 0, 0}), hold->clone().add({x * 0.004, 0, 0})}, Girth(r * 0.08, r * 0.2), s, {.cols = 6, .up = Vec3(x, 0, 0)});
  });
  k.cord("brass", {inner[0], inner[0].clone().lerp(inner[1], 0.5).add({0, eyes * 0.14, eyes * 0.08}), inner[1]}, eyes * 0.1, s, {.cols = 6});
  // the strap goes back over the cheekbones and round behind the ears
  // (its plane rises to the nape: under the ears and over the root of the neck)
  const double u = (e.y - H.y) / 0.0575;
  k.strap("strap", {0, H.y + 0.064 * u, H.z + 0.03 * u}, {0, 1, 0.31}, {.wide = eyes * 0.5, .thick = eyes * 0.12, .off = 0.002 + 0.003 * k.b("fur"), .limbs = true, .arc = V2{-124, 124}, .skin = [&](const Vec3& p) { return p.z > H.z - 0.005 ? s : k.skinAt(p); }});
}

void packs(Kit& k) {
  const Anchor& g = k.need("girth");
  const double t = g.r * 0.05, fur = 0.005 * k.b("fur");
  const Sheet grid = over(k, [&] { return k.cover("flap", topLine(k, 0.38, 0.66, 5), {.reach = g.r * 1.35, .off = t * 0.5 + fur, .thick = t, .rows = 8, .cols = 20, .hem = "leather"}); });
  const int R = static_cast<int>(grid.size()) - 1, C = static_cast<int>(grid[0].size()) - 1;
  const double z0 = grid[0][C / 2].z, z1 = grid[R][C / 2].z, mid = (z0 + z1) / 2, len = z1 - z0;
  const RingPoint bk = ringAt(k.strap("leather", {0, g.at.y, lerp(z0, z1, 0.72)}, {0, 0, 1}, {.wide = g.r * 0.2, .thick = t, .off = t * 1.6 + fur}), 0.42);
  buckle(k, "metal", bk, g.r * 0.23, {0, 1, 0}, k.trunkAt(bk.p));
  breastband(k, "leather", k.j("Chest")[1] - g.r * 0.1, 122, {.wide = g.r * 0.17, .thick = t, .off = t * 0.4 + fur});
  k.sides([&](int x) {
    const Vec3& e = grid[toInt(fx::round(R / 2.0))][toInt(fx::round(C * (x > 0 ? 0.08 : 0.92)))];
    const Skin s = k.trunkAt(e);
    const double h = g.r * 0.95, d = g.r * 0.4;
    const Vec3 c = e.clone().add({x * d * 0.62, -h * 0.22, 0}), size(d, h, len * 1.06);
    const auto P = [&](double u, double v, double w) { return c.clone().add({x * u * size.x, v * size.y, w * size.z}); };
    // a full bag: a box with soft corners, wider below
    ball(k.sink("canvas"), Mat4().makeScale(size.x, size.y, size.z).setPosition(c), s, {.rows = 12, .cols = 20, .warp = [](Vec3& p) {
      const auto q = [](double v) { return sign(v) * pow(abs(v), 0.42) * 0.5; };
      p.set(q(p.x), q(p.y), q(p.z));
      p.x *= 1 + 0.22 * (0.4 - p.y);
      p.z *= 1 + 0.08 * (0.3 - p.y);
    }});
    const auto brim = [](double u) { return -0.1 + 0.16 * pow(2 * u - 1, 2); };
    sheet(k.sink("flap"), 8, 8, [&](double u, double v, Vec3& o) {
      const double w = (u - 0.5) * 1.1;
      o = v < 0.4 ? P(lerp(-0.42, 0.44, v / 0.4), 0.53 + 0.04 * sin((v / 0.4) * PI), w) : P(0.55 + 0.05 * sin(((v - 0.4) / 0.6) * PI), lerp(0.5, brim(u), (v - 0.4) / 0.6), w);
    }, [&] { return s; }, [&](const Vec3& p) { return (p - c).normalize(); });
    k.cord("leather", mapped(List<double>{0, 0.25, 0.5, 0.75, 1}, [&](double u) { return P(0.565, brim(u), (u - 0.5) * 1.1); }), t * 0.4, s, {.cols = 5});
    for (const double w : {-0.24, 0.24}) {
      k.cord("leather", {P(0.5, 0.54, w), P(0.62, 0.3, w), P(0.64, 0.0, w), P(0.64, -0.26, w)}, Girth(t * 0.4, g.r * 0.055), s, {.cols = 6, .up = Vec3(x, 0, 0)});
      buckle(k, "metal", {P(0.68, -0.06, w), Vec3(x, 0, 0)}, g.r * 0.13, {0, 1, 0}, s);
    }
    // a pocket at the end with a cup on it
    if (x > 0) {
      const double r = g.r * 0.17;
      const Mat4 m = facing(P(0.1, -0.05, 0.62).add({0, -g.r * 0.05, g.r * 0.1}), {0.25, 0.1, 1}).multiply(Mat4().makeRotationX(PI / 2));
      lathe(k.sink("tin"), scaled({{0, 0}, {0.9, 0}, {1, 0.1}, {1.06, 1.2}, {1.14, 1.25}, {1.0, 1.25}, {0.94, 0.15}, {0, 0.12}}, r), m, s, {.cols = k.n(16)});
      k.cord("tin", mapped(List<V2>{{0.95, 1.05}, {1.6, 1.0}, {1.65, 0.45}, {0.95, 0.3}}, [&](const V2& q) { return Vec3(q[0] * r, q[1] * r, 0).applyMatrix4(m); }), r * 0.1, s, {.cols = 5});
    }
  });
  // the blanket roll over the back, with its two straps
  const Vec3& under = grid[2][C / 2];
  const Vec3 top = k.flesh.hit({0, under.y - 0.05, mid - len * 0.2}, {0, 1, 0}, 1, true).value_or(under);
  const double y = max(top.y, under.y) + g.r * 0.24 + t, z = mid - len * 0.16, r = g.r * 0.25, half = g.r * 0.95;
  const Skin s = k.on(k.skel.names[0]);
  const Mat4 ax = Mat4().makeRotationZ(-PI / 2).setPosition(-half, y, z);
  lathe(k.sink("roll"), mapped(List<V2>{{0, 0.02}, {0.4, 0}, {0.8, 0}, {1, 0.06}, {1.02, 0.5}, {1, 0.94}, {0.8, 1}, {0.4, 1}, {0, 0.98}}, [&](const V2& p) { return V2{p[0] * r, p[1] * half * 2}; }), ax, s, {.cols = k.n(18)});
  const auto round = [&](double at, int n, double wide) { return filled(n, [&](int i) { const double q = (double(i) / n) * PI * 2; return Vec3(at, y + sin(q) * r * wide, z + cos(q) * r * wide); }); };
  for (const int x : {1, -1}) {
    for (const double q : {0.3, 0.62}) hoop(k, "canvas", round(x * (half + 0.002), 14, q), r * 0.05, s, 5);
    hoop(k, "leather", round(x * half * 0.52, 18, 1.05), {t * 0.45, g.r * 0.055}, s, 6, {1, 0, 0});
  }
}

List<WearDef> wardrobe() {
  const ChannelLook teal{"plastic", "#2a9aa0"}, canvas{"cloth", "#22304a"};
  return {
    {.id = "leopard-feathers", .label = "Feather headdress", .about = "A beaded band with a fan of long feathers, white at the root and dark at the tip, and a stone over the brow.", .slot = "head",
     .channels = {{"band", {"leather", "#7a3b24"}}, {"bead", teal}, {"bead2", {"plastic", "#e8b53c"}}, {"feather", {"hair", "#d8452e"}}, {"feather2", {"hair", "#e9a83a"}}, {"down", {"hair", "#f4ecdc"}}, {"tip", {"hair", "#27304a"}}}, .for_ = CATS(), .build = feathers},
    {.id = "leopard-chain", .label = "Chain collar", .about = "Heavy iron links round the neck, a padlock, and three links that hang from it, the last one broken.", .slot = "neck",
     .channels = {{"iron", {"metal", "#7d848c"}}, {"lock", {"metal", "#b98a3a"}}, {"hole", {"metal", "#2a2422"}}}, .for_ = CATS(), .build = chain},
    {.id = "leopard-anklets", .label = "Anklets", .about = "Two strings of beads and a ring of shells and bells over every paw.", .slot = "feet",
     .channels = {{"cord", {"leather", "#5c3a26"}}, {"bead", teal}, {"bead2", {"plastic", "#d8452e"}}, {"shell", {"plastic", "#f2e8d4"}}, {"bell", {"metal", "#dcab37"}}}, .for_ = CATS(), .build = anklets},
    {.id = "leopard-racer", .label = "Racing vest", .about = "A light striped vest for the track with a white number on each side, a girth and a strap across the breast.", .slot = "body",
     .channels = {{"cloth", {"stripe", "#d5432f"}}, {"hem", canvas}, {"patch", {"cloth", "#f6f1e6"}}, {"number", canvas}, {"strap", canvas}, {"metal", {"metal", "#b9b3a4"}}}, .for_ = CATS(), .build = racer},
    {.id = "leopard-goggles", .label = "Goggles", .about = "Round goggles against wind and dust, leather on the inside, on a strap behind the ears.", .slot = "face",
     .channels = {{"brass", {"metal", "#b98a3a"}}, {"leather", {"leather", "#4c3122"}}, {"glass", {.kind = "glass", .color = "#e9a23c", .opacity = 0.42}}, {"strap", {"leather", "#6b3a22"}}}, .for_ = CATS(), .build = goggles},
    {.id = "leopard-packs", .label = "Explorer's packs", .about = "Two canvas bags with flaps and buckles, a rolled blanket across the back and a tin cup.", .slot = "back",
     .channels = {{"canvas", {"cloth", "#8b8455"}}, {"flap", {"cloth", "#6f6a42"}}, {"leather", {"leather", "#5c3b27"}}, {"metal", {"metal", "#c9a04a"}}, {"roll", {"knit", "#b5563c"}}, {"tin", {"metal", "#aab2b8"}}}, .for_ = CATS(), .build = packs},
  };
}

SpeciesDef leopard() {
  Rec<SliderDef> sliders = CAT_SLIDERS();
  sliders["brush"] = {"Fur on its tail", 0.7, 2};
  return {
    .id = "leopard",
    .label = "Leopard",
    .about = "Spotted, supple and strong enough to carry its dinner up a tree; with its cousins from the jaguar to the cheetah.",
    .group = "jungle",
    .plan = "quadruped",
    .scale = 1.5,
    .sliders = sliders,
    .options = {{"ears", {"Ears", {"round", "tufted"}}}, {"tail", {"Tail", {"plain", "banded", "black tip"}}}, {"tears", {"Lines under its eyes", {"short", "to the mouth"}}}, {"ruff", {"Ruff", {"none", "cheeks"}}}},
    .patterns = {"rosettes", "jaguar", "snow", "cheetah", "faint", "plain"},
    .colors = {{"coat", "#dba550"}, {"back", "#c08433"}, {"dark", "#231a15"}, {"spot", "#231a15"}, {"middle", "#b97a33"}, {"light", "#f6ecd6"}, {"eyes", "#c7b24a"}, {"nose", "#8a5247"}, {"earIn", "#d9bb95"}, {"mouth", "#7a2a30"}, {"tongue", "#d9737a"}},
    .breeds = {
      {"leopard", {.label = "Leopard", .about = "Gold with black rosettes, at home in a tree."}},
      {"jaguar", {.label = "Jaguar", .about = "Stocky and big-headed, with dots in its rosettes.", .size = 1.1, .body = {{"bulk", 1.28}, {"legs", 0.86}, {"head", 1.16}, {"face", 1.14}, {"muzzle", 1.02}, {"tail", 0.72}, {"paws", 1.12}, {"neck", 0.9}}, .pattern = "jaguar", .colors = {{"coat", "#e0a040"}, {"back", "#c47f28"}, {"middle", "#c4832c"}}}},
      {"panther", {.label = "Black panther", .about = "A leopard at night: its rosettes show only where the light falls.", .body = {{"bulk", 1.04}, {"muzzle", 1.02}, {"tail", 1.08}}, .colors = {{"coat", "#2e2b33"}, {"back", "#232128"}, {"middle", "#26232b"}, {"spot", "#131116"}, {"light", "#35323b"}, {"dark", "#0f0d11"}, {"eyes", "#c8d44a"}, {"nose", "#1d1a1f"}, {"earIn", "#4c434a"}}}},
      {"snowleopard", {.label = "Snow leopard", .about = "Smoke-grey fur, paws like snowshoes and a tail to wrap itself in.", .body = {{"fur", 1.6}, {"tail", 1.3}, {"brush", 1.9}, {"legs", 0.86}, {"muzzle", 0.7}, {"paws", 1.3}, {"withers", 0.75}, {"head", 1.04}, {"ears", 0.8}}, .pattern = "snow", .colors = {{"coat", "#bdb8b0"}, {"back", "#96928f"}, {"middle", "#8f8a86"}, {"spot", "#3d3a3b"}, {"dark", "#2a2727"}, {"light", "#f6f4ef"}, {"eyes", "#a9c3b4"}, {"nose", "#a8827a"}, {"earIn", "#d7ccc4"}}}},
      {"cheetah", {.label = "Cheetah", .about = "All legs and lungs, with tears of ink down its face.", .size = 0.98, .body = {{"legs", 1.3}, {"bulk", 0.78}, {"waist", 0.76}, {"head", 0.84}, {"muzzle", 0.62}, {"withers", 1.3}, {"paws", 0.8}, {"eyes", 1.12}, {"neck", 0.95}, {"tail", 1.05}, {"ears", 0.9}}, .options = {{"tail", "banded"}, {"tears", "to the mouth"}}, .pattern = "cheetah", .colors = {{"coat", "#e0b060"}, {"back", "#d09a48"}, {"light", "#f8f0dc"}, {"eyes", "#d98f2b"}}}},
      {"lynx", {.label = "Lynx", .about = "Short in the tail and long in the leg, with whiskered cheeks and tufts on its ears.", .size = 0.72, .body = {{"legs", 1.14}, {"tail", 0.27}, {"fur", 1.25}, {"muzzle", 0.56}, {"head", 1.06}, {"ears", 1.1}, {"withers", 0.72}, {"paws", 1.3}, {"trunk", 0.84}, {"bulk", 0.96}, {"neck", 0.82}, {"eyes", 1.1}}, .options = {{"ears", "tufted"}, {"tail", "black tip"}, {"ruff", "cheeks"}}, .pattern = "faint", .colors = {{"coat", "#c0a07a"}, {"back", "#a08260"}, {"spot", "#6d5238"}, {"dark", "#2a211c"}, {"light", "#f4ecdf"}, {"eyes", "#cfae4a"}, {"nose", "#a86a5c"}, {"earIn", "#d9c4ab"}}}},
      {"puma", {.label = "Puma", .about = "One colour from nose to tail, small-headed and a great jumper.", .size = 0.96, .body = {{"head", 0.88}, {"muzzle", 0.78}, {"legs", 1.08}, {"neck", 1.06}, {"tail", 1.08}, {"brush", 1.15}, {"withers", 0.8}, {"bulk", 0.98}}, .options = {{"tail", "black tip"}}, .pattern = "plain", .colors = {{"coat", "#b98a5e"}, {"back", "#9a6d44"}, {"light", "#efe2cd"}, {"dark", "#33251d"}, {"eyes", "#b9b46a"}, {"nose", "#b5776a"}}}},
    },
    .skeleton = [](const Traits& t) { return catSkeleton(t, formOf(t)); },
    .jawOpen = 8,
    .flesh = [](Kit& k) { catFlesh(k, formOf(k.traits)); },
    .paint = paint,
    .fur = FurLook{.len = 0.04, .gap = 0.012, .much = 0.1, .dark = 0.24, .light = 0.14},
    .parts = parts,
    .channels = CAT_CHANNELS(),
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > k.j("Head")[1] - 0.12 ? 2.0 : 1.0; },
    .manner = {.neck = 0, .head = -3, .tail = 2, .tailRun = 26, .wag = 11, .wagRate = 0.45, .graze = 42},
    .gaits = CAT_GAITS(),
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_leopard() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::leopard());
}
}  // namespace fx
