#include "swine.h"

#include <map>

#include "../core/builder.h"
#include "../core/prims.h"
#include "wear.h"

namespace fx::animals::swine {

using namespace quadruped_clips;

namespace {

/** Each skeleton's tail as it is modelled: its joints and its end. */
struct TailLine { List<V3> pts; };
const Vec3 Y(0, 1, 0), Zed(0, 0, 1);

}  // namespace

Skel swineBones(Skel s, const List<V3>& tail, const V3& snout) {
  const int n = static_cast<int>(tail.size()) - 1;
  const List<Str> names = filled(n, [](int i) { return "Tail" + std::to_string(i + 1); });
  for (int i = 0; i < n; i++) s.bone(names[i], i ? names[i - 1] : "Hips", tail[i]);
  s.roles.tail = names;
  s.kept.set(TailLine{tail});
  s.bone("Snout", "Head", snout);
  return s;
}
List<V3> coil(const V3& root, int n, double turns, double r, double long_) {
  const Vec3 a = Vec3(0.72, 0.18, -0.67).normalize(), v = Vec3(-0.67, 0, -0.72).normalize();
  Vec3 u = Vec3().crossVectors(v, a).normalize();
  if (u.y < 0) u.negate();
  return filled(n + 1, [&](int i) {
    const double f = double(i) / n, q = f * turns * TAU, w = r * (0.8 + 0.2 * f);
    return Vec3(root[0] - 0.12 * long_, root[1], root[2] - 0.012).addScaledVector(u, w * (1 - cos(q))).addScaledVector(v, w * sin(q)).addScaledVector(a, long_ * f).toArray();
  });
}

Fn<OnRope(double f)> rope(Kit& k, double r, double thin) {
  const List<Vec3> pts = mapped(k.skel.kept.find<TailLine>()->pts, [](const V3& p) { return Vec3(p); });
  const int n = static_cast<int>(pts.size()) - 1;
  const Vec3 from = pts[0].clone().add(Vec3(0, -0.004, 0.03));
  const auto at = [=](double x) -> Vec3 {
    if (x <= 0) return pts[0].clone().lerp(from, -x);
    const int i = min(n - 1, toInt(floor(x)));
    const double u = x - i, u2 = u * u, u3 = u2 * u;
    const Vec3 &a = pts[max(0, i - 1)], &b = pts[i], &c = pts[i + 1], &d = pts[min(n, i + 2)];
    return b.clone().multiplyScalar(2).addScaledVector(c.clone().sub(a), u).addScaledVector(a.clone().multiplyScalar(2).addScaledVector(b, -5).addScaledVector(c, 4).sub(d), u2).addScaledVector(b.clone().multiplyScalar(3).sub(a).addScaledVector(c, -3).add(d), u3).multiplyScalar(0.5);
  };
  const Skel& s = k.skel;
  const auto skin = [=, &s](double x) {
    const int j = toInt(round(x));
    const double t = smoothstep(-0.4, 0.4, x - j);
    const auto name = [&](int i) { return i < 0 ? Str("Hips") : s.roles.tail[min(n - 1, i)]; };
    Named<double> w{{name(j - 1), 1 - t}};
    w[name(j)] += t;
    return s.skin(w);
  };
  const int rows = max(16, n * 5);
  const auto x = [=](double f) { return -0.8 + f * (n + 0.8); };
  k.coat("tail", [&](Sink& sink) {
    sweep(sink, filled(rows + 1, [&](int i) { return at(x(double(i) / rows)); }), [&](double f) { return r * (1.35 - 0.35 * smoothstep(0, 0.18, f)) * (1 - (1 - thin) * f); }, [&](const Vec3&, double f) { return skin(x(f)); }, {.cols = k.n(9), .caps = true});
  });
  return [=](double f) { return OnRope{at(f * n), skin(f * n)}; };
}
void uncurl(APose& p, double much, const V3& way, double drop) {
  const List<Str>& t = p.skel.roles.tail;
  const TailLine* line = p.skel.kept.find<TailLine>();
  if (!line || much <= 0) return;
  const int n = static_cast<int>(t.size());
  Quat last;
  for (int i = 0; i < n; i++) {
    const Vec3 d = Vec3(line->pts[i + 1]).sub(Vec3(line->pts[i])).normalize(), to = Vec3(way).normalize().lerp(Vec3(0, -1, -0.1), (drop * i) / n).normalize();
    const Quat q = Quat().slerp(Quat().setFromUnitVectors(d, to), clamp(much, 0, 1)), own = last.clone().invert().multiply(q);
    if (Quat* was = p.turns.get(t[i])) was->multiply(own);
    else p.turns.set(t[i], own);
    last = q;
  }
}

void disc(Flesh& f, const V3& at, const V2& r, double tilt, const DiscOptions& o) {
  const double a = (tilt * PI) / 180, l = orElse(o.long_, r[0] * 0.62), n = o.nostril;
  const V3 back{0, -sin(a), -cos(a)}, up{0, cos(a), -sin(a)};
  const auto on = [&](double b) -> V3 { return {at[0], at[1] + back[1] * b, at[2] + back[2] * b}; };
  f.tube({.part = "snout", .bones = {"Snout"}, .keys = {{on(l), {r[0] * 0.8, r[1] * 0.8}}, {on(l * 0.42), {r[0] * 0.95, r[1] * 0.95}}, {on(r[0] * 0.14), {r[0], r[1]}}}, .k = r[0] * 0.3, .cap = 0.22, .straight = true});
  // hollow within its rim, notched above, and the two holes
  f.dig({.cut = "disc", .at = on(-r[0] * 0.82), .r = {r[0] * 1.0, r[1] * 0.98, r[0] * o.hollow}, .k = r[0] * 0.12, .turn = {-tilt, 0, 0}});
  for (const int s : {1, -1}) f.dig({.cut = "nostril", .at = {s * r[0] * 0.4, at[1] + up[1] * r[1] * 0.02 + back[1] * r[0] * 0.1, at[2] + back[2] * r[0] * 0.1}, .r = {r[0] * 0.17 * n, r[1] * 0.27 * n, r[0] * 0.4}, .k = r[0] * 0.07, .turn = {-tilt, 0, s * -14.0}});
}

namespace {

/** The pastern; the hoof and the two small claws behind it are drawn in `trotters`. */
void pastern(Flesh& f, const V3& at, const Str& bone, double r) {
  const auto [x, y, z] = at;
  f.ball({.part = "foot", .bone = bone, .at = {x, y + 0.008, z}, .r = {r * 1.12, 0.026, r * 1.2}, .k = 0.014});
  // (down into the hoof, so that the skin stands on the ground as well)
  f.ball({.part = "foot", .bone = bone, .at = {x, 0.021, z + r * 0.15}, .r = {r * 0.86, 0.021, r * 0.95}, .k = 0.012});
}

}  // namespace

void swineLegs(Kit& k, const LegsOptions& o) {
  Flesh& f = k.flesh;
  const double w = o.w, thin = o.thin, fur = o.fur, S = o.shoulder * w, H = o.ham * w, sd = o.shoulder, hd = o.ham, d = o.dry * thin;
  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    f.limb("fore", 0.04, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {{sh[0] * 0.8, sh[1] + 0.1, sh[2] - 0.05}, {0.064 * S, 0.09 * sd}},
        {{sh[0] * 1.02, sh[1] + 0.01, sh[2] - 0.025}, {0.068 * S, 0.084 * sd}},
        {{el[0], el[1], el[2] + 0.006}, {0.05 * thin * fur, 0.058}},
        {{el[0] * 0.5 + wr[0] * 0.5, (el[1] + wr[1]) / 2, (el[2] + wr[2]) / 2 + 0.006}, {0.035 * d * fur, 0.037 * o.dry}},
        {{wr[0], wr[1] + 0.004, wr[2] + 0.004}, {0.033 * d, 0.034 * o.dry}},
        {{ba[0], ba[1] + 0.034, ba[2] - 0.004}, 0.0255 * d},
      }, .k = 0.018, .side = {1, 0, 0}});
      pastern(f, ba, "LeftPaw", 0.027 * d);
    });
    f.limb("hind", 0.045, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {{hp[0] * 0.86, hp[1] + 0.035, hp[2] - 0.012}, {0.082 * H, 0.125 * hd}},
        {{hp[0] * 1.02, (hp[1] + kn[1]) / 2 + 0.012, (hp[2] + kn[2]) / 2 - 0.036}, {0.076 * H, 0.106 * hd}},
        {{kn[0], kn[1] - 0.008, kn[2] - 0.05 * hd}, {0.054 * thin * fur, 0.068 * hd}},
        {{ho[0], (kn[1] + ho[1]) / 2 - 0.018, (kn[2] + ho[2]) / 2 - 0.014}, {0.033 * d * fur, 0.04 * o.dry}},
        {{ho[0], ho[1], ho[2] + 0.004}, {0.027 * d, 0.034 * o.dry}},
        {{bt[0], bt[1] + 0.036, bt[2] - 0.004}, 0.025 * d},
      }, .k = 0.018, .side = {1, 0, 0}});
      pastern(f, bt, "LeftToe", 0.027 * d);
    });
  });
}
void trotters(Kit& k, double w, double h) {
  for (const auto& [bone, long_] : {std::pair{Str("Paw"), 1.22}, std::pair{Str("Toe"), 1.16}}) {
    const V3 at = k.j("Left" + bone);
    const double x = at[0], y = at[1], z = at[2];
    k.hoof(bone, {x, 0, z + w * 0.32}, {w, w * long_}, h, true);
    k.sides([&, &foot = bone](int s, const Str& side) {
      for (const int c : {-1, 1}) k.spike("hoof", {{x * s + c * w * 0.52, y + 0.02, z - w * 0.72}, {x * s + c * w * 0.6, y + 0.008, z - w * 1.06}, {x * s + c * w * 0.62, y - 0.008, z - w * 1.16}}, w * 0.27, k.on(side + foot), {.tip = 0.35, .cols = 7, .steps = 4});
    });
  }
}

void pressed(Flesh& f, const List<V3>& line, double width, double depth, const Opt<Pen>& pen) {
  if (depth == 0) return;
  List<V3> out;
  for (size_t i = 0; i < line.size(); i++) {
    const V3& a = line[i];
    const bool more = i + 1 < line.size();
    const int n = more ? 4 : 1;
    for (int j = 0; j < n; j++) {
      const double v = double(j) / n;
      V3 c = a;
      if (more) for (int e = 0; e < 3; e++) c[e] = a[e] + (line[i + 1][e] - a[e]) * v;
      const Opt<Vec3> in = c[0] > 0.12 ? f.hit(c, {-1, 0, 0}, c[0]) : std::nullopt;
      out.push_back((in ? *in : f.onto(c).p).toArray());
    }
  }
  f.crease(out, width, depth);
  if (!pen) return;
  V3 lo{1e9, 1e9, 1e9}, hi{-1e9, -1e9, -1e9};
  for (const V3& q : out) for (int c = 0; c < 3; c++) lo[c] = min(lo[c], q[c] - pen->wide), hi[c] = max(hi[c], q[c] + pen->wide);
  pen->to.push_back({out, pen->wide, pen->dark, lo, hi});
}
void drawn(Spot& p, const List<PenLine>& pen) {
  const double x = abs(p.x);
  for (const PenLine& l : pen) {
    if (x < l.lo[0] || x > l.hi[0] || p.y < l.lo[1] || p.y > l.hi[1] || p.z < l.lo[2] || p.z > l.hi[2]) continue;
    double best = 1e9, at = 0;
    for (size_t i = 0; i + 1 < l.line.size(); i++) {
      const auto [ax, ay, az] = l.line[i];
      const auto [bx, by, bz] = l.line[i + 1];
      const double dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (p.y - ay) * dy + (p.z - az) * dz) / either(dx * dx + dy * dy + dz * dz, 1), 0, 1), d = hypot(x - ax - dx * t, p.y - ay - dy * t, p.z - az - dz * t);
      if (d < best) best = d, at = (i + t) / (l.line.size() - 1);
    }
    const double w = l.wide * 0.5 * pow(max(0.0, 4 * at * (1 - at)), 0.6);
    p.tone(1 - l.dark * (1 - smoothstep(w * 0.6, w + 0.0008, best)));
  }
}

void strewn(Kit& k, const Fn<double(const ShagAt& p)>& where, double gap, const Fn<void(const Vec3& p, const Vec3& n, int id)>& put) {
  const FleshMesh& m = *k.skinMesh;
  const int nv = static_cast<int>(m.pos.size() / 3);
  // in an order by chance
  const Doubles by = filled(nv, [](int i) { return hash(i + 5); });
  List<int> order = filled(nv, [](int i) { return i; });
  std::stable_sort(order.begin(), order.end(), [&](int a, int b) { return by[a] < by[b]; });
  std::map<std::array<int, 3>, List<Vec3>> near;
  const auto key = [&](double v) { return toInt(floor(v / gap)); };
  const auto taken = [&](const Vec3& p, int a, int b, int c) {
    for (int u = -1; u <= 1; u++) for (int v = -1; v <= 1; v++) for (int e = -1; e <= 1; e++) {
      const auto there = near.find({a + u, b + v, c + e});
      if (there != near.end() && std::any_of(there->second.begin(), there->second.end(), [&](const Vec3& q) { return q.distanceTo(p) < gap; })) return true;
    }
    return false;
  };
  for (const int i : order) {
    if (m.dug[i]) continue;
    const Vec3 p(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]), n(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]);
    const Place at = k.flesh.place(m.form[i], p.x, p.y, p.z);
    const double w = where({p.x, p.y, p.z, at.part, at.s, at.round, n});
    if (w <= 0 || hash(i * 3.7 + 1) > w) continue;
    const int a = key(p.x), b = key(p.y), c = key(p.z);
    if (taken(p, a, b, c)) continue;
    near[{a, b, c}].push_back(p);
    put(p, n, i);
  }
}
void curl(Kit& k, const Vec3& p, const Vec3& n, double r, double thick, int id) {
  const double a0 = hash(id * 1.9) * TAU, v = 0.8 + 0.4 * hash(id * 4.1);
  const int way = hash(id * 2.7) > 0.5 ? 1 : -1;
  Vec3 x = Vec3(0, 1, 0).cross(n);
  if (x.lengthSq() < 0.01) x.set(1, 0, 0);
  x.normalize();
  const Vec3 y = Vec3().crossVectors(n, x);
  const List<Vec3> pts = filled(10, [&](int i) {
    const double f = double(i) / 9, a = a0 + way * f * 8.2, R = r * v * (1 - 0.82 * f);
    return p.clone().addScaledVector(x, cos(a) * R).addScaledVector(y, sin(a) * R * 0.9).addScaledVector(n, thick * (-0.4 + 0.95 * f));
  });
  k.coat("lock", [&](Sink& sink) { sweep(sink, pts, [&](double f) { return thick * (0.55 + 0.45 * sin(PI * min(1.0, f * 1.3 + 0.15))); }, k.skinAt(p), {.cols = 5, .caps = true, .up = n}); }, p, 1.06 + 0.1 * hash(id * 5.3));
}
void lashes(Kit& k, const V3& at, double r, const V3& dir, double lid, std::string_view channel, double long_) {
  const Vec3 d = Vec3(dir).normalize(), x = Vec3(0, 1, 0).cross(d).normalize(), y = Vec3().crossVectors(d, x);
  const double up = ((62 - lid) * PI) / 180, R = r * (1 + 0.12 * k.traits.toon) * 1.06;
  k.sides([&](int s, const Str& side) {
    for (const double u : {0.1, 0.45, 0.8}) {
      const double w = u * 1.25;
      const Vec3 p = Vec3().addScaledVector(x, sin(w)).addScaledVector(d, cos(w) * cos(up)).addScaledVector(y, cos(w) * sin(up)), way = p.clone().addScaledVector(y, 0.15).addScaledVector(x, 0.35 * u), a = p.clone().multiplyScalar(R).add(Vec3(at));
      k.lock({a.x * s, a.y, a.z}, {way.x * s, way.y, way.z}, {.len = r * long_, .wide = r * 0.1, .thick = 0.6, .droop = -0.35, .skin = k.on(side + "Lid"), .points = 4, .sink = Str(channel)});
    }
  });
}

const Notes& recall(const Traits& t) { return *animals::recall<Notes>(t); }
void tusked(const Traits& t, List<Tusk> tusks) { animals::recall<Notes>(t)->tusks = std::move(tusks); }
void openings(Spot& p, const Notes& n) {
  if (!p.on.empty()) return;
  const Mouth& m = n.mouth;
  const double dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = hypot(dy, dz), qy = p.y - m.corner[1], qz = p.z - m.corner[2], f = (qy * dy + qz * dz) / l;
  if (p.cut == "mouth" || (p.part != "snout" && f > 0 && f < l * 1.1 && abs(qy) < 0.05)) {
    const double u = clamp(f / (l * 1.6), 0, 1), off = abs((-qy * dz + qz * dy) / l - m.sag * 4 * u * (1 - u)), t = tan((m.open * PI) / 360), d = f < 0 ? hypot(f, off) - m.gap / 2 : (off - m.gap / 2 - f * t) / sqrt(1 + t * t);
    p.cut = d < 0.0012 ? "mouth" : "";
  }
  if (p.part == "snout" || p.cut == "disc" || p.cut == "nostril") {
    const auto& [at, r, tilt, wide] = n.disc;
    const double a = (tilt * PI) / 180, v = (p.y - at[1]) * cos(a) - (p.z - at[2]) * sin(a), w = (p.y - at[1]) * sin(a) + (p.z - at[2]) * cos(a), x = abs(p.x) - r[0] * 0.4 - v * 0.24;
    if (w > -r[0] * 0.75 && hypot(x / (r[0] * 0.19 * wide), (v - r[1] * 0.02) / (r[1] * 0.29 * wide)) < 1) p.cut = "nostril";
    else if (p.cut == "nostril") p.cut = "disc";
  }
}

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
namespace {

double neckOf(const ClipContext& a) { return orElse(a.manner.neck, 0.0); }
double wagOf(const ClipContext& a) { return orElse(a.manner.wag, 8.0); }
double grazeOf(const ClipContext& a) { return orElse(a.manner.graze, 45.0); }
/** How far the belly is over the ground as it stands, leg lengths. */
double room(const APose& p, const ClipContext& a, const Ways& w) { return (p.skel.j("Body")[1] - w.belly(a)) / a.L; }
APose& snout(APose& p, double up, double left = 0) { return p.turn("Snout", -up, left); }
/** Its gaits with the feet further back, and folded by so much of what they are (`calm`); a trunk that is fat goes up and down less. */
Rec<Gait> gentle(const Rec<Gait>& of, double calm, double fat) {
  Rec<Gait> all = of;
  for (auto& [name, g] : all) {
    g.ahead = {(g.ahead ? g.ahead[0] : 0) - 0.12 * (1 - calm), g.ahead ? g.ahead[1] : 0};
    g.curl = orElse(g.curl, 0.0) * calm;
    g.tip = orElse(g.tip, 0.0) * (0.4 + 0.6 * calm);
    if (g.flex) g.flex = {g.flex[0] * calm, g.flex[1] * calm};
    if (g.bob) g.bob.much = g.bob.much * (1 - 0.6 * fat);
    if (g.pitch) g.pitch.much = g.pitch.much * (1 - 0.5 * fat);
  }
  return all;
}

}  // namespace

OwnClips able(const Ways& w, const OwnClips& own) {
  OwnClips all;
  for (const auto& [id, c] : QUADRUPED()) all[id] = c;
  all.take(swineClips(w)).take(own);
  for (auto& [id, c] : all) if (c) c->fn = [w, does = c->fn](APose& p, double t, double u, const ClipContext& a) {
    const double least = 0.02 - room(p, a, w), fat = clamp((0.4 + least) * 4, 0, 1), calm = 1 - max(0.7 * fat, 0.65 * clamp((0.24 - a.leg) / 0.1, 0, 1));
    if (calm == 1) does(p, t, u, a);
    else {
      const Rec<Gait> gaits = gentle(a.gaits, calm, fat);
      does(p, t, u, {.leg = a.leg, .L = a.L, .manner = a.manner, .gaits = gaits, .length = a.length, .body = a.body, .options = a.options});
    }
    const double d = p.y - least, laid = p.lie * max(p.legs["FL"].lay, p.legs["FR"].lay);
    p.y = least + (d + sqrt(d * d + 0.0025)) / 2 - (sqrt(least * least + 0.0025) + least) / 2 + max(0.0, least);
    if (fat > 0 && laid > 0) {
      p.up *= 1 - fat * laid;
      p.shift("F", {.ahead = -0.3 * fat * laid});
      for (const char* l : {"FL", "FR"}) p.legs[l].lay *= 1 - 0.75 * fat;
    }
  };
  return all;
}

void nosing(APose& p, const ClipContext& a, const Ways& w, double k, double over, double pitch) {
  p.muzzle = {.k = k, .y = over + (w.rim(a) * cos((pitch * PI) / 180)) / a.L, .pitch = -pitch};
  p.shift("FL", {.ahead = 0.14 * k}).shift("FR", {.ahead = -0.1 * k});
}

namespace {

/** Sitting on its rump as a dog does, `k` of the way: the ground says how high, so it fits whatever the belly is. */
void sitting(APose& p, const ClipContext& a, const Ways& w, double k) {
  const double d = clamp(k, 0, 1);
  p.up += w.sit(a) * k;
  p.lie = d;
  p.sink = 0.02 * d;
  p.z -= 0.06 * d;
  p.leg("H", {.out = 0.24 * d, .ahead = 0.42 * d, .lay = d, .splay = 26 * d});
  p.leg("F", {.ahead = -0.06 * d});
  p.neck({.up = -w.sit(a) * 0.35 * k}).head({.up = -w.sit(a) * 0.5 * k});
}
/** On its back in the mud, `k` of the way over from its feet, rocking by `sway` degrees; the legs in the air. */
void onBack(APose& p, double k, double sway, double kick) {
  const double over = smoothstep(0.08, 1, k), f = smoothstep(0, 0.34, k);
  p.roll += 176 * over + sway;
  p.lie = smoothstep(0, 0.25, k);
  p.sink = 0.03 * over;
  int i = 0;
  for (const char* id : {"FL", "HR", "FR", "HL"}) {
    const double s = wave(kick + i++ * 0.27);
    p.leg(id, {.splay = 16 * over, .free = f, .joints = id[0] == 'F' ? Doubles{14 + 20 * s, 34 + 12 * s, -58 - 14 * s, -20} : Doubles{18 + 18 * s, -44 - 10 * s, 40 + 10 * s, -16}});
  }
}
/** Fallen asleep: on its side, everything let go; `t` for a dream now and then. */
void flopped(APose& p, double k, double t) {
  down(p, k);
  p.roll -= 6 * k;
  // (over its own folded knee)
  p.sink = -0.022 * sin(PI * clamp(k, 0, 1));
  // (the upper forefoot is off the ground as soon as it goes over)
  p.leg("FL", {.free = smoothstep(0, 0.3, k)}).leg("HR", {.splay = -9 * k}).leg("FR", {.splay = -5 * k});
  const double run = hold(t, 2.6, 2.8, 3.6, 4) * k;
  int i = 0;
  for (const char* id : {"FL", "FR", "HL", "HR"}) {
    const Doubles& j = p.legs[id].joints;
    const double s = run * wave(t * 3 + i++ * 0.3) * (id[1] == 'L' ? 1 : 0.4);
    if (!j.empty()) p.leg(id, {.joints = {j[0] + 9 * s, j[1] - 8 * s, j[2] + 14 * s, j[3]}});
  }
}

}  // namespace

OwnClips swineClips(const Ways& w) {
  using A = ClipContext;
  constexpr auto clip = clipOf;
  return {
    {"SitDown", clip("Sit down", "rest", 1.2, false, [w](APose& p, double t, double, const A& a) {
      carried(p, a);
      sitting(p, a, w, keys(t, {{0, 0}, {0.75, 1.05}, {0.95, 0.98}, {1.2, 1}}));
      p.ears({.back = 14 * hold(t, 0.4, 0.8, 0.85, 1.2)});
    }, {.into = "Sit"})},
    {"Sit", clip("Sit", "rest", 5, true, [w](APose& p, double t, double u, const A& a) {
      carried(p, a);
      sitting(p, a, w, 1);
      p.breathe(u * 2);
      p.neck({.up = 3 * wave(u * 2 + 0.2), .left = 9 * wave(u)}).head({.left = 9 * wave(u - 0.04), .tilt = 6 * wave(u + 0.3)});
      snout(p, 7 * hold(t, 2.2, 2.4, 3.2, 3.5) * wave(t * 4));
      p.ears({.turn = 18 * hold(t, 2, 2.2, 2.8, 3.1)}, 'L').ears({.back = 14 * hold(t, 3.6, 3.7, 3.8, 4.1)}, 'R');
      p.blink(blinks(t, 0.8, 2.6, 4.1));
    }, {})},
    {"StandUp", clip("Stand up from sitting", "rest", 1, false, [w](APose& p, double t, double, const A& a) {
      carried(p, a);
      sitting(p, a, w, 1 - ramp(t, 0.05, 0.85));
      p.neck({.up = -10 * hold(t, 0, 0.3, 0.4, 0.9)});
    }, {.into = "Idle"})},
    {"FallAsleep", clip("Fall asleep", "rest", 3, false, [w](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it nods on its belly first, and then goes over like a sack
      const double k = keys(t, {{1.2, 0}, {1.9, 1.05}, {2.1, 0.97}, {2.35, 1}});
      lie(p, 1);
      if (k > 0) flopped(p, k, 0);
      p.lie = 1;
      p.neck({.up = -(neckOf(a) + 14) * keys(t, {{0, 0}, {0.6, 0.8}, {0.8, 0.3}, {1.3, 1}, {3, 1}})}).head({.up = -10 * ramp(t, 0.6, 1.4), .tilt = 5 * ring(t - 1.95, 2, 0.6)});
      w.droop(p, a, 0.5 * ramp(t, 1.4, 2.6));
      p.ears({.back = 10 * ramp(t, 1.8, 2.3)});
      p.blink(keys(t, {{0, 0}, {0.6, 0.8}, {0.85, 0.3}, {1.4, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep on its side", "rest", 5, true, [w](APose& p, double t, double u, const A& a) {
      carried(p, a);
      flopped(p, 1, t);
      p.lie = 1;
      p.roll += 1.6 * wave(u * 2);
      p.breathe(u * 2, 2.4);
      p.neck({.up = -(neckOf(a) + 14)}).head({.up = -10});
      snout(p, 6 * hold(t, 2.6, 2.8, 3.6, 4) * wave(t * 5) + 4 * wave(u * 2));
      p.jaw(3 + 3 * wave(u * 2 + 0.2));
      w.droop(p, a, 0.5);
      p.ears({.back = 10 + 12 * hold(t, 3, 3.05, 3.1, 3.3)});
      p.blink(1);
    }, {})},

    {"EatStart", clip("Head down to eat", "eat", 0.9, false, [w](APose& p, double t, double, const A& a) {
      carried(p, a);
      nosing(p, a, w, ramp(t, 0, 0.85), 0.02, grazeOf(a));
    }, {.into = "Eat"})},
    {"Eat", clip("Eat off the ground", "eat", 3, true, [w](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it shovels, and chews with its mouth open
      const double c = wave(t * 3);
      nosing(p, a, w, 1, 0.02 + 0.05 * max(0.0, wave(u * 3 - 0.1)), grazeOf(a) + 6 * wave(u * 3));
      p.jaw(9 + 9 * c);
      p.neck({.left = 11 * wave(u)}).head({.left = 5 * wave(u * 3 + 0.2), .tilt = 5 * wave(u * 2)});
      snout(p, 7 * wave(u * 3 + 0.3), 4 * c);
      p.breathe(u * 2, 0.5);
      p.ears({.back = 5 * wave(t * 3 + 0.2), .out = 4 * abs(c)});
      wag(p, t, wagOf(a), 4.0 / 3);
      p.blink(blinks(t, 0.7, 2.1));
    }, {})},
    {"EatEnd", clip("Head up again", "eat", 0.9, false, [w](APose& p, double t, double, const A& a) {
      carried(p, a);
      nosing(p, a, w, 1 - ramp(t, 0.05, 0.9), 0.02, grazeOf(a));
      p.jaw(max(0.0, 9 * wave(t * 3)) * (1 - ramp(t, 0.6, 0.9)));
    }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 2.4, true, [w](APose& p, double t, double u, const A& a) {
      carried(p, a);
      nosing(p, a, w, 1, 0.012, grazeOf(a) - 14);
      p.jaw(6 + 5 * wave(t * 2.5));
      p.head({.up = 1.6 * wave(t * 2.5 + 0.1)});
      p.turn("Tongue", 12 * wave(t * 2.5));
      p.breathe(u * 2, 0.6);
      p.ears({.back = 8 + 4 * wave(u)});
      wag(p, t, wagOf(a) * 0.5, 5.0 / 6);
      p.blink(max(0.35, blinks(t, 1.4)));
    }, {})},
    {"Sniff", clip("Sniff the ground", "eat", 3, true, [w](APose& p, double t, double u, const A& a) {
      carried(p, a);
      nosing(p, a, w, 1, 0.05 + 0.025 * wave(t), grazeOf(a) - 8);
      p.neck({.left = 17 * wave(u)}).head({.left = 9 * wave(u - 0.05), .tilt = 5 * wave(u)});
      snout(p, 6 * wave(t * 5) * (0.4 + 0.6 * max(0.0, wave(t))), 5 * wave(t * 2.5));
      p.breathe(t * 2, 0.5);
      p.ears({.back = -7});
      wag(p, t, wagOf(a), 1);
      p.blink(blinks(t, 1.8));
    }, {})},
    {"Root", clip("Root in the ground", "tricks", 3, true, [w](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // three shoves to a round: it leans in with the hips, the disc goes under and throws the earth up
      const double s = u * 3, push = pow(0.5 + 0.5 * wave(s - 0.1), 2), toss = pow(0.5 + 0.5 * wave(s - 0.45), 3);
      nosing(p, a, w, 1, -0.05 * push + 0.14 * toss, 58 - 26 * toss);
      p.z += 0.13 * push - 0.03;
      p.y -= 0.05 * push;
      p.spine({.arch = 9 * push - 4 * toss, .left = 5 * wave(u)});
      p.neck({.left = 13 * wave(u + 0.1)}).head({.left = 9 * wave(s) * 0.6, .tilt = 10 * wave(u + 0.2) * (0.4 + toss)});
      snout(p, 16 * toss - 9 * push, 5 * wave(t * 4));
      p.jaw(5 * toss);
      p.shift("H", {.ahead = -0.16}).leg("H", {.tip = 16 * push});
      p.ears({.back = -6 + 16 * toss, .out = 6 * push});
      wag(p, t, wagOf(a) * 1.4, 5.0 / 3);
      p.blink(0.25 + 0.75 * pow(push, 3));
    }, {})},

    {"Jump", clip("Jump", "move", 1.1, false, [](APose& p, double t, double, const A& a) {
      // heavy and all of a piece: not high, down on the forefeet, and the belly arrives after it
      carried(p, a, ramp(t, 0.2, 0.45));
      const double crouch = hold(t, 0, 0.27, 0.31, 0.43), air = hold(t, 0.34, 0.45, 0.72, 0.82), land = hold(t, 0.74, 0.87, 0.92, 1.1), v = clamp((t - 0.41) / 0.36, 0, 1), rise = 4 * v * (1 - v) * 0.44;
      p.y += -0.21 * crouch + rise - 0.19 * land;
      p.up += -5 * crouch + keys(t, {{0.27, 0}, {0.41, 15}, {0.58, 2}, {0.76, -13}, {0.9, -4}, {1.1, 0}});
      p.spine({.arch = 13 * crouch - 11 * hold(t, 0.37, 0.48, 0.54, 0.68) + 12 * land});
      p.leg("F", {.up = rise + 0.23 * hold(t, 0.27, 0.42, 0.58, 0.77), .ahead = keys(t, {{0.27, 0}, {0.46, 0.12}, {0.75, 0.2}, {0.86, 0.05}, {1.1, 0}}), .flat = 1 - air, .curl = 60 * air, .flex = 70 * hold(t, 0.29, 0.44, 0.56, 0.76)});
      p.leg("H", {.up = rise + 0.13 * hold(t, 0.52, 0.66, 0.7, 0.84), .ahead = keys(t, {{0, 0}, {0.27, 0.05}, {0.45, -0.28}, {0.66, -0.08}, {0.84, 0.14}, {1.1, 0}}), .flat = 1 - air, .tip = 38 * hold(t, 0.31, 0.41, 0.41, 0.49), .curl = 50 * air});
      p.level(0.7);
      snout(p, 8 * air);
      p.ears({.back = 26 * hold(t, 0.36, 0.5, 0.74, 0.95), .out = 12 * hold(t, 0.8, 0.88, 0.92, 1.1)});
      p.tail({.up = 18 * hold(t, 0.4, 0.56, 0.7, 1)});
      p.blink(0.7 * hold(t, 0.76, 0.84, 0.88, 1));
    }, {.marks = {{"leap", 0.41}, {"land", 0.77}}})},

    {"WallowDown", clip("Go down in the mud", "tricks", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double f = hold(t, 0, 0.55, 0.6, 1.2);
      p.up -= 13 * f;
      p.y -= 0.22 * f;
      p.neck({.up = -8 * f + 10 * ramp(t, 1, 1.8)});
      p.leg("F", {.flex = 40 * f});
      onBack(p, keys(t, {{0.5, 0}, {1.35, 0.96}, {1.7, 1.03}, {2, 1}}), 0, 0);
      p.blink(0.6 * ramp(t, 1.2, 1.7));
      p.ears({.back = 24 * ramp(t, 0.5, 1.2)});
    }, {.into = "Wallow"})},
    {"Wallow", clip("Wallow on its back", "tricks", 3.2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      onBack(p, 1, 34 * wave(u), u * 3);
      // it wrings itself: the shoulders go before the hips
      p.spine({.left = 16 * wave(u * 2), .twist = 14 * wave(u + 0.2)});
      p.neck({.up = 10, .left = 14 * wave(u * 2 + 0.1)}).head({.left = 9 * wave(u * 2), .tilt = 8 * wave(u)});
      snout(p, 8 * wave(u * 4));
      p.jaw(7 + 5 * wave(u * 2));
      p.ears({.back = 24 + 8 * wave(u * 2)});
      wag(p, t, 14, 2.5);
      p.blink(0.6 + 0.3 * wave(u));
    }, {})},
    {"WallowUp", clip("Get up out of the mud", "tricks", 1.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      onBack(p, keys(t, {{0, 1}, {0.15, 1.03}, {1, 0.1}, {1.4, 0}}), 0, 0);
      const double f = hold(t, 0.8, 1.05, 1.15, 1.7);
      p.up -= 10 * f;
      p.y -= 0.16 * f;
      p.neck({.up = 10 * (1 - ramp(t, 0.2, 0.8))});
      p.ears({.back = 24 * (1 - ramp(t, 0.8, 1.4))});
    }, {.into = "ShakeOff"})},
    {"Scratch", clip("Scratch against a post", "tricks", 1.8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double r = wave(u * 2);
      // its left side against it, up and down and to and fro, and the hind leg on that side gives
      p.x += 0.12 + 0.012 * wave(u * 4);
      p.y += 0.035 * wave(u * 2 + 0.25) - 0.05;
      p.z += 0.1 * r;
      p.roll += 7 + 2.5 * wave(u * 2 + 0.25);
      p.spine({.left = -11 + 5 * r, .twist = 6 * wave(u * 2 + 0.15)});
      p.hips(5, 5 * r, 4 * r);
      p.neck({.up = 11, .left = 8 + 4 * wave(u)}).head({.up = 13, .tilt = 13 + 4 * wave(u * 2 - 0.1)});
      snout(p, 9 + 5 * wave(u * 6));
      p.jaw(5 + 4 * wave(u * 2));
      p.ears({.back = 22 + 7 * wave(u * 2)});
      p.leg("*", {.out = 0.03});
      wag(p, t, wagOf(a) * 1.3, 20.0 / 9);
      p.blink(0.82 + 0.12 * wave(u));
    }, {})},
    {"Squeal", clip("Squeal", "voice", 2.4, false, [w](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double g = hold(t, 0, 0.22, 0.26, 0.4), k = hold(t, 0.28, 0.46, 1.75, 2.2), tr = wave(t * 13) * k;
      p.y += -0.08 * g + 0.02 * k;
      p.z -= 0.09 * k;
      p.up += -4 * g + 7 * k + 0.7 * tr;
      p.spine({.arch = 10 * g - 9 * k});
      p.neck({.up = -10 * g + 17 * k, .left = 13 * k * wave(t * 1.4)}).head({.up = 19 * k + 1.2 * tr, .tilt = 9 * k * wave(t * 1.4 + 0.2)});
      p.jaw(38 * hold(t, 0.32, 0.44, 1.6, 1.95) + 3 * tr);
      snout(p, 15 * k);
      p.turn("Tongue", -9 * k + 2 * tr);
      p.y -= 0.04 * k;
      p.leg("FL", {.up = 0.13 * hold(t, 0.4, 0.55, 0.65, 0.8) + 0.11 * hold(t, 1.2, 1.35, 1.4, 1.55), .flex = 46 * hold(t, 0.4, 0.55, 0.65, 0.8) + 40 * hold(t, 1.2, 1.35, 1.4, 1.55)});
      p.leg("FR", {.up = 0.12 * hold(t, 0.8, 0.95, 1.0, 1.15), .flex = 44 * hold(t, 0.8, 0.95, 1.0, 1.15)});
      p.leg("H", {.ahead = -0.05 * k});
      p.ears({.back = 34 * k + 3 * tr, .out = 10 * k});
      w.droop(p, a, 0.9 * k);
      p.tail({.up = 16 * k, .wave = 6 * k, .at = t * 4});
      p.blink(0.85 * hold(t, 0.35, 0.5, 1.5, 1.8));
    }, {.marks = {{"call", 0.4}}})},
    {"Snuffle", clip("Take the scent of the air", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double sn = wave(t * 5) * (0.35 + 0.65 * max(0.0, wave(t + 0.1)));
      p.up += 3;
      p.neck({.up = 13 + 3 * wave(u), .left = 15 * wave(u)}).head({.up = 13 + 1.4 * sn, .left = 9 * wave(u - 0.06), .tilt = 5 * wave(u + 0.25)});
      snout(p, 10 * sn, 9 * wave(t * 1.0 + 0.2));
      p.jaw(2 + 2 * max(0.0, sn));
      p.ears({.back = -10}).ears({.turn = 16 * hold(t, 1, 1.2, 1.7, 2)}, 'L');
      p.breathe(t * 1.0, 0.8);
      p.leg("FR", {.up = 0.09, .ahead = 0.05, .flat = 0.4, .curl = 30, .flex = 40});
      p.x += 0.045;
      wag(p, t, wagOf(a) * 0.7, 1);
      p.blink(blinks(t, 0.4, 2.3));
    }, {})},
  };
}

// ---- what they wear ---------------------------------------------------------------------------------------------------------------------------------
void tuck(Kit& k, const List<Vec3>& pts, double near) {
  MeshBuilder& m = k.own();
  const double n2 = near * near;
  for (const Kit::Tag& t : k.tags) {
    if (!t.at || (t.on != "lock" && t.on != "crest" && t.on != "bristle")) continue;
    const Vec3 at = t.at;
    if (std::none_of(pts.begin(), pts.end(), [&](const Vec3& p) { return p.distanceToSquared(at) < n2; })) continue;
    Sink& s = m.sink(t.sink);
    for (int i = t.from; i < t.to; i++) s.pos[i * 3] = at.x * 0.8, s.pos[i * 3 + 1] = at.y - 0.03, s.pos[i * 3 + 2] = at.z;
  }
}
List<RingPoint> belt(Kit& k, std::string_view channel, const Pt& centre, const Pt& normal, StrapOptions o) {
  const double fur = some(k, "fur");
  o.off = o.off.orElse(0.002) + 0.004 * fur;
  const auto q = k.strap(channel, centre, normal, o);
  tuck(k, mapped(q, [](const RingPoint& e) { return e.p; }), o.wide * 0.5 + 0.02 + 0.022 * fur);
  return q;
}
List<RingPoint> breastband(Kit& k, std::string_view channel, double wide, double thick) {
  const Anchor& g = k.need("girth");
  const double fur = some(k, "fur"), off = thick * 0.6 + 0.002 + 0.004 * fur;
  const Vec3 c(0, g.at.y + g.r * 0.05, g.at.z - g.r * 0.05), z = Vec3(0, 0.83, 0.56).normalize();
  const auto a = k.ring(c, z, 72, 0, true), b = k.ring(c, z, 72, 0, false);
  // (over a shoulder, but not round a leg)
  List<RingPoint> q;
  for (int i = 17; i <= 55; i++) q.push_back(a[i].p.distanceTo(c) < b[i].p.distanceTo(c) * 1.3 ? a[i] : b[i]);
  const int last = static_cast<int>(q.size()) - 1;
  const auto even = mapped(q, [&](const RingPoint& e, int i) {
    Vec3 m;
    for (int d = -2; d <= 2; d++) m.add(q[std::clamp(i + d, 0, last)].p);
    m.multiplyScalar(0.2);
    const Vec3 d = m.clone().sub(c);
    const double r = max(d.length(), e.p.distanceTo(c));
    return RingPoint{d.clone().normalize().multiplyScalar(r).add(c).addScaledVector(e.n, off), e.n};
  });
  const List<Vec3> line = mapped(even, [](const RingPoint& e) { return e.p; });
  k.cord(channel, line, Girth(wide / 2, thick * 0.6), k.skinAt, {.up = z});
  tuck(k, line, wide * 0.5 + 0.02 + 0.022 * fur);
  return mapped(even, [&](const RingPoint& e) { return RingPoint{e.p.clone().addScaledVector(e.n, thick * 0.6), e.n}; });
}
void hoop(Kit& k, std::string_view channel, const Vec3& at, const Vec3& axis, double R, double r, const SkinAt& skin) {
  const Vec3 x = Vec3().crossVectors(axis, abs(axis.y) > 0.9 ? Zed : Y).normalize(), y = Vec3().crossVectors(x, axis).normalize();
  sweep(k.sink(channel), filled(18, [&](int i) { const double a = (double(i) / 18) * TAU; return at.clone().addScaledVector(x, cos(a) * R).addScaledVector(y, sin(a) * R); }), r, [&](const Vec3& p, double) { return skin(p); }, {.closed = true, .cols = 7});
}
void bow(Kit& k, std::string_view channel, const Vec3& at, const Vec3& x, const Vec3& out, double size, const Skin& skin, double tails, double off) {
  const Vec3 X = x.clone().normalize(), O = out.clone().addScaledVector(X, -out.dot(X)).normalize();
  Vec3 U = Vec3().crossVectors(O, X).normalize();
  if (U.y < 0) U.negate();
  for (const int s : {1, -1}) {
    const Mat4 m = Mat4().makeBasis(X.clone().multiplyScalar(size * 0.56), U.clone().multiplyScalar(size * 0.5), O.clone().multiplyScalar(size * 0.27)).setPosition(at.clone().addScaledVector(X, s * size * 0.56).addScaledVector(O, size * 0.05));
    ball(k.sink(channel), m, skin, {.rows = 10, .cols = 16, .warp = [s](Vec3& p) {
      const double f = (p.x * s + 1) / 2, w = 0.3 + 0.75 * pow(f, 0.7);
      p.y *= w;
      p.z = p.z * (0.55 + 0.5 * w) + 0.2 * cos(p.y * 9) * (1 - 0.7 * f);
    }});
    if (tails <= 0) continue;
    const Vec3 b = at.clone().addScaledVector(X, s * size * 0.3).addScaledVector(U, -size * 0.5 * tails).addScaledVector(O, size * (0.12 + off * 0.6)), c = at.clone().addScaledVector(X, s * size * 0.42).addScaledVector(U, -size * 1.05 * tails).addScaledVector(O, size * off);
    sweep(k.sink(channel), filled(8, [&](int i) { const double f = double(i) / 7; return at.clone().multiplyScalar(pow(1 - f, 2)).addScaledVector(b, 2 * f * (1 - f)).addScaledVector(c, f * f); }), [&](double f) { return Girth(size * 0.03, size * (0.1 + 0.13 * f)); }, skin, {.cols = 6, .caps = true, .up = O});
  }
  ball(k.sink(channel), Mat4().makeBasis(X.clone().multiplyScalar(size * 0.17), U.clone().multiplyScalar(size * 0.22), O.clone().multiplyScalar(size * 0.2)).setPosition(at.clone().addScaledVector(O, size * 0.12)), skin, {.rows = 6, .cols = 10});
}
Vec3 onCloth(const Sheet& g, double u, double v, double lift) {
  const int R = static_cast<int>(g.size()) - 1, C = static_cast<int>(g[0].size()) - 1;
  const double a = clamp(u, 0, 1) * R, b = clamp(v, 0, 1) * C;
  const int i = min(R - 1, toInt(floor(a))), j = min(C - 1, toInt(floor(b)));
  const Vec3 p = g[i][j].clone().lerp(g[i + 1][j], a - i).lerp(g[i][j + 1].clone().lerp(g[i + 1][j + 1], a - i), b - j);
  if (lift == 0) return p;
  Vec3 n = Vec3().crossVectors(g[i + 1][j].clone().sub(g[i][j]), g[i][j + 1].clone().sub(g[i][j])).normalize();
  if (n.x * p.x < 0 || (abs(p.x) < 0.02 && n.y < 0)) n.negate();
  return p.clone().addScaledVector(n, lift);
}

namespace {

/** The strokes of a figure, in a box 1 wide and 1 high. */
const List<List<List<V2>>>& FIGURES() {
  static const List<List<List<V2>>> all{
    {{{0.5, 1}, {0.05, 0.75}, {0.05, 0.25}, {0.5, 0}, {0.95, 0.25}, {0.95, 0.75}, {0.5, 1}}},
    {{{0.2, 0.78}, {0.55, 1}, {0.55, 0}}, {{0.15, 0}, {0.95, 0}}},
    {{{0.05, 0.78}, {0.5, 1}, {0.95, 0.72}, {0.05, 0}}, {{0.05, 0}, {0.98, 0}}},
    {{{0.05, 0.95}, {0.9, 0.95}, {0.45, 0.58}, {0.95, 0.3}, {0.5, 0}, {0.05, 0.16}}},
    {{{0.7, 0}, {0.7, 1}, {0.02, 0.3}, {1, 0.3}}},
    {{{0.92, 1}, {0.15, 1}, {0.1, 0.55}, {0.6, 0.62}, {0.95, 0.3}, {0.5, 0}, {0.04, 0.12}}},
    {{{0.85, 0.95}, {0.3, 0.75}, {0.06, 0.3}, {0.5, 0}, {0.94, 0.28}, {0.5, 0.55}, {0.1, 0.34}}},
    {{{0.02, 1}, {0.98, 1}, {0.38, 0}}, {{0.3, 0.5}, {0.86, 0.5}}},
    {{{0.5, 0.54}, {0.12, 0.78}, {0.5, 1}, {0.88, 0.78}, {0.5, 0.54}, {0.05, 0.26}, {0.5, 0}, {0.95, 0.26}, {0.5, 0.54}}},
    {{{0.9, 0.66}, {0.5, 0.45}, {0.06, 0.72}, {0.5, 1}, {0.94, 0.7}, {0.7, 0.25}, {0.15, 0.05}}},
  };
  return all;
}
const RingPoint& roundAt(const List<RingPoint>& s, double f) { return s[toInt(round(s.size() * f))]; }
List<Vec3> flat(const Sheet& g) { List<Vec3> all; for (const auto& row : g) all.insert(all.end(), row.begin(), row.end()); return all; }
/** Points of a circle, counted from 0 to `n` round it. */
double round1(double i, int n) { return (i / n) * TAU; }

void truffler(Kit& k) {
  const Anchor &g = k.need("girth"), &sad = k.need("saddle");
  const double r = g.r, t = r * 0.055, z0 = min(g.at.z - r * 0.62, sad.at.z + r * 0.1);
  const Skin on = k.on(sad.bone);
  const RingPoint b = roundAt(belt(k, "strap", g.at, {0, 0, 1}, {.wide = r * 0.2, .thick = t}), 0.3);
  buckle(k, "metal", b, r * 0.24, Y, k.trunkAt(b.p));
  // a pad over the back that the baskets hang from, with its two straps
  List<V3> line;
  for (const V3& p : backLine(k, 0, 1, 12)) if (abs(p[2] - z0) < r * 0.75) line.push_back(p);
  const Sheet pad = k.cover("pad", {{0, line[0][1], z0 - r * 0.42}, {0, line.back()[1], z0 + r * 0.42}}, {.reach = r * 0.95, .off = t * 0.6, .thick = t, .rows = 6, .cols = 14});
  tuck(k, flat(pad), r * 0.12);
  double side = -INF;
  for (const auto& row : pad) side = max(side, row[0].x);
  const double h = r * 0.72, w = r * 0.5, top = pad[3][0].y + r * 0.02;
  for (const double u : {0.18, 0.82}) k.cord("strap", mapped(Doubles{0.02, 0.2, 0.35, 0.5, 0.65, 0.8, 0.98}, [&](double v) { return onCloth(pad, u, v, t * 0.7); }), Girth(t * 0.6, r * 0.07), k.trunkAt, {.up = Y});
  // round the breast, from the girth to the girth
  const auto breast = breastband(k, "strap", r * 0.16, t);
  for (const RingPoint& q : {breast.front(), breast.back()}) hoop(k, "metal", q.p, q.n, r * 0.11, r * 0.024, k.skinAt(q.p));
  k.sides([&](int d) {
    const Vec3 c(d * (side + w * 0.62), top, z0);
    const Mat4 m = Mat4().makeScale(1, 1, 1.45).setPosition(c);
    const auto ring = [&](double y, double R, double thick, const char* ch, double twist = 0) {
      sweep(k.sink(ch), filled(24, [&](int i) {
        const double a = round1(i, 24);
        const int way = i % 2 ? 1 : -1;
        return Vec3(c.x + cos(a) * R * (1 + twist * way), c.y + y, c.z + sin(a) * R * 1.45 * (1 + twist * way));
      }), thick, on, {.closed = true, .cols = 6});
    };
    lathe(k.sink("wicker"), {{0.001, -h}, {w * 0.66, -h}, {w * 0.8, -h * 0.6}, {w * 0.92, -h * 0.2}, {w * 0.95, 0}, {w * 0.86, 0.001}, {w * 0.8, -h * 0.25}, {0.001, -h * 0.3}}, m, on, {.cols = 20});
    for (const auto& [y, R] : List<V2>{{-0.96, 0.7}, {-0.78, 0.77}, {-0.6, 0.84}, {-0.42, 0.9}, {-0.24, 0.94}}) ring(h * y, w * R, w * 0.05, "wicker", 0.028);
    ring(0, w * 0.93, w * 0.095, "rim");
    ring(h * 0.06, w * 0.9, w * 0.05, "rim", 0.02);
    for (const int u : {-1, 1}) k.cord("strap", {{c.x - d * w * 0.95, c.y + h * 0.16, z0 + u * r * 0.27}, {c.x - d * w * 0.55, c.y + h * 0.05, z0 + u * r * 0.3}, {c.x + d * w * 0.8, c.y - h * 0.1, z0 + u * r * 0.27}, {c.x + d * w * 0.84, c.y - h * 0.5, z0 + u * r * 0.27}}, Girth(r * 0.045, t * 0.5), on);
    for (int i = 0; i < 9; i++) {
      const double a = i * 2.4, R = w * 0.62 * sqrt((i + 0.5) / 9), q = w * (0.25 + 0.1 * hash(i * 3 + d));
      k.bead("truffle", {c.x + cos(a) * R, c.y - h * 0.1 + q * 0.4 + w * 0.12 * (1 - R / w), c.z + sin(a) * R * 1.4}, {q, q * 0.88, q}, on, {.rows = 6, .cols = 9, .warp = [i](Vec3& p) { p.multiplyScalar(1 + 0.1 * sin(p.x * 9 + i) * cos(p.y * 8 + p.z * 7)); }});
    }
    for (int i = 0; i < 4; i++) k.lock({c.x + d * w * 0.3 * cos(i * 2), c.y + h * 0.05, c.z + w * 0.9 * sin(i * 1.7)}, {d * 0.7, 0.5, sin(i * 2.6)}, {.len = w * 0.55, .wide = w * 0.13, .thick = 0.2, .droop = 0.5, .skin = on, .sink = "leaf", .belly = 0.45});
  });
}

void bowtie(Kit& k) {
  const Anchor& a = k.need("neck");
  const double w = a.r * 0.26, t = a.r * 0.07;
  const auto s = belt(k, "band", a.at, a.ahead, {.wide = w, .thick = t, .skin = k.skinAt});
  const RingPoint& low = roundAt(s, 0.5);
  // under the throat, turned up to be seen from ahead
  const Vec3 out = low.n.clone().lerp(Vec3(0, 0.1, 1), 0.72).normalize(), at = low.p.clone().addScaledVector(out, a.r * 0.2).add(Vec3(0, a.r * 0.02, 0));
  bow(k, "silk", at, Vec3(1, 0, 0), out, a.r * 0.92, k.skinAt(low.p), 0);
  for (const double f : {0.36, 0.64}) k.bead("button", roundAt(s, f).p, {t * 0.9, t * 0.9, t * 0.9}, k.skinAt(roundAt(s, f).p), {.rows = 5, .cols = 8});
}

void neckerchief(Kit& k) {
  const Anchor& a = k.need("neck");
  const double t = a.r * 0.15;
  const auto s = belt(k, "cloth", a.at, a.ahead, {.wide = a.r * 0.36, .thick = t, .round = true, .skin = k.skinAt});
  const int n = static_cast<int>(s.size());
  const RingPoint& low = roundAt(s, 0.5);
  const Skin on = k.skinAt(low.p);
  const Vec3 out = low.n.clone().lerp(Zed, 0.6).normalize(), at = low.p.clone().addScaledVector(out, t * 0.6);
  // the twist of the roll: a second one wound over the first
  k.cord("cloth", filled(n + 1, [&](int i) { const RingPoint& q = s[i % n]; return q.p.clone().addScaledVector(q.n, t * 0.1).addScaledVector(a.ahead, a.r * 0.11 * sin((double(i) / n) * TAU * 5)); }), Girth(t * 0.42, t * 0.62), k.skinAt);
  k.bead("cloth", at, {a.r * 0.2, a.r * 0.18, a.r * 0.16}, on);
  for (const int x : {1, -1}) sweep(k.sink("cloth"), filled(7, [&](int i) { const double f = double(i) / 6; return at.clone().add(Vec3(x * a.r * (0.08 + 0.55 * f), -a.r * (0.05 + 0.75 * f * (0.5 + f)), a.r * 0.1 * sin(f * 3))); }), [&](double f) { return Girth(a.r * 0.035, a.r * (0.09 + 0.2 * f)); }, on, {.cols = 6, .caps = true, .up = out});
}

void rosette(Kit& k) {
  const Anchor& a = k.need("neck");
  const double t = a.r * 0.06, R = a.r * 0.5;
  const RingPoint q = roundAt(belt(k, "ribbon", a.at, a.ahead, {.wide = a.r * 0.24, .thick = t, .skin = k.skinAt}), 0.31);
  const Skin on = k.skinAt(q.p);
  const Vec3 out = q.n.clone().lerp(Vec3(0.5, 0, 0.9), 0.35).normalize(), c = q.p.clone().addScaledVector(out, t * 1.5), right = Vec3().crossVectors(Y, out).normalize(), up = Vec3().crossVectors(out, right);
  const auto m = [&](double lift) { return Mat4().makeBasis(right, out, up.clone().negate()).setPosition(c.clone().addScaledVector(out, lift)); };
  const auto frill = [&](const char* ch, double r0, double r1, double lift, int pleats) {
    lathe(k.sink(ch), {{r0, -0.02 * R}, {r1 * 0.98, -0.05 * R}, {r1, 0}, {(r0 + r1) / 2, 0.1 * R}, {r0, 0.12 * R}}, m(lift), on, {.cols = pleats * 3, .warp = [&](Vec3& p, double an) { p.y += hypot(p.x, p.z) * 0.13 * cos(an * pleats); }});
  };
  for (const auto& [x, l] : List<V2>{{0.32, 1.9}, {-0.3, 1.65}}) {
    List<Vec3> tail;
    for (int i = 0; i < 7; i++) { const double f = double(i) / 6; tail.push_back(c.clone().addScaledVector(up, -R * l * f).addScaledVector(right, R * x * (0.6 + 0.8 * f)).addScaledVector(out, R * (0.02 + 0.09 * sin(f * 4)))); }
    sweep(k.sink("ribbon"), tail, Girth(R * 0.035, R * 0.27), on, {.cols = 6, .caps = true, .up = out});
  }
  frill("ribbon", R * 0.2, R, R * 0.1, 15);
  frill("inner", R * 0.15, R * 0.7, R * 0.2, 13);
  ball(k.sink("gold"), m(R * 0.3).multiply(Mat4().makeScale(R * 0.4, R * 0.1, R * 0.4)), on, {.rows = 6, .cols = 16});
  for (const auto& stroke : FIGURES()[1]) k.cord("ribbon", mapped(stroke, [&](const V2& p) { return c.clone().addScaledVector(out, R * 0.42).addScaledVector(right, (p[0] - 0.5) * 0.3 * R).addScaledVector(up, (p[1] - 0.5) * 0.42 * R); }), R * 0.045, on, {.cols = 5});
}

void strawhat(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 0.86;
  const Skin on = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -r * 0.12, .ahead = -r * 0.08, .tilt = -7});
  const auto at = [&](double x, double y, double z) -> Vec3 { return Vec3(x * r, y * r, z * r).applyMatrix4(m); };
  lathe(k.sink("straw"), {{0.98 * r, -0.07 * r}, {1.7 * r, -0.06 * r}, {2.07 * r, 0.02 * r}, {2.06 * r, 0.06 * r}, {1.72 * r, 0}, {1.35 * r, -0.03 * r}, {r, 0.02 * r}, {0.97 * r, 0.25 * r}, {0.9 * r, 0.62 * r}, {0.76 * r, 0.86 * r}, {0.42 * r, 0.95 * r}, {0.001, 0.96 * r}}, m, on, {.cols = 30, .warp = [=](Vec3& p, double an) {
    const double d = hypot(p.x, p.z) / r;
    if (d > 1.05) p.y += r * (d - 1) * (0.13 * sin(an * 2 + 0.6) + 0.06 * sin(an * 5 + 1)) - r * 0.1 * (d - 1) * abs(cos(an));
    else if (p.y > 0.8 * r) p.y -= 0.1 * r * exp(-pow(p.x / (0.35 * r), 2));
  }});
  lathe(k.sink("ribbon"), {{0.98 * r, 0.02 * r}, {1.06 * r, 0.03 * r}, {1.03 * r, 0.3 * r}, {0.95 * r, 0.3 * r}}, m, on, {.cols = 26});
  // straws that have come out, and a daisy in the band
  for (int i = 0; i < 26; i++) {
    const double an = i * 2.39996, d = 1.96 + 0.1 * hash(i);
    const Vec3 root = at(cos(an) * d, 0.03 + 0.2 * (0.13 * sin(an * 2 + 0.6)) - 0.1 * abs(cos(an)), sin(an) * d), way = at(cos(an + 0.5 * (hash(i * 3) - 0.5)), 0.12 * (hash(i * 5) - 0.6), sin(an)).sub(at(0, 0, 0));
    k.lock(root, way, {.len = r * (0.14 + 0.2 * hash(i * 7)), .wide = r * 0.028, .thick = 0.6, .skin = on, .points = 3, .sink = "straw"});
  }
  const Vec3 f = at(0.72, 0.24, 0.78), o = at(0.72, 0.28, 0.78).sub(at(0, 0.1, 0)).normalize(), u = Vec3().crossVectors(o, Y).normalize(), v = Vec3().crossVectors(u, o);
  for (int i = 0; i < 9; i++) { const double an = round1(i, 9); k.lock(f, u.clone().multiplyScalar(cos(an)).addScaledVector(v, sin(an)).addScaledVector(o, 0.35), {.len = r * 0.3, .wide = r * 0.075, .thick = 0.3, .skin = on, .points = 4, .sink = "flower", .belly = 0.65}); }
  k.bead("heart", f.clone().addScaledVector(o, r * 0.05), r * 0.095, on, {.rows = 5, .cols = 8});
}

void toque(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 0.74;
  const Skin on = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -r * 0.16, .tilt = -5});
  lathe(k.sink("band"), {{0.92 * r, 0}, {1.02 * r, 0}, {1.05 * r, 0.05 * r}, {1.03 * r, 0.62 * r}, {0.95 * r, 0.66 * r}}, m, on, {.cols = 26});
  lathe(k.sink("cloth"), {{0.98 * r, 0.6 * r}, {1.16 * r, 0.78 * r}, {1.46 * r, 1.12 * r}, {1.5 * r, 1.42 * r}, {1.24 * r, 1.68 * r}, {0.7 * r, 1.78 * r}, {0.001, 1.74 * r}}, m, on, {.cols = 44, .warp = [=](Vec3& p, double an, int i) {
    const double pleat = (i < 1 ? 0.3 : i < 5 ? 1 : 0.4) * 0.055 * cos(an * 11);
    p.x *= 1 + pleat;
    p.z *= 1 + pleat;
    const double h = max(0.0, p.y / r - 0.7);
    p.x += r * 0.2 * h * h;
    p.y -= r * 0.13 * h * max(0.0, p.x / r) + r * 0.05 * sin(an * 3) * h;
  }});
}

void noseRing(Kit& k) {
  const auto& [at, r, tilt, wide] = recall(k.traits).disc;
  const double a = (tilt * PI) / 180, R = r[0] * 0.44;
  const Vec3 c(0, at[1] - cos(a) * r[1] * 0.5, at[2] + r[0] * 0.2);
  const Skin on = k.on("Snout");
  hoop(k, "ring", c, Vec3(0.12, 0.5, 0.86).normalize(), R, r[0] * 0.085, on);
  k.bead("ring", c.clone().add(Vec3(0, -R * 0.86, R * 0.5)), r[0] * 0.14, on, {.rows = 6, .cols = 9});
}

void wings(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.05, z1 = g.at.z - r * 0.55;
  const Skin on = k.on("Chest");
  for (const double z : {g.at.z, z1}) {
    const RingPoint b = roundAt(belt(k, "strap", {0, g.at.y, z}, Zed, {.wide = r * 0.16, .thick = t}), z == z1 ? 0.27 : 0.31);
    buckle(k, "metal", b, r * 0.19, Y, k.trunkAt(b.p));
  }
  const Vec3 root = *k.flesh.hit({r * 0.42, g.at.y, (g.at.z + z1) / 2}, Y, 1, true);
  const double L = r * 2.35;
  List<Vec3> under;
  for (const int x : {-1, 0, 1}) for (const double z : {-0.5, 0.0, 0.5}) under.push_back({root.x * x, root.y, root.z + r * z});
  tuck(k, under, r * 0.3);
  // the board on its back that both are nailed to
  box(k.sink("frame"), xf({0, root.y + t * 1.6, root.z}, {0, 0, 0}), {r * 1.05, t * 1.8, r * 0.8}, on);
  struct Row { int feathers; double len, wide, lift; const char* sink; };
  k.sides([&](int s) {
    const Vec3 o(root.x * s, root.y + t * 2, root.z);
    const auto tip = [&](double u) -> Vec3 { return Vec3(s * (0.55 + 0.55 * u), 1.02 - 0.3 * u, -0.1 - 0.5 * u).normalize(); };
    // the arm of the wing, and the feathers off it in three rows, each lying over the next
    const List<Vec3> arm{o, o.clone().add(Vec3(s * r * 0.35, r * 0.62, r * 0.16)), o.clone().add(Vec3(s * r * 0.95, r * 1.12, -r * 0.05))};
    const Curve line = curve(arm);
    k.spike("frame", arm, r * 0.075, on, {.tip = 0.5, .cols = 7});
    for (const Row& row : {Row{9, 1, 0.115, 0, "feather"}, Row{8, 0.66, 0.11, 0.05, "feather"}, Row{7, 0.38, 0.105, 0.1, "down"}}) for (int i = 0; i < row.feathers; i++) {
      const double f = double(i) / (row.feathers - 1);
      const Vec3 a = line(0.12 + 0.88 * f), d = tip(1 - f).lerp(Vec3(s * (0.75 - 0.15 * f), -0.28 + 0.75 * f, -0.95), 1 - 0.42 * f).normalize(), flat(0, 1, 0.55);
      k.lock(a.clone().add(Vec3(s * r * row.lift, r * row.lift * 0.3, 0)), d, {.len = L * row.len * (0.52 + 0.48 * f) * (1 + 0.04 * sin(i * 5)), .wide = r * row.wide, .thick = 0.16, .droop = 0.08, .flat = flat.clone().addScaledVector(d, -flat.dot(d)), .skin = on, .points = 7, .sink = row.sink, .belly = 0.72});
    }
    for (int i = 0; i < 9; i++) k.bead("down", line(double(i) / 8).add(Vec3(s * r * 0.05, 0, r * 0.02)), {r * 0.11, r * 0.1, r * 0.12}, on, {.rows = 5, .cols = 7});
  });
}

void racingSilks(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.045, wool = 0.013 * some(k, "fleece");
  const List<V3> line = backLine(k, 0.12, 0.86);
  const Sheet grid = k.cover("cloth", line, {.reach = [r](double f) { return r * (1.75 + 0.25 * sin(PI * f)); }, .off = t * 0.7 + wool, .thick = t, .rows = wool != 0 ? 9 : 18, .cols = wool != 0 ? 16 : 30, .hem = "hem"});
  for (const double z : {g.at.z - r * 0.12, line[1][2]}) {
    const RingPoint b = roundAt(belt(k, "strap", {0, g.at.y, z}, Zed, {.wide = r * 0.13, .thick = t, .off = t * 0.4, .arc = {{96, 264}}}), 0.16);
    buckle(k, "metal", b, r * 0.16, Y, k.trunkAt(b.p));
  }
  tuck(k, flat(grid), r * 0.1);
  const auto& figure = FIGURES()[toInt(mod(k.traits.seed * 7, 10))];
  const auto& on = k.trunkAt;
  const List<Vec3>& mid = grid[grid.size() >> 1];
  const size_t q8 = mid.size() >> 2;
  double length = 0, across = 0;
  for (size_t i = 1; i < grid.size(); i++) length += grid[i][q8].distanceTo(grid[i - 1][q8]);
  for (size_t i = 1; i < mid.size(); i++) across += mid[i].distanceTo(mid[i - 1]);
  const double R = min(length * 0.36, across * 0.17), ru = R / length, rv = R / across;
  for (const int side : {0, 1}) {
    // a round plate, and the figure on it the right way about from either side
    const auto at = [&](double x, double y, double lift) { return onCloth(grid, 0.5 + (side ? x : -x) * ru, side ? 1 - (0.25 + rv * y) : 0.25 + rv * y, lift); };
    const auto q = [&](double e, double f) { return at(cos(round1(e, 28)) * f, sin(round1(e, 28)) * 0.94 * f, t * 0.5); };
    const Vec3 c = at(0, 0, t * 0.5);
    for (int j = 0; j < 6; j++) for (int i = 0; i < 28; i++) {
      const double a = double(j) / 6, b = double(j + 1) / 6;
      quad(k, "plate", j ? List<Vec3>{q(i, a), q(i + 1, a), q(i + 1, b), q(i, b)} : List<Vec3>{c, q(i, b), q(i + 0.5, b), q(i + 1, b)});
    }
    sweep(k.sink("hem"), filled(28, [&](int i) { return at(cos(round1(i, 28)), sin(round1(i, 28)) * 0.94, t * 0.5); }), t * 0.55, on, {.closed = true, .cols = 6});
    for (const auto& stroke : figure) {
      List<Vec3> pts;
      const auto put = [&](double x, double y) { pts.push_back(at((x - 0.5) * 0.92, (y - 0.5) * 1.22, t * 0.9)); };
      put(stroke[0][0], stroke[0][1]);
      for (size_t i = 1; i < stroke.size(); i++) for (int e = 1; e <= 4; e++) put(lerp(stroke[i - 1][0], stroke[i][0], double(e) / 4), lerp(stroke[i - 1][1], stroke[i][1], double(e) / 4));
      k.cord("figure", pts, Girth(t * 0.45, R * 0.13), on, {.up = Vec3(side ? -1 : 1, 0.2, 0)});
    }
  }
}

/** Round a lower leg: how far the skin is from its middle to each side and ahead and behind, at a height. */
V3 shank(Kit& k, double x, double z, double y) {
  const Vec3 c(x, y, z);
  const auto d = [&](const V3& v) { const Opt<Vec3> p = k.flesh.hit(c, v, 0.12); return p ? p->distanceTo(c) : 0.03; };
  return {max(d({1, 0, 0}), d({-1, 0, 0})), d({0, 0, 1}), d({0, 0, -1})};
}
void boots(Kit& k) {
  /** One round of a boot: its height and middle, and how far it is out to the sides, ahead and behind. */
  struct Row { double y, x, z; V3 r; Skin on; };
  for (const auto& [bone, up] : {std::pair{Str("Paw"), Str("Hand")}, std::pair{Str("Toe"), Str("Foot")}}) k.sides([&, &foot = bone, &shin = up](int, const Str& side) {
    const V3 f = k.j(side + foot), w = k.j(side + shin);
    const Skin on = k.on(side + foot);
    const double top = lerp(f[1], w[1], foot == "Paw" ? 0.78 : 0.6), hw = 0.037 * (0.7 + 0.3 * k.b("bulk"));
    const int cols = k.n(18);
    // the foot of it over both halves of the hoof, the shaft as the leg goes, and a rolled rim
    List<Row> rows;
    for (const auto& [y, r, a, b] : List<V4>{{0.0005, 0.6, 0.66, 0.6}, {0.001, 1.06, 1.42, 1.02}, {0.013, 1.1, 1.46, 1.06}, {0.03, 1.06, 1.36, 1.02}, {0.047, 0.98, 1.08, 0.99}}) rows.push_back({y, f[0], f[2] + hw * 0.16, {hw * r, hw * a, hw * b}, on});
    for (int i = 1; i <= 5; i++) {
      const double v = double(i) / 5, y = lerp(0.052, top, v), u = clamp((y - f[1]) / (w[1] - f[1]), 0, 1), x = lerp(f[0], w[0], u), z = lerp(f[2], w[2], u), gap = 0.006 + 0.004 * v, t = smoothstep(0.1, 0.7, u);
      const V3 q = shank(k, x, z, y);
      rows.push_back({y, x, z, {max(q[0], 0.024) + gap, q[1] + gap, q[2] + gap}, k.skel.skin({{side + foot, 1 - t}, {side + shin, t}})});
    }
    const auto draw = [&](const char* ch, const List<Row>& list, double grow, int sign = 1) {
      Floats P(list.size() * cols * 3), H(P.size());
      size_t o = 0;
      const auto put = [&](Floats& to, const V3& v) { for (int c = 0; c < 3; c++) to[o + c] = static_cast<float>(v[c]); };
      for (const Row& q : list) for (int j = 0; j < cols; j++, o += 3) {
        const double a = round1(j, cols), c = cos(a), e = sin(a), X = c * (q.r[0] + grow), Z = e * ((e > 0 ? q.r[1] : q.r[2]) + grow);
        put(P, {q.x + X, q.y, q.z + Z});
        put(H, {c * sign, 0, e * sign});
      }
      addGrid(k.sink(ch), static_cast<int>(list.size()), cols, P, [&](int i, int) -> const Skin& { return list[i].on; }, {.closed = true, .hint = &H});
    };
    draw("rubber", List<Row>(rows.begin() + 2, rows.end()), 0);
    Row welt = rows[2];
    welt.y = 0.0145;
    for (double& v : welt.r) v *= 0.97;
    draw("sole", {rows[0], rows[1], rows[2], welt}, 0.0022);
    const Row e = rows.back(), under = rows[rows.size() - 2];
    sweep(k.sink("rubber"), filled(cols, [&](int j) { const double a = round1(j, cols), z = sin(a); return Vec3(e.x + cos(a) * (e.r[0] + 0.001), e.y, e.z + z * ((z > 0 ? e.r[1] : e.r[2]) + 0.001)); }), 0.0048, e.on, {.closed = true, .cols = 7});
    Row rim = e;
    rim.y = e.y + 0.001;
    draw("lining", {rim, under}, -0.0035, -1);
  });
}

void tailbow(Kit& k) {
  const Anchor& a = k.need("tail");
  const Skin on = k.on(a.bone);
  const Vec3 at = a.at.clone().addScaledVector(a.ahead, 0.012);
  hoop(k, "ribbon", at, a.ahead, a.r * 1.05, a.r * 0.42, on);
  bow(k, "ribbon", at.clone().add(Vec3(0, -a.r * 1.5, -a.r * 0.2)), Vec3(1, 0, 0), Vec3(0, 0.12, -1), 0.058, on, 1.15, 0.75);
}

List<WearDef> wardrobe() {
  const List<Str> both{"pig", "boar"};
  return {
    {.id = "pig-truffler", .label = "Truffle baskets", .about = "Two wicker baskets on a girth and a breast strap, half full already.", .slot = "back",
     .channels = {{"strap", {"leather", "#6b4528"}}, {"wicker", {"straw", "#c69a5c"}}, {"rim", {"braid", "#9c7340"}}, {"truffle", {"leather", "#3b2a22"}}, {"leaf", {"cloth", "#7d9446"}}, {"metal", {"metal", "#c4a663"}}, {"pad", {"felt", "#8a3b32"}}}, .for_ = both, .build = truffler},
    {.id = "pig-bowtie", .label = "Bow tie", .about = "A large silk bow on a band, for judging day.", .slot = "neck",
     .channels = {{"silk", {"cloth", "#24487a"}}, {"band", {"cloth", "#f0ece2"}}, {"button", {"plastic", "#d9b04a"}}}, .for_ = both, .build = bowtie},
    {.id = "pig-scarf", .label = "Cook’s neckerchief", .about = "A rolled checked kerchief, knotted under the chin.", .slot = "neck",
     .channels = {{"cloth", {"check", "#c2453b"}}}, .for_ = both, .build = neckerchief},
    {.id = "pig-rosette", .label = "First prize", .about = "A pleated rosette with two tails, on a ribbon round the neck.", .slot = "neck",
     .channels = {{"ribbon", {"cloth", "#b3262e"}}, {"inner", {"cloth", "#f1e6cc"}}, {"gold", {"metal", "#d8b24a"}}}, .for_ = both, .build = rosette},
    {.id = "pig-strawhat", .label = "Straw hat", .about = "An old straw hat with a ribbon, worn over the ears or round them.", .slot = "head",
     .channels = {{"straw", {"straw", "#d9b566"}}, {"ribbon", {"cloth", "#4a7a5c"}}, {"flower", {"cloth", "#f3efe2"}}, {"heart", {"felt", "#e0a52f"}}}, .for_ = both, .build = strawhat},
    {.id = "pig-toque", .label = "Cook’s hat", .about = "A tall pleated cook’s hat that has fallen a little to one side.", .slot = "head",
     .channels = {{"cloth", {"cloth", "#f4f0e6"}}, {"band", {"cloth", "#e4ddcd"}}}, .for_ = both, .build = toque},
    {.id = "pig-ring", .label = "Snout ring", .about = "A brass ring through the middle of the snout.", .slot = "face",
     .channels = {{"ring", {"metal", "#d4ab4a"}}}, .for_ = both, .build = noseRing},
    {.id = "pig-wings", .label = "Wings for the play", .about = "Goose feathers on a frame, two straps and great hopes.", .slot = "back",
     .channels = {{"strap", {"cloth", "#d9c7a0"}}, {"feather", {"cloth", "#f6f2e8"}}, {"down", {"felt", "#e3dccb"}}, {"frame", {"leather", "#9a6b3e"}}, {"metal", {"metal", "#c9b27a"}}}, .for_ = both, .build = wings},
    {.id = "pig-bib", .label = "Racing silks", .about = "A racing coat with a number on both sides (another one for every `seed`).", .slot = "body",
     .channels = {{"cloth", {"cloth", "#2f6f8f"}}, {"hem", {"cloth", "#f2ead6"}}, {"plate", {"cloth", "#f6f1e2"}}, {"figure", {"felt", "#26221f"}}, {"strap", {"leather", "#4a372a"}}, {"metal", {"metal", "#c9c3b4"}}}, .for_ = both, .shapedBy = {"seed"}, .build = racingSilks},
    {.id = "pig-boots", .label = "Rubber boots", .about = "Four short rubber boots, for one that does not like mud after all.", .slot = "feet",
     .channels = {{"rubber", {"rubber", "#d9a72c"}}, {"sole", {"rubber", "#4a3b30"}}, {"lining", {"cloth", "#8f6a2a"}}}, .for_ = both, .build = boots},
    {.id = "pig-tailbow", .label = "Tail bow", .about = "A ribbon tied at the root of the tail.", .slot = "tail",
     .channels = {{"ribbon", {"cloth", "#c9427a"}}}, .for_ = both, .build = tailbow},
  };
}

}  // namespace

}  // namespace fx::animals::swine

namespace fx {
void bring_animals_swine() { animals::registerWear(animals::swine::wardrobe()); }
}  // namespace fx
