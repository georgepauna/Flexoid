#include "wear.h"

namespace fx::animals {

List<V3> backLine(Kit& k, double from, double to, int n) {
  const Roles& r = k.skel.roles;
  List<Str> names(r.back.rbegin(), r.back.rend());
  names.push_back(k.skel.names[0]);
  names.insert(names.end(), r.front.begin(), r.front.end());
  const List<V3> at = mapped(names, [&](const Str& b) { return k.j(b); });
  const int last = static_cast<int>(at.size());
  // (inside the trunk for sure: halfway between its back and its belly)
  return filled(n, [&](int i) -> V3 {
    const double f = lerp(from, to, static_cast<double>(i) / (n - 1)) * (last - 1);
    const int a = max(0, min(last - 2, static_cast<int>(floor(f))));
    const double t = f - a, z = lerp(at[a][2], at[a + 1][2], t), y = lerp(at[a][1], at[a + 1][1], t);
    const Opt<Vec3> top = k.flesh.hit({0, y, z}, {0, 1, 0}, 2, true), low = k.flesh.hit({0, y, z}, {0, -1, 0}, 2, true);
    return {0, top && low ? top->y * 0.55 + low->y * 0.45 : y, z};
  });
}
List<V3> backBetween(Kit& k, double from, double to, int n) {
  const List<V3> line = backLine(k, 0, 1, 13);
  return filled(n, [&](int i) -> V3 {
    const double z = lerp(from, to, static_cast<double>(i) / (n - 1));
    size_t j = 0;
    while (j < line.size() - 2 && z > line[j + 1][2]) j++;
    const V3 &a = line[j], &b = line[j + 1];
    return {0, lerp(a[1], b[1], min(1.3, max(-0.3, (z - a[2]) / either(b[2] - a[2], 1)))), z};
  });
}
void buckle(Kit& k, std::string_view channel, const RingPoint& at, double size, const Vec3& along, const SkinOpt& skin) {
  const SkinAt own = skin ? *skin : SkinAt(k.skinAt(at.p));
  Vec3 x = along, y;
  x.normalize();
  y.crossVectors(at.n, x).normalize();
  static constexpr double corners[4][2] = {{-1, -1}, {1, -1}, {1, 1}, {-1, 1}};
  const List<Vec3> pts = filled(4, [&](int i) {
    Vec3 p = at.p;
    return p.addScaledVector(x, corners[i][0] * size * 0.5).addScaledVector(y, corners[i][1] * size * 0.62);
  });
  for (int i = 0; i < 4; i++) {
    const Vec3 &p = pts[i], &q = pts[(i + 1) % 4];
    Vec3 mid = p;
    mid.lerp(q, 0.5);
    k.cord(channel, {p, mid, q}, size * 0.1, own, {.cols = 6});
  }
}

namespace {

void collar(Kit& k) {
  const Anchor a = k.collar();
  const double w = a.r * 0.34, t = a.r * 0.085;
  const List<RingPoint> out = k.strap("strap", a.at, a.ahead, StrapOptions{.wide = w, .thick = t, .skin = k.neckAt, .lie = true}.with(k.throat()));
  const int n = static_cast<int>(out.size());
  const RingPoint &low = out[round(n / 2.0)], &side = out[round(n * 0.33)];
  Vec3 along;
  buckle(k, "metal", side, w * 0.95, along.crossVectors(a.ahead, side.n));
  const Skin skin = k.skinAt(low.p);
  const Vec3 hang = (low.p + Vec3(0, -w * 0.5, 0)).addScaledVector(low.n, t);
  k.bead("metal", hang, {w * 0.42, w * 0.42, w * 0.1}, skin, {.turn = {-20, 0, 0}});
  Vec3 ring = low.p, loop = low.p;
  ring.addScaledVector(low.n, t * 0.4);
  loop.addScaledVector(low.n, t * 1.5).add(Vec3(0, -w * 0.1, 0));
  k.cord("metal", {ring, loop, hang + Vec3(0, w * 0.3, 0)}, w * 0.05, SkinAt(skin));
}
void bandana(Kit& k) {
  const Anchor a = k.collar();
  const double w = a.r * 0.42, t = a.r * 0.1;
  const List<RingPoint> out = k.strap("cloth", a.at, a.ahead, StrapOptions{.wide = w, .thick = t, .round = true, .skin = k.neckAt, .lie = true}.with(k.throat()));
  const int n = static_cast<int>(out.size()), rows = 8;
  const double half = n * 0.2, mid = n / 2.0;
  // the corner: from under the band down over the breast, narrower row by row
  Vec3 down(0, -1, 0);
  down.lerp(-a.ahead, 0.35);
  const Vec3 under = out[round(mid)].n;
  const auto on = [&](double f) {
    const int i = static_cast<int>(floor(f));
    Vec3 p = out[i % n].p;
    return p.lerp(out[(i + 1) % n].p, f - i).addScaledVector(out[i % n].n, -t * 0.8);
  };
  // (under a body that lies level it goes back along the belly)
  if (down.normalize().dot(under) > 0.75) {
    const double much = -down.dot(under);
    down.addScaledVector(under, much).addScaledVector(a.ahead, -0.3).normalize();
  }
  const Sheet grid = filled(rows + 1, [&](int i) {
    return filled(13, [&](int j) {
      const double f = static_cast<double>(i) / rows;
      const Vec3 p = on(mid + ((j - 6) / 6.0) * half * (1 - f)).addScaledVector(down, f * a.r * 1.6);
      return i ? k.flesh.onto(p, true).p : p;
    });
  });
  k.cloth("cloth", grid, {.off = t * 0.35, .thick = t * 0.4, .even = 3, .keep = 1, .skin = k.neckAt});
  const RingPoint& top = out[0];
  const Skin s = k.neckAt(top.p);
  const auto off = [&](double much) { Vec3 p = top.p; return p.addScaledVector(top.n, much); };
  k.bead("cloth", off(t * 0.6), a.r * 0.17, s);
  for (const int x : {1, -1}) k.lock(off(t), Vec3(x, 0.3, -0.35), {.len = a.r * 0.75, .wide = a.r * 0.17, .thick = 0.25, .droop = 0.5, .skin = SkinAt(s), .sink = "cloth", .belly = 0.7});
}
void saddleblanket(Kit& k) {
  const Anchor g = k.need("girth");
  const double t = g.r * 0.05, hips = k.j(k.skel.roles.back.back())[2];
  const List<V3> line = backBetween(k, lerp(hips, g.at.z, 0.16), g.at.z + g.r * 0.5);
  const auto top = [&](const Pt& p) { return k.flesh.hit(p, {0, 1, 0}, 2, true).value_or(g.at).y; };
  const double first = top(g.at);
  double least = first;
  for (const V3& p : line) least = min(least, top(p));
  const double low = min(first - g.r * 1.25, least - g.r * 0.75);
  k.cover("cloth", line, {.reach = g.r * 2.1, .off = t * 0.6, .thick = t, .hem = "hem", .over = true, .to = [=](double f, int) { return low + g.r * 0.3 * pow(smoothstep(0.3, 0, f), 2); }});
  // (round the cloth and not only round the ribs, or it would sink into it at the shoulder)
  const List<RingPoint> s = k.strap("strap", g.at, g.ahead, {.wide = g.r * 0.24, .thick = t * 0.9, .off = [=](const Vec3& p) { return t * (p.y > low - g.r * 0.1 ? 2.1 : 0.5); }, .lie = true});
  const RingPoint& b = s[round(s.size() * 0.3)];
  buckle(k, "metal", b, g.r * 0.26, {0, 1, 0}, SkinAt(k.trunkAt(b.p)));
}
void partyhat(Kit& k) {
  const Kit::Crown a = k.crown();
  const double r = a.r * 0.86, h = r * 2.3 + a.dome * 0.5;
  const Skin s = k.on(a.bone);
  const Vec3 c = a.at;
  Vec3 tip = c, mid = c;
  tip.addScaledVector(a.up, h).addScaledVector(a.ahead, -r * 0.15);
  mid.lerp(tip, 0.5);
  k.spike("cone", {c, mid, tip}, r, s, {.tip = 0.05, .cols = 16, .steps = 8});
  k.cap();
  k.bead("pompon", tip, r * 0.26, s, {.rows = 6, .cols = 10});
  for (int i = 0; i < 9; i++) k.lock(tip, Vec3(cos(i * 2.4), 0.5 + 0.5 * sin(i * 1.7), sin(i * 2.4)), {.len = r * 0.42, .wide = r * 0.12, .skin = SkinAt(s), .sink = "pompon"});
}

/** What nearly every animal can wear. */
List<WearDef> usual() {
  return {
    {
      .id = "collar", .label = "Collar", .about = "A leather collar with a buckle and a round tag.", .slot = "neck",
      .channels = {{"strap", {.kind = "leather", .color = "#8c2f2a"}}, {"metal", {.kind = "metal", .color = "#c9b27a"}}},
      .build = collar,
    },
    {
      .id = "bandana", .label = "Bandana", .about = "A knotted square of cotton, its corner over the chest.", .slot = "neck",
      .channels = {{"cloth", {.kind = "cloth", .color = "#b8392f"}}},
      .build = bandana,
    },
    {
      .id = "saddleblanket", .label = "Blanket", .about = "A woven blanket over the back, held by a girth.", .slot = "body",
      .channels = {{"cloth", {.kind = "stripe", .color = "#6d7f94"}}, {"hem", {.kind = "cloth", .color = "#c8a24a"}}, {"strap", {.kind = "leather", .color = "#5c3b27"}}, {"metal", {.kind = "metal", .color = "#b9b3a4"}}},
      .not_ = {"bird", "swimmer", "serpent", "crawler", "tentacled", "bat", "dragon", "pterosaur"},
      .build = saddleblanket,
    },
    {
      .id = "partyhat", .label = "Party hat", .about = "A paper cone with a pompon, on an elastic.", .slot = "head",
      .channels = {{"cone", {.kind = "stripe", .color = "#3f8fb0"}}, {"pompon", {.kind = "knit", .color = "#f0c43c"}}},
      .not_ = {"pterosaur"},
      .build = partyhat,
    },
  };
}

}  // namespace

void quad(Kit& k, std::string_view channel, List<Vec3> p) {
  // (square to its diagonals: a corner may have shrunk to a point, and the rest is still there)
  Sink& s = k.sink(channel);
  Vec3 n = p[2] - p[0];
  n.cross(p[3] - p[1]).normalize();
  const int base = s.count();
  if (!std::isfinite(n.x) || n.lengthSq() < 0.5) return;
  if (n.dot(k.flesh.normal(p[0].x, p[0].y, p[0].z)) < 0) n.negate(), std::reverse(p.begin(), p.end());
  for (const Vec3& q : p) s.vertex(q, n, q.x * 4, q.y * 4, k.skinAt(q));
  s.idx.insert(s.idx.end(), {base, base + 1, base + 2, base, base + 2, base + 3});
}

}  // namespace fx::animals

namespace fx {
void bring_animals_wear() { animals::registerWear(animals::usual()); }
}  // namespace fx
