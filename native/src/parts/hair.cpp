#include "hair.h"

#include <limits>
#include <map>

#include "../anim/pose.h"
#include "../body/body.h"
#include "../body/nape.h"
#include "../body/whisker.h"
#include "../three/shapes.h"

namespace fx::parts {

using hair::gapOf, hair::smooth, hair::stand;

namespace {
constexpr double SHEET = HAIRS;
constexpr double Infinity = std::numeric_limits<double>::infinity();
}  // namespace

double fromFront(double theta) { return abs(angDiff(theta, FRONT)) / DEG; }

double remap(Ctx& c, double t, bool back) {
  const auto& marks = c.t.head.marks;
  double a0 = 0;
  double b0 = 0;
  for (const auto& [name, d] : DESIGN) {
    const double* m = marks.find(name);
    if (!m) continue;
    const double a1 = back ? *m : d;
    const double b1 = back ? d : *m;
    if (t <= a1) return a1 > a0 ? b0 + ((t - a0) / (a1 - a0)) * (b1 - b0) : b1;
    a0 = a1;
    b0 = b1;
  }
  return a0 < 1 ? b0 + ((t - a0) / (1 - a0)) * (1 - b0) : t;
}

double T(Ctx& c, double t) { return remap(c, t); }

Scalp finish(Ctx& c, const Scalp& s) {
  const double fringe = s.fringe;
  const Fn<double(double)> line = [&c, fringe, own = s.line](double th) { return T(c, own(th) + fringe * (0.6 * sin(th * 17 + 0.4) + 0.4 * sin(th * 29 + 2))); };
  const double vol = tune(c, "volume");
  const auto full = [=](double v) { return v > 0.004 ? 0.004 + (v - 0.004) * vol : v; };
  // a crown is sized to the hair where it sits: inside it the hair may not swell any further
  const PartDef* hat = c.wears("hat");
  const Opt<double> ring = hat && hat->id == "crown" ? Opt<double>(c.t.head.m("hatLine") + 0.04) : std::nullopt;
  Scalp out = s;
  out.line = line;
  out.thick = [=, &c, own = s.thick](double th, double t, double k) {
    const double v = full(own(th, remap(c, t, true), k));
    if (!ring || t <= *ring) return v;
    const double l = line(th);
    const double v0 = full(own(th, remap(c, *ring, true), clamp((*ring - l) / max(1e-4, 1 - l), 0, 1)));
    return lerp(min(v, v0), v, smoothstep(*ring + 0.1, *ring + 0.16, t));
  };
  if (s.curtain) out.curtain = {s.curtain->a0, T(c, s.curtain->top), full(s.curtain->gap)};
  if (s.top) out.top = [&c, own = s.top](double th) { return T(c, own(th)); };
  return out;
}

Named<Fn<Scalp(Ctx& c)>>& SCALPS() {
  static Named<Fn<Scalp(Ctx& c)>> all;
  return all;
}

double tune(Ctx& c, HairTune k) {
  const PartDef* w = c.wears("hair");
  const double* set = w && w->shaped ? w->shaped->find(k) : nullptr;
  const PartShape* own = w ? w->shape.find(k) : nullptr;
  const double v = set ? *set : own ? own->base : HAIR_SHAPE.at(k).base;
  // (hair that is hairs falls in finer locks than hair that is drawn)
  if (k == "locks" && c.combed) return 0.66 * v;
  // (a cartoon's hair is a few big shapes, and more of it)
  return c.toon && k == "locks" ? v * (1 + 0.45 * c.toon) : c.toon && k == "volume" ? v * (1 + 0.3 * c.toon) : v;
}

Fn<double(double theta)> hairline(Ctx& c, const LineSpec& spec, double part) {
  // (the slider takes the brow of it up or down, and most at the temples)
  const double back = tune(c, "line");
  LineSpec o = spec;
  o.front = min(0.93, spec.front + 0.05 * back), o.temple = min(0.91, spec.temple + 0.075 * back);
  // top of the real ear, brought back into the style's own reference frame
  const double earTop = remap(c, c.t.head.m("ears") + 0.135 * c.rig.params.earSize + 0.11 * c.rig.params.earPoint, true);
  const double ear = o.overEars ? o.ear : max(o.ear, min(earTop + 0.025, 0.7));
  // (over the temple it goes back in an arc and comes forward again to the sideburn: no corner)
  const anim::Curve f = anim::curve({
    {0, o.front},
    {20, o.front + 0.1 * (o.front - o.temple)},
    {36, o.temple + 0.1 * (o.front - o.temple)},
    {48, lerp(o.temple, o.burn, 0.24)},
    {57, lerp(o.temple, o.burn, 0.58)},
    {64, lerp(o.temple, o.burn, 0.92)},
    {69, o.burn},
    {80, ear},
    {100, ear},
    {122, o.behind},
    {180, o.nape},
  });
  if (!part) return [=](double theta) { return f(fromFront(theta)); };
  // the peak of it where the hair is parted, `part` degrees to the side; the temples and all behind them stay
  return [=](double theta) {
    const double a = -angDiff(theta, FRONT) / DEG;
    return f(abs(a - part * (1 - smoothstep(8, 70, abs(a)))));
  };
}

double limitAt(Ctx& c, double t) {
  double lim = c.hoodUp() ? 0.01 : Infinity;
  if (const Opt<double> line = c.hatLine()) {
    // (a hat that comes further down at the back than at the brow says how far)
    const PartDef* hat = c.wears("hat");
    const double low = min(*line - 0.04, hat && hat->hat && hat->hat->low ? *hat->hat->low : 1);
    lim = min(lim, 0.009 + 0.09 * smoothstep(low, low - 0.2, t));
  }
  return lim;
}
double tuck(Ctx& c, double t, double off) { return min(off, limitAt(c, t)); }

double standAt(Ctx& c, double t) {
  const PartDef* hat = c.wears("hat");
  if (!hat || hat->id != "crown") return 1;
  const double t0 = c.t.head.m("hatLine") + 0.04;
  return 1 - smoothstep(t0 - 0.09, t0 - 0.04, t) * (1 - smoothstep(t0 + 0.1, t0 + 0.16, t));
}

bool flatTop(Ctx& c) { return c.hatLine() || c.hoodUp(); }

namespace {
/** What draws a hat's band into the hair (`HatDef::band`), if the hat worn has one. */
Opt<V2> bandOf(Ctx& c) {
  const PartDef* hat = c.wears("hat");
  return hat && hat->hat ? hat->hat->band : std::nullopt;
}
}  // namespace

const Scalp* scalpOf(Ctx& c) {
  const PartDef* def = c.wears("hair");
  if (!def || c.hideHair()) return nullptr;
  const auto* fn = SCALPS().find(def->id);
  if (!fn) return nullptr;
  return &c.memo("scalp " + def->id, [&] {
    Scalp s = finish(c, (*fn)(c));
    const Opt<V2> band = bandOf(c);
    if (!band) return s;
    // a band tied round it draws it in, however full it stands above and below
    const double at = c.t.head.m("hatLine");
    s.thick = [=, thick = s.thick, band = *band](double th, double t, double k) {
      const double v = thick(th, t, k);
      return min(v, lerp(v, 0.013, smoothstep(at + band[0] - 0.07, at + band[0] + 0.004, t) * smoothstep(at + band[1] + 0.07, at + band[1] - 0.004, t)));
    };
    return s;
  });
}

double hairOffsetAt(Ctx& c, double t, double theta) {
  const Scalp* s = scalpOf(c);
  if (!s) return 0;
  const double hs = c.d.hs;
  double off = 0;
  const double l = s->line(theta);
  if (t >= l && !(s->top && (t > s->top(theta) || fromFront(theta) < s->bare))) off = tuck(c, t, s->thick(theta, t, (t - l) / max(1e-4, 1 - l)) * hs);
  // (locks swept from a parting lie over the temple below the line they grow from)
  else if (s->drape && t < l) off = tuck(c, l, s->thick(theta, l, 0) * hs) * s->drape(theta) * smoothstep(0.24, 0.17, l - t);
  if (s->curtain && !c.hoodUp() && fromFront(theta) >= s->curtain->a0 + 6 && t <= s->curtain->top) off = max(off, s->curtain->gap * hs);
  return off;
}

double overHair(Ctx& c, double t, double theta, double wide) {
  const double bone = browEnd(c, t, theta);
  if (!scalpOf(c)) return bone;
  double sum = 0;
  for (int i = -2; i <= 2; i++) {
    double m = 0;
    for (const int j : {-1, 0, 1}) m = max(m, hairOffsetAt(c, clamp(t + 0.02 * j, 0, 1), theta + (double(i) / 2 + j) * wide));
    sum += m;
  }
  return max(bone, sum / 5);
}

double browEnd(Ctx& c, double t, double theta) {
  const double U = c.d.hh / 0.229, a = fromFront(theta) - 46, y = (c.t.head.sOf(t) - c.d.chinY) / U - 0.1205;
  return 0.0036 * U * exp(-pow(a / 16, 2) - pow(y / 0.021, 2));
}

double maxHairAt(Ctx& c, double t) {
  double m = 0;
  for (int i = 0; i < 24; i++) m = max(m, hairOffsetAt(c, t, (double(i) / 24) * PI * 2));
  return m;
}

double overNape(Ctx& c, Vec3& p, double off) {
  using body::CZ;
  if (p.z > 0.02 || p.y > c.d.headY + 0.1 * c.d.hs) return 0;
  const double r = hyp(p.x, p.z - CZ), most = body::napeSkin(c)(p.y, atan2(p.z - CZ, p.x));
  if (most + off <= r || !most) return 0;
  const double k = (most + off) / max(1e-6, r);
  p.x *= k, p.z = CZ + (p.z - CZ) * k;
  return most + off - r;
}
Skin napeWeights(Ctx& c, double out) {
  const double w = 1 - 0.7 * smoothstep(0.004, 0.045 * c.d.hs, out);
  Skin s = NO_SKIN;
  s[Head] = float(w), s[Neck] = float(1 - w);
  return s;
}

namespace {

/** The fine short hairs a real hairline starts with: single ones, more and longer ones toward the hair, that go back into it. */
void down(Ctx& c, const Scalp& s) {
  const double hs = c.d.hs, inner = s.inner;
  const Tube& head = c.t.head;
  Sink& sink = c.m("main");
  const Skin& hd = c.rigid(Head);
  for (int k = 0; k < 1500; k++) {
    const auto r = [&](double q) { return hash(k * 7.31 + q); };
    const double a = 170 * (r(0) - 0.5), th = FRONT + a * DEG, line = s.line(th);
    const Opt<double> hatLine = c.hatLine();
    if ((hatLine && line > *hatLine - 0.02) || s.bare > abs(a) || line > 0.95) continue;
    const double before = 0.034 * r(2) * r(3) * r(6), t0 = line + 0.012 - before, along = (0.03 + 0.045 * r(4)) * (1 - 9 * before), lean = 0.09 * (r(5) - 0.5) + 0.0016 * a;
    List<Vec3> C;
    Vec3 N;
    for (int i = 0; i < 5; i++) {
      const double f = double(i) / 4, t = min(0.99, t0 + along * f), at = th + lean * f * f;
      Vec3 p, n;
      head.surf(t, at, p, n);
      if (!i) N = n;
      C.push_back(p.addScaledVector(n, (t > line ? envAt(c, s, t, at) * inner * smoothstep(line, line + 0.05, t) : 0) + (0.0002 + 0.0016 * f * (1 - 0.4 * f)) * hs));
    }
    body::whisker(sink, C, N, 0.00011 * hs * (0.6 + 0.6 * r(7)), hd, 0, nullptr, 1.1);
  }
}

}  // namespace

void drawScalp(Ctx& c, const Scalp& scalp, const Str& channel, const HairWarp& warp) {
  const auto s = std::make_shared<const Scalp>(scalp);
  const double hs = c.d.hs;
  const double inner = s->inner;
  const bool top = !!s->top;
  const double bare = s->bare * DEG;
  // (how far the point that is being placed lies out over the nape, for its weights)
  const auto far = std::make_shared<double>(0);
  Sink& sink = c.m(channel);
  const int first = sink.count();
  LoftOpts o;
  o.from = [=](double theta) { return min(0.97, s->line(theta)); };
  if (top) o.to = [=](double theta) { return max(s->top(theta), min(0.97, s->line(theta)) + 0.01); };
  else o.to = 1;
  if (top && bare) o.theta = V2{FRONT + bare, FRONT + PI * 2 - bare};
  o.rows = s->rows;
  o.cols = s->cols;
  o.lipStart = s->lip ? s->lip * hs : 0;
  o.offset = [=, &c](double k, double theta, double t) {
    const double env = tuck(c, t, s->thick(theta, t, k) * hs);
    // no ledge at the hairline: the hair grows out of the head
    const double off = s->lip ? env : lerp(min(env, 0.0045 * hs), max(0.0045 * hs, env * inner), smoothstep(0, 0.1, k));
    return top ? lerp(off, 0.0012 * hs, smoothstep(0.62, 1, k)) : off;
  };
  o.warp = [=, &c](Vec3& p, double k, double theta, double t) {
    if (warp) warp(p, k, theta, t);
    // (the cut edge is folded in towards the head: that side of it stays under the skin)
    const bool folded = s->lip && k < 1e-6 && c.t.head.pos(t, theta).distanceTo(p) < 0.5 * tuck(c, t, s->thick(theta, t, k) * hs);
    *far = overNape(c, p, folded ? -0.012 : lerp(0.0015, min(0.006, s->thick(theta, t, k) * inner), smoothstep(0, 0.12, k)) * hs + (s->lip ? 0.014 : 0.0012));
  };
  o.skin = [=, &c](Skin& w) {
    if (*far > 0) w = napeWeights(c, *far);
  };
  c.loft(channel, "head", o);
  if (s->tone) for (int i = first; i < sink.count(); i++) sink.tone(i, s->tone);
  if (c.combed && channel == "main") {
    // it is hairs too: a sheet of them that come forward out of the crown and give out over the line, each where it will
    for (int i = first; i < sink.count(); i++) {
      const double y = sink.pos[i * 3 + 1], x = sink.pos[i * 3], z = sink.pos[i * 3 + 2], th = atan2(z - c.d.headZ, x), over = c.t.head.tOf(y) - s->line(th);
      sink.uv[i * 2] = SHEET + 50000 + (sink.uv[i * 2] * UV_UNIT) / 0.0011;
      sink.uv[i * 2 + 1] = lerp(1.02, 0.2, smoothstep(-0.004, 0.07, over));
    }
    down(c, *s);
  }
}

double envAt(Ctx& c, const Scalp& s, double t, double th) {
  const double hs = c.d.hs;
  const double l = s.line(th);
  if (t >= l) return tuck(c, t, s.thick(th, t, (t - l) / max(1e-4, 1 - l)) * hs);
  const double edge = tuck(c, l, s.thick(th, l, 0) * hs);
  return lerp(edge, 0.003 * hs, smoothstep(0, 0.07, l - t));
}

namespace {

/**
 * A lock as hair: a dark core that nothing is seen through, and over it sheets a lock wide on which the hairs themselves
 * are cut out by the material (`haired`), each with its own length, and a few that have come away. A sheet's texture
 * place says that it is one (u from `SHEET` on): how many hairs across, whose lock, and how far along.
 */
void combOut(Sink& sink, const List<Vec3>& C, const List<Vec3>& N, const Along& w, const Along& h, const SkinAlong& skinAt, double under) {
  const int n = int(C.size()), first = sink.count();
  const double seed = floor(hash(C[0].x * 913 + C[0].y * 377 + C[0].z * 631) * 60);
  strand(sink, C, N, [&](double f, int i) { return 0.66 * w(f, i) * (1 - 0.5 * f); }, [&](double f, int i) { return 0.5 * h(f, i); }, skinAt, under);
  for (int v = first; v < sink.count(); v++) sink.tones[v] *= 0.5;
  List<Vec3> side;
  for (int i = 0; i < n; i++) {
    const Vec3 t = C[min(i + 1, n - 1)].clone().sub(C[max(i - 1, 0)]).normalize();
    Vec3 s = Vec3().crossVectors(t, N[i]);
    if (s.lengthSq() < 1e-8) s.set(1, 0, 0);
    side.push_back(s.normalize());
  }
  const CatmullRomCurve3 path(C);
  double widest = 0;
  for (int i = 0; i < n; i++) widest = max(widest, w(double(i) / (n - 1), i));
  const auto at = [&](double f, double u, double up, Vec3& out, Vec3& nor) {
    const double c = clamp(f, 0, 1), g = c * (n - 1);
    const int a = min(n - 2, toInt(floor(g)));
    const double b = g - a, wide = max(w(c, toInt(round(g))), 0.34 * widest * pow(1 - c, 0.35)), high = h(c, toInt(round(g)));
    out = path.getPoint(c);
    const Vec3 q = side[a].clone().lerp(side[a + 1], b).normalize();
    nor.copy(N[a]).lerp(N[a + 1], b).normalize();
    out.addScaledVector(q, wide * u).addScaledVector(nor, high * up * sqrt(max(0, 1 - 0.8 * u * u)));
    nor.addScaledVector(q, 0.75 * u).normalize();
  };
  const int rows = max(6, n + 1);
  const auto r = [&](double k) { return hash(seed * 0.731 + k); };
  // A ribbon of hairs `of` a lock wide, `u` to its side and `up` over it at the root, `u1` and `up1` at its end.
  const auto ribbon = [&](int k, double u, double u1, double up, double up1, double of, double start, double end, double tone, int cols) {
    const double hairs = clamp(round((2 * widest * of) / 0.0011), 2, 40), sway = 0.16 * (r(k + 0.3) - 0.5), beat = 4 + 5 * r(k + 0.6);
    Vec3 p, nn;
    for (int i = 0; i < rows; i++) {
      const double g = double(i) / (rows - 1), f = lerp(start, end, g);
      const Skin sk = skinAt.isFn() ? skinAt(path.getPoint(clamp(f, 0, 1)), f) : skinAt(p, f);
      for (int j = 0; j < cols; j++) {
        const double v = double(2 * j) / (cols - 1) - 1;
        at(f, lerp(u, u1, g * g) + sway * sin(beat * f) * g + of * v, lerp(up, up1, g), p, nn);
        sink.vertex(p, nn, SHEET + (seed + (k % 9) * 7) * 100 + ((v + 1) / 2) * hairs, g, sk);
        sink.tone(sink.count() - 1, tone * lerp(0.55, 1.08, smoothstep(0, 0.35, f)));
        if (i && j) {
          const int q = sink.count() - 1;
          sink.idx.insert(sink.idx.end(), {q - cols - 1, q - cols, q - 1, q - cols, q, q - 1});
        }
      }
    }
  };
  // two sheets as wide as it is, and over and beside them many narrow ones that go their own way a little: no lock has an edge
  ribbon(0, 0, 0.2 * (r(1) - 0.5), 0.72, 0.72, 1.05, 0, 1, 0.84, 4);
  ribbon(1, 0, 0.4 * (r(2) - 0.5), 0.95, 1, 0.8, 0.02, 0.96, 0.98, 4);
  const int many = toInt(round(clamp(widest / 0.0011, 6, 15)));
  for (int k = 0; k < many; k++) {
    const int q = 10 + k * 7;
    const double u = 2.5 * ((k + r(q)) / many - 0.5), stray = r(q + 5) > 0.8 ? 1.6 : 0.6;
    ribbon(q, u, u * lerp(0.35, 1.05, r(q + 1)) + stray * (r(q + 2) - 0.5), lerp(0.6, 1.25, r(q + 3)), lerp(0.5, 1.2 + 0.6 * stray, r(q + 4)), lerp(0.1, 0.26, r(q + 6)), 0.16 * pow(r(q + 7), 2), lerp(0.72, 1.1, r(q + 8)), lerp(0.8, 1.22, r(q + 9)), 2);
  }
  // (and the ones that have come away)
  for (int k = 0; k < 3; k++) {
    const double u = 1.7 * (r(k + 30) - 0.5), off = 1.1 * (r(k + 33) - 0.5), up = 1.2 + 1.5 * r(k + 36), wide = 0.00016;
    const int base = sink.count();
    Vec3 p, nn;
    for (int i = 0; i < 6; i++) {
      const double f = double(i) / 5;
      const Skin sk = skinAt.isFn() ? skinAt(path.getPoint(f), f) : skinAt(p, f);
      at(f, u + off * f * f, lerp(1, up, f * f), p, nn);
      for (const double s : {-1, 1}) sink.vertex(p.clone().addScaledVector(side[min(n - 1, toInt(round(f * (n - 1))))], s * wide * (1.1 - f)), nn, SHEET - 2, f, sk);
      if (i) sink.idx.insert(sink.idx.end(), {base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2 - 1, base + i * 2 + 1, base + i * 2});
    }
  }
}

}  // namespace

void strand(Sink& sink, const List<Vec3>& C, const List<Vec3>& N, const Along& w, const Along& h, const SkinAlong& skinAt, double under, bool open) {
  if (sink.combed && C.size() > 3) {
    sink.combed = false;
    combOut(sink, C, N, w, h, skinAt, under);
    sink.combed = true;
    return;
  }
  const int n = int(C.size());
  const int cols = 6;
  const int rows = n + 1;
  Floats P(rows * cols * 3);
  Floats H(rows * cols * 3);
  List<Skin> skins(rows);
  Vec3 tan, side, up;
  for (int i = 0; i < n; i++) {
    const double f = double(i) / (n - 1);
    tan.copy(C[min(i + 1, n - 1)]).sub(C[max(i - 1, 0)]).normalize();
    side.crossVectors(tan, N[i]);
    if (side.lengthSq() < 1e-8) side.crossVectors(tan, abs(tan.y) < 0.9 ? up.set(0, 1, 0) : up.set(1, 0, 0));
    side.normalize();
    up.crossVectors(side, tan).normalize();
    const double ww = w(f, i);
    const double hh = h(f, i);
    const Skin sk = skinAt(C[i], f);
    for (int pass = i == 0 ? 0 : 1; pass < 2; pass++) {
      // the root is closed with a point of its own
      const int row = pass == 0 ? 0 : i + 1;
      const double sc = pass == 0 ? 0 : 1;
      for (int j = 0; j < cols; j++) {
        const double a = ((j + 0.5) / cols) * PI * 2;
        const double sy = sin(a);
        const double dx = cos(a) * ww * sc;
        const double dy = (sy > 0 ? sy : sy * under) * hh * sc;
        const int o3 = (row * cols + j) * 3;
        const double hx = side.x * dx + up.x * dy;
        const double hy = side.y * dx + up.y * dy;
        const double hz = side.z * dx + up.z * dy;
        H[o3] = float(side.x * cos(a) + up.x * sy);
        H[o3 + 1] = float(side.y * cos(a) + up.y * sy);
        H[o3 + 2] = float(side.z * cos(a) + up.z * sy);
        P[o3] = float(C[i].x + hx);
        P[o3 + 1] = float(C[i].y + hy);
        P[o3 + 2] = float(C[i].z + hz);
      }
      skins[row] = sk;
    }
  }
  const int first = sink.count(), grid = int(sink.grids.size()) / 3;
  // (a thinned build keeps its back and both its sides, or the dark underneath comes round to the front)
  sink.frame.insert(sink.frame.end(), {grid, 1, 1, grid, 1, 2});
  GridOpts opts{.closed = true, .hint = &H};
  if (open) opts.cut = [](int, int j) { return j > 1; };
  addGrid(sink, rows, cols, P, [&](int i, int) -> const Skin& { return skins[i]; }, opts);
  // light along its back and dark at its sides and its root: where two lie side by side there is a parting between them
  for (int i = 0; i < rows; i++)
    for (int j = 0; j <= cols; j++) {
      const int v = (first + i * (cols + 1) + j) * 3;
      const Vec3& at = N[max(0, i - 1)];
      // (they take the light of the head of hair more than each its own)
      side.set(sink.nor[v], sink.nor[v + 1], sink.nor[v + 2]);
      const double d = side.dot(at);
      if (under == 1) side.addScaledVector(at, 0.5 * d);
      else side.addScaledVector(at, d < 0 ? -d : 0).lerp(at, d < 0.1 ? 0.8 : 0.55);
      side.normalize();
      sink.nor[v] = side.x, sink.nor[v + 1] = side.y, sink.nor[v + 2] = side.z;
      const int k = j % cols;
      const double light = k == 1 ? 1.08 : k == 0 || k == 2 ? 0.84 : 0.62;
      sink.tone(first + i * (cols + 1) + j, light * lerp(0.8, 1, smoothstep(0, 0.3, double(i) / rows)));
    }
}

namespace {

/** The locks of the style being built, where they are to be hair (`Ctx::combed`): nothing is drawn of them until all are known. */
thread_local List<Guide>* guides = nullptr;

/**
 * A head of hair out of the locks of a style: they are what it is combed after, not what is seen. Narrow ribbons of hairs
 * grow all the way from each lock to the ones beside it, taking after both, so that there is no edge between two; every few
 * of them draw together toward their ends, as hair does, each bunch a little its own way.
 */
void groom(Ctx& c, List<Guide>& all, double mess) {
  Sink& sink = c.m("main");
  const double hs = c.d.hs;
  Vec3 A, B, D, at, nn, tan;
  const auto mid = [](const Guide& g, double f, Vec3& out) {
    const int size = int(g.C.size());
    const double x = clamp(f, 0, 1) * (size - 1);
    const int i = min(size - 2, toInt(floor(x)));
    out.copy(g.C[i]).lerp(g.C[i + 1], x - i);
  };
  const auto sideOf = [](const Guide& g, double f, Vec3& out) {
    const int size = int(g.C.size());
    const double x = clamp(f, 0, 1) * (size - 1);
    const int i = min(size - 2, toInt(floor(x)));
    // (over a few of its points: where two of them all but meet, one step says nothing of its way)
    out.subVectors(g.C[min(size - 1, i + 2)], g.C[max(0, i - 2)]).normalize();
    out.cross(g.N[i]).normalize();
  };
  // who lies beside whom, on either side: near all along, and neither above nor before it
  List<std::array<int, 2>> beside;
  for (size_t gi = 0; gi < all.size(); gi++) {
    const Guide& g = all[gi];
    std::array<int, 2> best{-1, -1};
    V2 least{Infinity, Infinity};
    for (size_t oi = 0; oi < all.size(); oi++) {
      if (oi == gi) continue;
      const Guide& o = all[oi];
      double far = 0, across = 0;
      for (const double f : {0.1, 0.5, 0.95}) {
        mid(g, f, A), mid(o, f, B), B.sub(A), sideOf(g, f, D);
        const double s = B.dot(D);
        across += s / 3, far += (abs(s) + 1.8 * sqrt(max(0, B.lengthSq() - s * s))) / 3;
      }
      const int k = across > 0 ? 1 : 0;
      if (far < least[k] && far < 4.2 * max(g.w, o.w) && abs(across) > 0.3 * g.w) least[k] = far, best[k] = int(oi);
    }
    beside.push_back(best);
  }
  // (a long lock turns from the scalp to where it hangs at a point or two of its line: hair bends all along)
  for (Guide& g : all)
    if (g.hangs && g.C.size() > 6)
      for (int k = 0; k < 3; k++) {
        const List<Vec3> was = g.C;
        for (size_t i = 1; i < was.size() - 1; i++) {
          g.C[i].lerp(was[i - 1].clone().add(was[i + 1]).multiplyScalar(0.5), 0.5);
          const double moved = was[i].distanceTo(g.C[i]);
          g.C[i].addScaledVector(g.N[i], 0.12 * moved);
        }
      }
  struct Lines { CatmullRomCurve3 C, N; };
  List<Lines> paths;
  for (const Guide& g : all) paths.push_back({CatmullRomCurve3(g.C), CatmullRomCurve3(g.N)});
  int seed = 3;
  const auto r = [&] { return hash(seed++ * 1.313 + 0.7); };
  for (size_t gi = 0; gi < all.size(); gi++) {
    const Guide& g = all[gi];
    const CatmullRomCurve3 &pa = paths[gi].C, &na = paths[gi].N;
    const double along = pa.getLength();
    const int rows = max(7, min(18, toInt(round(along / (0.011 * hs))))), per = max(3, toInt(round(g.w / (0.0052 * hs))));
    List<V3> bunches;
    for (int b = 0; b < per + 1; b++) {
      const double way = r() - 0.5, length = r(), height = r();
      bunches.push_back({way, length, height});
    }
    const int count = toInt(round(clamp((2 * g.w) / (0.0052 * hs), 4, 14) * 3.8));
    for (int k = 0; k < count; k++) {
      const double u = 2.1 * ((k + r()) / count - 0.5);
      const int oi = beside[gi][u > 0 ? 1 : 0];
      const Guide* o = oi < 0 ? nullptr : &all[oi];
      const int b = min(per, toInt(floor(((u / 2.1) + 0.5) * (per + 0.999))));
      const auto [bs, bl, bh] = bunches[b];
      const double ub = ((b + 0.5) / (per + 1) - 0.5) * 2.1 + 0.5 * bs;
      const double blend = o ? (1 - g.tuft) * (1 - o->tuft) : 0, depth = r(), lift = lerp(-0.3, 1.05, depth);
      const double start = k % 5 < 3 ? 0.3 * pow(r(), 2) : -min(0.12, ((0.004 + 0.009 * r()) * hs) / along);
      const double end = lerp(0.96, 1 + min(0.16, (0.022 * hs) / along) * g.cut, r()) * lerp(0.95, 1, bl);
      const double half = lerp(0.0016, 0.0036, r()) * hs * (start < 0 ? 0.6 : 1), stray = r() > 0.93 ? 1 : 0;
      const double tone = lerp(0.62, 1.04, depth) * lerp(0.88, 1.14, r()) * lerp(0.9, 1.1, bh), hairs = max(2, round((2 * half) / 0.00085)), first = floor(r() * 400) * 100;
      const double lean0 = 0.22 * mess * (r() - 0.5);
      const double lean = lean0 + stray * 0.7 * (r() - 0.5), bob = 6.28 * r();
      const CatmullRomCurve3 &pb = o ? paths[oi].C : pa, &nb = o ? paths[oi].N : na;
      const int base = sink.count();
      for (int i = 0; i < rows; i++) {
        // (some start a little before the lock does, down on the skin: from a parting to its middle, from a line out of it)
        const double q = double(i) / (rows - 1), f = clamp(lerp(start, end, q), 0, 1), before = max(0, -lerp(start, end, q)), draw = lerp(0.5, 1, g.tuft) * smoothstep(0.15, 1, q);
        // (its place between two locks, or across the one it is of)
        const double x = lerp(u, lerp(ub, 0, g.tuft), draw), way = lean * q * q + 0.05 * sin(bob + 5 * q) * q;
        at = pa.getPoint(f), nn = na.getPoint(f);
        const double hh = g.h[toInt(round(f * (int(g.C.size()) - 1)))];
        sideOf(g, f, D);
        const double own = x * g.w * lerp(1, 0.8, q);
        if (blend > 0) {
          A = pb.getPoint(f), B = nb.getPoint(f);
          A.sub(at).multiplyScalar(abs(x) * 0.5 * blend), at.add(A).addScaledVector(D, own * (1 - blend));
          nn.lerp(B, abs(x) * 0.5 * blend);
        } else at.addScaledVector(D, own);
        nn.normalize();
        const double after = max(0, lerp(start, end, q) - 1);
        if (after) at.addScaledVector(pa.getPoint(0.72).sub(pa.getPoint(1)).normalize(), -after * along);
        if (before) at.addScaledVector(pa.getTangent(0), -before * along);
        at.addScaledVector(D, way * min(0.02 * hs, 0.25 * along)).addScaledVector(nn, hh * (lerp(lift, -0.7, clamp(1 - (q * (end - start)) / 0.12, 0, 1) * (start < 0 ? 1 : 0)) + (0.5 * (bh - 0.4) + stray * 1.4 * r()) * q * mess));
        tan = at;
        const Skin sk = g.skin(at, f);
        for (const double s : {-1, 1}) {
          sink.vertex(A.copy(tan).addScaledVector(D, s * half * (1 - 0.72 * pow(q, 3)) * lerp(0.12, 1, smoothstep(0, 0.2, q))), B.copy(nn).addScaledVector(D, 0.45 * s + 0.35 * bs).normalize(), SHEET + first + ((s + 1) / 2) * hairs, q, sk);
          sink.tone(sink.count() - 1, tone * lerp(start < 0 ? 0.88 : 0.62, 1.06, smoothstep(0, 0.4, f)));
        }
        if (i) {
          const int v = base + i * 2;
          sink.idx.insert(sink.idx.end(), {v - 2, v - 1, v, v - 1, v + 1, v});
        }
      }
    }
  }
}

}  // namespace

void groomed(Ctx& c, const Fn<void()>& draw, double mess) {
  List<Guide> taken;
  // (it is let go of however the drawing ends)
  struct Held { ~Held() { guides = nullptr; } } held;
  guides = c.combed ? &taken : nullptr;
  draw();
  if (guides && !taken.empty()) groom(c, taken, mess);
}

bool guide(const Guide& g) {
  if (guides) guides->push_back(g);
  return guides != nullptr;
}

void frizz(Ctx& c, int from, int many, double wide, double out) {
  if (!c.combed) return;
  Sink& sink = c.m("main");
  const double hs = c.d.hs;
  const int last = int(sink.idx.size());
  const auto read = [](const Doubles& a, int i) { return Vec3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); };
  Doubles sum;
  Vec3 A, B, D, n, at, x, y;
  double all = 0;
  for (int t = from; t < last; t += 3) {
    A = read(sink.pos, sink.idx[t]), B = read(sink.pos, sink.idx[t + 1]).sub(A), D = read(sink.pos, sink.idx[t + 2]).sub(A);
    sum.push_back(all += B.cross(D).length() / 2);
  }
  std::vector<bool> under(sink.count());
  for (int t = from; t < last; t++) under[sink.idx[t]] = true;
  for (int k = 0, i = 0; k < many; k++) {
    const auto r = [&](double q) { return hash(k * 3.77 + q * 1.37 + from * 0.01); };
    const double goal = ((k + r(0)) / many) * all;
    while (i < int(sum.size()) - 1 && sum[i] < goal) i++;
    const int t = from + i * 3;
    const double u = sqrt(r(1)), v = r(2);
    const V3 w{1 - u, u * (1 - v), u * v};
    at.set(0, 0, 0), n.set(0, 0, 0);
    for (int q = 0; q < 3; q++) at.addScaledVector(read(sink.pos, sink.idx[t + q]), w[q]), n.addScaledVector(read(sink.nor, sink.idx[t + q]), w[q]);
    n.normalize();
    x.set(r(3) - 0.5, r(4) - 0.5, r(5) - 0.5).cross(n).normalize(), y.crossVectors(n, x);
    Skin sk = NO_SKIN;
    for (int q = 0; q < 4; q++) {
      float& to = sk[sink.si[sink.idx[t] * 4 + q]];
      to = float(double(to) + sink.sw[sink.idx[t] * 4 + q]);
    }
    const double R = wide * hs * lerp(0.6, 1.35, r(6)), high = out * hs * lerp(0.35, 1.3, r(7) * r(8) + 0.3 * r(9)), turns = lerp(0.9, 1.7, r(10)) * PI * 2, half = 0.3 * R + 0.00025 * hs, tone = lerp(0.6, 1.25, r(11)), first = floor(r(12) * 400) * 100;
    const int base = sink.count(), m = 8;
    for (int j = 0; j <= m; j++) {
      const double f = double(j) / m, a = turns * f + 6.28 * r(13), g = R * lerp(1, 0.55, f);
      A.copy(at).addScaledVector(x, cos(a) * g).addScaledVector(y, sin(a) * g).addScaledVector(n, high * f - 0.0008 * hs);
      B.copy(x).multiplyScalar(cos(a)).addScaledVector(y, sin(a));
      for (const double s : {-1, 1}) {
        D.copy(A).addScaledVector(n, s * half * 0.8).addScaledVector(B, s * half * 0.6);
        sink.vertex(D, n.clone().addScaledVector(B, 0.7).normalize(), SHEET + first + ((s + 1) / 2) * 3, 0.1 + 0.5 * f, sk);
        sink.tone(sink.count() - 1, tone * lerp(0.7, 1.1, f));
      }
      if (j) {
        const int v0 = base + j * 2;
        sink.idx.insert(sink.idx.end(), {v0 - 2, v0 - 1, v0, v0 - 1, v0 + 1, v0});
      }
    }
  }
  for (int v = 0; v < int(under.size()); v++)
    if (under[v]) {
      const double was = v < int(sink.tones.size()) && !std::isnan(sink.tones[v]) ? sink.tones[v] : 1;
      sink.tone(v, 0.55 * was);
    }
}

void wisps(Ctx& c, const Scalp& s) {
  const double hs = c.d.hs;
  const Skin sk = c.rigid(Head);
  for (const auto& [deg, len, out, from] : {V4{58, 0.15, 0.012, 0.05}, V4{74, 0.1, 0.022, 0.03}, V4{-60, 0.12, 0.016, 0.045}, V4{-72, 0.17, 0.02, 0.03}, V4{122, 0.13, 0.014, 0.02}, V4{-126, 0.1, 0.02, 0.02}}) {
    const double th = FRONT - deg * DEG;
    const auto [p, n] = onHead(c, s.line(th) + from, th, 0.006);
    const Vec3 away = Vec3(n.x, 0, n.z).normalize();
    List<Vec3> C, N;
    for (int i = 0; i <= 5; i++) {
      const double f = double(i) / 5;
      C.push_back(p.clone().addScaledVector(away, hs * (out * sin(PI * min(1, f * 1.15)) + 0.004)).add(Vec3(0, -len * hs * f, 0.012 * hs * sin(f * 5 + deg))));
      N.push_back(away);
    }
    strand(c.m("main"), C, N, [&](double f) { return 0.0062 * hs * bladeW(f); }, [&](double f) { return 0.003 * hs * bladeW(f); }, sk, 0.45);
  }
}

bool thinned(const Ctx& c) { return c.headDetail.has_value() || c.facet; }
/** Hair on a head that is shaped as a real one, whose skull stands out over the neck behind: what hangs there hangs clear of it. */
static bool skulled(const Ctx& c) { return c.combed || c.facet; }

double lockW(double f) { return (0.45 + 0.55 * smoothstep(0, 0.38, f)) * pow(max(0, 1 - pow(f, 2.6)), 0.9); }
double lockH(double f) { return (0.7 + 0.3 * smoothstep(0, 0.25, f)) * pow(max(0, 1 - pow(f, 2.5)), 0.7); }

void lock(Ctx& c, const Scalp& s, const LockSpec& o, const Str& channel) {
  const Tube& head = c.t.head;
  const double hs = c.d.hs;
  const int n = max(3, toInt(round(o.segs * c.detail)));
  const double h0 = (o.h ? *o.h : o.w * 0.42) * hs;
  List<Vec3> C;
  List<Vec3> N;
  Doubles hh, far;
  Vec3 p, nor;
  for (int i = 0; i <= n; i++) {
    const double f = double(i) / n;
    const Opt<V2> at = o.way ? Opt<V2>(o.way(f)) : std::nullopt;
    const double t = clamp(at ? (*at)[0] : T(c, lerp(o.t0, o.t1, f)), 0.01, 0.995);
    const double th = at ? (*at)[1] : lerp(o.th0, o.th1, f) + o.bow * sin(PI * f);
    head.surf(t, th, p, nor);
    const double lim = limitAt(c, t);
    const double hi = min(h0, lim * 0.42) * lockH(f) * (at ? lerp(0.2, 1, smoothstep(0, 0.2, f)) : 1);
    const double up = standAt(c, t);
    double lift = envAt(c, s, t, th) * lerp(o.root, 1, smoothstep(0, 0.45, f)) - hi * 0.9 + (o.arch * sin(PI * f) + o.tip * f * f) * hs * up;
    lift = max(min(lift, lim - hi), 0.45 * hi + 0.001 * hs);
    p.addScaledVector(nor, lift);
    if (o.fly && f > (*o.fly)[0] && i > 1 && lim == Infinity) {
      const Vec3 q = C[i - 1];
      Vec3 way = q.clone().sub(C[i - 2]);
      const double step = way.length();
      p.copy(q).addScaledVector(way.divideScalar(either(step, 1)).addScaledVector(N[i - 1], (*o.fly)[1] * 0.5).add(Vec3(0, (*o.fly)[1], 0)).normalize(), step);
      C.push_back(p), hh.push_back(hi), far.push_back(0);
      N.push_back(Vec3().crossVectors(Vec3().crossVectors(way, N[i - 1]), way).normalize());
      continue;
    }
    if (o.drop && lim == Infinity) p.y -= o.drop * hs * f * f * up;
    if (c.combed && i && sin(th) < 0.2 && p.y < C[i - 1].y) {
      // (the skull turns in under itself toward the neck; hair does not go after it, but hangs)
      const Vec3& q = C[i - 1];
      const double cz = c.d.headZ, was = hyp(q.x, q.z - cz), least = was - 0.4 * (q.y - p.y);
      if (hyp(p.x, p.z - cz) < least) p.x = (q.x * least) / was, p.z = cz + ((q.z - cz) * least) / was;
    }
    far.push_back(overNape(c, p, 0.5 * hi + 0.0025 * hs));
    C.push_back(p);
    N.push_back(far[i] > 0 ? nor.clone().setY(nor.y * 0.3).normalize() : nor);
    hh.push_back(hi);
  }
  const Skin& hd = c.rigid(Head);
  // (combing asks a little past the tip: there it is the head's)
  const auto napeAt = [](const Doubles& far, double f) { const size_t i = toInt(round(f * (double(far.size()) - 1))); return i < far.size() ? far[i] : 0.0; };
  if (guides && channel == "main" && !o.whole) {
    double most = -Infinity;
    for (int i = 0; i <= n; i++) most = max(most, (o.wide ? o.wide(double(i) / n) : o.w * lockW(double(i) / n)) * hs);
    guides->push_back({.C = C, .N = N, .w = most, .h = hh, .tuft = smoothstep(0.012, 0.026, o.tip - o.drop), .cut = 1, .skin = [=, &c](const Vec3&, double f) { const double low = napeAt(far, f); return low > 0 ? napeWeights(c, low) : hd; }});
    return;
  }
  const bool low = std::any_of(far.begin(), far.end(), [](double v) { return v > 0; });
  const SkinAlong skinAt = low ? SkinAlong([&](const Vec3&, double f) { const double low = napeAt(far, f); return low > 0 ? napeWeights(c, low) : hd; }) : SkinAlong(hd);
  strand(c.m(channel), C, N, [&](double f) { return (o.wide ? o.wide(f) : o.w * lockW(f)) * hs; }, [&](double, int i) { return hh[i]; }, skinAt, 0.45, thinned(c));
}

void cover(Ctx& c, const Scalp& s, const List<Layer>& layers, const Tweak& tweak) {
  int seed = 11;
  const bool few = thinned(c);
  const double size = tune(c, "locks"), mess = tune(c, "mess"), long_ = tune(c, "length");
  for (int li = 0; li < int(layers.size()); li++) {
    Layer L = layers[li];
    if (few) L.n = ceil(L.n * 0.6), L.w = L.w * 1.55;
    L.n = max(4, round(L.n / size)), L.w *= size;
    if (L.h) *L.h *= sqrt(size);
    for (int i = 0; i < L.n; i++) {
      const double th = ((i + L.phase + 0.3 * (hash(seed++) - 0.5)) / L.n) * PI * 2;
      const double r1 = hash(seed++);
      const double r2 = hash(seed++);
      const double lineD = remap(c, s.line(th), true);
      if (L.t < lineD + 0.03) continue;
      // (rings of roots as even as a row of tiles would read as one)
      const double t0 = L.t + (li ? 0.055 * (hash(seed * 1.7) - 0.5) : 0);
      const double t1 = max(t0 - L.len * max(0.85, long_) * (0.85 + 0.3 * r1), lineD - L.over * (L.over < 0 ? 1 : 1 + 2.4 * (long_ - 1)));
      if (t0 - t1 < L.len * 0.3) continue;
      // nothing to draw where a hat covers it
      const Opt<double> hatLine = c.hatLine();
      if (hatLine && T(c, t1) > *hatLine + 0.01) continue;
      const double sway = mess * (0.1 * sin(th * 3 + 1.3 * li) + 0.16 * (hash(seed * 2.3) - 0.5));
      LockSpec o{.t0 = t0, .th0 = th, .t1 = t1, .th1 = th + sway, .w = L.w * (0.75 + 0.5 * r2), .h = L.h, .bow = -0.35 * sway};
      if (tweak && !tweak(o, fromFront(th), angDiff(th, FRONT) / DEG, li, i)) continue;
      // (tousled, some of them stand up at their ends; longer, all of them hang a little clear)
      if (mess > 1 || long_ > 1) o.tip = o.tip + 0.022 * max(0, mess - 1) * hash(seed * 3.7) + 0.012 * max(0, long_ - 1);
      lock(c, s, o);
    }
  }
}

Skin hangSkin(Ctx& c, double y) {
  const Dims& d = c.d;
  const double hd = smoothstep(d.neckY + 0.005, d.chinY + 0.03, y);
  const double ch = smoothstep(d.neckY + 0.03, d.shoulderY - 0.02, y);
  Skin s = NO_SKIN;
  s[Head] = float(hd);
  s[Chest] = float((1 - hd) * ch);
  s[Neck] = float((1 - hd) * (1 - ch));
  return s;
}

Fn<Skin(const Vec3& p)> tailSkin(Ctx& c, const Vec3& root, double side) {
  const double hs = c.d.hs, y = c.J(TailTip).y;
  const Bone on = side > 0 ? LeftTail : side < 0 ? RightTail : Tail;
  return [=](const Vec3& p) {
    const double w = smoothstep(0.015 * hs, 0.065 * hs, p.distanceTo(root)), tip = side ? 0 : smoothstep(y + 0.03, y - 0.03, p.y);
    Skin s = NO_SKIN;
    s[Head] = float(1 - w);
    s[on] = float(w * (1 - tip));
    if (tip) s[TailTip] = float(w * tip);
    return s;
  };
}

double napeAt(Ctx& c, double theta, double y) {
  const double hs = c.d.hs, h = c.d.headY;
  // (and over the two cords of muscle behind)
  const double cords = 0.006 * hs * (hair::near(theta, 236 * DEG, 0.6) + hair::near(theta, 304 * DEG, 0.6)) * smoothstep(h - 0.08 * hs, h - 0.03 * hs, y);
  return cords + 0.03 * hs * smoothstep(h - 0.055 * hs, h + 0.045 * hs, y) * lerp(0.3 + 20 * (body::napeSide(c) - 0.02), 1, hair::near(theta, BACK, 1.9));
}

void curtain(Ctx& c, const Str& channel, const CurtainOpts& o) {
  const Tube& head = c.t.head;
  const double hs = c.d.hs;
  const double cz = c.d.headZ;
  const int n = max(1, toInt(round(o.rows * (o.to - o.from) * c.detail)));
  const int cols = c.n(o.cols);
  const double th0 = FRONT - o.a0 * DEG;
  const double th1 = FRONT - (360 - o.a0) * DEG;
  const double hang = o.hang;
  const double yTop = head.sOf(o.top);
  const Tube& neck = c.t.torso;
  const double neckY = neck.sOf(neck.m("neckBase", 0.01));
  const int rows = 2 * n + 1;
  const bool strands = c.combed && channel == "main", clear = skulled(c) && channel == "main" && o.lies;
  bool outer = true;
  const Skin& hd = c.rigid(Head);
  sheet(
    c.m(channel),
    rows,
    cols,
    [&](double u, double vv, Vec3& out) {
      const int i = toInt(round(vv * rows));
      outer = i <= n;
      const double v = lerp(o.from, o.to, outer ? double(i) / n : double(rows - i) / n);
      const double theta = th0 + (th1 - th0) * u;
      const double a = fromFront(theta);
      const double edge = smoothstep(0, 0.1, u) * smoothstep(1, 0.9, u);
      // (under locks of hairs it is only what is not seen through: it ends well above their tips, and unevenly)
      const double y = lerp(yTop, o.bottom(a) + (strands ? (0.03 + 0.012 * sin(a * 0.9 + 3 * theta) + 0.008 * sin(a * 2.3)) * hs : 0), v);
      const double t = clamp(max(head.tOf(y), hang), 0, 1);
      Vec3 p, nor;
      head.surf(t, theta, p, nor);
      double g = o.gap(a) * hs;
      if (o.gapTop) g = min(g, lerp(*o.gapTop * hs, g, smoothstep(o.top, o.join ? *o.join : o.top - 0.1, head.tOf(y))));
      // (nor does it stand further out than they do)
      if (clear) g = max(0.004, g - 0.011 * hs * smoothstep(0, 0.2, v));
      const double gap = outer ? g : max(0.002, g - o.thick * hs * edge * (0.35 + 0.65 * smoothstep(0, 0.25, v)));
      const double len = either(hyp(nor.x, nor.z), 1);
      // under the back of the skull the neck stands further out than the head: what hangs there lies on it
      // (its top edge stays where it was, under what it hangs from)
      // (behind, what reaches below the neck lies on the back, over what is worn there)
      const double back = hair::near(theta, BACK, 1.25);
      Vec3 k = neck.pos(neck.tOf(max(y, o.lies ? neckY : lerp(neckY, 0, back))), theta);
      // (what ends above the collar asks nothing about the top, and is not drawn again with it)
      const double low = back * smoothstep(neckY + 0.01, neckY - 0.012, y), flare = napeAt(c, theta, y) + (!o.lies && low > 0 && c.wears("top") ? topLayer(c) * low : 0);
      k.x += flare * cos(theta), k.z += flare * sin(theta);
      const double out0 = (k.x - p.x) * cos(theta) + (k.z - p.z) * sin(theta), own = smoothstep(-0.012, 0.004, out0) * smoothstep(0, 0.2, v) * (clear ? 0.5 : 1);
      p.x += (k.x - p.x) * own, p.z += (k.z - p.z) * own;
      const double s = 1 - o.curl * smoothstep(0.55, 1, v) * (outer ? 1 : 1.25);
      out.set((p.x + (nor.x / len) * gap) * s, y, cz + (p.z - cz + (nor.z / len) * gap) * s);
      if (o.lies && a > 90) lieOn(c, out, outer ? 0.007 : 0.001, false);
    },
    [&](const Vec3& p) { return o.rigid ? hd : hangSkin(c, p.y); },
    [&](const Vec3& p) { return Vec3(Vec3(p.x, 0, p.z - cz).multiplyScalar(outer ? 1 : -1)); });
}

Mat4 hair::stand(const Vec3& pos, const Vec3& up, const V3& scale, const Vec3& zHint) {
  const Vec3 y = up.clone().normalize();
  Vec3 x = Vec3().crossVectors(y, zHint);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
  x.normalize();
  const Vec3 z = Vec3().crossVectors(x, y);
  return Mat4().makeBasis(x, y, z).scale(Vec3(scale[0], scale[1], scale[2])).setPosition(pos);
}

double noseAt(Ctx& c, double y, double x) {
  const Tube& head = c.t.head;
  const body::FaceInfo f = body::faceInfo(c);
  Vec3 p, n;
  head.surf(head.m("nose"), FRONT, p, n);
  const double tip = f.nose.z - p.z;
  if (tip <= 1e-4) return 0;
  const double U = c.d.hh / 0.235;
  const double yTip = f.nose.y;
  const double yRoot = head.sOf(lerp(head.m("eyes"), head.m("brow"), 0.5));
  // (its foot on the lip; under the tip it is cut off by a surface that rises from there, and is full nearly to the foot)
  const double yBase = yTip - 0.05 * c.d.hh;
  const double k = y >= yTip ? clamp((y - yTip) / max(1e-5, yRoot - yTip), 0, 1.3) : clamp((yTip - y) / (yTip - yBase), 0, 1);
  const double out = y >= yTip ? (pow(1 - min(1, k), 1.1) + 0.04) * (1 - smoothstep(1, 1.3, k)) : 1 - pow(k, 2.4);
  const double wide = (y >= yTip ? lerp(0.0125, 0.008, pow(min(1, k), 0.7)) : 0.0135) * U * clamp(tip / (0.024 * U), 0.6, 1.5) * max(1, c.rig.params.noseWidth);
  // (a hooked nose stands furthest out half way up)
  const double hook = 0.0062 * U * max(0, c.rig.params.noseBridge) * exp(-pow(((y - c.d.chinY) / c.d.hh - 0.388) / 0.048, 2));
  return (tip * out + hook) * exp(-pow(abs(x) / wide, 2.2));
}

double lipsAt(Ctx& c, double y, double x) {
  const auto& P = c.rig.params;
  const double U = c.d.hh / 0.229, h = (y - c.d.chinY) / U - 0.0435;
  return (0.0025 + 0.003 * P.lips) * U * exp(-pow(h / (h < 0 ? 0.012 : 0.017), 2) - pow(abs(x) / (0.024 * P.mouthWidth * U), 4));
}

Pt onHead(Ctx& c, double t, double theta, double out) {
  Pt at;
  c.t.head.surf(t, theta, at.p, at.n);
  at.p.addScaledVector(at.n, out * c.d.hs);
  return at;
}

const Named<Str>& TUNES() {
  static const Named<Str> all{
    {"buzz", "line volume"},
    {"balding", "length volume locks mess"},
    {"short", "length volume line locks mess part"},
    {"tousled", "length volume line locks mess part fringe"},
    {"quiff", "length volume line locks mess"},
    {"spiky", "length volume line locks mess"},
    {"mohawk", "length line volume"},
    {"afro", "volume line"},
    {"ponytail", "length volume line locks mess tie"},
    {"wig", "length volume line locks"},
    {"bun", "volume line locks mess tie"},
    {"pigtails", "length volume line locks mess part tie"},
    {"sidelock", "length volume"},
    {"queue", "length volume line"},
    {"braid", "length volume line locks mess"},
    {"plaits", "length volume line locks mess part"},
    {"bob", "length volume locks mess wave:0 fringe"},
    {"nilewig", "length volume locks fringe"},
    {"long", "length volume line locks mess wave part"},
    {"undercut", "length volume line locks mess"},
    {"sidepart", "length volume line locks mess part"},
    {"flattop", "length line"},
    {"bowl", "length volume locks mess fringe"},
    {"pixie", "length volume line locks mess part fringe"},
    {"mullet", "length volume line locks mess wave"},
    {"curls", "length volume line locks"},
    {"ringlets", "length volume line locks mess wave part"},
    {"locs", "length volume line locks mess wave part"},
    {"cornrows", "length volume line locks"},
    {"puffs", "volume line locks mess part tie"},
    {"topknot", "volume line locks mess tie"},
    {"sideknot", "volume line locks mess"},
    {"halfup", "length volume line locks mess wave tie"},
    {"crownbraid", "volume line locks mess part"},
    {"chignon", "volume line locks mess part"},
    {"sidebraid", "length volume line locks mess part"},
    {"tonsure", "length volume line locks mess"},
    {"sidecut", "length volume line locks mess wave part"},
    {"beehive", "length volume line locks mess"},
    {"spacebuns", "volume line locks mess part tie"},
  };
  return all;
}

void hairPart(const Str& id, const Str& label, const Fn<Scalp(Ctx& c)>& scalp, const Fn<void(Ctx& c, const Scalp& s)>& extra, const Named<ChannelDef>& channels, const Fn<HairWarp(Ctx& c)>& warp, const PartDef& more) {
  SCALPS()[id] = scalp;
  PartDef def{.id = id, .slot = "hair", .filed = more.filed, .label = label, .channels = channels};
  // the sliders `TUNES` names for it, each with the base it may give after a colon
  if (const Str* names = TUNES().find(id)) {
    for (size_t from = 0; from < names->size();) {
      const size_t to = std::min(names->find(' ', from), names->size());
      const Str name = names->substr(from, to - from);
      const size_t colon = name.find(':');
      PartShape shape = HAIR_SHAPE.at(name.substr(0, colon));
      if (colon != Str::npos) shape.base = std::stoi(name.substr(colon + 1));
      def.shape[name.substr(0, colon)] = shape;
      from = to + 1;
    }
  }
  if (!more.about.empty()) def.about = more.about;
  if (more.walks) def.walks = more.walks;
  if (!more.frame.empty()) def.frame = more.frame;
  if (!more.keeps.empty()) def.keeps = more.keeps;
  if (!more.tags.empty()) def.tags = more.tags;
  if (!more.variants.empty()) def.variants = more.variants;
  if (!more.shape.empty()) def.shape = more.shape;
  if (!more.channels.empty()) def.channels = more.channels;
  if (more.hat) def.hat = more.hat;
  if (more.covers) def.covers = more.covers;
  if (more.themes) def.themes = more.themes;
  def.build = [=](Ctx& c) {
    const Scalp* worn = scalpOf(c);
    const Scalp s = worn ? *worn : finish(c, scalp(c));
    // (locks are parted by their own paint, `strand`. A lock is no fold of the one beside it, and what lies under them is
    // not black where a thinned build lets it through)
    c.m("main").ownShade = true;
    c.m("main").relief = 0.3;
    drawScalp(c, s, "main", warp ? warp(c) : HairWarp());
    groomed(c, [&] { if (extra) extra(c, s); }, tune(c, "mess"));
  };
  registerPart(std::move(def));
}

double hair::near(double theta, double centre, double width) { return 1 - smoothstep(0, width, abs(angDiff(theta, centre))); }

double side(Ctx& c) { return clamp(1 - tune(c, "part") * (tune(c, "part") > 0 ? 2 : 0), -1, 1) * (tune(c, "part") < 0 ? 1 - 0.6 * tune(c, "part") : 1); }

double bladeW(double f) { return pow(max(0, 1 - pow(f, 1.7)), 0.85); }

double puffs(double x, double y, double z) {
  const double ix = floor(x);
  const double iy = floor(y);
  const double iz = floor(z);
  double d1 = 9;
  double d2 = 9;
  for (int a = -1; a <= 1; a++)
    for (int b = -1; b <= 1; b++)
      for (int cc = -1; cc <= 1; cc++) {
        const double n = (ix + a) * 17.31 + (iy + b) * 41.77 + (iz + cc) * 73.13;
        const double d = hyp(ix + a + hash(n) - x, iy + b + hash(n + 5.3) - y, iz + cc + hash(n + 9.1) - z);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) d2 = d;
      }
  return smoothstep(0, 0.62, d2 - d1);
}

Scalp tiedScalp(Ctx& c) {
  return {
    .line = hairline(c, {.front = 0.775, .temple = 0.745, .burn = 0.5, .ear = 0.58, .behind = 0.4, .nape = 0.26}),
    .thick = [](double, double t) { return 0.009 + 0.005 * smoothstep(0.5, 0.9, t); },
  };
}

namespace {

/** (`comb`: to one tie, `one`, or to one for each of the roots) */
void combTo(Ctx& c, const Scalp& s, const List<V2>& roots, const V2* one, const List<V2>& tie, double h, const CombOpts& o) {
  const Tube& head = c.t.head;
  const double hs = c.d.hs;
  const Vec3 C(0, head.sOf(T(c, 0.62)), c.d.headZ);
  const auto dir = [&](const V2& at) { return Vec3(head.pos(clamp(at[0], 0.01, 0.995), at[1]).sub(C).normalize()); };
  const Vec3 to = one ? dir(*one) : Vec3();
  List<Vec3> tos, from, over;
  if (!one) for (const V2& at : tie) tos.push_back(dir(at));
  const auto at = [&](int i) -> const Vec3& { return one ? to : tos[i]; };
  for (const V2& root : roots) from.push_back(dir(root));
  const Vec3 crown = dir({T(c, 0.93), BACK});
  const int n = int(from.size());
  for (int i = 0; i < n; i++) over.push_back(from[i].clone().add(at(i)).multiplyScalar(0.6).addScaledVector(crown, 1.3 * smoothstep(1.1, 2.5, from[i].angleTo(at(i))) * (one || o.bumps ? 1 : 0)));
  const auto arc = [&](int i, double f) { return Vec3(from[i].clone().multiplyScalar(pow(1 - f, 2)).addScaledVector(over[i], 2 * f * (1 - f)).addScaledVector(at(i), f * f).normalize()); };
  const double R = 0.1;
  for (int i = 0; i < n; i++) {
    const double span = from[i].angleTo(at(i));
    if (span < 0.3) continue;
    const int i0 = max(0, i - 1), i1 = min(n - 1, i + 1), odd = i % 2;
    LockSpec k;
    k.h = h * (odd ? 0.75 : 1.05);
    k.root = 0.5;
    k.whole = o.bumps != 0;
    k.segs = o.bumps ? o.bumps * 2 : max(4, round(span * 4));
    k.tip = o.ends ? 0.004 : 0;
    k.way = [&](double f) {
      const Vec3 q = arc(i, f);
      // out along the way from the middle of the skull to its surface
      double out = R * hs, t = 0, th = 0;
      for (int k = 0; k < 5; k++) {
        t = clamp(head.tOf(C.y + q.y * out), 0.01, 0.995);
        th = atan2(q.z, q.x);
        out = head.pos(t, th).sub(C).length();
      }
      // (round the ear, not over it)
      return V2{max(t, min(0.97, s.line(th)) + 0.012), th};
    };
    // (the hairline is the shell's: a lock comes out of it from nothing)
    if (o.bumps) k.wide = [&](double f) { return o.w * (0.84 + 0.3 * abs(sin(f * o.bumps * PI))) * smoothstep(-0.02, 0.05, f); };
    else k.wide = [&](double f) { return (o.ends ? hangW(f, 3) / (0.55 + 0.45 * smoothstep(0, 0.18, f)) : 1) * clamp((0.62 * R * arc(i0, f).distanceTo(arc(i1, f))) / max(1, i1 - i0), 0.0045, (thinned(c) ? 0.04 : 0.021) * tune(c, "locks")) * (odd ? 0.92 : 1.12) * lerp(0.15, 1, smoothstep(0, 0.22, f)); };
    lock(c, s, k);
  }
}

}  // namespace

void comb(Ctx& c, const Scalp& s, const List<V2>& roots, const V2& tie, double h, const CombOpts& o) { combTo(c, s, roots, &tie, {}, h, o); }
void comb(Ctx& c, const Scalp& s, const List<V2>& roots, const List<V2>& tie, double h, const CombOpts& o) { combTo(c, s, roots, nullptr, tie, h, o); }

void slicked(Ctx& c, const Scalp& s, double tie) {
  const int n = toInt(round((thinned(c) ? 16 : 34) / tune(c, "locks")));
  List<V2> roots;
  for (int i = 0; i < n; i++) {
    const double th = BACK + ((i + 0.5) / n + 0.006 * sin(i * 2.7)) * PI * 2;
    roots.push_back({s.line(th) + 0.012, th});
  }
  // (between what goes over the crown and what goes round by the ears there would be a bare patch)
  for (const double sgn : {1, -1})
    for (int i = 0; i < (thinned(c) ? 2 : 4); i++) roots.push_back({s.line(FRONT - sgn * (50 + 9 * i) * DEG) + 0.045 + 0.012 * (i % 2), FRONT - sgn * (50 + 9 * i) * DEG});
  comb(c, s, roots, V2{T(c, tie), BACK}, 0.0052 * (0.4 + 0.6 * tune(c, "mess")));
}

void parted(Ctx& c, const Scalp& s, double tie, double a) {
  const int n = toInt(round((thinned(c) ? 9 : 17) / tune(c, "locks"))), m = thinned(c) ? 3 : 6;
  const double at = 22 * DEG * tune(c, "part"), h = 0.0052 * (0.4 + 0.6 * tune(c, "mess"));
  for (const double sgn : {1, -1}) {
    const auto side = [&](double k) { return FRONT - sgn * k; };
    List<V2> roots;
    // along the hairline from the brow to the nape, and back over the crown down the parting
    for (int i = 0; i < n; i++) {
      const double th = side(((i + 0.4) / n) * PI);
      roots.push_back({s.line(th) + 0.012, th});
    }
    for (int i = 0; i < m; i++) roots.push_back({T(c, 0.36 + (0.63 / m) * i), side(PI - 0.05)});
    for (int i = 0; i < m; i++) {
      const double t = 0.975 - (0.18 / m) * i;
      roots.push_back({T(c, t), side(0.05 / (0.25 + 4 * (1 - t))) - at * smoothstep(1, 0.9, t)});
    }
    comb(c, s, roots, V2{T(c, tie), side(PI / 2 + a)}, h);
  }
}

List<Vec3> hair::smooth(const List<Vec3>& pts, int sub) {
  List<Vec3> out;
  const int n = int(pts.size());
  for (int i = 0; i < n - 1; i++) {
    const Vec3& p0 = pts[max(i - 1, 0)];
    const Vec3& p1 = pts[i];
    const Vec3& p2 = pts[i + 1];
    const Vec3& p3 = pts[min(i + 2, n - 1)];
    for (int j = 0; j < sub; j++) {
      const double u = double(j) / sub;
      const double u2 = u * u;
      const double u3 = u2 * u;
      out.push_back(
        Vec3()
          .addScaledVector(p0, -0.5 * u3 + u2 - 0.5 * u)
          .addScaledVector(p1, 1.5 * u3 - 2.5 * u2 + 1)
          .addScaledVector(p2, -1.5 * u3 + 2 * u2 + 0.5 * u)
          .addScaledVector(p3, 0.5 * u3 - 0.5 * u2));
    }
  }
  out.push_back(pts[n - 1]);
  return out;
}

double tailW(double f) { return (0.5 + 0.5 * smoothstep(0, 0.22, f)) * pow(max(0, 1 - pow(f, 2.6)), 0.8); }

void tail(Ctx& c, const List<Vec3>& path, double r, const Vec3& fan, const SkinAt& skinAt, int count) {
  const List<Vec3> base = smooth(path, 2);
  const int n = int(base.size());
  for (int i = 0; i < count; i++) {
    const double u = count > 1 ? double(i) / (count - 1) - 0.5 : 0;
    const double cut = 1 - 0.22 * hash(i * 3.7 + 1) - (i % 2 ? 0.1 : 0);
    List<Vec3> C;
    List<Vec3> N;
    for (int j = 0; j < n; j++) {
      // shorter locks stop part-way down the path
      const double g = (double(j) / (n - 1)) * cut * (n - 1);
      const int j0 = min(toInt(floor(g)), n - 2);
      Vec3 p = base[j0].clone().lerp(base[j0 + 1], g - j0);
      const double f = double(j) / (n - 1);
      // (gathered at the tie, and round: the middle of it stands out behind, the sides fall back)
      p.addScaledVector(fan, u * r * lerp(0.35, 1.8, smoothstep(0, 0.4, f)));
      p.z -= ((i % 2 ? 0.35 : -0.1) + 0.5 - 2 * u * u) * r * smoothstep(0, 0.3, f);
      C.push_back(p);
      const Vec3 tan = base[min(j0 + 1, n - 1)].clone().sub(base[max(j0 - 1, 0)]).normalize();
      Vec3 up = Vec3().crossVectors(fan, tan);
      if (up.lengthSq() < 1e-6) up.set(0, 0, -1);
      N.push_back(up.normalize());
    }
    strand(c.m("main"), C, N, [&](double f) { return r * 0.9 * tailW(f); }, [&](double f) { return r * 0.74 * tailW(f); }, [&](const Vec3& p) { return skinAt(p); }, 1);
  }
}

void clearOf(Ctx& c, Vec3& p, double need) {
  const Tube& torso = c.t.torso;
  if (p.y > c.d.shoulderY + 0.085) return;
  Vec3 at, n;
  for (int k = 0; k < 4; k++) {
    torso.surf(torso.tOf(p.y), atan2(p.z, p.x), at, n);
    const double d = p.clone().sub(at).dot(n);
    if (d >= need) return;
    p.addScaledVector(n, need - d);
  }
}

namespace {
/** The most `wornOver` can be. */
constexpr double MOST_OVER = 0.056;
}  // namespace

Vec3 offBack(Ctx& c, Vec3 p, double off) {
  const Tube& torso = c.t.torso;
  const double y = p.y - 0.01;
  if (y > c.d.shoulderY + 0.05) return p;
  const Vec3 at = torso.pos(torso.tOf(y), BACK);
  const double k = smoothstep(c.d.shoulderY + 0.05, c.d.shoulderY + 0.01, y);
  const auto z = [&](double over) { return at.z - (over + off) * k + (y > c.d.shoulderY + 0.01 ? 0.004 : 0); };
  // (as in `lieOn`: what hangs clear of any coat does not ask which)
  if (p.z > z(MOST_OVER)) p.z = min(p.z, z(wornOver(c)));
  return p;
}

void knot(Ctx& c, const Vec3& p, const Vec3& n, double r, double high) {
  // (small as it is, it stays round in a thinned build)
  Sink& sink = c.m("main");
  const int g0 = int(sink.grids.size()) / 3;
  for (const int i : {2, 5, 8}) sink.frame.insert(sink.frame.end(), {g0, 0, i});
  for (const int i : {0, 3, 6, 9, 12, 15}) sink.frame.insert(sink.frame.end(), {g0, 1, i});
  ball(sink, stand(p, n, {r, r * high, r}), c.rigid(Head), {
    .rows = 10,
    .cols = 18,
    .warp = [](Vec3& q) {
      const double g = 1 + 0.07 * sin(3 * atan2(q.z, q.x) + 5 * q.y) * (1 - q.y * q.y);
      q.x *= g;
      q.z *= g;
    },
  });
}

void plait(Ctx& c, const List<Vec3>& path, double r, const Vec3& side, const SkinAt& skinAt, bool loose, const Str& channel) {
  List<Vec3> base = smooth(path, 3);
  // (a curve through a few points cuts the corner over the shoulder: each point of it is put clear of what is worn there)
  if (loose) for (Vec3& p : base) clearOf(c, p, 0.9 * wornOver(c) + 0.8 * r);
  const int n = int(base.size());
  Doubles run{0};
  for (int i = 1; i < n; i++) run.push_back(run[i - 1] + base[i].distanceTo(base[i - 1]));
  const double len = run[n - 1];
  // by length along the path, so the lobes are as long where the path's points are far apart
  const auto at = [&](double f) {
    const double g = clamp(f, 0, 1) * len;
    int i = 0;
    while (i < n - 2 && run[i + 1] < g) i++;
    return Vec3(base[i].clone().lerp(base[i + 1], (g - run[i]) / max(1e-6, run[i + 1] - run[i])));
  };
  const int N = max(5, toInt(round(len / (r * 1.0))));
  for (int i = 0; i < N; i++) {
    const double f = (i + 0.5) / N;
    const double rr = r * (1 - 0.34 * f);
    const Vec3 tan = at(f + 0.5 / N).sub(at(f - 0.5 / N)).normalize();
    const double sgn = i % 2 ? 1 : -1;
    const Vec3 q = at(f).addScaledVector(side, sgn * rr * 0.3);
    // each lobe leans across the plait towards the next
    const Vec3 up = tan.clone().multiplyScalar(-1).addScaledVector(side, -sgn * 0.62).normalize();
    ball(c.m(channel), stand(q, up, {rr * 0.74, (len / N) * 0.98, rr * 0.66}, side), skinAt, {.rows = 5, .cols = 8});
  }
  // (few triangles leave gaps between the lobes: a cord down the middle closes them)
  if (thinned(c)) {
    List<Vec3> cord;
    for (int i = 0; i < n; i++) if (i % 3 == 0 || i == n - 1) cord.push_back(base[i]);
    sweep(c.m(channel), cord, [&](double f) { return r * 0.85 * (1 - 0.34 * f); }, [&](const Vec3& p) { return skinAt(p); }, {.cols = 5});
  }
  if (!loose) return;
  const Vec3& end = base[n - 1];
  const Vec3 tan = end.clone().sub(base[n - 2]).normalize();
  ball(c.m("band"), stand(end, tan, {r * 0.62, r * 0.3, r * 0.6}), skinAt(end), {.rows = 5, .cols = 8});
  tail(c, {end, end.clone().addScaledVector(tan, r * 1.1), end.clone().addScaledVector(tan, r * 2.5)}, r * 0.5, side, skinAt(end), 3);
}

double wornOver(Ctx& c) { return (c.has("top", "armor") ? 0.034 : c.has("top", "outer") ? 0.026 : 0.014) + (c.has("cape") ? 0.022 : 0); }

// ---- long styles ----------------------------------------------------------------

Fn<double(double th, double t)> drapedThick(double base, const Fn<double(double a)>& gap, double a0) {
  return [=](double th, double t) {
    const double a = fromFront(th);
    const double low = lerp(base, gap(a) + 0.001, smoothstep(a0 - 16, a0, a));
    return lerp(low, base, smoothstep(0.62, 0.72, t));
  };
}

double swept(double th) { return smoothstep(10, 34, fromFront(th)); }

Fn<double(double a)> hair::gapOf(Ctx& c, const Fn<double(double a)>& gap) {
  return [&c, gap](double a) { return max(0.006, 0.004 + (gap(a) - 0.004) * tune(c, "volume")); };
}

double ends(double a) { return 0.6 * sin(a * 0.37 + 0.8) + 0.4 * sin(a * 0.71 + 2); }
double BOB_GAP(double a) { return lerp(0.008, 0.019, smoothstep(56, 82, a)); }
double LONG_GAP(double a) { return lerp(0.007, 0.017, smoothstep(50, 78, a)); }

CurtainOpts underHat(Ctx& c, CurtainOpts o) {
  if (flatTop(c)) o.gapTop = 0.011, o.join = T(c, 0.62) - 0.16;
  return o;
}

double hangW(double f, double cut) { return (0.55 + 0.45 * smoothstep(0, 0.18, f)) * pow(max(0, 1 - pow(f, cut)), 0.8); }

Fn<double(double a)> hair::fall(Ctx& c, double top, const Fn<double(double a)>& bottom, bool front) {
  const double len = tune(c, "length"), y0 = c.t.head.sOf(top), rest = c.d.shoulderY + 0.066, hipY = c.d.hipY;
  return [=](double a) {
    const double b = bottom(a), y = max(hipY + 0.05, y0 - (y0 - b) * len), held = max(y, min(b, rest));
    return a > 100 ? lerp(held, y, smoothstep(100, 124, a)) : front ? lerp(y, held, smoothstep(66, 76, a)) : held;
  };
}

void lieOn(Ctx& c, Vec3& p, double off, bool front) {
  const Tube& torso = c.t.torso;
  const double up = c.facet ? 0.045 : 0, k = smoothstep(c.d.shoulderY + 0.07 + up, c.d.shoulderY - 0.01 + up, p.y);
  if (k <= 0 || (front ? p.z < c.d.headZ : p.z > c.d.headZ + 0.02)) return;
  const double t = torso.tOf(p.y), sgn = front ? 1 : -1;
  const bool left = p.x > 0;
  double a = 0, b = PI / 2;
  Vec3 at;
  for (int i = 0; i < 7; i++) {
    const double m = (a + b) / 2;
    at = torso.pos(t, sgn * (left ? m : PI - m));
    if (abs(at.x) > abs(p.x)) a = m;
    else b = m;
  }
  // (hair that would clear the thickest coat asks nothing about the clothes, and is not drawn again with them)
  if (sgn * (at.z + sgn * (MOST_OVER + off) - p.z) <= 0) return;
  const double z = lerp(p.z, at.z + sgn * (wornOver(c) + off), k);
  p.z = front ? max(p.z, z) : min(p.z, z);
}

/** Brings a line that hangs out to one side, from its point `from` on, to where it goes over its own hollows, nearly straight. */
static void taut(List<Vec3>& C, double x, double z, int from) {
  const int n = int(C.size());
  Doubles out;
  for (const Vec3& p : C) out.push_back(p.x * x + p.z * z);
  for (int i = from; i < n - 1;) {
    // the point below that stands furthest out as seen from here, and what is between goes to the line there
    int to = i + 1;
    double best = -INF;
    for (int j = i + 1; j < n; j++) {
      const double s = (out[j] - out[i]) / max(1e-6, C[i].y - C[j].y);
      if (s > best) best = s, to = j;
    }
    for (int j = i + 1; j < to; j++) {
      const double more = 0.85 * (out[i] + best * (C[i].y - C[j].y) - out[j]);
      C[j].x += more * x, C[j].z += more * z;
    }
    i = to;
  }
}

void hangLock(Ctx& c, const Scalp& s, const HangSpec& o) {
  const Tube& head = c.t.head;
  const double hs = c.d.hs;
  const double cz = c.d.headZ;
  const int n = max(4, toInt(round(o.segs * c.detail)));
  const double h0 = (o.h ? *o.h : o.w * 0.4) * hs;
  const double y0 = head.sOf(T(c, o.t0));
  const double yTop = head.sOf(o.top);
  const bool flat = flatTop(c);
  const double join = T(c, 0.62) - 0.16;
  List<Vec3> C;
  List<Vec3> N;
  Doubles hh;
  Vec3 p, nor;
  // (of locks that are cut into flat sides no two bend at one height, or there would be lines across them all)
  const double apart = c.facet ? 0.8 * (hash(o.th * 3.1 + 5) - 0.5) : 0;
  for (int i = 0; i <= n; i++) {
    const double f = (i + (i && i < n ? apart : 0)) / n;
    // more of the length is spent where the lock turns over the skull
    const double y = lerp(y0, o.y1, pow(f, 1.25));
    const double tr = head.tOf(y);
    const double t = clamp(max(tr, o.hang), 0.01, 0.995);
    // (neighbours swing together, so waves lie in one another)
    const double swing = o.wave * sin(f * 11 + 2.2 * sin(o.th * 2)) * smoothstep(0.2, 0.5, f);
    const double th = (!o.th0 ? o.th : *o.th0 + angDiff(o.th, *o.th0) * smoothstep(0, 0.34, f)) + o.sway * f * f + swing / 0.09;
    const double a = fromFront(th);
    const bool chest = o.y1 < c.d.shoulderY + 0.06 && a < 80;
    head.surf(t, th, p, nor);
    const double lim = limitAt(c, t);
    const double hi = min(h0, lim * 0.42) * lockH(min(f, 0.6));
    // on the scalp
    const double lift = max(min(envAt(c, s, t, th) * lerp(0.4, 1, smoothstep(0, 0.3, f)) - hi * 0.9, lim - hi), 0.45 * hi + 0.001 * hs);
    const Vec3 on = p.clone().addScaledVector(nor, lift);
    // on the curtain
    double g = o.gap(a) * hs;
    if (flat) g = min(g, lerp(0.011 * hs, g, smoothstep(o.top, join, tr)));
    g += (o.out + 0.45 * o.wave * sin(f * 11 + 1.6 + 2.2 * sin(o.th * 2)) * smoothstep(0.35, 0.6, f)) * hs - hi * 0.3;
    const double len = either(hyp(nor.x, nor.z), 1);
    const double v = clamp((yTop - y) / max(1e-4, yTop - o.y1), 0, 1);
    const double sc = 1 - o.curl * smoothstep(0.55, 1, v);
    Vec3 m((p.x + (nor.x / len) * g) * sc, y, cz + (p.z - cz + (nor.z / len) * g) * sc);
    if (skulled(c) && a > 80) {
      // (under the back of the skull the neck stands further out than the head, and what hangs there lies on it: `curtain`)
      const Tube& neck = c.t.torso;
      const double y0 = neck.sOf(neck.m("neckBase", 0.01));
      const Vec3 at = neck.pos(neck.tOf(max(y, y0)), th);
      const double cs = cos(th), sn = sin(th);
      const double more = ((at.x + napeAt(c, th, y) * cs - p.x) * cs + (at.z + napeAt(c, th, y) * sn - p.z) * sn) * 0.5 * smoothstep(80, 105, a) * smoothstep(0, 0.2, v);
      if (more > 0) m.x += more * cs, m.z += more * sn;
    }
    // (over the shoulder it comes in towards the middle, onto the chest)
    if (chest) m.x *= 1 - 0.22 * smoothstep(c.d.chinY, c.d.shoulderY, y), lieOn(c, m, 0.6 * hi, true);
    else if (a > 96) lieOn(c, m, 0.009 + g - o.gap(a) * hs + 0.6 * hi, false);
    const double k = smoothstep(o.top + 0.05, o.top - 0.05, tr);
    C.push_back(on.clone().lerp(m, k));
    N.push_back(nor.clone().lerp(Vec3(nor.x / len, 0, nor.z / len), k).normalize());
    hh.push_back(hi);
  }
  // (hair does not go into the hollow of the neck, but hangs from the skull to the shoulder blades)
  if (c.facet) taut(C, cos(o.th), sin(o.th), int(std::find_if(C.begin(), C.end(), [&](const Vec3& p) { return p.y < yTop; }) - C.begin()));
  if (o.coil) {
    // (it starts to wind once it is clear of the crown)
    List<Vec3> D;
    for (int i = 0; i <= n; i++) D.push_back(C[min(i + 1, n)].clone().sub(C[max(i - 1, 0)]).normalize());
    for (int i = 0; i <= n; i++) {
      Vec3& p = C[i];
      // (and out from under a hat)
      const double f = double(i) / n, a = f * o.turns * PI * 2 + o.th * 5, r = o.coil * hs * smoothstep(0.18, 0.4, f) * (flat || bandOf(c) ? smoothstep(yTop - 0.01 * hs, yTop - 0.05 * hs, p.y) : 1);
      const Vec3 side = Vec3().crossVectors(D[i], N[i]).normalize();
      const Vec3 up = N[i].clone().multiplyScalar(cos(a)).addScaledVector(side, sin(a));
      p.addScaledVector(up, r).addScaledVector(N[i], r * 0.5);
      N[i].lerp(up, smoothstep(0.18, 0.4, f)).normalize();
    }
  }
  const auto skin = [&c](const Vec3& p) { return hangSkin(c, p.y); };
  if (guides && !o.rope && !o.coil) {
    guides->push_back({.C = C, .N = N, .w = o.w * hs, .h = hh, .tuft = 0, .cut = 1, .hangs = true, .skin = skin});
    return;
  }
  if (o.rope && !o.coil && c.combed) {
    // (a matted cord, lumpy, not a lock with a light down its back)
    Sink& sink = c.m("main");
    const double k = 40 * hash(o.th * 9.7);
    sink.combed = false;
    strand(sink, C, N, [&](double f) { return o.w * hs * hangW(f, o.cut) * (0.9 + 0.2 * hash(round(f * n) + k)); }, [&](double f, int i) { return hh[i] * (0.88 + 0.24 * hash(round(f * n) + k + 7)); }, skin, 1);
    sink.combed = true;
    return;
  }
  strand(c.m("main"), C, N, [&](double f) { return o.w * hs * hangW(f, o.cut); }, [&](double f, int i) { return hh[i] * (f > 0.6 ? hangW(f, o.cut) / hangW(0.6, o.cut) : 1); }, skin, o.rope ? 1 : 0.45, thinned(c) && !o.rope && !o.coil);
}

void hangRing(Ctx& c, const Scalp& s, double many, double a0, const HangSpec& spec, const Fn<double(double a)>& bottom, double uneven, bool part) {
  const double hs = c.d.hs;
  HangSpec o = spec;
  if (thinned(c)) many = ceil(many * 0.55), o.w = o.w * 1.75;
  const double size = tune(c, "locks"), mess = tune(c, "mess");
  const int count = max(8, toInt(round(many / size)));
  const double waves = tune(c, "wave");
  const PartDef* worn = c.wears("hair");
  const PartShape* wave = worn ? worn->shape.find("wave") : nullptr;
  o.w = o.w * size, o.wave = o.wave + 0.0055 * (waves - (wave ? wave->base : 1)), uneven *= mess;
  for (int i = 0; i < count; i++) {
    const double u = (i + 0.5) / count;
    const double sa = lerp(a0, 360 - a0, u) + (120.0 / count) * (hash(i * 5.1 + 2) - 0.5);
    const double th = FRONT - sa * DEG;
    const double a = fromFront(th);
    const int odd = i % 2;
    const double k = smoothstep(a0, 125, a);
    HangSpec l = o;
    l.th = th;
    if (part) l.th0 = FRONT - (sign(180 - sa) * lerp(9, a, k) + 25 * tune(c, "part") * (1 - k)) * DEG;
    else l.th0 = std::nullopt;
    l.sway = (hash(i * 2.3 + 7) - 0.5) * 0.1 * mess;
    l.t0 = part ? lerp(0.82, 0.975, smoothstep(0, 0.6, k)) - 0.02 * odd : 0.95 - 0.05 * odd;
    l.y1 = bottom(a) - uneven * hash(i * 9.7 + 4) * hs;
    l.out = 0.0035 * odd + 0.006 * max(0, mess - 1) * hash(i * 6.1);
    l.w = o.w * (0.9 + 0.25 * hash(i * 3.3 + 1));
    hangLock(c, s, l);
  }
}

namespace {

void bring() {
  using hair::near;

  // ---- cropped styles ----------------------------------------------------------

  hairPart("buzz", "Buzz cut", [](Ctx& c) {
    return Scalp{
      .line = hairline(c, {.front = 0.775, .temple = 0.75, .burn = 0.5, .ear = 0.58, .behind = 0.36, .nape = 0.22}),
      .thick = [] { return 0.0045; },
      .inner = 1,
      .cols = 72,
      .fringe = 0.003,
    };
  });

  hairPart(
    "balding",
    "Balding",
    [](Ctx& c) {
      return Scalp{
        // a bare crown: what is left runs from temple to temple round the back
        .line = hairline(c, {.front = 0.9, .temple = 0.86, .burn = 0.5, .ear = 0.58, .behind = 0.36, .nape = 0.22}),
        .thick = [](double, double t) { return 0.009 + 0.004 * smoothstep(0.7, 0.5, t); },
        .inner = 0.8,
        .fringe = 0.004,
        .top = [](double th) { return lerp(0.6, 0.8, smoothstep(62, 94, fromFront(th))); },
        .bare = 66,
      };
    },
    [](Ctx& c, const Scalp& s) {
      cover(c, s, {{.t = 0.77, .n = 18, .len = 0.26, .w = 0.0165, .h = 0.005}, {.t = 0.65, .n = 18, .len = 0.26, .w = 0.015, .h = 0.005, .phase = 0.5}, {.t = 0.53, .n = 17, .len = 0.25, .w = 0.014, .h = 0.0045}, {.t = 0.42, .n = 15, .len = 0.22, .w = 0.013, .h = 0.004, .phase = 0.5}}, [](LockSpec& o, double a) {
        if (a < 74 + 16 * smoothstep(0.6, 0.75, o.t0)) return false;
        o.tip = 0.003;
        return true;
      });
    });

  hairPart(
    "short",
    "Short",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.76, .temple = 0.735, .burn = 0.47, .ear = 0.58, .behind = 0.34, .nape = 0.2}),
        // fuller on top, with a soft side part
        .thick = [&c](double th, double t) { return 0.011 + 0.014 * smoothstep(0.55, 0.88, t) + 0.007 * near(th, FRONT - 0.5 * side(c), 1.4) * smoothstep(0.7, 0.85, t); },
      };
    },
    [](Ctx& c, const Scalp& s) {
      cover(c, s, CROP, [&](LockSpec& o, double a, double, int li) {
        const double way = side(c);
        if (li == 0) o.th1 += 0.55 * way;
        if (li == 1) {
          // the fringe is brushed to one side and its ends lift off the forehead
          const double fr = 1 - smoothstep(30, 75, a);
          o.th1 += 0.34 * fr * way;
          o.t1 -= 0.02 * fr;
          o.tip = 0.009 * fr;
          o.arch = 0.005 * fr;
        }
        if (li >= 2) o.tip = 0.004;
        return true;
      });
    });

  hairPart(
    "quiff",
    "Quiff",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.765, .temple = 0.74, .burn = 0.5, .ear = 0.58, .behind = 0.36, .nape = 0.22}),
        .thick = [&c](double th, double t) { return 0.01 + 0.01 * smoothstep(0.62, 0.9, t) + 0.036 * near(th, FRONT, 1.5) * smoothstep(0.7, 0.82, t) * (1 - 0.75 * smoothstep(0.9, 1, t)) * tune(c, "length"); },
        .inner = 0.8,
      };
    },
    [](Ctx& c, const Scalp& s) {
      cover(c, s, CROP, [](LockSpec& o, double a, double sa, int li) {
        // the quiff takes the front
        if (li <= 1 && a < 62) return false;
        if (li == 0) o.th1 += 0.3;
        // the sides are slicked back
        if (li == 2 && a < 112) {
          o.th1 = o.th0 + sign(sa) * 0.6;
          o.t1 = max(o.t1, o.t0 - 0.1);
        }
        if (li >= 3) o.tip = 0.004;
        return true;
      });
      // locks rising from the hairline and thrown back over the top
      for (int i = 0; i < 7; i++) {
        const double sa = lerp(-52, 52, double(i) / 6);
        const double mid = 1 - abs(sa) / 52;
        const double th = FRONT + sa * DEG;
        lock(c, s, {.t0 = 0.775 - 0.012 * (1 - mid), .th0 = th, .t1 = 0.975, .th1 = th + sa * DEG * 0.25, .w = 0.029, .h = 0.012, .root = 0.8, .tip = (0.012 + 0.012 * mid * hash(i + 5)) * pow(tune(c, "length"), 2), .arch = 0.002, .segs = 7});
      }
    },
    HAIR,
    [](Ctx& c) -> HairWarp {
      return [&c](Vec3& p, double, double th, double t) {
        if (flatTop(c)) return;
        // sweep the front up and back
        const double q = near(th, FRONT, 1.3) * smoothstep(0.72, 0.86, t) * (1 - smoothstep(0.94, 1, t));
        p.y += q * 0.014 * c.d.hs;
        p.z -= q * 0.006 * c.d.hs;
      };
    });

  hairPart(
    "spiky",
    "Spiky",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.75, .temple = 0.73, .burn = 0.5, .ear = 0.58, .behind = 0.34, .nape = 0.21}),
        .thick = [](double, double t) { return 0.01 + 0.009 * smoothstep(0.6, 0.9, t); },
        .inner = 0.8,
      };
    },
    [](Ctx& c, const Scalp& s) {
      int k = 1;
      cover(
        c,
        s,
        {
          {.t = 0.96, .n = 7, .len = 0.1, .w = 0.02, .h = 0.01},
          {.t = 0.895, .n = 13, .len = 0.1, .w = 0.019, .h = 0.01, .phase = 0.5},
          {.t = 0.815, .n = 18, .len = 0.1, .w = 0.018, .h = 0.009, .over = 0},
          {.t = 0.71, .n = 19, .len = 0.14, .w = 0.016, .h = 0.008, .phase = 0.5},
          {.t = 0.6, .n = 18, .len = 0.24, .w = 0.014, .h = 0.005},
          {.t = 0.46, .n = 16, .len = 0.24, .w = 0.013, .h = 0.0045, .phase = 0.5},
        },
        [&](LockSpec& o, double a, double, int li) {
          if (li <= 3) {
            // tufts: rooted where they stand, out and up, each its own length and leaning its own way
            // (behind, the lower ones lie down)
            if (li == 3 && a < 60) return false;
            if (li == 3 && a > 105) {
              o.tip = 0.008;
              return true;
            }
            const double up = li == 3 ? 0.5 : li == 2 ? lerp(1, 0.4, smoothstep(80, 130, a)) : 1;
            const double r = hash(k++), r2 = hash(k * 3.1) - 0.5;
            o.t1 = o.t0 + 0.045;
            o.t0 -= 0.05;
            o.th1 = o.th0 + 0.5 * r2 * tune(c, "mess");
            o.bow = -0.12 * r2;
            o.root = 0.7;
            const double tall = pow(tune(c, "length"), 1.5);
            o.tip = (0.016 + 0.024 * r) * up * tall;
            o.drop = -(0.012 + 0.014 * hash(k * 1.9)) * up * tall;
            o.segs = 5;
          } else o.tip = 0.006;
          return true;
        });
    });

  // ---- styles that stand up ------------------------------------------------------

  hairPart(
    "mohawk",
    "Mohawk",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.775, .temple = 0.75, .burn = 0.52, .ear = 0.58, .behind = 0.38, .nape = 0.24}),
        .thick = [&c](double th, double t) { return 0.004 + (flatTop(c) ? 0.004 * near(th, FRONT, 0.5) + 0.004 * near(th, BACK, 0.5) : 0) * smoothstep(0.3, 0.6, t); },
        .inner = 1,
        .cols = 72,
        .fringe = 0.003,
      };
    },
    [](Ctx& c, const Scalp&) {
      if (flatTop(c)) return;
      // a fan of blades along the midline, tallest over the crown
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Vec3 X(1, 0, 0);
      const int N = 17;
      for (int i = 0; i < N; i++) {
        const double s = double(i) / (N - 1);
        const bool front = s < 0.36;
        const double t = front ? lerp(0.8, 1, s / 0.36) : lerp(1, 0.46, (s - 0.36) / 0.64);
        // none where a crown sits
        if (standAt(c, T(c, t)) < 0.5) continue;
        Vec3 p, n;
        c.t.head.surf(T(c, t), front ? FRONT : BACK, p, n);
        const double h = (0.05 + 0.05 * sin(PI * clamp(s * 0.85 + 0.16, 0, 1))) * (0.9 + 0.2 * hash(i + 3)) * hs * tune(c, "length");
        // each blade leans back and hooks a little at its tip
        const Vec3 dir = n.clone().add(Vec3(0, 0.2, -0.4)).normalize();
        const Vec3 base = p.clone().addScaledVector(n, -0.008 * hs);
        List<Vec3> C;
        for (int j = 0; j <= 5; j++) {
          const double f = double(j) / 5;
          C.push_back(base.clone().addScaledVector(dir, h * f).add(Vec3(0, -0.1 * h * f * f, -0.22 * h * f * f)));
        }
        strand(c.m("main"), C, List<Vec3>(C.size(), X), [&](double f) { return 0.027 * hs * bladeW(f); }, [&](double f) { return (0.0125 + 0.003 * (i % 2)) * hs * tune(c, "volume") * (0.45 + 0.55 * bladeW(f)) * (f < 1 ? 1 : 0); }, hd, 1);
      }
    });

  hairPart("afro", "Afro", [](Ctx& c) {
    // a ball of hair around the head, opened at the face, its surface in puffs
    const Tube* head = &c.t.head;
    const double hs = c.d.hs;
    const Vec3 centre(0, head->sOf(T(c, 0.6)), c.d.headZ - 0.012 * hs);
    const double R = (0.112 + 0.028 * tune(c, "volume")) * hs;
    return Scalp{
      .line = hairline(c, {.front = 0.71, .temple = 0.66, .burn = 0.44, .ear = 0.36, .behind = 0.28, .nape = 0.22, .overEars = true}),
      .thick = [=, &c](double th, double t, double k) {
        Vec3 P, N;
        head->surf(t, th, P, N);
        P.sub(centre);
        const double b = P.dot(N);
        const double d = -b + sqrt(max(0, b * b - (P.lengthSq() - R * R)));
        const double full = max(0, d / hs - 0.016) / (R > 0 ? tune(c, "volume") : 1) * smoothstep(-0.05, 0.22, k);
        P.addScaledVector(N, d).multiplyScalar(4.6 / R);
        const double puff = (puffs(P.x + 3.1, P.y + 1.7, P.z + 5.3) - 0.5) * 0.0145 * smoothstep(0, 0.12, k) * clamp(full / 0.02, 0, 1);
        return 0.016 + full + puff;
      },
      .lip = 0.09,
      .rows = 26,
      .cols = 100,
      .fringe = 0.004,
    };
  }, [](Ctx& c, const Scalp&) { frizz(c, 0, 4200, 0.0036, 0.011); });

  // ---- tied back -----------------------------------------------------------------

  hairPart(
    "ponytail",
    "Ponytail",
    tiedScalp,
    [](Ctx& c, const Scalp& s) {
      const double hs = c.d.hs;
      const Opt<double> hatLine = c.hatLine();
      const double high = 0.72 + 0.16 * tune(c, "tie") * (tune(c, "tie") < 0 ? 1.6 : 1), t0 = hatLine ? min(high, *hatLine - 0.14) : high;
      slicked(c, s, t0);
      if (c.hoodUp()) return;
      const auto [p, n] = onHead(c, T(c, t0), BACK, 0);
      const double long_ = tune(c, "length");
      List<Vec3> pts;
      for (const auto& [x, y, z] : {
        V3{0, 0, 0.012},
        V3{0, 0.01, -0.024},
        V3{0, 0.002, -0.05},
        V3{0, -0.04, -0.066},
        V3{0, -0.1, -0.066},
        V3{0, -0.165, -0.058},
        V3{0, -0.225, -0.046},
      }) pts.push_back(offBack(c, Vec3(p.x + x * hs, p.y + (y < 0 ? y * long_ : y) * hs, p.z + z * hs), 0.012 * hs));
      tail(c, pts, 0.027 * hs * (0.4 + 0.6 * tune(c, "volume")), Vec3(1, 0, 0), tailSkin(c, pts[1]), 4);
      ball(c.m("band"), stand(pts[1].clone().lerp(pts[2], 0.3), n.clone().add(Vec3(0, 0.3, 0)), {0.018 * hs, 0.009 * hs, 0.018 * hs}), c.rigid(Head), {.rows = 6, .cols = 10});
    },
    HAIR_BAND);

  hairPart(
    "wig",
    "Powdered wig",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.79, .temple = 0.76, .burn = 0.5, .ear = 0.58, .behind = 0.4, .nape = 0.26}),
        .thick = [](double, double t) { return 0.013 + 0.006 * smoothstep(0.5, 0.9, t); },
      };
    },
    [](Ctx& c, const Scalp& s) {
      const double hs = c.d.hs, t0 = 0.4;
      const Skin& hd = c.rigid(Head);
      slicked(c, s, t0);
      if (c.hoodUp()) return;
      // two rolls of curl over each ear, one above the other, lying front to back (a hat sits down on the upper pair)
      const auto curl = [](Vec3& q) {
        const double g = 1 + 0.1 * sin(8 * q.z + 2 * atan2(q.y, q.x));
        q.x *= g, q.y *= g;
      };
      for (const double a : {-0.15, PI + 0.15}) {
        for (const auto& [t, r, len] : {V3{0.61, 0.021, 0.046}, V3{0.47, 0.025, 0.052}}) {
          const Opt<double> hatLine = c.hatLine();
          if (hatLine && T(c, t) > *hatLine - 0.08) continue;
          const auto [p, n] = onHead(c, T(c, t), a, 0.012);
          ball(c.m("main"), stand(p, n, {r * hs, r * 0.9 * hs, len * hs}), hd, {.rows = 8, .cols = 12, .warp = curl});
        }
      }
      // the queue down the neck, tied with a black bow
      const auto [p, n] = onHead(c, T(c, t0), BACK, 0);
      List<Vec3> pts;
      for (const auto& [x, y, z] : {V3{0, 0, 0.01}, V3{0, -0.012, -0.022}, V3{0, -0.05, -0.036}, V3{0, -0.11, -0.04}, V3{0, -0.165, -0.034}})
        pts.push_back(offBack(c, Vec3(p.x + x * hs, p.y + (y < -0.02 ? -0.02 + (y + 0.02) * tune(c, "length") : y) * hs, p.z + z * hs), 0.008 * hs));
      const auto swung = tailSkin(c, pts[1]);
      tail(c, pts, 0.017 * hs, Vec3(1, 0, 0), swung, 3);
      const Vec3 k = pts[1].clone().lerp(pts[2], 0.25).addScaledVector(n, 0.012 * hs), up = n.clone().add(Vec3(0, 0.2, 0));
      for (const double sx : {1, -1}) ball(c.m("band"), stand(k.clone().add(Vec3(sx * 0.03 * hs, 0, 0)), up, {0.03 * hs, 0.007 * hs, 0.019 * hs}), hd, {.rows = 5, .cols = 8});
      ball(c.m("band"), stand(k, up, {0.009 * hs, 0.009 * hs, 0.009 * hs}), hd, {.rows = 5, .cols = 8});
      for (const double sx : {1, -1}) {
        List<Vec3> end;
        for (const double f : {0.0, 0.5, 1.0}) end.push_back(k.clone().add(Vec3(sx * 0.012 * hs * (0.4 + f), -0.05 * hs * f, -0.004 * hs * f)));
        strand(c.m("band"), end, {n, n, n}, [&] { return 0.007 * hs; }, [&] { return 0.0015 * hs; }, swung, 1);
      }
    },
    {{"main", {.label = "Wig", .color = "#e8e4d8", .kind = "hair"}}, {"band", {.label = "Ribbon", .color = "#1c1c22", .kind = "cloth"}}},
    {},
    {.filed = filed("sail-wasteland")});

  hairPart(
    "bun",
    "Bun",
    tiedScalp,
    [](Ctx& c, const Scalp& s) {
      const double hs = c.d.hs;
      // a top knot, or a low bun when a hat needs the top of the head
      const Opt<double> hatLine = c.hatLine();
      const bool low = hatLine.has_value();
      const double at = 0.9 + 0.44 * min(0, tune(c, "tie")) + 0.05 * max(0, tune(c, "tie"));
      slicked(c, s, low ? 0.46 : at);
      if (c.hoodUp()) return;
      const auto [p, n] = low ? onHead(c, min(T(c, 0.46), *hatLine - 0.2), BACK, 0.022) : onHead(c, T(c, at), BACK, 0.02);
      const double r = (low ? 0.03 : c.facet ? 0.046 : 0.037) * hs * (0.5 + 0.5 * tune(c, "volume"));
      if (c.facet) wisps(c, s);
      // wound round: grooves spiral over the knot
      knot(c, p, n, r);
      const Vec3 base = p.clone().addScaledVector(n, -r * 0.62);
      ball(c.m("band"), stand(base, n, {r * 0.72, r * 0.3, r * 0.72}), c.rigid(Head), {.rows = 5, .cols = 12});
      // loose ends stick out of it
      const Vec3 side = Vec3().crossVectors(n, Vec3(1, 0, 0)).normalize();
      for (const auto& [sx, sy, len] : {V3{0.95, 0.2, 1.4}, V3{-0.9, 0.3, 1.25}}) {
        const Vec3 dir = Vec3(sx, 0, 0).addScaledVector(n, sy).addScaledVector(side, -0.35).normalize();
        List<Vec3> C;
        for (const double f : {0.6, 0.85, 1.1, len}) C.push_back(p.clone().addScaledVector(dir, r * f).addScaledVector(n, -0.5 * r * (f - 0.6) * f));
        strand(c.m("main"), C, List<Vec3>(C.size(), n), [&](double f) { return r * 0.26 * bladeW(f); }, [&](double f) { return r * 0.2 * bladeW(f); }, c.rigid(Head), 1);
      }
    },
    HAIR_BAND);

  hairPart(
    "pigtails",
    "Pigtails",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.765, .temple = 0.72, .burn = 0.48, .ear = 0.58, .behind = 0.36, .nape = 0.24}, 22 * tune(c, "part")),
        // centre parting: a little dip along the midline at the front
        .thick = [](double th, double t) { return 0.011 + 0.007 * smoothstep(0.5, 0.85, t) * (1 - 0.5 * near(th, FRONT, 0.22) * smoothstep(0.7, 0.8, t)); },
      };
    },
    [](Ctx& c, const Scalp& s) {
      const double hs = c.d.hs;
      const Dims& d = c.d;
      // parted in the middle and drawn down and back to the ties
      const Opt<double> hatLine = c.hatLine();
      const double high = 0.63 + 0.17 * tune(c, "tie"), t0 = hatLine ? min(high, *hatLine - 0.14) : high;
      parted(c, s, t0, 14 * DEG);
      if (c.hoodUp()) return;
      for (const double sgn : {1, -1}) {
        const Vec3 p = onHead(c, T(c, t0), sgn > 0 ? -14 * DEG : 194 * DEG, 0).p;
        // stop above the shoulder, however short the neck is
        const double drop = clamp(p.y - (d.shoulderY + 0.075), 0.03 * hs, 0.15 * hs * tune(c, "length")) / hs;
        List<Vec3> pts;
        for (const auto& [x, y, z] : {
          V3{-0.01, 0, 0},
          V3{0.026, 0.008, -0.004},
          V3{0.05, -0.008, -0.009},
          V3{0.062, -0.4 * drop, -0.013},
          V3{0.06, -0.75 * drop, -0.013},
          V3{0.05, -drop, -0.01},
        }) pts.push_back(Vec3(p.x + sgn * x * hs, p.y + y * hs, p.z + z * hs));
        tail(c, pts, 0.022 * hs * (0.4 + 0.6 * tune(c, "volume")), Vec3(0, 0, 1), tailSkin(c, pts[1], sgn), 3);
        ball(c.m("band"), stand(pts[1].clone().lerp(pts[2], 0.25), Vec3(sgn, -0.25, 0), {0.016 * hs, 0.008 * hs, 0.016 * hs}), c.rigid(Head), {.rows = 6, .cols = 10});
      }
    },
    HAIR_BAND);

  hairPart(
    "braid",
    "Braid",
    tiedScalp,
    [](Ctx& c, const Scalp& s) {
      const double hs = c.d.hs;
      const Dims& d = c.d;
      const Tube& torso = c.t.torso;
      slicked(c, s, 0.42);
      if (c.hoodUp()) return;
      const Vec3 p = onHead(c, min(T(c, 0.4), c.hatLine().value_or(1) - 0.2), BACK, 0.012).p;
      const double r = 0.021 * hs * (0.45 + 0.55 * tune(c, "volume"));
      // it hangs plumb from the nape, and lies on the back where the shoulder blades push it out
      const double yEnd = max(d.hipY + 0.14, p.y - (p.y - min(p.y - 0.12, d.chestY + 0.005)) * tune(c, "length"));
      List<Vec3> pts{p.clone().add(Vec3(0, 0.004, 0.012 * hs)), p.clone().add(Vec3(0, -0.012 * hs, -0.012 * hs))};
      double z = pts[1].z;
      const double y0 = pts[1].y;
      for (int i = 1; i <= 7; i++) {
        const double y = lerp(y0, yEnd, double(i) / 7);
        if (y < d.shoulderY + 0.03) z = min(z, torso.pos(torso.tOf(y), BACK).z - wornOver(c) - r * 0.6);
        pts.push_back(Vec3(0.006 * hs * sin(i * 1.3), y, z));
      }
      plait(c, pts, r, Vec3(1, 0, 0), tailSkin(c, pts[1]));
    },
    HAIR_BAND);

  hairPart(
    "plaits",
    "Two plaits",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.765, .temple = 0.72, .burn = 0.48, .ear = 0.58, .behind = 0.36, .nape = 0.24}, 22 * tune(c, "part")),
        // centre parting: a little dip along the midline at the front
        .thick = [](double th, double t) { return 0.011 + 0.006 * smoothstep(0.5, 0.85, t) * (1 - 0.5 * near(th, FRONT, 0.22) * smoothstep(0.7, 0.8, t)); },
      };
    },
    [](Ctx& c, const Scalp& s) {
      const double hs = c.d.hs;
      const Dims& d = c.d;
      const Tube& torso = c.t.torso;
      // parted in the middle and drawn down behind the ears
      parted(c, s, 0.4, 22 * DEG);
      if (c.hoodUp()) return;
      const double t0 = min(T(c, 0.38), c.hatLine().value_or(1) - 0.2);
      const double r = 0.017 * hs * (0.45 + 0.55 * tune(c, "volume"));
      const double yEnd = max(d.hipY + 0.16, d.shoulderY - (d.shoulderY - d.chestY - 0.05) * pow(tune(c, "length"), 1.4));
      for (const double sgn : {1, -1}) {
        // from behind each ear, forward over the collarbone and down the breast
        const Vec3 p = onHead(c, t0, sgn > 0 ? -22 * DEG : 202 * DEG, 0.008).p;
        List<Vec3> pts{p.clone().add(Vec3(-sgn * 0.004, 0.004, -0.004)), p.clone().add(Vec3(sgn * 0.004 * hs, -0.02 * hs, 0.004 * hs))};
        const double y0 = min(pts[1].y - 0.015, d.shoulderY + 0.07);
        List<Vec3> low;
        for (int i = 3; i <= 8; i++) {
          // down the breast, and from wherever that pushes it out nearly plumb: it falls back a little to the belly
          const double y = lerp(y0, yEnd, pow(double(i) / 8, 1.25));
          Vec3 q, n;
          torso.surf(torso.tOf(y), FRONT - sgn * lerp(1.35, 0.5, smoothstep(0, 0.4, double(i) / 8)), q, n);
          q.addScaledVector(n, wornOver(c) + r * 0.6);
          low.push_back(Vec3(q.x, y, low.empty() ? q.z : max(q.z, low.back().z - 0.2 * (low.back().y - y))));
        }
        // from the head to there in one slack line: down from its own weight, then over the shoulder (which `plait` keeps it clear of)
        const Vec3 from = pts[1], to = low[0], ease(lerp(from.x, to.x, 0.55), lerp(y0, to.y, 0.35), lerp(from.z, to.z, 0.3));
        for (int i = 1; i < 6; i++) pts.push_back(from.clone().lerp(ease, i / 6.0).lerp(ease.clone().lerp(to, i / 6.0), i / 6.0));
        pts.insert(pts.end(), low.begin(), low.end());
        plait(c, pts, r, Vec3(1, 0, 0), [&](const Vec3& q) { return hangSkin(c, q.y); });
      }
    },
    HAIR_BAND);

  // ---- long styles ----------------------------------------------------------------

  hairPart(
    "bob",
    "Bob",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.66 - 0.13 * (tune(c, "fringe") - 1), .temple = 0.64 - 0.05 * (tune(c, "fringe") - 1), .burn = 0.56, .ear = 0.56, .behind = 0.56, .nape = 0.56, .overEars = true}),
        .thick = drapedThick(0.017, BOB_GAP, 56),
        .curtain = Scalp::Curtain{.a0 = 56, .top = 0.6, .gap = 0.027},
      };
    },
    [](Ctx& c, const Scalp& s) {
      const Dims& d = c.d;
      // a heavy fringe, cut in points over the brows
      for (int i = 0; i < 12; i++) {
        const double sa = lerp(-57, 57, double(i) / 11) + 3 * (hash(i + 2) - 0.5);
        lock(c, s, {
          .t0 = 0.95,
          .th0 = FRONT + sa * 0.7 * DEG,
          .t1 = 0.612 - 0.13 * (tune(c, "fringe") - 1) + 0.03 * tune(c, "mess") * hash(i * 3 + 1) + 0.02 * (abs(sa) / 56),
          .th1 = FRONT + sa * DEG,
          .w = 0.0165,
          .h = 0.006,
          .root = 0.5,
          .tip = 0.004,
          .segs = 7,
          .wide = [](double f) { return 0.0165 * hangW(f, 7); },
        });
      }
      if (c.hoodUp()) return;
      const double bottom = max(d.chinY + 0.012 * d.hs, d.shoulderY + 0.07);
      const auto edge = hair::fall(c, T(c, 0.62), [=, hs = d.hs](double a) { return bottom + 0.012 * hs * (1 - smoothstep(56, 100, a)); });
      curtain(c, "main", underHat(c, {
        .a0 = 56,
        .top = T(c, 0.62),
        .bottom = [&](double a) { return edge(a) + 0.007 * d.hs + 0.002 * d.hs * ends(a); },
        .gap = gapOf(c, BOB_GAP),
        .thick = 0.02,
        .hang = T(c, 0.5),
        .curl = 0.13,
        .rows = 6,
        .cols = 36,
        .lies = true,
      }));
      hangRing(c, s, 30, 55, {.w = 0.0165, .h = 0.006, .gap = gapOf(c, BOB_GAP), .top = T(c, 0.62), .hang = T(c, 0.5), .curl = 0.13, .segs = 9, .cut = 14}, edge, 0.007);
    });

  hairPart(
    "nilewig",
    "Braided wig",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.68 - 0.11 * (tune(c, "fringe") - 1), .temple = 0.66 - 0.05 * (tune(c, "fringe") - 1), .burn = 0.56, .ear = 0.56, .behind = 0.56, .nape = 0.56, .overEars = true}),
        .thick = drapedThick(0.02, BOB_GAP, 52),
        .curtain = Scalp::Curtain{.a0 = 52, .top = 0.6, .gap = 0.027},
      };
    },
    [](Ctx& c, const Scalp& s) {
      const Dims& d = c.d;
      // a fringe cut dead level over the brows, every braid of it the same
      for (int i = 0; i < 15; i++) {
        const double sa = lerp(-52, 52, double(i) / 14);
        lock(c, s, {.t0 = 0.95, .th0 = FRONT + sa * 0.8 * DEG, .t1 = 0.635 - 0.11 * (tune(c, "fringe") - 1), .th1 = FRONT + sa * DEG, .w = 0.0145, .h = 0.008, .root = 0.6, .tip = 0.012, .segs = 7, .wide = [](double f) { return 0.0145 * hangW(f, 18); }});
      }
      if (c.hoodUp()) return;
      // the sides and back to the shoulders, cut as level, in many narrow braids of one length
      const double bottom = d.shoulderY + 0.035;
      const auto edge = hair::fall(c, T(c, 0.62), [=] { return bottom; });
      curtain(c, "main", underHat(c, {.a0 = 52, .top = T(c, 0.62), .bottom = [&](double a) { return edge(a) + 0.012 * d.hs; }, .gap = gapOf(c, BOB_GAP), .thick = 0.024, .hang = T(c, 0.5), .curl = 0.02, .rows = 6, .cols = 40, .lies = true}));
      hangRing(c, s, 40, 51, {.w = 0.0115, .h = 0.0065, .gap = gapOf(c, BOB_GAP), .top = T(c, 0.62), .hang = T(c, 0.5), .curl = 0.02, .segs = 9, .cut = 16}, edge, 0);
    },
    HAIR,
    {},
    // (the river kingdoms' in its own day; after that a wig like another, and hair goes anywhere)
    {.filed = filed("ancient nile | medieval-wasteland")});

  hairPart(
    "long",
    "Long",
    [](Ctx& c) {
      const auto base = drapedThick(0.015, LONG_GAP, 50);
      return Scalp{
        .line = hairline(c, {.front = 0.765, .temple = 0.7, .burn = 0.58, .ear = 0.56, .behind = 0.56, .nape = 0.56, .overEars = true}),
        // centre parting
        .thick = [=](double th, double t) { return base(th, t) * (1 - 0.3 * near(th, FRONT, 0.2) * smoothstep(0.72, 0.8, t)); },
        .curtain = Scalp::Curtain{.a0 = 50, .top = 0.6, .gap = 0.024},
        .drape = swept,
      };
    },
    [](Ctx& c, const Scalp& s) {
      const Dims& d = c.d;
      // parted in the middle: under what hangs, the front is drawn aside to the temples
      const double roots[] = {0.785, 0.85, 0.92, 0.97};
      for (const double sgn : {1, -1})
        for (int i = 0; i < 4; i++) lock(c, s, {.t0 = roots[i], .th0 = FRONT - sgn * (5 + 4 * i) * DEG, .t1 = 0.66 - 0.02 * i, .th1 = FRONT - sgn * (48 + 9 * i) * DEG, .w = 0.021, .h = 0.006, .root = 0.6, .bow = -sgn * 0.12, .segs = 7});
      if (c.hoodUp()) return;
      const double side = max(d.chinY - 0.01 * d.hs, d.shoulderY + 0.068);
      const double back = d.chestY + 0.07;
      const auto down = [=](double a) { return lerp(side, back, smoothstep(112, 130, a)); };
      const auto edge = hair::fall(c, T(c, 0.62), down), locks = hair::fall(c, T(c, 0.62), down, true);
      curtain(c, "main", underHat(c, {
        .a0 = 50,
        .top = T(c, 0.62),
        .bottom = [&](double a) { return edge(a) + 0.03 * d.hs + 0.007 * d.hs * ends(a) * smoothstep(90, 124, a); },
        .gap = gapOf(c, LONG_GAP),
        .thick = 0.018,
        .hang = T(c, 0.5),
        .curl = 0.04,
        .rows = 8,
        .cols = 36,
        .lies = true,
      }));
      hangRing(c, s, 32, 47, {.w = 0.0175, .h = 0.0065, .gap = gapOf(c, LONG_GAP), .top = T(c, 0.62), .hang = T(c, 0.5), .curl = 0.04, .segs = 16, .wave = 0.0055, .cut = 4}, locks, 0.045, true);
    });
}

}  // namespace

}  // namespace fx::parts

namespace fx {
void bring_parts_hair() { parts::bring(); }
}  // namespace fx
