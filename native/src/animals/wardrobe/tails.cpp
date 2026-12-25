#include "../../core/math.h"
#include "fit.h"

namespace fx::animals::wardrobe {
namespace {

/** A place on the tail, which way is up there and how big a thing on it is made: by how thick its hair stands. */
struct Place : Kit::TailAt { Vec3 up; double big = 0; };
Place place(Kit& k, double f) {
  const Kit::TailAt t = k.tail(f);
  const Anchor *girth = k.anchors.find("girth"), *neck = k.anchors.find("neck");
  const double g = girth ? girth->r : neck ? neck->r : 0.12;
  Doubles far;
  for (const Kit::Tag& e : k.tags) {
    const Sink* s = k.drawn(e.sink);
    if (!s || !e.at || Vec3(e.at).distanceTo(t.p) > g * 1.6) continue;
    for (int i = e.from; i < e.to; i++) {
      const Vec3 q = Vec3().fromArray(s->pos, i * 3).sub(t.p);
      const double a = q.dot(t.d);
      if (abs(a) < t.r + 0.01) far.push_back((q + t.d * -a).length());
    }
  }
  std::sort(far.begin(), far.end());
  const double full = min(g * 0.9, max(t.r, far.empty() ? 0 : far[int(floor(double(far.size()) * 0.8))]));
  // (what is worn on it faces up, and off the back where it hangs)
  return {t, square(Vec3(0, 1, 0) + Vec3(0, 0, -1) * (max(0, -t.d.y) * 1.2), t.d), clamp(max(t.r * 2.3, full * 1.15), g * 0.36, g * 0.85)};
}

void tailbow(Kit& k) {
  if (k.skel.roles.tail.empty()) return;  // (a monkey without a tail)
  const Place t = place(k, 0.05);
  const auto s = k.strap("satin", t.p, t.d, {.wide = max(0.014, t.r * 0.7), .thick = max(0.003, t.r * 0.14), .off = t.r * 0.1, .cols = 18, .skin = [&] { return t.skin; }, .lie = true, .of = t.of, .tube = t.tube});
  double h = 0;
  for (const RingPoint& e : s) h = max(h, (e.p - t.p).dot(t.up));
  bow(k, "satin", t.p + t.up * h, t.up, -t.d, t.big, t.skin, {.ends = 1.05, .edge = "edge"});
}

void tailbell(Kit& k) {
  if (k.skel.roles.tail.empty()) return;  // (a monkey without a tail)
  const Place t = place(k, 0.42);
  const auto s = k.strap("strap", t.p, t.d, {.wide = max(0.016, t.r * 0.8), .thick = max(0.0035, t.r * 0.16), .off = t.r * 0.06, .cols = 18, .skin = [&] { return t.skin; }, .lie = true, .of = t.of, .tube = t.tube});
  const Vec3 x = Vec3().crossVectors(t.up, t.d).normalize();
  const double r = t.big * 0.3;
  for (size_t i = 0; i < s.size(); i += 3) facing(k, s[i].p, s[i].n, t.d, max(0.003, t.r * 0.14), t.skin).lathe("brass", {{0, 0.6}, {0.6, 0.45}, {1, 0}}, {.cols = 8});
  // they hang down on both sides and under it, whichever way the tail goes; on one that lies on the ground they lie on top
  const bool free = room(k, t.p, t.r + r * 2.9) >= 1;
  for (int a : {0, 1, -1}) {
    const Vec3 o = square(x * a + Vec3(0, free ? -1 : 1, 0) * (a ? 0.55 : 1), t.d), down = (Vec3(0, free ? -1 : 0, 0) + o * (free ? 0.25 : 1)).normalize();
    const RingPoint* e = &s[0];
    for (const RingPoint& q : s) if (q.n.dot(o) > e->n.dot(o)) e = &q;
    k.cord("strap", {e->p + e->n * (-t.r * 0.1), e->p + o * (r * 0.35), e->p + o * (r * 0.5) + down * (r * 0.35)}, Girth(r * 0.16, r * 0.07), t.skin, {.cols = 5});
    jingle(k, "brass", e->p + o * (r * 0.5) + down * (r * 0.2), r * (a ? 0.85 : 1), t.skin, "dark", down);
  }
}

void tailribbon(Kit& k) {
  if (k.skel.roles.tail.empty()) return;  // (a monkey without a tail)
  constexpr int steps = 120;
  constexpr double from = 0.12, to = 0.72;
  const auto at = filled(9, [&](int i) { return k.tail(lerp(from, to, i / 8.0)); });
  double all = 0;
  for (int i = 1; i < 9; i++) all += at[i].p.distanceTo(at[i - 1].p);
  const double w = clamp(at[4].r * 0.62, 0.0055, 0.03), turns = clamp(fx::round(all / (w * 5.2)), 3, 9);
  struct Along { Vec3 p, d; double r; Skin skin; };
  const auto along = filled(steps + 1, [&](int n) {
    const double v = (double(n) / steps) * 8;
    const int i = min(7, int(floor(v)));
    const double t = v - i;
    const Kit::TailAt &a = at[i], &b = at[i + 1];
    Along m{a.p.clone().lerp(b.p, t), a.d.clone().lerp(b.d, t).normalize(), lerp(a.r, b.r, t), a.skin};
    for (size_t e = 0; e < m.skin.size(); e++) m.skin[e] = float(lerp(a.skin[e], b.skin[e], t));
    return m;
  });
  const bool tube = at[0].tube != 0;
  List<Vec3> pts, nor;
  Vec3 x = square({1, 0, 0}, at[0].d);
  for (int i = 0; i <= steps; i++) {
    const Along& m = along[i];
    const double q = (double(i) / steps) * turns * TAU;
    x = square(x, m.d);
    const Vec3 o = x * cos(q) + Vec3().crossVectors(m.d, x) * sin(q);
    // (on the skin of the tail itself)
    const Vec3 h = m.p + o * (m.r * 1.6);
    const double f = tube ? m.r * 0.6 : k.flesh.at(h, at[0].of);
    pts.push_back(h + o * (-f + max(0.0018, m.r * 0.12)));
    nor.push_back(o);
  }
  k.press(pts, max(0.018, w * 1.6), {.nor = &nor, .band = true, .free = tube});
  const auto skin = [&](const Vec3& p) {
    int e = 0;
    double best = INF;
    for (int i = 0; i <= steps; i += 3) if (const double l = pts[i].distanceToSquared(p); l < best) best = l, e = i;
    return along[e].skin;
  };
  const auto band = [&](std::string_view channel, double off, double wide, double thick) {
    k.cloth(channel, mapped(pts, [&](const Vec3& p, int i) { return List<Vec3>{p + along[i].d * -wide + nor[i] * off, p + along[i].d * wide + nor[i] * off}; }), {.off = -1, .thick = thick, .even = 0, .skin = skin, .press = false});
  };
  band("ribbon", 0, w, w * 0.16);
  band("edge", w * 0.1, w * 0.3, w * 0.12);
  const Kit::TailAt e = k.tail(to);
  const Vec3& up = nor[steps];
  bow(k, "ribbon", pts[steps] + up * (w * 0.1), up, -e.d, max(e.r * 2.4, w * 2.6), e.skin, {.ends = 1.5, .edge = "edge", .wide = 0.8});
}

List<WearDef> tails() {
  return {
    {
      .id = "tailbow", .label = "Bow on the tail", .about = "A wide satin bow, tied where it cannot be reached.", .slot = "tail",
      .channels = {{"satin", {.kind = "cloth", .color = "#c94f72"}}, {"edge", {.kind = "cloth", .color = "#f3d6b0"}}},
      .not_ = {"swimmer", "crawler", "tentacled", "bird", "dog", "goat", "horse", "cow", "pig", "rabbit", "turtle", "anteater", "boar", "griffin", "lizard", "mouse", "rhino", "sheep", "squirrel", "pterosaur", "gorilla"},
      .build = tailbow,
    },
    {
      .id = "tailbell", .label = "Bells on the tail", .about = "Three round bells on a strap: one can hear how it feels.", .slot = "tail",
      .channels = {{"strap", {.kind = "leather", .color = "#7a2f2b"}}, {"brass", {.kind = "metal", .color = "#dcb04a"}}, {"dark", {.kind = "leather", .color = "#2d2320"}}},
      .not_ = {"swimmer", "crawler", "tentacled", "bird", "fox", "turtle", "snail", "snake", "pterosaur", "gorilla"},
      .build = tailbell,
    },
    {
      .id = "tailribbon", .label = "Wound ribbon", .about = "A ribbon wound round the tail to its end, with two tails of its own.", .slot = "tail",
      .channels = {{"ribbon", {.kind = "cloth", .color = "#4d79b0"}}, {"edge", {.kind = "cloth", .color = "#f0e6cc"}}},
      .not_ = {"swimmer", "crawler", "tentacled", "bird", "snail", "cat", "tiger", "horse", "turtle", "bear", "panda", "rabbit", "deer", "sheep", "goat", "griffin", "leopard", "lion", "lizard", "pterosaur", "gorilla"},
      .build = tailribbon,
    },
  };
}

}  // namespace
}  // namespace fx::animals::wardrobe

namespace fx {
void bring_animals_wardrobe_tails() { animals::registerWear(animals::wardrobe::tails()); }
}  // namespace fx
