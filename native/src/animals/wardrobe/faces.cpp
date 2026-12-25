#include "../../core/math.h"
#include "fit.h"

namespace fx::animals::wardrobe {
namespace {

/** `corner` makes it less round; `flat` how high it is against how wide. */
struct LensOptions { double corner = 2, flat = 1, ahead = 0.25; };
/** A lens before the left eye: it looks where the eye does, turned a little ahead. */
struct Lens {
  Vec3 c, n, x, y;
  double r = 0, corner = 2, flat = 1;
  /** Its edge: `a` 0 is its nose side, a quarter of a turn its top. */
  Vec3 at(double a, double f = 1, double lift = 0) const {
    const double u = cos(a), v = sin(a), g = pow(pow(abs(u), corner) + pow(abs(v), corner), -1 / corner) * r * f;
    return c + x * (u * g) + y * (v * g * flat) + n * lift;
  }
};
Lens lens(const Eye& e, double size, const LensOptions& o = {}) {
  Lens l;
  l.n = e.n.clone().lerp({0, 0, 1}, o.ahead).normalize().setY(0.05 + e.n.y * 0.5).normalize();
  l.r = e.r * size;
  l.c = e.p + l.n * (e.r * 1.12);
  l.y = square({0, 1, 0}, l.n);
  l.x.crossVectors(l.y, l.n).negate();
  l.corner = o.corner;
  l.flat = o.flat;
  return l;
}
/** On the left side as it is, on the right one its mirror image. */
Vec3 sided(const Vec3& p, int side) { return side > 0 ? p : mirror(p); }
List<Vec3> sided(const List<Vec3>& pts, int side) { return mapped(pts, [&](const Vec3& p) { return sided(p, side); }); }

struct GlassesOptions { Str frame, glass; V2 w{}; double arm = 0.8, high = 0.5, bridge = 1; };
/** Both lenses, the bridge over the nose and the arms back along the head. */
void glasses(Kit& k, const Lens& l, const Eye& e, const GlassesOptions& o) {
  const double thin = min(o.w[0], o.w[1]), off = max(o.w[0], o.w[1]) * 1.3;
  const auto on = [&](const Vec3& p) {
    const Onto q = k.flesh.onto(p);
    return (p - q.p).dot(q.n) < off ? q.p + q.n * off : p;
  };
  k.sides([&](int s) {
    const Vec3 n = sided(l.n, s);
    k.cord(o.frame, filled(24, [&](int i) { return sided(l.at((i / 24.0) * TAU), s); }), Girth(o.w[0], o.w[1]), e.skin, {.closed = true, .cols = 7, .up = n});
    sheet(k.sink(o.glass), 3, 24, [&](double u, double v, Vec3& out) { out = sided(l.at(u * TAU, 0.98 * v, l.r * 0.1 * (1 - v * v)), s); }, [&] { return e.skin; }, n, true);
    // back to behind the eye, along the head and down a little at the end
    const Vec3 h(k.j(k.skel.roles.head)), a = l.at(PI - 0.35);
    const double len = max(e.r * 2.6, min(e.r * 5, (e.p.z - h.z) * 0.95 + e.r));
    List<Vec3> arm{a};
    for (double f : {0.12, 0.35, 0.65, 1.0}) arm.push_back(on(a + Vec3((h.x + e.p.x - a.x) * 0.2 * f, e.r * (0.1 * f + (f == 1 ? -0.4 : 0)), -len * f)));
    k.cord(o.frame, sided(arm, s), o.arm * thin, e.skin, {.cols = 6});
  });
  // over the nose, wherever that is highest between them
  constexpr int last = 18;
  const Vec3 a = l.at(o.high);
  k.cord(o.frame, filled(last + 1, [&](int i) {
    const double x = lerp(a.x, -a.x, double(i) / last), f = 1 - pow(x / either(a.x, 1), 2);
    const Vec3 p(x, a.y + e.r * 0.12 * f, a.z + e.r * 0.1 * f);
    return i && i < last ? on(p) : p;
  }), o.bridge * thin, e.skin, {.cols = 7});
}

struct Mouth { Vec3 p; double w = 0; };
/** Where the mouth closes at `f` of the way from its tip (0) back to its corners: its middle, and half its width there. */
Mouth mouth(Kit& k, double f) {
  const Str& jaw = k.skel.roles.jaw;
  List<Vec3> pts;
  if (!jaw.empty()) {
    const int bone = k.skel.index[jaw];
    const auto hard = [](std::string_view name) { for (std::string_view s : {"tongue", "tooth", "glint", "whisker", "fang"}) if (name.find(s) != name.npos) return true; return false; };
    for (const auto& [name, s] : k.own().sinks) if (!hard(name)) for (int i = 0; i < s->count(); i++) for (int e = 0; e < 4; e++) if (s->si[i * 4 + e] == bone && s->sw[i * 4 + e] > 0.55) {
      pts.push_back(Vec3().fromArray(s->pos, i * 3));
      break;
    }
  }
  if (pts.size() < 20) {
    const Anchor& a = k.need("mouth");
    const auto w = k.flesh.hit(a.at, {1, 0, 0}, 0.4);
    return {a.at, w ? w->x : 0.04};
  }
  const auto part = [](const Doubles& all, double f) { return all[int(floor(double(all.size()) * f))]; };
  Doubles zs = mapped(pts, [](const Vec3& p) { return p.z; }), ys;
  std::sort(zs.begin(), zs.end());
  const double tip = part(zs, 0.99), root = min(k.j(jaw)[2], part(zs, 0.05)), z = lerp(tip, max(root, tip - 0.3), f);
  List<Vec3> near;
  for (const Vec3& p : pts) if (abs(p.z - z) < max(0.012, (tip - root) * 0.09)) near.push_back(p), ys.push_back(p.y);
  std::sort(ys.begin(), ys.end());
  const double y = ys.empty() ? k.need("mouth").at.y : part(ys, 0.93);
  double w = 0.008;
  for (const Vec3& p : near) if (abs(p.y - y) < 0.03) w = max(w, abs(p.x));
  return {{0, y, z}, w};
}
/** Where a way from outside meets the skin. */
Opt<Vec3> into(const Kit& k, Vec3 p, const Vec3& dir, double far) {
  for (double t = 0; t < far;) {
    const double d = k.flesh.at(p);
    if (d < 0.001) return p;
    const double s = max(0.0015, d * 0.9);
    p.addScaledVector(dir, s);
    t += s;
  }
  return {};
}
struct Tip { Vec3 p, n; double r; Skin skin; };
/** The end of the nose: what is furthest ahead, or the tip of a trunk. */
Tip tip(Kit& k) {
  const Anchor& a = k.need("nose");
  const Str& head = k.skel.roles.head;
  if (const Anchor* own = k.anchors.find("trunkTip")) return {own->at, own->ahead, own->r * 1.15, k.on(own->bone)};
  // (a species that has put its own nose knows where that is)
  if (a.r != 0.1) {
    const Vec3 n = (a.at - Vec3(k.j(head))).normalize();
    const double r = max(0.022, a.r * 0.85);
    return {a.at + n * (r * 0.4), n, r, k.on(a.bone)};
  }
  if (const Sink* s = k.drawn("nose"); s && s->count()) {
    Vec3 lo(INF, INF, INF), hi(-INF, -INF, -INF);
    for (int i = 0; i < s->count(); i++) {
      const Vec3 p = Vec3().fromArray(s->pos, i * 3);
      lo.min(p), hi.max(p);
    }
    const double r = max((hi.x - lo.x) / 2, (hi.y - lo.y) / 2, k.need("hat").r * 0.2);
    return {{0, (lo.y + hi.y) / 2, hi.z - r * 0.5}, Vec3(0, 0.1, 1).normalize(), r * 1.35, k.on(head)};
  }
  // no nose of its own: the front of the face, over the mouth
  const Mouth m = mouth(k, 0);
  const double up = max(m.p.y + 0.012, min(a.at.y, m.p.y + 0.06));
  const Vec3 p = into(k, {0, up, max(m.p.z, a.at.z) + 0.12}, {0, 0, -1}, 0.4).value_or(a.at);
  const auto w = k.flesh.hit({0, up, p.z - 0.03}, {1, 0, 0}, 0.4);
  const double r = min(0.055, k.need("hat").r * 0.34, max(0.026, (w ? w->x : 0.03) * 0.8));
  return {p + Vec3(0, 0, r * 0.35), {0, 0, 1}, r, k.on(head)};
}

void roundglasses(Kit& k) {
  const Eye e = eye(k);
  const Lens l = lens(e, 1.42);
  const double w = max(0.0032, e.r * 0.1);
  glasses(k, l, e, {.frame = "wire", .glass = "glass", .w = {w, w}, .arm = 0.85});
  k.bead("mend", l.at(PI - 0.35), {w * 2.1, w * 2.4, w * 2.6}, e.skin, {.rows = 6, .cols = 8});
}

void sunglasses(Kit& k) {
  const Eye e = eye(k);
  const Lens l = lens(e, 1.5, {.corner = 3.2, .flat = 0.84});
  const double w = max(0.0055, e.r * 0.19);
  glasses(k, l, e, {.frame = "frame", .glass = "glass", .w = {w * 1.05, w * 0.85}, .arm = 1, .high = 0.62, .bridge = 1.15});
  struct Stroke { double a, b, wide; };
  k.sides([&](int s) {
    // a brow that sweeps up at the outside, a rivet in it, and two strokes of light on the glass
    k.cord("frame", sided({l.at(0.75, 1.02), l.at(1.5, 1.08, w * 0.3), l.at(2.25, 1.06), l.at(2.7, 1.22)}, s), [&](double f) { return Girth(w * lerp(1.1, 0.7, f), w * 1.1); }, e.skin, {.cols = 7});
    k.bead("metal", sided(l.at(2.52, 1.05, w * 0.95), s), w * 0.42, e.skin, {.rows = 5, .cols = 8});
    for (const Stroke& t : {Stroke{-0.45, 0.35, 0.07}, Stroke{-0.2, 0.42, 0.035}}) {
      const auto at = [&](double u, double v) { return l.c + l.x * ((u + v * 0.35) * l.r) + l.y * (v * l.r) + l.n * (l.r * (0.15 - 0.1 * (u * u + v * v))); };
      k.cord("shine", sided({at(t.a + 0.1, -t.b), at(t.a + 0.1, 0), at(t.a + 0.1, t.b)}, s), Girth(l.r * t.wide, l.r * 0.022), e.skin, {.cols = 5, .up = sided(l.n, s)});
    }
  });
}

void eyepatch(Kit& k) {
  const Eye e = eye(k);
  const Lens l = lens(e, 1.3, {.corner = 2.4, .ahead = 0.05});
  const double off = e.r * 0.12;
  const auto at = [&](double a, double f, double lift = 0) { return l.at(a, f * (sin(a) < 0 ? 1.08 : 0.96), lift + e.r * 0.42 * sqrt(max(0, 1 - f * f * 0.98)) - e.r * 0.28); };
  for (int d : {1, -1}) sheet(k.sink("patch"), 6, 26, [&](double u, double v, Vec3& out) { out = at(u * TAU, v, d * e.r * 0.04); }, [&] { return e.skin; }, l.n * d, true);
  k.cord("patch", filled(24, [&](int i) { return at((i / 24.0) * TAU, 1); }), e.r * 0.085, e.skin, {.closed = true, .cols = 6});
  for (int i = 0; i < 14; i++) {
    const double a = ((i + 0.2) / 14) * TAU;
    k.cord("stitch", {at(a, 0.8, e.r * 0.05), at(a + 0.12, 0.8, e.r * 0.06), at(a + 0.24, 0.8, e.r * 0.05)}, e.r * 0.03, e.skin, {.cols = 4});
  }
  // round the head: over the brow to the other side behind the ear, or on a long head round behind the other eye
  const Str& bone = k.skel.roles.head;
  const Vec3 h(k.j(bone));
  const bool front = e.n.z > 0.55;
  const Vec3 mid(0, e.p.y, lerp(h.z, e.p.z, front ? 0.45 : 0.8)), a = l.at(front ? PI * 0.72 : 1.7);
  const Vec3 b = front ? Vec3(-e.p.x * 0.4, e.p.y + e.r * 2.6, e.p.z) : Vec3(-e.p.x, e.p.y + e.r * 0.4, e.p.z - e.r * 2.4);
  const Vec3 n = (a - mid).cross(b - mid).normalize();
  const Forms head = k.only({bone});
  const Vec3 c = k.flesh.at(mid) < 0 ? mid : h;
  const auto ring = mapped(k.ring(c, n, 36, off, false, {.of = head}), [](const RingPoint& q) { return q.p; });
  // (where it comes by the eye it goes under the patch)
  const auto clear = std::count_if(ring.begin(), ring.end(), [&](const Vec3& p) { return p.distanceTo(e.p) > e.r * 1.15; });
  const auto cord = clear > 30 ? ring : mapped(ring, [&](const Vec3& p) { return p.distanceTo(l.c) < l.r * 1.02 ? l.c + l.n * (-e.r * 0.1) : p; });
  k.cord("cord", cord, Girth(e.r * 0.13, e.r * 0.07), k.on(e.bone), {.closed = true, .cols = 7});
  k.press(ring, e.r * 0.4, {.band = true});
}

void monocle(Kit& k) {
  const Eye e = eye(k);
  const Lens l = lens(e, 1.4, {.ahead = 0.12});
  const double w = max(0.004, e.r * 0.13);
  k.cord("gold", filled(28, [&](int i) { return l.at((i / 28.0) * TAU); }), Girth(w, w * 1.25), e.skin, {.closed = true});
  k.cord("gold", filled(28, [&](int i) { return l.at((i / 28.0) * TAU, 0.86, w * 0.4); }), w * 0.3, e.skin, {.closed = true, .cols = 5});
  sheet(k.sink("glass"), 3, 24, [&](double u, double v, Vec3& out) { out = l.at(u * TAU, 0.95 * v, l.r * 0.12 * (1 - v * v)); }, [&] { return e.skin; }, l.n, true);
  // the chain hangs from its outer edge along the cheek and is pinned at the neck
  const Vec3 from = l.at(PI + 0.5, 1.08), ring = l.at(PI + 0.5, 1.16);
  const Anchor* a = k.anchors.has("neck") ? &k.collar() : nullptr;
  const Onto end = k.flesh.onto(a ? a->at + Vec3(a->r * 0.8, -a->r * 0.35, 0) : from + Vec3(0.02, -0.12, -0.08), true);
  constexpr int links = 26;
  const double h = from.distanceTo(end.p) * 0.24;
  k.cord("gold", filled(9, [&](int i) { const double q = (i / 9.0) * TAU; return ring + l.x * (cos(q) * w * 1.6) + l.y * (sin(q) * w * 1.6); }), w * 0.45, e.skin, {.closed = true, .cols = 5});
  const auto chain = filled(links + 1, [&](int i) {
    const double f = double(i) / links;
    const Vec3 p = ring.clone().lerp(end.p, f).add({0, -h * 4 * f * (1 - f), 0});
    const Onto q = k.flesh.onto(p, true);
    return (p - q.p).dot(q.n) < w * 0.7 ? q.p + q.n * (w * 0.7) : p;
  });
  const Skin pin = a ? k.neckAt(end.p) : e.skin;
  for (int i = 0; i <= links; i++) {
    Skin own = e.skin;
    for (size_t b = 0; b < own.size(); b++) own[b] = float(lerp(own[b], pin[b], double(i) / links));
    k.bead("gold", chain[i], i % 2 ? V3{w * 0.42, w * 0.42, w * 0.8} : V3{w * 0.62, w * 0.62, w * 0.62}, own, {.rows = 4, .cols = 6});
  }
  k.bead("gold", end.p + end.n * (w * 0.7), w * 1.5, pin, {.rows = 6, .cols = 10});
}

void mouthflower(Kit& k) {
  const Anchor* t = k.anchors.find("trunkHold");
  const Mouth m = t ? Mouth{t->at, t->r} : mouth(k, 0.3);
  const Roles& roles = k.skel.roles;
  const Skin sk = k.on(t ? t->bone : roles.jaw.empty() ? roles.head : roles.jaw);
  // (g: a mouth as wide as the jowls does not make a bigger rose)
  const double w = max(0.018, m.w), g = min(w, k.need("hat").r * 0.75), L = max(0.075, w * 1.15 + g * 0.75), r = max(0.0042, g * 0.09), y = m.p.y, z = m.p.z;
  // out at both corners of the mouth and across it, so that both sides have something of it
  const List<Vec3> stem{{-L * 1.15, y - w * 0.5, z - w * 0.3}, {-w * 1.05, y - w * 0.05, z}, {0, y, z + w * 0.12}, {w * 1.05, y + w * 0.06, z + w * 0.04}, {L * 1.1, y + w * 0.62, z + w * 0.45}};
  k.cord("stem", stem, r, sk, {.cols = 7});
  k.bead("stem", stem[0], {r * 1.3, r * 1.3, r * 1.3}, sk, {.rows = 4, .cols = 6});
  const Vec3 end = stem[4], d = Vec3(1, 0.55, 0.55).normalize();
  const double size = max(0.036, g * 0.8);
  k.spike("stem", {end + d * (-size * 0.2), end + d * (size * 0.12), end + d * (size * 0.32)}, size * 0.2, sk, {.tip = 1.9, .cols = 8, .steps = 4});
  rose(k, "rose", end + d * (size * 0.2), d, size, sk);
  const Vec3 u = square({0, 1, 0}, d), v = Vec3().crossVectors(d, u);
  for (int i = 0; i < 5; i++) {
    const double q = (i / 5.0) * TAU;
    leaf(k, "leaf", end + d * (size * 0.12), u * cos(q) + v * sin(q) + d * 0.1, d, size * 0.85, sk);
  }
  struct Leaf { double f, side, up; };
  for (const Leaf& o : {Leaf{-0.62, 1, 0.8}, Leaf{-0.86, -1, 0.5}, Leaf{0.72, 1, -0.7}}) {
    const bool left = o.f > 0;
    leaf(k, "leaf", stem[left ? 3 : 1].clone().lerp(stem[left ? 4 : 0], abs(o.f)), {left ? 0.35 : -0.35, o.up, 0.55 * o.side}, {0, 0.4, 1}, size * 1.25, sk);
  }
  for (double f : {0.35, 0.75}) {
    const Vec3 p = stem[1].clone().lerp(stem[0], f);
    k.spike("stem", {p, p + Vec3(-r * 0.6, r * 2.1, 0), p + Vec3(-r * 1.4, r * 3.4, 0)}, r * 0.75, sk, {.cols = 5, .steps = 3});
  }
}

void clownnose(Kit& k) {
  const Tip t = tip(k);
  const Spot s = facing(k, t.p, t.n, abs(t.n.y) > 0.8 ? Vec3(0, 0, 1) : Vec3(0, 1, 0), t.r, t.skin);
  s.ball("nose", {0, 0.1, 0}, {1, 0.95, 1}, {.rows = 12, .cols = 20});
  // the seam the mould has left
  s.hoop("nose", [] { return V2{1.0, 0.1}; }, 0.035, {.cols = 5, .n = 26});
  s.ball("shine", {0.36, 0.86, 0.42}, {0.2, 0.045, 0.13}, {.rows = 4, .cols = 8, .x = 26, .z = -22});
  if (k.anchors.has("trunkTip")) return;
  // the band goes back along both sides of the face and under the ears
  const Vec3 e(k.j(k.skel.roles.head)), back(0, lerp(t.p.y, e.y, 0.6), e.z);
  k.sides([&](int d) {
    k.cord("band", mapped(List<double>{0, 0.18, 0.4, 0.65, 0.92}, [&](double f) {
      const Vec3 c = t.p.clone().lerp(back, f);
      const auto h = f ? k.flesh.hit(c, {double(d), 0.05, 0}, 0.6, true) : std::nullopt;
      return h ? *h + Vec3(d * t.r * 0.06, 0, 0) : c + Vec3(d * t.r * 0.8, 0, 0);
    }), t.r * 0.055, k.skinAt, {.cols = 5});
  });
}

List<WearDef> faces() {
  return {
    {
      .id = "roundglasses", .label = "Round spectacles", .about = "Wire spectacles, mended at one hinge.", .slot = "face",
      .channels = {{"wire", {.kind = "metal", .color = "#b08a45"}}, {"glass", {.kind = "glass", .color = "#e4f4f6", .opacity = 0.12, .ink = false}}, {"mend", {.kind = "cloth", .color = "#eee4cc"}}},
      .not_ = {"jellyfish", "starfish", "cat", "frog", "hedgehog", "owl", "panda", "ray", "snake", "spider", "anteater", "badger", "bear", "centipede", "dragon", "raccoon", "turtle", "tyrant"},
      .build = roundglasses,
    },
    {
      .id = "sunglasses", .label = "Sunglasses", .about = "Thick frames, very dark glasses, no comment.", .slot = "face",
      .channels = {{"frame", {.kind = "plastic", .color = "#2b2a30"}}, {"glass", {.kind = "plastic", .color = "#3a4a66"}}, {"shine", {.kind = "glow", .color = "#b9cfe2", .ink = false}}, {"metal", {.kind = "metal", .color = "#d8c07a"}}},
      .not_ = {"jellyfish", "starfish", "crocodile", "flamingo", "monkey", "scorpion", "starfish", "gorilla", "ostrich", "peacock", "tyrant"},
      .build = sunglasses,
    },
    {
      .id = "eyepatch", .label = "Eye patch", .about = "A leather patch on a cord. There is a perfectly good eye under it.", .slot = "face",
      .channels = {{"patch", {.kind = "leather", .color = "#33272a"}}, {"cord", {.kind = "leather", .color = "#54403a"}}, {"stitch", {.kind = "cloth", .color = "#c9b48c"}}},
      .not_ = {"jellyfish", "starfish", "crab", "fish", "parrot", "snail", "eel", "pigeon", "shark", "songbird"},
      .build = eyepatch,
    },
    {
      .id = "monocle", .label = "Monocle", .about = "One glass, on a chain, for looking at people who are late.", .slot = "face",
      .channels = {{"gold", {.kind = "metal", .color = "#d3a944"}}, {"glass", {.kind = "glass", .color = "#e8f5f0", .opacity = 0.13, .ink = false}}},
      .not_ = {"jellyfish", "starfish", "butterfly", "duck", "mouse", "octopus", "seal", "snail", "snake", "whale", "ant", "bee", "dragonfly", "lizard", "penguin", "squirrel"},
      .build = monocle,
    },
    {
      .id = "mouthflower", .label = "Rose in the mouth", .about = "A long-stemmed rose held in the mouth, thorns and all. There is dancing.", .slot = "face",
      .channels = {{"stem", {.kind = "leather", .color = "#4d7a3a"}}, {"leaf", {.kind = "cloth", .color = "#5a9a4c"}}, {"rose", {.kind = "cloth", .color = "#d23b4e"}}},
      .not_ = {"jellyfish", "starfish", "snail", "spider", "frog", "griffin"},
      .build = mouthflower,
    },
    {
      .id = "clownnose", .label = "Red nose", .about = "A round red nose on a rubber band. It is worn in earnest.", .slot = "face",
      .channels = {{"nose", {.kind = "rubber", .color = "#d8342f"}}, {"shine", {.kind = "glow", .color = "#ffe3dc", .ink = false}}, {"band", {.kind = "rubber", .color = "#e8d9c0"}}},
      .not_ = {"deer", "jellyfish", "starfish", "snail", "antelope", "flamingo", "griffin"},
      .build = clownnose,
    },
  };
}

}  // namespace
}  // namespace fx::animals::wardrobe

namespace fx {
void bring_animals_wardrobe_faces() { animals::registerWear(animals::wardrobe::faces()); }
}  // namespace fx
