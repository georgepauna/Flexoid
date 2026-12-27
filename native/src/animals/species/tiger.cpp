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

CatForm formOf(const Traits& t) { return formed(t, {.head = 1.36, .muzzle = 0.94, .dome = 1.06, .cheek = 1.05, .dish = 0.5, .neck = 1.04, .tail = {1.02, 1.25}}); }

struct Stroke { List<V3> line; double wide; int seen; };
/** The marks of its face, stroke by stroke, in the head's own units: over the brow, round the cheeks, behind the ears. Each on both sides, seen from in front, from above or from the side. */
const List<Stroke>& FACE() {
  static const List<Stroke> all{
    // a ladder up the middle of the brow, and what branches from it to the ears
    {{{0.002, 0.079, 0}, {0.011, 0.0835, 0}, {0.024, 0.081, 0}}, 0.0034, 2},
    {{{0.001, 0.0875, 0}, {0.014, 0.092, 0}, {0.032, 0.0885, 0}}, 0.0042, 2},
    {{{0, 0.0955, 0}, {0.016, 0.0995, 0}, {0.038, 0.0945, 0}}, 0.0044, 2},
    {{{0, 0.103, 0}, {0.014, 0.1065, 0}, {0.03, 0.105, 0}}, 0.004, 2},
    {{{0, 0.112, 0}, {0, 0.094, 0}, {0, 0.074, 0}}, 0.003, 2},
    {{{0.047, 0.094, 0}, {0.056, 0.083, 0}, {0.061, 0.07, 0}}, 0.0044, 2},
    // round the cheeks
    {{{0, 0.078, 0.085}, {0, 0.058, 0.076}, {0, 0.028, 0.079}, {0, 0.004, 0.092}}, 0.0062, 0},
    {{{0, 0.09, 0.057}, {0, 0.06, 0.046}, {0, 0.02, 0.049}, {0, -0.022, 0.066}}, 0.0078, 0},
    {{{0, 0.08, 0.026}, {0, 0.044, 0.014}, {0, 0.0, 0.02}, {0, -0.036, 0.042}}, 0.0085, 0},
    {{{0, 0.036, 0.1}, {0, 0.02, 0.095}, {0, 0.002, 0.102}}, 0.0044, 0},
    {{{0, 0.032, 0.063}, {0, 0.012, 0.062}, {0, -0.01, 0.075}}, 0.0044, 0},
  };
  return all;
}

/** Where the coat is pale: under the body, inside the legs, the cheeks, the throat. */
double pale(const Spot& p, double wob) {
  if (p.part == "foreleg") return max(edge(-p.nx * p.side + wob * 0.012, 0.3, 0.12), edge(p.s, 0.86, 0.1) * 0.6);
  if (p.part == "hindleg") return max(edge(-p.nx * p.side + wob * 0.012, 0.3, 0.12), edge(p.s, 0.8, 0.1) * 0.6);
  if (p.part == "paw") return 0.7;
  if (p.part == "tail") return 0.8 * p.under(-32, 14);
  return p.part == "trunk" || p.part == "neck" ? p.under(-28 + wob * 0.6, 9) : 0;
}

void parts(Kit& k) {
  const CatForm F = formOf(k.traits);
  catParts(k, F, {.fangs = k.b("fangs")});
  catFur(k, F, k.b("fur") * 0.9, {.cheeks = k.b("ruff")});
  combed(k);
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const CatForm F = formOf(t);
  const HeadSpace& at = headSpace(t, F);
  const auto& h = at.h;
  const double hs = at.hs, wob = 24 * (noise(p.x, p.y, p.z, 0.05, t.seed) - 0.5);
  const bool head = p.part == "head" || p.part == "muzzle" || p.part == "chin", broad = t.pattern == "broad";
  const auto [X, Y, Z] = h(0, 0, 0);
  const double x = abs(p.x) / hs, y = (p.y - Y) / hs, z = (p.z - Z) / hs;
  p.set(c["coat"]);
  if (!head) {
    p.mix(c["back"], 0.55 * edge(p.round + wob, 60, 14) * (p.part == "trunk" || p.part == "neck" ? 1 : 0)).mix(c["light"], pale(p, wob));
  } else {
    // white cheeks under the eyes, back to the ruff
    const double w = noise(p.x, p.y, p.z, 0.018, 8) * 0.012;
    p.mix(c["light"], edge(x, 0.045, 0.01) * (1 - edge(y + w, 0.034 - 0.25 * max(0, z - 0.09), 0.008)) * (1 - edge(z, 0.12, 0.02)));
    p.mix(c["light"], 1 - edge(y + w, -0.02, 0.008));
  }
  // where the throat goes over into the cheeks
  if (p.part == "neck" && z > -0.05) p.mix(c["light"], 1 - edge(y + wob * 0.0006, 0.012 + 0.2 * min(0, z), 0.012));
  if (p.on == "fur") return void(p.set(p.part == "neck" || p.part == "trunk" || p.part == "blade" || p.nz < 0 ? c["light"] : c["coat"]));
  if (p.on == "ear") return void(p.set(c["dark"]).mix(c["light"], 1 - edge(hypot(x - 0.07, y - 0.112), 0.0115, 0.003)));
  if (catTags(p, c)) return;
  catFace(p, c, at, F, {.tear = 0.9, .brow = 1});
  if (!p.cut.empty()) return;
  if (p.on == "ruff") {
    const double q = z - 0.02 - 0.25 * max(0, -y);
    return void(p.set(y > 0.02 ? c["coat"] : c["light"]).mix(c["stripe"], abs(q) < 0.0065 && y < 0.05 && y > -0.03 ? 1 : 0));
  }
  double s = 0;
  if (head) {
    for (const Stroke& f : FACE()) if (s < 1 && (f.seen == 2 ? y > 0.066 && z > 0.02 : x > 0.046))
      s = max(s, brush(p, mapped(f.line, [&](const V3& q) { return h(q[0], q[1], q[2]); }), f.wide * hs * (broad ? 1.25 : 1), {.mirrored = true, .belly = 0.45, .seen = f.seen}));
  } else if (p.part == "tail") {
    s = tailRings(p, 8, broad ? 0.6 : 0.46);
  } else {
    StripeOptions o{.seed = double(t.seed)};
    if (t.pattern == "dense") o.gap = 0.04, o.fat = 0.95, o.reach = 1.1;
    else if (broad) o.gap = 0.066, o.fat = 1.05;
    s = tigerStripes(p, layOf(t, F), o);
  }
  p.mix(c["stripe"], s * (t.pattern == "faint" ? 0.5 : 1));
}

OwnClips clips() {
  const Clips own{
    {"Call", clipOf("Moan and roar", "voice", 3.4, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // low over the ground it begins, a moan that rises with the head and breaks off
      const double low = hold(t, 0, 0.5, 0.75, 1.5), k = hold(t, 0.55, 1.35, 1.95, 2.5), end = hold(t, 2.3, 2.5, 2.6, 2.95);
      p.y -= 0.08 * low;
      p.neck({.up = -24 * low + 12 * k, .left = 8 * wave(t * 0.29) * k}).head({.up = -4 * low + 22 * k - 5 * end, .tilt = 5 * k});
      p.jaw(14 * hold(t, 0.4, 0.7, 0.8, 1.2) + 40 * k + 13 * end + 1.8 * k * wave(t * 12));
      p.turn("Tongue", -16 * k);
      p.spine({.arch = -7 * low + 10 * k + 6 * end});
      p.z += 0.05 * k;
      p.shift("FR", {.out = 0.04 * max(low, k), .ahead = 0.08 * max(low, k)});
      p.ears({.back = 34 * k, .out = 16 * k});
      p.blink(0.75 * k);
      p.tail({.up = 8 * k, .sweep = 16 * k * wave(t * 0.5)});
    }, {.marks = {{"call", 0.7}}})},
    {"Chuff", clipOf("Chuff at a friend", "voice", 1.8, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // breath puffed through its nose with the mouth shut: small nods, eyes half shut
      const double k = hold(t, 0, 0.3, 1.3, 1.75), puff = hold(t, 0.25, 0.4, 1.1, 1.3) * wave(t * 5.5);
      p.neck({.up = 7 * k + 3 * puff}).head({.up = 9 * k + 5 * puff, .tilt = 7 * k});
      p.jaw(3 * max(0, puff));
      p.spine({.arch = 2.5 * puff});
      p.ears({.back = 10 * k + 4 * puff});
      p.blink(0.72 * k);
      p.tail({.up = 26 * k, .curl = 18 * k});
      flick(p, 18 * k * wave(t), 0);
    })},
    {"Box", clipOf("Rear up and box", "fight", 3.2, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      const auto hit = [&](double s) { return hold(t, s, s + 0.16, s + 0.2, s + 0.42); };
      const double c = hold(t, 0, 0.3, 0.36, 0.62), k = hold(t, 0.32, 0.85, 2.35, 2.9), land = hold(t, 2.65, 2.86, 2.9, 3.2), L = hit(0.95) + hit(1.75), R = hit(1.33) + hit(2.1);
      p.y -= 0.13 * c + 0.1 * land;
      rear(p, a, 58 * k + 5 * wave(t * 1.25) * k, 0.12 * k);
      p.z += 0.12 * (L + R) * k;
      p.leg("H", {.out = 0.06 * k, .ahead = 0.16 * k, .tip = 12 * k + 8 * (L + R) * k});
      p.leg("F", {.up = 1.25 * k, .ahead = 0.2 * k, .flat = 1 - k});
      p.shift("HL", {.ahead = 0.12 * k});
      // one paw after the other, from the shoulder: the one that does not hit is drawn back to the chin
      for (const auto& [id, h] : {std::pair{"FL", L}, std::pair{"FR", R}}) p.leg(id, {.splay = 16 - 14 * h, .free = k, .joints = {10 + 38 * h, 82 - 88 * h, 24 - 20 * h, 12 - 44 * h}});
      p.spine({.left = 9 * (R - L) * k, .twist = 13 * (R - L) * k});
      p.neck({.up = -26 * k, .left = -7 * (R - L)}).head({.up = -26 * k, .tilt = 6 * (R - L)});
      p.jaw(26 * hold(t, 0.6, 0.9, 2.2, 2.6));
      p.ears({.back = 50 * k, .out = 16 * k});
      p.tail({.up = 30 * k, .sweep = 40 * k * wave(t * 1.2), .wave = 6, .at = t * 1.2});
    }, {.marks = {{"hit", 1.12}, {"hit2", 1.5}, {"hit3", 1.92}}})},
    {"Pace", clipOf("Pace up and down", "move", "prowl", true, [](APose& p, double, double u, const ClipContext& a) {
      carried(p, a, 0.1);
      p.neck({.up = -15});
      stride(p, a.gaits["prowl"], u);
      p.hips(0, 5 * wave(u + 0.02), 4 * wave(u + 0.02));
      p.level(0.95).head({.left = 5 * wave(u + 0.1)});
      p.tail({.up = 6, .curl = 14, .sweep = 42 * wave(u), .wave = 10, .at = u, .turns = 0.6});
      p.ears({.back = 22});
      p.jaw(9);
      p.blink(0.15);
    })},
  };
  OwnClips all = CAT_CLIPS();
  all.take(bigCat());
  for (const auto& [name, clip] : own) all[name] = withBlades(clip);
  return all;
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------
void saddle(Kit& k) {
  const Anchor& g = k.need("girth");
  const double t = g.r * 0.05, fur = 0.006 * k.b("fur");
  const auto by = draped(k);
  const auto line = topLine(k, 0.24, 0.72, 7);
  const Sheet grid = over(k, [&] { return k.cover("cloth", line, {.reach = [&](double f) { return g.r * (2.15 + 0.35 * sin(f * PI)); }, .off = t * 0.6 + fur, .thick = t * 0.7, .rows = 14, .cols = 24, .flare = 0.12, .hem = "hem"}); }, 0.018);
  const int R = static_cast<int>(grid.size()) - 1, C = static_cast<int>(grid[0].size()) - 1;
  // a gold line inside the hem, and the fringe under it
  for (const int c : {2, C - 2}) {
    List<Vec3> edge;
    for (int i = 0; i <= R; i += 2) edge.push_back(grid[i][c]);
    k.cord("hem", edge, t * 0.42, by, {.cols = 5});
  }
  for (const int c : {0, C}) for (int i = 0; i < R * 2; i++) {
    const int row = i / 2;
    Vec3 a = grid[row][c].clone().lerp(grid[min(R, row + 1)][c], (i % 2) / 2.0);
    const Vec3 out(sign(a.x), 0, 0);
    a.addScaledVector(out, t * 0.2);
    k.lock(a, {out.x * 0.12, -1, 0.04 * sin(i * 2.1)}, {.len = g.r * (0.26 + 0.05 * sin(i * 3.3)), .wide = g.r * 0.05, .thick = 0.6, .skin = by(a), .points = 3, .sink = "fringe", .belly = 0.75});
  }
  // the seat: a long pad that rises to a knob before and to a back behind
  const Curve way = curve(topLine(k, 0.33, 0.66, 5));
  const auto on = [&](double f, double up, double x = 0) {
    const Vec3 c = way(f), p = k.flesh.hit({x, c.y, c.z}, {0, 1, 0}, 1, true).value_or(c);
    return Vec3(x, p.y + t * 1.7 + fur + up, c.z);
  };
  const Skin s = k.on(k.skel.names[0]);
  const double w = g.r * 0.62;
  const auto seat = filled(11, [&](int i) { const double f = i / 10.0; return on(f, g.r * (0.14 + 0.36 * pow(1 - f, 4) + 0.24 * pow(f, 6))); });
  sweep(k.sink("leather"), seat, [&](double f) { const double e = sin(PI * clamp(0.1 + f * 0.82, 0, 1)); return Girth(g.r * (0.13 + 0.06 * e), w * (0.62 + 0.42 * e)); }, s, {.cols = k.n(14), .caps = true, .up = {0, 1, 0}});
  const auto arch = [&](double f, double high, double wide, const Girth& r) {
    const auto pts = mapped(List<double>{-1, -0.8, -0.42, 0, 0.42, 0.8, 1}, [&](double x) {
      const Vec3 c = way(f);
      return Vec3(x * wide, on(f, 0).y + g.r * (high * sqrt(max(0, 1 - pow(abs(x), 2.6))) - 0.24 * abs(x)), c.z - (f < 0.5 ? 0.1 : -0.05) * g.r * high * (1 - x * x) * 2);
    });
    k.cord("leather", pts, r, s, {.cols = 8, .up = {0, 0, 1}});
    return pts;
  };
  const auto back = arch(0, 0.92, w * 0.98, {g.r * 0.15, g.r * 0.1});
  const auto front = arch(1, 0.56, w * 0.74, {g.r * 0.12, g.r * 0.09});
  for (const auto* b : {&back, &front}) for (int i = 1; i <= 5; i++) k.bead("metal", (*b)[i].clone().add({0, 0, (b == &back ? -1 : 1) * g.r * 0.1}), g.r * 0.042, s, {.rows = 4, .cols = 7});
  k.bead("dark", front[3].clone().add({0, g.r * 0.15, g.r * 0.02}), {g.r * 0.1, g.r * 0.12, g.r * 0.1}, s, {.rows = 6, .cols = 9});
  hoop(k, "metal", filled(12, [&](int i) { const double q = (i / 12.0) * PI * 2; return front[3].clone().add({cos(q) * g.r * 0.085, g.r * 0.075, g.r * 0.02 + sin(q) * g.r * 0.085}); }), g.r * 0.025, s);
  // the flaps, the stirrup leathers and the irons
  over(k, [&] { return k.cover("leather", topLine(k, 0.4, 0.58, 4), {.reach = g.r * 1.18, .off = t * 1.7 + fur, .thick = t * 1.1, .rows = 6, .cols = 16, .hem = "dark"}); }, 0.018);
  k.sides([&](int x) {
    const List<Vec3>& row = grid[toInt(fx::round(R * 0.56))];
    const auto c = [&](double f) { return row[toInt(fx::round(C * (x > 0 ? 0.5 - 0.5 * f : 0.5 + 0.5 * f)))].clone().add({x * t * 1.3, 0, 0}); };
    const List<Vec3> pts{c(0.42), c(0.6), c(0.8), c(0.96), c(0.96).add({x * t * 0.3, -g.r * 0.2, 0})};
    const Vec3& e = pts[4];
    const Skin sk = k.trunkAt(c(0.96));
    k.cord("dark", pts, Girth(t * 0.5, g.r * 0.1), k.trunkAt, {.cols = 6, .up = Vec3(x, 0, 0)});
    k.cord("metal", mapped(List<V2>{{0.0, 0}, {0.15, -0.09}, {0.2, -0.26}, {0.17, -0.36}, {0, -0.38}, {-0.17, -0.36}, {-0.2, -0.26}, {-0.15, -0.09}, {0.0, 0}}, [&](const V2& q) { return e.clone().add({0, q[1] * g.r * 1.15, q[0] * g.r * 1.15}); }), g.r * 0.05, sk, {.cols = 6});
    k.bead("dark", e.clone().add({0, -0.4 * g.r, 0}), {g.r * 0.14, g.r * 0.035, g.r * 0.19}, sk, {.rows = 4, .cols = 10});
  });
  const RingPoint b = ringAt(k.strap("leather", g.at, {0, 0, 1}, {.wide = g.r * 0.26, .thick = t, .off = t * 1.7 + fur}), 0.36);
  buckle(k, "metal", b, g.r * 0.3, {0, 1, 0}, k.trunkAt(b.p));
  const auto band = breastband(k, "leather", k.j("Chest")[1] - g.r * 0.12, 128, {.wide = g.r * 0.22, .thick = t, .off = t * 0.6 + fur});
  const double last = double(band.size()) - 1;
  for (const double i : {0.24, 0.33, 0.42, 0.58, 0.67, 0.76}) {
    const RingPoint& q = band[toInt(fx::round(last * i))];
    ball(k.sink("metal"), facing(q.p, q.n, {t * 1.3, t * 1.3, t * 0.8}), k.trunkAt(q.p), {.rows = 4, .cols = 7});
  }
  const RingPoint& m = band[toInt(fx::round(last / 2))];
  gem(k, m, g.r * 0.17, k.trunkAt(m.p), {.set = "metal", .stone = "fringe"});
}

void harness(Kit& k) {
  const Anchor& g = k.need("girth");
  const V3 n1 = k.j("Neck1"), chest = k.j("Chest"), waist = k.j("Loin");
  const double t = g.r * 0.06, w = g.r * 0.34, off = 0.004 * k.b("fur") + t * 0.3;
  const V3 neck{0, lerp(chest[1], n1[1], 0.62), lerp(chest[2], n1[2], 0.66)};
  const Vec3 z = Vec3(0, 0.5, 1).normalize();
  const auto front = rimmed(k, "strap", "gold", neck, z, {.wide = w, .thick = t, .off = off});
  const auto girth = rimmed(k, "strap", "gold", g.at, {0, 0, 1}, {.wide = w, .thick = t, .off = off});
  const auto loin = rimmed(k, "strap", "gold", {0, waist[1] - 0.02, waist[2] + 0.01}, {0, 0, 1}, {.wide = w * 0.8, .thick = t, .off = off});
  const Curve c = curve(topLine(k, 0.1, 1, 8));
  const auto join = [&](const RingPoint& a, const RingPoint& b, int up) {
    const auto pts = filled(9, [&](int i) {
      const Vec3 q = a.p.clone().lerp(b.p, i / 8.0);
      Vec3 best = q;
      double d = 1;
      for (int s = 0; s <= 20; s++) {
        const Vec3 v = c(s / 20.0);
        if (abs(v.z - q.z) < d) d = abs(v.z - q.z), best = v;
      }
      const Opt<Vec3> h = k.flesh.hit({0, best.y, q.z}, {0, double(up), 0}, 1, true);
      return h ? h->clone().add({0, up * (off + t * 0.4), 0}) : q;
    });
    sweep(k.sink("strap"), pts, Girth(t * 0.55, w * 0.36), k.trunkAt, {.cols = 8, .caps = true, .up = Vec3(0, up, 0)});
    for (const int s : {1, -1}) sweep(k.sink("gold"), mapped(pts, [&](const Vec3& p) { return p.clone().add({s * w * 0.35, up * t * 0.3, 0}); }), t * 0.42, k.trunkAt, {.cols = 5, .caps = true});
    for (const int f : {2, 4, 6}) {
      const Vec3 p = pts[f].clone().add({0, up * t * 0.6, 0});
      ball(k.sink("gold"), facing(p, Vec3(0, up, 0.01), {w * 0.2, w * 0.2, w * 0.14}), k.trunkAt(p), {.rows = 4, .cols = 8});
    }
  };
  join(ringAt(front, 0), ringAt(girth, 0), 1);
  join(ringAt(girth, 0), ringAt(loin, 0), 1);
  join(ringAt(front, 0.5), ringAt(girth, 0.5), -1);
  struct Stone { const List<RingPoint>& ring; double at, big; Str stone; };
  for (const Stone& e : List<Stone>{{front, 0, 0.6, "gem"}, {girth, 0, 0.75, "red"}, {loin, 0, 0.55, "gem"}, {front, 0.25, 0.5, "red"}, {front, 0.75, 0.5, "red"}, {front, 0.375, 0.42, "gem"}, {front, 0.625, 0.42, "gem"}, {girth, 0.25, 0.55, "gem"}, {girth, 0.75, 0.55, "gem"}, {loin, 0.25, 0.4, "red"}, {loin, 0.75, 0.4, "red"}}) {
    const RingPoint q = ringAt(e.ring, e.at);
    gem(k, q, w * e.big, k.trunkAt(q.p), {.stone = e.stone});
  }
  const RingPoint bk = ringAt(girth, 0.38);
  buckle(k, "gold", bk, w * 1.05, {0, 1, 0}, k.trunkAt(bk.p));
  // the medal before the chest with its tassel
  const RingPoint m = ringAt(front, 0.5);
  const Skin s = k.trunkAt(m.p);
  const Vec3 n = m.n.clone().lerp({0, 0, 1}, 0.4).normalize(), p = m.p.clone().addScaledVector(n, t * 0.6);
  gem(k, {p, n}, w * 0.85, s, {.stone = "red", .tall = 1.2});
  const Vec3 top = p.clone().add({0, -w * 1.15, 0}).addScaledVector(n, t * 0.4);
  k.bead("gold", top, {w * 0.3, w * 0.26, w * 0.3}, s, {.rows = 6, .cols = 9});
  for (int i = 0; i < 11; i++) {
    const double a = i * 2.4, r = i ? 0.2 : 0;
    k.lock(top.clone().add({cos(a) * w * r, -w * 0.12, sin(a) * w * r}), {cos(a) * 0.14, -1, sin(a) * 0.14}, {.len = w * 1.5, .wide = w * 0.15, .thick = 0.7, .skin = s, .points = 4, .sink = "silk", .belly = 0.7});
  }
}

void earrings(Kit& k) {
  const double e = k.need("hat").r * k.b("ears");
  const List<Str>& ears = k.skel.roles.ears;
  const auto at = [&](const Str& side, double x, double y) {
    const Vec3 a = v3(k.j(side + ears[0])), b = v3(k.j(side + ears[ears.size() - 1])), up = (b - a).normalize();
    Vec3 out(side == "Left" ? 1 : -1, 0, -0.18);
    out.addScaledVector(up, -out.dot(up)).normalize();
    return a.clone().addScaledVector(up, y * e).addScaledVector(out, x * e);
  };
  const Skin L = k.on("Left" + ears[0]), R = k.on("Right" + ears[0]);
  const auto ring = [&](const Str& side, double x, double y, double r) {
    const Vec3 c = at(side, x, y).add({0, -r * 0.75, 0});
    const int g = side == "Left" ? 1 : -1;
    hoop(k, "gold", filled(18, [&](int i) { const double q = (i / 18.0) * PI * 2; return c.clone().add({sin(q) * r * 0.75 * g, cos(q) * r, sin(q) * r * 0.66}); }), r * 0.17, g > 0 ? L : R, 6);
    return c.clone().add({0, -r, 0});
  };
  const Vec3 a = ring("Left", 0.37, 0.2, e * 0.29);
  ring("Left", 0.4, 0.5, e * 0.18);
  const Vec3 c = ring("Right", 0.37, 0.22, e * 0.27);
  k.bead("gold", a.clone().add({0, -e * 0.03, 0}), e * 0.055, L, {.rows = 5, .cols = 7});
  k.bead("gem", a.clone().add({0, -e * 0.17, 0}), {e * 0.075, e * 0.13, e * 0.075}, L, {.rows = 7, .cols = 9});
  k.bead("gold", c.clone().add({0, -e * 0.03, 0}), e * 0.055, R, {.rows = 5, .cols = 7});
  for (const auto& [q, l] : {V2{-0.14, 0.62}, V2{0.12, 0.5}})
    k.lock(c.clone().add({0, -e * 0.06, 0}), {q - 0.15, -1, -0.12}, {.len = e * l, .wide = e * 0.085, .thick = 0.28, .flat = {1, 0, 0.5}, .skin = R, .points = 6, .sink = "feather", .belly = 0.55});
}

void bracers(Kit& k) {
  const LegDef& L = k.skel.legs[0];
  const double long_ = v3(k.j(L.bones[1])).distanceTo(v3(k.j(L.bones[2]))), t = 0.0065, off = 0.003 + 0.004 * k.b("fur");
  for (const Cuff& c : cuffs(k, "fore", 1, 0.66)) {
    const double wide = long_ * 0.5;
    const Skin s = k.skinAt(c.p);
    const auto skin = [&](const Vec3&) { return s; };
    const Vec3& x = c.d;
    lame(k, "leather", c.p, x, {.wide = wide, .thick = t, .arc = {0, 360}, .off = off, .limbs = true, .skin = skin});
    for (const int e : {1, -1}) k.strap("dark", c.p.clone().addScaledVector(x, e * wide * 0.47), x, {.wide = wide * 0.13, .thick = t * 1.5, .off = off, .cols = 20, .limbs = true, .round = true, .skin = skin});
    for (const double e : {0.22, -0.2}) {
      const auto r = k.ring(c.p.clone().addScaledVector(x, e * wide), x, 24, off + t * 1.2, true);
      studs(k, "metal", r, mapped(List<double>{0, 0.11, 0.22, 0.78, 0.89}, [&](double f) { return f + 0.25 * c.side - (e < 0 ? 0 : 0.055); }), t * 1.15, skin);
    }
    // laced on the inside
    const double ins = 0.5 + 0.25 * c.side;
    const auto holes = mapped(List<double>{0.36, 0.12, -0.12, -0.36}, [&](double h) {
      const auto r = k.ring(c.p.clone().addScaledVector(x, h * wide), x, 24, off + t * 1.7, true);
      return std::pair{ringAt(r, ins - 0.045).p, ringAt(r, ins + 0.045).p};
    });
    for (int i = 0; i < 3; i++) {
      k.cord("dark", {holes[i].first, holes[i + 1].second}, t * 0.32, s, {.cols = 5});
      k.cord("dark", {holes[i].second, holes[i + 1].first}, t * 0.32, s, {.cols = 5});
    }
  }
  for (const Cuff& c : cuffs(k, "hind", 2, 0.3)) {
    const Skin s = k.skinAt(c.p);
    const auto skin = [&](const Vec3&) { return s; };
    const auto r = k.strap("leather", c.p, c.d, {.wide = long_ * 0.17, .thick = t, .off = off, .cols = 20, .limbs = true, .skin = skin});
    studs(k, "metal", r, {0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875}, t * 1.1, skin);
  }
}

void turban(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 0.68;
  const Mat4 m = seat(k, r, {.ahead = -a.r * 0.04, .tilt = -7});
  const Skin s = k.on(a.bone);
  const auto P = [&](double x, double y, double z) { return Vec3(x * r, y * r, z * r).applyMatrix4(m); };
  const Vec3 up = Vec3(0, 1, 0).transformDirection(m);
  k.bead("silk", P(0, 0.42, 0), {r * 0.86, r * 0.66, r * 0.88}, s, {.rows = 8, .cols = 18});
  // the folds, wound over each other from both sides: they cross over the brow
  for (int i = 0; i < 4; i++) for (const int g : {1, -1}) {
    const double lift = 0.2 + 0.16 * i, big = 1 - 0.1 * i, lean = 0.2 * g;
    hoop(k, i == 2 && g > 0 ? "fold" : "silk", filled(26, [&](int j) {
      const double q = (j / 26.0) * PI * 2, x = sin(q), z = cos(q);
      return P(x * big, lift + lean * x * (z > 0 ? 1 : 0.6) + 0.06 * z, z * big * 1.03);
    }), {r * 0.13, r * 0.17}, s, 7, up);
  }
  hoop(k, "fold", filled(26, [&](int j) { const double q = (j / 26.0) * PI * 2; return P(sin(q) * 1.02, 0.09, cos(q) * 1.05); }), r * 0.075, s, 6);
  k.bead("fold", P(0, 1.06, 0), {r * 0.17, r * 0.12, r * 0.17}, s, {.rows = 6, .cols = 10});
  const Vec3 n = Vec3(0, 0.12, 1).transformDirection(m), at = P(0, 0.5, 1.2);
  gem(k, {at, n}, r * 0.2, s, {.tall = 1.3});
  for (int i = 0; i < 8; i++) {
    const double q = (i / 8.0) * PI * 2;
    k.bead("gold", at.clone().addScaledVector(up, cos(q) * r * 0.36).add({sin(q) * r * 0.3, 0, 0}), r * 0.05, s, {.rows = 4, .cols = 6});
  }
  // the plume: a shaft with its barbs to both sides, bent over at the end
  const Curve stem = curve(List<Vec3>{at.clone().addScaledVector(up, r * 0.3), P(0.02, 1.35, 1.12), P(0.08, 1.95, 0.82), P(0.16, 2.2, 0.3), P(0.2, 2.05, -0.1)});
  k.cord("gold", mapped(List<double>{0, 0.25, 0.5, 0.75, 0.95}, [&](double f) { return stem(f); }), r * 0.03, s, {.cols = 5});
  for (int i = 0; i < 22; i++) {
    const double f = 0.14 + 0.86 * (i / 21.0), len = r * (0.24 + 0.36 * sin(PI * min(1, f * 0.9 + 0.1)));
    const Vec3 p = stem(f), d = stem(min(1, f + 0.03)).sub(stem(max(0, f - 0.03))).normalize();
    for (const int x : i == 21 ? List<int>{0} : List<int>{1, -1})
      k.lock(p, d.clone().multiplyScalar(0.75).add({x * 0.75, 0, 0}), {.len = len, .wide = r * 0.1, .thick = 0.5, .droop = 0.3, .skin = s, .points = 4, .sink = "plume", .belly = 0.5});
  }
}

void ribbon(Kit& k) {
  const bool short_ = k.b("tail") < 0.5;
  const double a = short_ ? 0.5 : 0.36, b = short_ ? 0.8 : 0.84, turns = short_ ? 1.5 : 4;
  const int n = toInt(fx::round(turns * 14));
  List<Vec3> pts, ups;
  for (int i = 0; i <= n; i++) {
    const OnTail q = tailAt(k, lerp(a, b, double(i) / n));
    const RingPoint r = ringAt(tailRing(k, q, 12, 0.0035 + 0.006 * max(0, k.b("brush") - 1)), mod(i / 14.0, 1));
    pts.push_back(r.p);
    ups.push_back(r.n);
  }
  Floats P((n + 1) * 5 * 3), H(P.size());
  const double w = 0.0115;
  const List<Skin> sk = mapped(pts, [&](const Vec3& p) { return k.skinAt(p); });
  static constexpr V2 section[]{{-1, -0.004}, {-1, 0.002}, {0, 0.004}, {1, 0.002}, {1, -0.004}};
  for (int i = 0; i <= n; i++) {
    const Vec3 d = pts[min(n, i + 1)].clone().sub(pts[max(0, i - 1)]).normalize(), x = Vec3().crossVectors(d, ups[i]).normalize();
    for (int c = 0; c < 5; c++) {
      const int m = (i * 5 + c) * 3;
      pts[i].clone().addScaledVector(x, section[c][0] * w).addScaledVector(ups[i], section[c][1]).toArray(P, m);
      ups[i].toArray(H, m);
    }
  }
  addGrid(k.sink("silk"), n + 1, 5, P, [&](int i, int) -> const Skin& { return sk[i]; }, {.hint = &H});
  const OnTail e = tailBand(k, "gold", b, 0.014, 0.0055);
  const Skin& s = e.skin;
  const RingPoint q = ringAt(e.ring, 0.25);
  const Vec3& o = q.n;
  // the bow and the tassel
  for (const int x : {1, -1}) {
    const Vec3 d = e.d.clone().multiplyScalar(x);
    hoop(k, "silk", mapped(List<V2>{{0, 0}, {0.5, 0.35}, {1, 0.42}, {1.15, 0}, {1, -0.3}, {0.5, -0.22}}, [&](const V2& c) { return q.p.clone().addScaledVector(d, c[0] * 0.034).add({0, c[1] * 0.034, 0}).addScaledVector(o, 0.004 + 0.012 * c[0]); }), {0.0022, 0.007}, s, 6, o);
  }
  k.bead("gold", q.p.clone().addScaledVector(o, 0.004), 0.008, s, {.rows = 5, .cols = 8});
  const Vec3 top = q.p.clone().addScaledVector(o, 0.007).add({0, -0.026, 0});
  k.cord("gold", {q.p.clone().addScaledVector(o, 0.005), top}, 0.0017, s, {.cols = 5});
  k.bead("gold", top, {0.0075, 0.0065, 0.0075}, s, {.rows = 5, .cols = 8});
  for (int i = 0; i < 9; i++) {
    const double c = i * 2.4;
    k.lock(top.clone().add({cos(c) * 0.0045, -0.003, sin(c) * 0.0045}), {cos(c) * 0.15, -1, sin(c) * 0.15}, {.len = 0.044, .wide = 0.0046, .thick = 0.8, .skin = s, .points = 3, .sink = "silk", .belly = 0.7});
  }
}

List<WearDef> wardrobe() {
  const ChannelLook gold{"metal", "#dcab37"}, leather{"leather", "#6b3a22"}, dark{"leather", "#3a2219"}, brass{"metal", "#c9a04a"};
  return {
    {.id = "tiger-saddle", .label = "War saddle", .about = "A high-backed leather saddle on a patterned cloth with a fringe, with girth, breast strap and stirrups.", .slot = "back",
     .channels = {{"cloth", {"stripe", "#2c5f6e"}}, {"hem", {"cloth", "#dba63c"}}, {"fringe", {"knit", "#c8542f"}}, {"leather", leather}, {"dark", dark}, {"metal", brass}}, .for_ = CATS(), .build = saddle},
    {.id = "tiger-harness", .label = "Jewelled harness", .about = "Gold-edged straps round neck and trunk, joined along back and breast, with a stone at every crossing and a tassel before the chest.", .slot = "body",
     .channels = {{"strap", {"leather", "#7b2436"}}, {"gold", gold}, {"gem", {"plastic", "#1f9d8b"}}, {"red", {"plastic", "#d23b3b"}}, {"silk", {"cloth", "#e0a32e"}}}, .for_ = CATS(), .build = harness},
    {.id = "tiger-earrings", .label = "Earrings", .about = "Two gold hoops with a drop in the left ear, one with a feather in the right.", .slot = "face",
     .channels = {{"gold", {"metal", "#e0b040"}}, {"gem", {"plastic", "#1f9d8b"}}, {"feather", {"hair", "#c8402f"}}}, .for_ = CATS(), .build = earrings},
    {.id = "tiger-bracers", .label = "Bracers", .about = "Laced leather guards with rows of studs on the forelegs, and a studded strap on each hind leg.", .slot = "feet",
     .channels = {{"leather", leather}, {"dark", dark}, {"metal", brass}}, .for_ = CATS(), .build = bracers},
    {.id = "tiger-turban", .label = "Turban", .about = "A wound silk turban with gold in its folds, a stone at the front and a white plume.", .slot = "head",
     .channels = {{"silk", {"cloth", "#2f7f78"}}, {"fold", {"cloth", "#dba63c"}}, {"gold", gold}, {"gem", {"plastic", "#d23b3b"}}, {"plume", {"hair", "#f5efe2"}}}, .for_ = CATS(), .build = turban},
    {.id = "tiger-ribbon", .label = "Ribbon and tassel", .about = "A silk ribbon wound round the tail from the middle to the end, tied off with a tassel.", .slot = "tail",
     .channels = {{"silk", {"cloth", "#c8302f"}}, {"gold", gold}}, .for_ = CATS(), .build = ribbon},
  };
}

SpeciesDef tiger() {
  Rec<SliderDef> sliders = CAT_SLIDERS();
  sliders["ruff"] = {"Ruff", 0, 1.6};
  sliders["fangs"] = {"Fangs", 0.8, 5};
  Rec<Gait> gaits = CAT_GAITS();
  gaits["prowl"] = gaits["walk"].with({.time = 1.02, .stride = 1.5, .carry = -0.1, .sway = 0.05, .roll = 4.5, .bend = 9});
  return {
    .id = "tiger",
    .label = "Tiger",
    .about = "The striped one: long, heavy and silent.",
    .group = "jungle",
    .plan = "quadruped",
    .scale = 1.9,
    .sliders = sliders,
    .patterns = {"striped", "dense", "broad", "faint"},
    .colors = {{"coat", "#de8431"}, {"back", "#b8611f"}, {"dark", "#1f1613"}, {"stripe", "#1f1613"}, {"light", "#f7efdf"}, {"eyes", "#d9b53a"}, {"nose", "#c4776c"}, {"earIn", "#e3c6a8"}, {"mouth", "#7a2a30"}, {"tongue", "#d9737a"}},
    .breeds = {
      {"bengal", {.label = "Bengal tiger", .about = "Sleek and burning orange, lord of the tall grass."}},
      {"siberian", {.label = "Siberian tiger", .about = "The biggest of all cats, pale and deep in fur for the snow.", .size = 1.16, .body = {{"fur", 1.5}, {"bulk", 1.14}, {"ruff", 1.35}, {"head", 1.05}, {"face", 1.08}, {"paws", 1.18}, {"tail", 0.95}, {"ears", 0.88}}, .pattern = "broad", .colors = {{"coat", "#dc9a55"}, {"back", "#bd7a3c"}, {"stripe", "#3a2a22"}, {"light", "#fbf6ea"}, {"eyes", "#dcc25a"}}}},
      {"sumatran", {.label = "Sumatran tiger", .about = "Small and dark, with stripes close together and a beard.", .size = 0.8, .body = {{"trunk", 0.92}, {"legs", 0.92}, {"ruff", 1.5}, {"fur", 0.2}, {"head", 1.04}, {"bulk", 0.96}, {"tail", 1.05}}, .pattern = "dense", .colors = {{"coat", "#cf6a22"}, {"back", "#9c4715"}, {"stripe", "#17110f"}, {"light", "#f1e2c8"}}}},
      {"white", {.label = "White tiger", .about = "A Bengal without its orange: brown on white, with ice-blue eyes.", .body = {{"bulk", 1.04}, {"head", 1.03}}, .colors = {{"coat", "#f2ece0"}, {"back", "#ddd3c4"}, {"stripe", "#4a3a34"}, {"dark", "#3a2c28"}, {"light", "#ffffff"}, {"eyes", "#7fb6dc"}, {"nose", "#e09a92"}, {"earIn", "#ecc9bd"}}}},
      {"golden", {.label = "Golden tiger", .about = "Honey and cinnamon, with stripes that fade out to its white legs.", .body = {{"fur", 0.9}, {"bulk", 1.08}, {"ruff", 1.1}}, .pattern = "faint", .colors = {{"coat", "#e9b877"}, {"back", "#d79a58"}, {"stripe", "#9c4f27"}, {"dark", "#5a2f1d"}, {"light", "#fdf5e6"}, {"eyes", "#c99b3e"}, {"nose", "#d99186"}}}},
      {"cub", {.label = "Tiger cub", .about = "Round, striped and into everything.", .size = 0.4, .body = {{"head", 1.4}, {"legs", 0.76}, {"trunk", 0.78}, {"neck", 0.72}, {"muzzle", 0.58}, {"paws", 1.3}, {"eyes", 1.25}, {"tail", 0.72}, {"fur", 0.9}, {"ruff", 0.6}, {"bulk", 1.06}, {"withers", 0.85}}, .pattern = "dense", .colors = {{"eyes", "#8fae9c"}}}},
      {"sabretooth", {.label = "Sabre-toothed cat", .about = "From the ice age: high in front, a stump of a tail, and teeth like knives.", .size = 1.08, .body = {{"fangs", 4.4}, {"withers", 1.55}, {"bulk", 1.32}, {"tail", 0.28}, {"head", 1.12}, {"muzzle", 1.12}, {"face", 1.06}, {"legs", 0.9}, {"neck", 1.08}, {"fur", 0.8}, {"ruff", 0.75}, {"paws", 1.2}, {"ears", 0.8}, {"trunk", 0.92}}, .pattern = "faint", .colors = {{"coat", "#b98d5c"}, {"back", "#8f6a42"}, {"stripe", "#6d4a30"}, {"dark", "#33241c"}, {"light", "#ead9b9"}, {"eyes", "#d8932f"}, {"nose", "#5a3b34"}}}},
    },
    .skeleton = [](const Traits& t) { return catSkeleton(t, formOf(t)); },
    .jawOpen = 8,
    .flesh = [](Kit& k) { catFlesh(k, formOf(k.traits)); },
    .paint = paint,
    .fur = FurLook{.len = 0.045, .gap = 0.012, .much = 0.12, .dark = 0.26, .light = 0.16},
    .parts = parts,
    .channels = CAT_CHANNELS(),
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > k.j("Head")[1] - 0.12 ? 2.0 : 1.0; },
    .manner = {.neck = -2, .head = -2, .tail = -2, .tailRun = 26, .wag = 9, .wagRate = 0.4, .graze = 42},
    .gaits = gaits,
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_tiger() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::tiger());
}
}  // namespace fx
