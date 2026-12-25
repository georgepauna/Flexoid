#include "necks.h"

#include "../../core/math.h"

namespace fx::animals::wardrobe {

Neck band(Kit& k, std::string_view channel, const BandOptions& o) {
  const Anchor& a = o.a ? *o.a : k.collar();
  StrapOptions s{.wide = o.wide * a.r, .thick = o.thick * a.r, .off = o.off * a.r, .cols = o.cols, .round = o.round, .skin = k.neckAt, .lie = true};
  if (!o.a) s = s.with(k.throat());
  return round(k, k.strap(channel, a.at + a.ahead * (-o.down * a.r), a.ahead, s), a);
}
Vec3 outward(const RingPoint& e) {
  const double under = max(0, -e.n.y);
  return (e.n + Vec3(0, 0.3 * under, 0.55 * under)).normalize();
}

namespace {

/** Points down the body from a place, on it or clear of it: what hangs there. `len` long, leaning back by `lean`. */
List<Vec3> hang(Kit& k, const Vec3& from, double len, int n, double off, Vec3 lean = {0, -1, 0}) {
  List<Vec3> out{from};
  lean.normalize();
  for (int i = 1; i <= n; i++) {
    const Vec3 p = out.back() + lean * (len / n);
    const Onto q = k.flesh.onto(p, true);
    // (it falls straight where nothing is under it, and lies on what is)
    out.push_back((p - q.p).dot(q.n) < off ? q.p + q.n * off : p);
  }
  return out;
}
struct StripOptions { double off = 0, thick = 0; int cols = 6; };
/** A strip of cloth along points, `w` wide at each, and how it is turned (`side` the way across it). */
Sheet strip(Kit& k, std::string_view channel, const List<Vec3>& line, const Fn<Vec3(int i)>& side, const Of<double(double f)>& w, const StripOptions& o) {
  const int c = o.cols, n = int(line.size()) - 1;
  const Sheet grid = mapped(line, [&](const Vec3& p, int i) {
    const Vec3 across = side(i);
    const double half = w(double(i) / n);
    return filled(c + 1, [&](int j) { return p + across * (((double(j) / c) * 2 - 1) * half); });
  });
  return k.cloth(channel, grid, {.off = o.off, .thick = o.thick, .even = 2, .keep = 1, .skin = k.neckAt});
}

void bowtie(Kit& k) {
  const Neck b = band(k, "band", {.wide = 0.26, .thick = 0.05});
  const RingPoint f = b.at(0);
  const Vec3 n = outward(f);
  bow(k, "silk", f.p + n * (b.r * 0.02), n, square({0.08, 1, 0}, n), b.r * 0.86, b.skin(f.p), {.ends = 0, .edge = "edge", .wide = 1.1});
  for (double t : {0.47, 0.53}) {
    const RingPoint e = b.at(t);
    facing(k, e.p, e.n, b.d, b.r * 0.07, b.skin(e.p)).lathe("button", {{0, 0.3}, {0.6, 0.32}, {0.8, 0.5}, {1, 0.4}, {1, 0}}, {.cols = 12});
  }
}

void scarf(Kit& k) {
  const Anchor& a = k.collar();
  const double t = a.r * 0.13;
  band(k, "knit", {.wide = 0.4, .thick = 0.13, .down = -0.1, .round = true});
  const Neck b = band(k, "knit", {.wide = 0.42, .thick = 0.17, .down = 0.2, .round = true, .off = 0.06});
  // stripes across the turn that lies on top
  for (double q : {18, 90, 162, 234, 306}) k.strap("stripe", a.at + a.ahead * (-0.2 * a.r), a.ahead, StrapOptions{.wide = 0.43 * a.r, .thick = 0.175 * a.r, .off = 0.063 * a.r, .arc = V2{q - 11, q + 11}, .round = true, .skin = k.neckAt, .lie = true}.with(k.throat()));
  // it crosses itself at the back, and an end falls down each side
  const RingPoint knot = b.at(0.5);
  const Vec3& side = a.ahead;
  for (int s : {1, -1}) {
    const RingPoint e = b.at(0.5 - 0.09 * s);
    const double w = a.r * 0.29, len = a.r * (s > 0 ? 2.0 : 1.6);
    const auto line = hang(k, e.p + e.n * (t * 0.4), len, 12, t * 0.7, Vec3(s * 0.75, -1, 0) + side * -0.25);
    const auto way = [&](int i) { return square(side, (line[min(12, i + 1)] - line[max(0, i - 1)]).normalize()); };
    const Sheet out = strip(k, "knit", line, way, [&](double f) { return w * (0.72 + 0.28 * smoothstep(0, 0.3, f)); }, {.off = t * 0.6, .thick = t * 0.62});
    for (double i : {6.0, 7.5, 9.0, 10.5}) {
      const int r = int(floor(i));
      const auto across = mapped(out[r], [&](const Vec3& p, int j) { return p.clone().lerp(out[r + 1][j], i - r); });
      k.cord("stripe", across, Girth(w * 0.17, t * 0.12), k.neckAt(across[3]), {.cols = 6, .up = (out[r + 1][3] - out[r][3]).normalize()});
    }
    const List<Vec3>&last = out[12], &prev = out[11];
    for (int j = 0; j <= 9; j++) {
      const double f = (j / 9.0) * 6;
      const int i = min(5, int(floor(f)));
      const Vec3 p = last[i].clone().lerp(last[i + 1], f - i), d = (last[i] - prev[i]).normalize();
      k.lock(p + d * (-t * 0.3), d + Vec3(0.1 * sin(j * 3), 0, 0.12 * cos(j * 2.3)), {.len = a.r * (0.42 + 0.06 * sin(j * 5)), .wide = w * 0.13, .thick = 0.8, .skin = k.neckAt(p), .points = 4, .sink = "fringe", .belly = 0.75});
    }
  }
  facing(k, knot.p, knot.n, a.ahead, a.r, b.skin(knot.p)).ball("knit", {0, 0.02, 0}, {0.3, 0.2, 0.27}, {.rows = 7, .cols = 12});
}

void bellribbon(Kit& k) {
  const Neck b = band(k, "ribbon", {.wide = 0.24, .thick = 0.055});
  const RingPoint f = b.at(0);
  const Vec3 n = outward(f);
  const Skin s = b.skin(f.p);
  const double u = b.r * max(0.4, room(k, f.p, b.r * 0.85));
  bow(k, "ribbon", f.p, n, square({0, 1, 0}, n), u * 0.62, s, {.ends = 1.25});
  jingle(k, "brass", f.p + n * (b.r * 0.2) + Vec3(0, -u * 0.08, 0), u * 0.27, s, "dark");
}

void medal(Kit& k) {
  const Neck b = band(k, "ribbon", {.wide = 0.28, .thick = 0.045});
  const RingPoint f = b.at(0), left = b.at(0.075), right = b.at(-0.075);
  const Vec3 n = outward(f);
  const double u = max(0.4, room(k, f.p, b.r * 1.62)), w = b.r * 0.15 * sqrt(u), len = b.r * 0.75 * u;
  const Vec3 end = hang(k, f.p, len, 4, b.r * 0.07, Vec3(0, -1, 0) + n * 0.15)[4];
  k.cord("middle", mapped(b.ring, [&](const RingPoint& e) { return e.p + e.n * (b.r * 0.008); }), Girth(b.r * 0.02, b.r * 0.045), b.skin, {.closed = true, .cols = 5, .up = b.d});
  // two ends come together over the ring it hangs on
  for (const RingPoint& e : {left, right}) {
    const auto line = filled(5, [&](int i) {
      const Vec3 p = e.p.clone().lerp(end, i * 0.25);
      const Onto q = k.flesh.onto(p, true);
      return (p - q.p).dot(q.n) < b.r * 0.07 ? q.p + q.n * (b.r * 0.07) : p;
    });
    const auto across = [&](int i) { return square(Vec3().crossVectors(line[min(4, i + 1)] - line[max(0, i - 1)], n), n); };
    const Sheet g = strip(k, "ribbon", line, across, w, {.off = b.r * 0.05, .thick = b.r * 0.03, .cols = 4});
    k.cord("middle", mapped(g, [](const List<Vec3>& r) { return r[2]; }), Girth(w * 0.34, b.r * 0.012), b.skin(end), {.cols = 5, .up = across(2)});
  }
  const double r = b.r * 0.36 * u;
  const Vec3 c = end + Vec3(0, -r * 1.12, 0);
  const Onto q = k.flesh.onto(c, true);
  const Vec3 at = (c - q.p).dot(q.n) < r * 0.22 ? q.p + q.n * (r * 0.22) : c;
  const Spot s = facing(k, at, n.clone().lerp({0, 0, 1}, 0.6).normalize(), {0, 1, 0}, r, b.skin(end));
  s.lathe("gold", {{0, 0.1}, {0.74, 0.1}, {0.8, 0.2}, {0.93, 0.22}, {1, 0.12}, {1, -0.1}, {0.92, -0.18}, {0, -0.16}}, {.cols = 32});
  for (int i = 0; i < 24; i++) {
    const double t = (i / 24.0) * TAU;
    s.ball("gold", {sin(t) * 0.99, 0.02, cos(t) * 0.99}, 0.08, {.rows = 4, .cols = 6});
  }
  for (int i = 0; i < 5; i++) {
    const double t = (i / 5.0) * TAU;
    k.lock(s.at(0, 0.12, 0), s.way(sin(t), 0.02, cos(t)), {.len = r * 0.62, .wide = r * 0.2, .thick = 0.5, .flat = s.way(cos(t), 0, -sin(t)), .skin = s.skin, .points = 3, .sink = "gold", .belly = 0.1});
  }
  k.cord("gold", filled(10, [&](int i) { const double t = (i / 10.0) * TAU; return s.at(sin(t) * 0.17, 0, 1.12 + cos(t) * 0.17); }), r * 0.05, s.skin, {.closed = true, .cols = 6});
}

void garland(Kit& k) {
  const Anchor& a = k.collar();
  const Neck b = round(k, k.strap("leaf", a.at + a.ahead * (-a.r * 0.35), a.ahead, StrapOptions{.wide = a.r * 0.2, .thick = a.r * 0.06, .off = a.r * 0.02, .skin = k.neckAt, .lie = true}.with(k.throat())));
  double all = 0;
  for (size_t i = 0; i < b.ring.size(); i++) all += b.ring[i].p.distanceTo(b.ring[(i + 1) % b.ring.size()].p);
  const double size = a.r * 0.45;
  const int n = int(min(22, max(12, fx::round(all / size / 2) * 2)));
  List<Vec3> under, out;
  for (const RingPoint& e : b.ring) for (double h : {-0.35, 0.0, 0.35}) under.push_back(e.p + b.d * (h * a.r)), out.push_back(e.n);
  k.press(under, a.r * 0.4, {.nor = &out});
  for (int i = 0; i < n; i++) {
    const double f = double(i) / n, low = pow(0.5 + 0.5 * cos(f * TAU), 3), zig = i % 2 ? 0.2 : -0.2;
    const RingPoint e = b.at(f);
    const Vec3 p = e.p + b.d * (zig * a.r) + e.n * (size * 0.2) + Vec3(0, -low * a.r * 0.12, 0), o = (e.n + b.d * (zig * 1.6)).normalize();
    const Skin s = b.skin(e.p);
    daisy(k, i % 2 ? "other" : "petal", "middle", p, o, size * (1.02 + 0.1 * sin(i * 5)), s, {.petals = 8, .wide = 0.27, .cup = 24, .turn = i * 21.0});
    if (i % 2) leaf(k, "leaf", p, -b.d + e.n * 0.35, e.n, size * 1.25, s);
  }
}

void ruff(Kit& k) {
  const Neck b = band(k, "band", {.wide = 0.34, .thick = 0.06});
  constexpr int folds = 17, rows = 4, places = 24;
  constexpr double R = 0.62;
  const int m = k.n(136);
  // a wall that swings from side to side as it goes round, wider the further out it is
  const auto at = [&](int i, double v) {
    const double f = double(i) / m, w = sin(f * folds * TAU), out = min(1, 0.1 + v * 1.1);
    const RingPoint e = b.at(f);
    return e.p + e.n * (b.r * R * v + b.r * 0.01) + b.d * (b.r * (0.21 * out * sign(w) * pow(abs(w), 0.7) + 0.05 * v));
  };
  const auto skins = filled(places, [&](int i) { return b.skin(b.at(double(i) / places).p); });
  const auto nearest = [&](const Vec3& p) {
    int q = 0;
    double d = 9;
    for (int i = 0; i < places; i++) if (const double e = b.at(double(i) / places).p.distanceToSquared(p); e < d) d = e, q = i;
    return skins[q];
  };
  k.cloth("linen", filled(rows + 1, [&](int r) { return filled(m + 1, [&](int i) { return at(i, double(r) / rows); }); }), {.off = -1, .thick = b.r * 0.012, .even = 0, .skin = nearest, .press = false});
  k.cord("edge", filled(m, [&](int i) { return at(i, 1); }), b.r * 0.026, b.skin, {.closed = true, .cols = 5, .per = 1});
}

void lead(Kit& k) {
  const Neck b = band(k, "strap", {.wide = 0.3, .thick = 0.08});
  const Anchor g = k.need("girth");
  const double r = max(0.0055, b.r * 0.085);
  const RingPoint e = b.at(0.36);
  const Skin s = b.skin(e.p);
  const Vec3 ringAt = e.p + e.n * (r * 1.6), x = square(b.d, e.n);
  for (double h : {-0.11, 0.11}) k.cord("metal", mapped(b.ring, [&](const RingPoint& p) { return p.p + b.d * (h * b.r); }), Girth(r * 0.12, r * 0.3), b.skin, {.closed = true, .cols = 5, .up = b.d});
  k.cord("metal", filled(12, [&](int i) { const double t = (i / 12.0) * TAU; return ringAt + x * (cos(t) * r * 2) + e.n * (sin(t) * r * 2); }), r * 0.45, s, {.closed = true, .cols = 6});
  // over the withers and back again, a loose bend in it, and the hand loop lying on the ribs
  const auto mid = core(k);
  const auto top = [&](double z, double a) { return onRibs(k, mid(z), a, r * 0.9); };
  const double len = g.r * 1.1;
  List<Vec3> line{ringAt + e.n * (r * 1.8)};
  for (const auto& [z, a] : {V2{0.55, 0.05}, V2{0.25, -0.2}, V2{0, 0.1}, V2{-0.3, 0.5}, V2{-0.62, 0.55}}) line.push_back(top(g.at.z + z * len, a));
  const Vec3 end = line.back();
  const auto loop = filled(14, [&](int i) { const double t = (i / 14.0) * TAU; return top(end.z - len * 0.44 + cos(t) * len * 0.44, 0.7 + sin(t) * 0.36 * (1 - 0.3 * cos(t))); });
  k.cord("cord", line, r, [&](const Vec3& p) { return p.distanceTo(ringAt) < b.r ? b.skin(p) : k.trunkAt(p); });
  k.cord("cord", loop, r, k.trunkAt, {.closed = true});
  k.cord("strap", {line[4].clone().lerp(end, 0.72), end, loop[0]}, r * 1.5, k.trunkAt);
  k.spike("metal", {ringAt + e.n * (r * 1.7), line[0].clone().lerp(line[1], 0.12), line[0].clone().lerp(line[1], 0.24)}, r * 1.35, s, {.tip = 0.8, .cols = 8});
  k.press(listOf<Vec3>(line, loop), r * 2.2, {.band = true});
  k.anchor("lead", {.bone = k.skel.names[0], .at = loop[7], .up = k.flesh.normal(loop[7]), .r = r * 2});
}

List<WearDef> necks() {
  return {
    {
      .id = "bowtie", .label = "Bow tie", .about = "A silk bow tie on a buttoned band, tied by itself and a little crooked.", .slot = "neck",
      .channels = {{"silk", {.kind = "cloth", .color = "#8e2f45"}}, {"edge", {.kind = "cloth", .color = "#e2c26a"}}, {"band", {.kind = "cloth", .color = "#f0ead9"}}, {"button", {.kind = "plastic", .color = "#d9c48c"}}},
      .not_ = {"butterfly", "cat", "dog", "fish", "flamingo", "frog", "giraffe", "octopus", "penguin", "pig", "snake", "songbird", "spider", "snail", "ant", "bat", "bee", "boar", "camel", "dragonfly", "ostrich", "parrot", "peacock", "pigeon", "turtle"},
      .build = bowtie,
    },
    {
      .id = "scarf", .label = "Woollen scarf", .about = "Knitted too long on purpose: twice round, and an end down each side.", .slot = "neck",
      .channels = {{"knit", {.kind = "knit", .color = "#c8643a"}}, {"stripe", {.kind = "knit", .color = "#f0e2c0"}}, {"fringe", {.kind = "knit", .color = "#3f7486"}}},
      .not_ = {
        "bear", "bee", "deer", "duck", "eagle", "fox", "frog", "giraffe", "hedgehog", "mouse", "pig", "pigeon", "seal", "sheep", "sloth", "snail", "snake", "songbird", "spider", "starfish", "whale",
        "ant", "antelope", "badger", "bat", "butterfly", "camel", "centipede", "crocodile", "crow", "dragon", "dragonfly", "goat", "griffin", "lizard", "owl", "panda", "parrot", "penguin", "raccoon", "squirrel", "wolf",
      },
      .build = scarf,
    },
    {
      .id = "bellribbon", .label = "Bell on a ribbon", .about = "A silk ribbon with a brass bell, so that everybody else is warned.", .slot = "neck",
      .channels = {{"ribbon", {.kind = "cloth", .color = "#2f7f78"}}, {"brass", {.kind = "metal", .color = "#dcb04a"}}, {"dark", {.kind = "leather", .color = "#2d2320"}}},
      .not_ = {"cat", "cow", "panda", "rhino", "sheep", "snake", "dragon", "griffin", "crocodile"},
      .build = bellribbon,
    },
    {
      .id = "medal", .label = "Medal", .about = "First prize, on a ribbon in two colours. For what is engraved on the back.", .slot = "neck",
      .channels = {{"ribbon", {.kind = "cloth", .color = "#34589a"}}, {"middle", {.kind = "cloth", .color = "#f2ead6"}}, {"gold", {.kind = "metal", .color = "#e0b340"}}},
      .not_ = {"kangaroo", "frog", "crocodile"},
      .build = medal,
    },
    {
      .id = "garland", .label = "Garland", .about = "A string of blossoms as thick as an arm, made for a guest.", .slot = "neck",
      .channels = {{"petal", {.kind = "cloth", .color = "#f0913f"}}, {"other", {.kind = "cloth", .color = "#f4d35c"}}, {"middle", {.kind = "cloth", .color = "#8c3f34"}}, {"leaf", {.kind = "cloth", .color = "#4c8a4a"}}},
      .not_ = {"cow", "elephant", "horse", "ray", "seahorse", "ant"},
      .build = garland,
    },
    {
      .id = "ruff", .label = "Ruff", .about = "A stiff collar of starched linen, folded into eights by somebody with patience.", .slot = "neck",
      .channels = {{"linen", {.kind = "cloth", .color = "#f5f0e4"}}, {"edge", {.kind = "braid", .color = "#d8bd72"}}, {"band", {.kind = "cloth", .color = "#5b3a56"}}},
      .not_ = {"bear", "seal", "snail", "panda", "ant", "crocodile"},
      .build = ruff,
    },
    {
      .id = "lead", .label = "Collar and lead", .about = "Its lead is clipped on and thrown over its back, the loop for the hand on top: it can take itself for a walk.", .slot = "neck",
      .channels = {{"strap", {.kind = "leather", .color = "#2f6b8a"}}, {"cord", {.kind = "braid", .color = "#d8763c"}}, {"metal", {.kind = "metal", .color = "#c4c8cc"}}},
      .not_ = {"swimmer", "crawler", "bird", "serpent", "bat"},
      .build = lead,
    },
  };
}

}  // namespace
}  // namespace fx::animals::wardrobe

namespace fx {
void bring_animals_wardrobe_necks() { animals::registerWear(animals::wardrobe::necks()); }
}  // namespace fx
