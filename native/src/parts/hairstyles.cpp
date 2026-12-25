// More hairstyles (src/parts/hairstyles.ts), on the scalps, locks and flows of hair.h.
#include "../core/builder.h"
#include "../core/math.h"
#include "../core/prims.h"
#include "hair.h"
#include "types.h"
#include "worlds.h"

namespace fx::parts {

namespace {

using hair::fall, hair::gapOf, hair::near, hair::stand;

const Vec3 X(1, 0, 0), Y(0, 1, 0);

double sideOf(double sgn, double a) { return FRONT - sgn * a * DEG; }

/** A line round the head where long hair on top meets the clipped sides (design head t). */
constexpr double TOP = 0.7;
/** Clipped to the skin at the sides and behind, full above `TOP`. */
Scalp shorn(Ctx& c, double over) {
  return {
    .line = hairline(c, {.front = 0.77, .temple = 0.75, .burn = 0.5, .ear = 0.58, .behind = 0.36, .nape = 0.22}),
    .thick = [=](double, double t) { return 0.0042 + over * smoothstep(TOP - 0.015, TOP + 0.05, t); },
    .inner = 0.85,
    .cols = 72,
    .fringe = 0.003,
  };
}
/** Roots round the edge of the hair on top, from one temple over the back to the other. */
List<V2> rim(Ctx& c, const Scalp& s, int n) {
  List<V2> roots;
  for (int i = 0; i < n; i++) {
    const double th = BACK + ((i + 0.5) / n) * PI * 2;
    roots.push_back({max(T(c, TOP + 0.01), s.line(th) + 0.008), th});
  }
  return roots;
}
/** How many locks of `n`: fewer where the build is thin or they are broad. */
int many(Ctx& c, double n) { return int(max(6, round((n * (thinned(c) ? 0.5 : 1)) / tune(c, "locks")))); }

// ---- cropped, clipped and combed ---------------------------------------------------

/** One of the locks of `tousled` that go their own way: from (a0, t0) to (a1, t1), in degrees round the head and design head t. */
struct Tuft {
  double a0, t0, a1, t1, w = 0, up = 0;
};

void bringCuts() {
  hairPart(
    "undercut",
    "Undercut",
    [](Ctx& c) { return shorn(c, 0.017); },
    [](Ctx& c, const Scalp& s) {
      // the top combed straight back, its ends loose over the clipped back of the head
      const int n = many(c, 26);
      List<V2> from, to;
      for (int i = 0; i < n; i++) {
        const double u = (i + 0.5) / n - 0.5, a = u * 200;
        from.push_back({max(T(c, TOP + 0.015), s.line(sideOf(1, a)) + 0.006), sideOf(1, a)});
        to.push_back({T(c, 0.74 - 0.1 * (tune(c, "length") - 1) + 0.03 * hash(i) * tune(c, "mess")), BACK + u * 0.9 + 0.1 * (hash(i + 9) - 0.5) * tune(c, "mess")});
      }
      comb(c, s, from, to, 0.0075, {.ends = true});
    },
    HAIR,
    {},
    {.filed = filed("machine modern scifi")});

  hairPart(
    "sidepart",
    "Side parting",
    [](Ctx& c) {
      const double p = -side(c) * 34;
      return Scalp{
        .line = hairline(c, {.front = 0.77, .temple = 0.735, .burn = 0.47, .ear = 0.58, .behind = 0.34, .nape = 0.21}),
        .thick = [=](double th, double t) { return 0.009 + 0.012 * smoothstep(0.55, 0.85, t) * (1 - 0.65 * near(th, sideOf(1, p), 0.14) * smoothstep(0.74, 0.78, t) * smoothstep(0.97, 0.9, t)); },
      };
    },
    [](Ctx& c, const Scalp& s) {
      cover(c, s, List<Layer>(CROP.begin() + 3, CROP.end()), [](LockSpec& o) {
        o.tip = 0.002;
        return true;
      });
      // combed off a parting at one side: the most of it over the top, the rest straight down
      const double p = -side(c) * 34, sg = either(sign(p), -1), longer = tune(c, "length") - 1;
      const int n = many(c, 15);
      for (const double dir : {-sg, sg}) {
        List<V2> from, to;
        const int m = dir == sg ? int(ceil(n * 0.6)) : n;
        for (int i = 0; i < m; i++) {
          const double u = (i + 0.3) / m, t = lerp(0.782, 0.985, min(1, u * 1.35)), past = max(0, u * 1.35 - 1) * 2.8;
          from.push_back({T(c, t), sideOf(1, p + dir * 2 + past * dir * 60)});
          const double a = dir == sg ? lerp(58, 168, u) : lerp(62, 172, u);
          to.push_back({T(c, lerp(0.66, 0.5, u) - 0.12 * longer + 0.02 * hash(i + 3) * tune(c, "mess")), sideOf(1, dir * a)});
        }
        comb(c, s, from, to, 0.0062, {.ends = true});
      }
    },
    HAIR,
    {},
    {.filed = filed("sail-scifi")});

  hairPart(
    "flattop",
    "Flat top",
    [](Ctx& c) {
      const Tube* head = &c.t.head;
      const double hs = c.d.hs, headZ = c.d.headZ;
      // how far out the head goes at its widest, all round: the sides stand plumb over that
      const auto widest = [=, &c](double th) {
        const Vec3 p = head->pos(T(c, 0.68), th);
        return hyp(p.x, p.z - headZ);
      };
      const double level = head->sOf(1) + (0.004 + 0.02 * tune(c, "length")) * hs;
      return Scalp{
        .line = hairline(c, {.front = 0.77, .temple = 0.755, .burn = 0.52, .ear = 0.58, .behind = 0.38, .nape = 0.25}),
        // clipped level, as if a tray were laid on it; the sides go up to that plumb
        .thick = [=](double th, double t) {
          const double wide = widest(th) + 0.012 * hs;
          Vec3 p, n;
          head->surf(t, th, p, n);
          const double up = n.y > 0.02 ? (level - p.y) / n.y : 1, flat = hyp(n.x, n.z), aside = flat > 0.02 ? (wide - hyp(p.x, p.z - headZ)) / flat : 1;
          return 0.0045 + clamp(min(up, aside) / hs, 0, 0.08) * smoothstep(0.66, 0.76, t);
        },
        .inner = 1,
        .rows = 26,
        .cols = 72,
        .fringe = 0.002,
      };
    },
    {},
    HAIR,
    {},
    {.filed = filed("machine modern scifi")});

  hairPart(
    "bowl",
    "Bowl cut",
    [](Ctx& c) {
      const double f = 0.13 * (tune(c, "fringe") - 1), l = 0.16 * (tune(c, "length") - 1);
      return Scalp{
        .line = hairline(c, {.front = 0.645 - f, .temple = 0.62 - f, .burn = 0.57 - l * 0.6, .ear = 0.52 - l, .behind = 0.48 - l, .nape = 0.45 - l, .overEars = true}),
        .thick = [](double, double t) { return 0.017 + 0.006 * smoothstep(0.6, 0.45, t); },
        .fringe = 0.003,
      };
    },
    [](Ctx& c, const Scalp& s) {
      // every lock straight down from the crown to one level
      const int n = many(c, 38);
      for (int i = 0; i < n; i++) {
        const double th = FRONT + ((i + 0.5) / n) * PI * 2, w = (0.0135 * 38) / n;
        const double end = s.line(th) - 0.012 - 0.018 * hash(i * 3) * tune(c, "mess");
        lock(c, s, {.h = 0.0062, .root = 0.6, .tip = 0.003 + 0.003 * (i % 2), .segs = 7, .way = [=, &c](double f) { return V2{lerp(T(c, 0.975), end, f), th + 0.05 * (hash(i) - 0.5) * tune(c, "mess") * f}; }, .wide = [=](double f) { return w * lerp(0.35, 1.12, smoothstep(0, 0.45, f)) * hangW(f, 14); }});
      }
    },
    HAIR,
    {},
    {.filed = filed("ancient-sail modern")});

  hairPart(
    "tousled",
    "Tousled",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.77, .temple = 0.725, .burn = 0.42, .ear = 0.55, .behind = 0.32, .nape = 0.17, .overEars = true}),
        // full all round, fullest where it goes over from the parting
        .thick = [&c](double th, double t) { return 0.012 + 0.016 * smoothstep(0.45, 0.82, t) + 0.01 * near(th, FRONT - 0.6 * side(c), 1.5) * smoothstep(0.68, 0.84, t) * (1 - 0.6 * smoothstep(0.92, 1, t)); },
        .inner = 0.62,
      };
    },
    [](Ctx& c, const Scalp& s) {
      const double d = side(c), longer = tune(c, "length"), fringe = tune(c, "fringe"), mess = tune(c, "mess"), size = tune(c, "locks");
      const auto few = [&](int n) { return int(max(3, round(n / size))); };
      // behind and at the sides it lies in rings, every other end turned out
      cover(c, s, {{.t = 0.9, .n = 11, .len = 0.3, .w = 0.024, .h = 0.009}, {.t = 0.76, .n = 13, .len = 0.32, .w = 0.022, .h = 0.009, .phase = 0.5}, {.t = 0.6, .n = 13, .len = 0.32, .w = 0.02, .h = 0.008}, {.t = 0.45, .n = 12, .len = 0.27, .w = 0.0175, .h = 0.007, .over = 0.05, .phase = 0.5}}, [&](LockSpec& o, double a, double sa, int li, int i) {
        if (a < (li == 0 ? 96 : li == 1 ? 66 : 62)) return false;
        const double out = hash(i * 3.3 + li) > 0.45 ? 1 : 0.35;
        // (they go back over the ears, and hang down behind)
        const double back = (1 - smoothstep(100, 140, a)) * smoothstep(50, 70, a);
        o.th1 = o.th0 + sign(sa) * 0.22 * back + 0.16 * mess * (hash(i * 5.1 + li) - 0.5);
        o.t1 -= 0.03 * (longer - 1);
        o.tip = (li ? 0.011 + 0.01 * back : 0.006) * out * mess;
        o.drop = -0.008 * out * mess * (li > 1 ? 1 : 0.4);
        o.segs = 7;
        return true;
      });
      // the top: from a parting high on one side, over to the other and down over the brow in broad points that lift at their ends
      const int n = few(8);
      for (int i = n - 1; i >= 0; i--) {
        const double u = double(i) / (n - 1), r = hash(i * 2.7 + 4);
        lock(c, s, {
          .t0 = lerp(0.9, 0.985, sin(PI * u)),
          .th0 = sideOf(1, lerp(30, -8, u) * d),
          .t1 = lerp(0.665, 0.5, u) + 0.06 * (r - 0.35) + (i % 2 ? 0.035 : -0.035) - 0.12 * (fringe - 1),
          .th1 = sideOf(1, lerp(-6, -104, pow(u, 0.85)) * d),
          .w = 0.027 * size,
          .h = 0.0105,
          .root = 0.75,
          .tip = (0.01 + 0.012 * r) * mess,
          .arch = 0.005,
          .bow = -0.2 * d,
          .drop = -0.006 * mess,
          .segs = 9,
        });
      }
      // the short way down the other side of the parting
      const int m = few(4);
      for (int i = m - 1; i >= 0; i--) {
        const double u = double(i) / (m - 1), r = hash(i * 4.1 + 9);
        lock(c, s, {
          .t0 = lerp(0.9, 0.97, u),
          .th0 = sideOf(1, lerp(34, 62, u) * d),
          .t1 = lerp(0.62, 0.5, u) + 0.03 * r - 0.1 * (fringe - 1),
          .th1 = sideOf(1, lerp(52, 100, u) * d),
          .w = 0.024 * size,
          .h = 0.0095,
          .root = 0.75,
          .tip = (0.008 + 0.012 * r) * mess,
          .arch = 0.004,
          .bow = 0.12 * d,
          .drop = -0.006 * mess,
          .segs = 8,
        });
      }
      if (!flatTop(c)) {
        // and what will not lie down: a few curved tufts about the crown, a lock before either ear
        // (each lies with the rest for half its length, leaves the head as the head turns away under it, and curls up)
        for (const auto& [a0, t0, a1, t1, w, up] : {
          Tuft{38, 0.965, 88, 0.95, 0.021, 0.2},
          Tuft{50, 0.945, 104, 0.9, 0.023, 0.26},
          Tuft{22, 0.93, 78, 0.87, 0.022, 0.15},
          Tuft{74, 0.9, 118, 0.78, 0.026, 0.2},
          Tuft{176, 0.97, -92, 0.93, 0.032, 0.3},
          Tuft{-150, 0.9, -112, 0.8, 0.028, 0.16},
          Tuft{140, 0.93, 168, 0.8, 0.03, 0.22},
          Tuft{-170, 0.88, -146, 0.74, 0.028, 0.2},
        })
          lock(c, s, {.t0 = t0, .th0 = sideOf(1, a0 * d), .t1 = t1, .th1 = sideOf(1, (a0 - a1 > 180 ? a1 + 360 : a1) * d), .w = w * size, .h = 0.012, .root = 0.6, .segs = 11, .fly = V2{lerp(0.52, 0.72, c.natural), up * sqrt(mess) * (0.6 + 0.4 * longer) * lerp(1, 0.5, c.natural)}});
        // the ends at the temples and behind the ears turn out
        for (const auto& [a0, t0, a1, t1, w, up] : {Tuft{-62, 0.72, -92, 0.5}, Tuft{-92, 0.66, -122, 0.42}, Tuft{96, 0.66, 124, 0.42}, Tuft{-128, 0.6, -152, 0.34}, Tuft{130, 0.6, 152, 0.34}})
          lock(c, s, {.t0 = t0, .th0 = sideOf(1, a0 * d), .t1 = t1, .th1 = sideOf(1, a1 * d), .w = 0.023 * size, .h = 0.009, .root = 0.6, .segs = 10, .fly = V2{0.62, 0.2 * mess}});
      }
      for (const double sgn : {1, -1}) lock(c, s, {.t0 = 0.62, .th0 = sideOf(sgn, 68), .t1 = 0.36 - 0.08 * (longer - 1), .th1 = sideOf(sgn, 61), .w = 0.012, .h = 0.005, .tip = 0.004});
    },
    HAIR,
    {},
    {.about = "Medium-length hair with a mind of its own: parted high on one side and swept over the brow in broad loose locks, over the tops of the ears, with a few tufts standing up at the crown."});

  hairPart(
    "pixie",
    "Pixie cut",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.765, .temple = 0.72, .burn = 0.44, .ear = 0.57, .behind = 0.32, .nape = 0.18}),
        .thick = [](double, double t) { return 0.01 + 0.011 * smoothstep(0.5, 0.85, t); },
      };
    },
    [](Ctx& c, const Scalp& s) {
      cover(c, s, CROP, [](LockSpec& o, double a, double, int li) {
        if (li <= 1 && a < 80) return false;
        o.w *= 0.9;
        o.tip = 0.003;
        return true;
      });
      // a long fringe swept across from high on one side, thinning to wisps at the other temple
      const int n = many(c, 11);
      const double d = side(c), fringe = tune(c, "fringe");
      for (int i = 0; i < n; i++) {
        const double u = double(i) / (n - 1), a0 = lerp(46, -30, u) * d, a1 = lerp(-2, -78, pow(u, 0.9)) * d;
        lock(c, s, {.t0 = lerp(0.86, 0.95, hash(i + 2)), .th0 = sideOf(1, a0), .t1 = lerp(0.66, 0.5, u) + 0.03 * hash(i * 2) - 0.14 * (fringe - 1), .th1 = sideOf(1, a1), .w = 0.018, .h = 0.0065, .root = 0.6, .tip = 0.005, .bow = -0.16 * d, .segs = 7});
      }
      for (const double sgn : {1, -1}) lock(c, s, {.t0 = 0.6, .th0 = sideOf(sgn, 66), .t1 = 0.4 - 0.08 * (tune(c, "length") - 1), .th1 = sideOf(sgn, 62), .w = 0.0095, .h = 0.004, .tip = 0.001});
    },
    HAIR,
    {},
    {.filed = filed("machine modern scifi")});

  hairPart(
    "mullet",
    "Mullet",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.76, .temple = 0.735, .burn = 0.45, .ear = 0.58, .behind = 0.42, .nape = 0.4}),
        .thick = [](double, double t) { return 0.012 + 0.013 * smoothstep(0.55, 0.88, t); },
        .curtain = Scalp::Curtain{.a0 = 116, .top = 0.5, .gap = 0.018},
      };
    },
    [](Ctx& c, const Scalp& s) {
      cover(c, s, List<Layer>(CROP.begin(), CROP.begin() + 4), [](LockSpec& o, double a, double, int li) {
        if (li == 1) o.tip = 0.008 * (1 - smoothstep(30, 75, a));
        if (li >= 2) o.tip = 0.004;
        return true;
      });
      if (c.hoodUp()) return;
      // and all of it left to grow behind
      const Dims& d = c.d;
      const double top = T(c, 0.56);
      const auto edge = fall(c, top, [&] { return d.shoulderY - 0.02; });
      curtain(c, "main", underHat(c, {.a0 = 116, .top = top, .bottom = [&](double a) { return edge(a) + 0.03 * d.hs; }, .gap = gapOf(c, LONG_GAP), .thick = 0.016, .hang = T(c, 0.42), .rows = 7, .cols = 24, .lies = true}));
      hangRing(c, s, 17, 112, {.w = 0.0165, .h = 0.006, .gap = gapOf(c, LONG_GAP), .top = top, .hang = T(c, 0.42), .segs = 11, .wave = 0.004, .cut = 3.4}, edge, 0.05);
    },
    HAIR,
    {},
    {.filed = filed("modern scifi wasteland")});
}

// ---- curls, ropes and rows ---------------------------------------------------------

/** Points spread evenly over the hair, as head t and angle. */
List<V2> spots(const Scalp& s, int n) {
  List<V2> out;
  for (int i = 0; i < n * 2; i++) {
    // (even steps in height on a ball are even in area)
    const double y = 1 - (2 * (i + 0.5)) / (n * 2), t = 0.5 + 0.5 * sin((asin(y) * 2) / 2), th = i * 2.399963;
    if (t > s.line(th) + 0.012 && t < 0.985) out.push_back({t, th});
  }
  return out;
}

void bringCurls() {
  hairPart(
    "curls",
    "Short curls",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.755, .temple = 0.72, .burn = 0.48, .ear = 0.58, .behind = 0.34, .nape = 0.21}),
        .thick = [](double, double t) { return 0.013 + 0.013 * smoothstep(0.5, 0.85, t); },
        .inner = thinned(c) ? 1.25 : 0.7,
      };
    },
    [](Ctx& c, const Scalp& s) {
      // (few triangles make no curls, only holes: there the head of hair is lumps, and the texture says the rest)
      if (thinned(c)) return;
      const double hs = c.d.hs, size = tune(c, "locks"), longer = tune(c, "length");
      const Skin& hd = c.rigid(Head);
      const PartDef* hat = c.wears("hat");
      const V2* band = hat && hat->hat && hat->hat->band ? &*hat->hat->band : nullptr;
      const Opt<double> hatLine = c.hatLine();
      const List<V2> at = spots(s, int(round(150 / pow(size, 2))));
      for (int i = 0; i < int(at.size()); i++) {
        const auto [t, th] = at[i];
        if (hatLine && t > *hatLine + 0.01) continue;
        // (a band lies over them: they spring out above and below it)
        if (band && abs(t - c.t.head.m("hatLine") - ((*band)[0] + (*band)[1]) / 2) < ((*band)[1] - (*band)[0]) / 2 + 0.055) continue;
        const auto [p, n] = onHead(c, t, th);
        const double r = 0.0125 * size * (0.8 + 0.4 * hash(i + 3)) * hs, lim = limitAt(c, t);
        if (lim < 0.015) continue;
        const Vec3 u = Vec3().crossVectors(n, X).normalize(), v = Vec3().crossVectors(n, u);
        // three quarters of a turn, one end tucked in and the other standing off
        const double a0 = hash(i * 1.7) * 6.28, way = hash(i * 3.1) < 0.5 ? 1 : -1, out = min(lim, s.thick(th, t, 0.5) * hs) * 0.75;
        List<Vec3> C, N;
        const int m = 7;
        for (int j = 0; j <= m; j++) {
          const double f = double(j) / m, a = a0 + way * f * (4.4 + 0.8 * longer), rr = r * (1 - 0.35 * f);
          C.push_back(p.clone().addScaledVector(u, cos(a) * rr).addScaledVector(v, sin(a) * rr).addScaledVector(n, out + r * (0.12 + 0.5 * f * longer)));
          N.push_back(n.clone().addScaledVector(u, 0.5 * cos(a)).addScaledVector(v, 0.5 * sin(a)).normalize());
        }
        strand(c.m("main"), C, N, [=](double f) { return r * 0.56 * hangW(f, 4); }, [=](double f) { return r * 0.42 * hangW(f, 4); }, hd);
      }
    },
    HAIR,
    [](Ctx& c) -> HairWarp {
      return [&c](Vec3& p, double k) {
        if (!thinned(c)) return;
        const Vec3 out = Vec3(p.x, p.y - c.t.head.sOf(0.6), p.z - c.d.headZ).normalize();
        p.addScaledVector(out, (puffs(p.x * 26 + 3, p.y * 26 + 1.7, p.z * 26 + 5) - 0.5) * 0.02 * c.d.hs * smoothstep(0.02, 0.2, k));
      };
    });

  hairPart(
    "ringlets",
    "Ringlets",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.765, .temple = 0.7, .burn = 0.58, .ear = 0.56, .behind = 0.56, .nape = 0.56, .overEars = true}, 25 * tune(c, "part")),
        .thick = drapedThick(0.017, LONG_GAP, 50),
        .curtain = Scalp::Curtain{.a0 = 50, .top = 0.6, .gap = 0.03},
        .drape = swept,
      };
    },
    [](Ctx& c, const Scalp& s) {
      const double roots[] = {0.785, 0.85, 0.92, 0.97};
      for (const double sgn : {1, -1})
        for (int i = 0; i < 4; i++) lock(c, s, {.t0 = roots[i], .th0 = sideOf(sgn, 5 + 4 * i), .t1 = 0.66 - 0.02 * i, .th1 = sideOf(sgn, 48 + 9 * i), .w = 0.021, .h = 0.006, .root = 0.6, .bow = -sgn * 0.12, .segs = 7});
      if (c.hoodUp()) return;
      const Dims& d = c.d;
      const double top = T(c, 0.62), rest = max(d.chinY - 0.01 * d.hs, d.shoulderY + 0.068);
      const auto shape = [=, back = d.chestY + 0.09](double a) { return lerp(rest, back, smoothstep(100, 124, a)); };
      const auto edge = fall(c, top, shape), locks = fall(c, top, shape, true);
      curtain(c, "main", underHat(c, {.a0 = 54, .top = top, .bottom = [&](double a) { return edge(a) + 0.05 * d.hs; }, .gap = gapOf(c, LONG_GAP), .thick = 0.016, .hang = T(c, 0.5), .curl = 0.04, .rows = 7, .cols = 30, .lies = true}));
      const bool thin = thinned(c);
      hangRing(c, s, 24, 48, {.w = 0.0098, .h = 0.0082, .gap = gapOf(c, LONG_GAP), .top = top, .hang = T(c, 0.5), .segs = thin ? 14.0 : 30.0, .wave = thin ? 0.012 : 0, .cut = 6, .rope = true, .coil = thin ? 0 : 0.0085 * (0.5 + 0.5 * tune(c, "wave")), .turns = 5.5}, locks, 0.05, true);
    });

  hairPart(
    "locs",
    "Locs",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.765, .temple = 0.715, .burn = 0.58, .ear = 0.56, .behind = 0.56, .nape = 0.56, .overEars = true}, 25 * tune(c, "part")),
        .thick = drapedThick(0.017, LONG_GAP, 52),
        .curtain = Scalp::Curtain{.a0 = 52, .top = 0.6, .gap = 0.026},
        .drape = swept,
      };
    },
    [](Ctx& c, const Scalp& s) {
      if (c.hoodUp()) return;
      const Dims& d = c.d;
      const double top = T(c, 0.62), rest = max(d.chinY, d.shoulderY + 0.07);
      const auto shape = [=, back = d.chestY + 0.06](double a) { return lerp(rest, back, smoothstep(100, 124, a)); };
      const auto edge = fall(c, top, shape), locks = fall(c, top, shape, true);
      curtain(c, "main", underHat(c, {.a0 = 60, .top = top, .bottom = [&](double a) { return edge(a) + 0.045 * d.hs; }, .gap = gapOf(c, LONG_GAP), .thick = 0.014, .hang = T(c, 0.5), .rows = 7, .cols = 28, .lies = true}));
      // ropes, each as thick at its end as at its root
      hangRing(c, s, 46, 48, {.w = 0.0078, .h = 0.0074, .gap = gapOf(c, LONG_GAP), .top = top, .hang = T(c, 0.5), .segs = 12, .wave = 0.0022, .cut = 22, .rope = true}, locks, 0.07, true);
    });

  hairPart(
    "cornrows",
    "Cornrows",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.775, .temple = 0.74, .burn = 0.52, .ear = 0.6, .behind = 0.42, .nape = 0.28}),
        .thick = [] { return 0.0032; },
        .inner = 1,
        .cols = 72,
        .tone = 0.42,
        .fringe = 0.002,
      };
    },
    [](Ctx& c, const Scalp& s) {
      const double hs = c.d.hs;
      const int n = int(max(5, round(13 / tune(c, "locks"))));
      List<V2> from, to;
      // braided to the scalp from the brow back over the head to the nape
      for (int i = 0; i < n; i++) {
        const double u = double(i) / (n - 1) - 0.5, a = u * 152;
        from.push_back({s.line(sideOf(1, a)) + 0.012, sideOf(1, a)});
        to.push_back({T(c, 0.33), BACK + u * 1.5});
      }
      comb(c, s, from, to, 0.0105 * tune(c, "volume"), {.bumps = thinned(c) ? 7 : 15, .w = 0.0086 * tune(c, "locks")});
      if (c.hoodUp()) return;
      // and on down as thin plaits
      const double length = 0.085 * hs * pow(tune(c, "length"), 1.6);
      for (int i = 0; i < n; i++) {
        const double u = double(i) / (n - 1) - 0.5;
        const auto [p, out] = onHead(c, T(c, 0.33), BACK + u * 1.5, 0.004);
        List<Vec3> pts;
        for (const double f : {0.0, 0.12, 0.5, 1.0}) pts.push_back(offBack(c, p.clone().addScaledVector(out, (0.014 + 0.012 * f) * hs).add(Vec3(0, -length * f, 0)), 0.006 * hs));
        plait(c, pts, 0.0068 * hs * tune(c, "locks"), X, [&c](const Vec3& q) { return hangSkin(c, q.y); });
      }
    },
    HAIR_BAND);

  hairPart(
    "puffs",
    "Afro puffs",
    tiedScalp,
    [](Ctx& c, const Scalp& s) {
      const Opt<double> hatLine = c.hatLine();
      const double hs = c.d.hs, high = 0.76 + 0.13 * tune(c, "tie"), t0 = hatLine ? min(high, *hatLine - 0.14) : high;
      parted(c, s, t0, 22 * DEG);
      if (c.hoodUp()) return;
      const double r = 0.046 * hs * (0.45 + 0.55 * tune(c, "volume")) * (hatLine ? 0.8 : 1);
      for (const double sgn : {1, -1}) {
        const auto [p, n] = onHead(c, T(c, t0), sideOf(sgn, 112), 0);
        const int first = int(c.m("main").idx.size());
        ball(c.m("main"), stand(p.clone().addScaledVector(n, r * 0.82), n, {r, r * 0.92, r}), c.rigid(Head), {
          .rows = thinned(c) ? 8 : 16,
          .cols = thinned(c) ? 12 : 26,
          .warp = [=](Vec3& q) { q.multiplyScalar(0.92 + 0.15 * puffs(q.x * 2.3 + 3 + sgn, q.y * 2.3 + 1.7, q.z * 2.3 + 5)); },
        });
        frizz(c, first, 1100, 0.0034, 0.009);
        ball(c.m("band"), stand(p.clone().addScaledVector(n, 0.013 * hs), n, {0.021 * hs, 0.008 * hs, 0.021 * hs}), c.rigid(Head), {.rows = 6, .cols = 12});
      }
    },
    HAIR_BAND);
}

// ---- tied, knotted and braided -----------------------------------------------------

/** Long hair with what grows at the temples drawn back. */
void loose(Ctx& c, const Scalp& s, double a0, bool chest = true) {
  const Dims& d = c.d;
  const double top = T(c, 0.62), rest = max(d.chinY - 0.01 * d.hs, d.shoulderY + 0.068);
  const auto shape = [=, back = d.chestY + 0.07](double a) { return lerp(rest, back, smoothstep(100, 124, a)); };
  const auto edge = fall(c, top, shape), locks = fall(c, top, shape, chest), gap = gapOf(c, LONG_GAP);
  curtain(c, "main", underHat(c, {.a0 = a0, .top = top, .bottom = [&](double a) { return edge(a) + 0.03 * d.hs; }, .gap = gap, .thick = 0.018, .hang = T(c, 0.5), .curl = 0.04, .rows = 8, .cols = 36, .lies = true}));
  hangRing(c, s, round((32 * (180 - a0)) / 130), a0 - 3, {.w = 0.0175, .h = 0.0065, .gap = gap, .top = top, .hang = T(c, 0.5), .curl = 0.04, .segs = 14, .wave = 0.0055, .cut = 4}, locks, 0.045);
}

/** A `tiedScalp` with a hairline of its own. */
Scalp tiedAt(Ctx& c, const LineSpec& line) {
  Scalp s = tiedScalp(c);
  s.line = hairline(c, line, 22 * tune(c, "part"));
  return s;
}

void bringTied() {
  hairPart(
    "topknot",
    "Topknot",
    [](Ctx& c) { return shorn(c, 0.011); },
    [](Ctx& c, const Scalp& s) {
      const double hs = c.d.hs;
      const bool low = bool(c.hatLine());
      const double at = low ? 0.62 : 0.93 + 0.2 * min(0, tune(c, "tie"));
      // the sides are clipped; what is on top is drawn up into a knot
      comb(c, s, rim(c, s, many(c, 26)), V2{T(c, at), BACK}, 0.0058);
      if (c.hoodUp() || low) return;
      const auto [p, n] = onHead(c, T(c, at), BACK, 0.021);
      const double r = 0.031 * hs * (0.5 + 0.5 * tune(c, "volume"));
      knot(c, p, n, r, 1);
      ball(c.m("band"), stand(p.clone().addScaledVector(n, -r * 0.72), n, {r * 0.7, r * 0.3, r * 0.7}), c.rigid(Head), {.rows = 5, .cols = 12});
    },
    HAIR_BAND);

  hairPart(
    "sideknot",
    "Knot at the temple",
    tiedScalp,
    [](Ctx& c, const Scalp& s) {
      // all of it combed over to one side and tied in a knot over the right temple, the end wound round and tucked through
      const double hs = c.d.hs;
      const bool low = bool(c.hatLine());
      const double at = low ? 0.6 : 0.77, temple = FRONT + 74 * DEG;
      comb(c, s, rim(c, s, many(c, 30)), V2{T(c, at), temple}, 0.0062);
      if (c.hoodUp() || low) return;
      const auto [p, n] = onHead(c, T(c, at), temple, 0.017);
      const double r = 0.027 * hs * (0.5 + 0.5 * tune(c, "volume"));
      knot(c, p, n, r, 1.05);
      // the loop that stands out of the knot, twisted
      const Vec3 up = Vec3(0, 1, 0).addScaledVector(n, 0.35).normalize(), fore = Vec3().crossVectors(n, up).normalize();
      List<Vec3> pts;
      for (int i = 0; i < 15; i++) {
        const double a = -0.5 + (i / 14.0) * (PI + 1);
        pts.push_back(p.clone().addScaledVector(n, r * (0.55 + 0.5 * sin(a))).addScaledVector(up, r * (0.15 + 1.25 * sin(a))).addScaledVector(fore, r * 1.15 * cos(a)));
      }
      sweep(c.m("main"), pts, [=](double f) { return r * (0.42 + 0.07 * sin(f * 40)) * (1 - 0.35 * f); }, c.rigid(Head), {.cols = 9, .caps = true});
      ball(c.m("band"), stand(p.clone().addScaledVector(n, -r * 0.55), n, {r * 0.82, r * 0.3, r * 0.82}), c.rigid(Head), {.rows = 5, .cols = 12});
    },
    HAIR_BAND,
    {},
    {.filed = filed("ancient-medieval europe")});

  hairPart(
    "halfup",
    "Half up",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.77, .temple = 0.735, .burn = 0.55, .ear = 0.56, .behind = 0.56, .nape = 0.56, .overEars = true}),
        .thick = drapedThick(0.014, LONG_GAP, 74),
        .curtain = Scalp::Curtain{.a0 = 74, .top = 0.6, .gap = 0.024},
      };
    },
    [](Ctx& c, const Scalp& s) {
      const Opt<double> hatLine = c.hatLine();
      const double hs = c.d.hs, high = 0.74 + 0.1 * tune(c, "tie"), t0 = hatLine ? min(high, *hatLine - 0.1) : high;
      if (!c.hoodUp()) loose(c, s, 74, false);
      // from the brow and the temples back over it to a tie
      const int n = many(c, 24);
      List<V2> roots;
      for (int i = 0; i < n; i++) {
        const double th = sideOf(1, ((i + 0.5) / n - 0.5) * 190);
        roots.push_back({max(s.line(th) + 0.012, T(c, 0.6)), th});
      }
      comb(c, s, roots, V2{T(c, t0), BACK}, 0.0075);
      if (c.hoodUp()) return;
      const auto [p, out] = onHead(c, T(c, t0), BACK, 0.016);
      const double longer = tune(c, "length");
      List<Vec3> pts;
      for (const auto& [y, z] : {V2{0, -0.004}, V2{0.004, 0.008}, V2{-0.02, 0.02}, V2{-0.08, 0.026}, V2{-0.15, 0.024}}) pts.push_back(Vec3(p.x, p.y + (y < 0 ? y * longer : y) * hs, p.z - z * hs));
      tail(c, pts, 0.017 * hs, X, tailSkin(c, pts[1]), 4);
      ball(c.m("band"), stand(pts[1].clone().add(Vec3(0, 0.002, 0)), out.clone().add(Vec3(0, 0.3, 0)), {0.016 * hs, 0.008 * hs, 0.016 * hs}), c.rigid(Head), {.rows = 6, .cols = 10});
    },
    HAIR_BAND);

  hairPart(
    "crownbraid",
    "Crown braid",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.77, .temple = 0.735, .burn = 0.5, .ear = 0.58, .behind = 0.4, .nape = 0.26}, 22 * tune(c, "part")),
        .thick = [](double, double t) { return 0.01 + 0.004 * smoothstep(0.5, 0.9, t); },
      };
    },
    [](Ctx& c, const Scalp& s) {
      const double hs = c.d.hs;
      parted(c, s, 0.46, 58 * DEG);
      if (c.hoodUp() || c.hatLine()) return;
      // one plait laid all round the head
      const double r = 0.0145 * hs * (0.45 + 0.55 * tune(c, "volume"));
      List<Vec3> pts;
      for (int i = 0; i <= 26; i++) {
        const double th = BACK + (i / 26.0) * PI * 2, t = T(c, lerp(0.56, 0.835, smoothstep(180, 20, fromFront(th))));
        Vec3 p, n;
        c.t.head.surf(t, th, p, n);
        pts.push_back(p.addScaledVector(n, s.thick(th, t, 0.5) * hs + r * 0.45));
      }
      plait(c, pts, r * 1.18, Y, c.rigid(Head), false);
    });

  hairPart(
    "chignon",
    "Chignon",
    [](Ctx& c) { return tiedAt(c, {.front = 0.77, .temple = 0.735, .burn = 0.5, .ear = 0.57, .behind = 0.42, .nape = 0.28}); },
    [](Ctx& c, const Scalp& s) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      slicked(c, s, 0.45);
      if (c.hoodUp()) return;
      // a broad knot low on the nape
      const auto [p, n] = onHead(c, min(T(c, 0.45), c.hatLine().value_or(1) - 0.2), BACK, 0.028);
      const double r = 0.036 * hs * (0.5 + 0.5 * tune(c, "volume"));
      ball(c.m("main"), stand(p, n, {r * 1.35, r * 0.85, r * 0.95}), hd, {.rows = 10, .cols = 18, .warp = [](Vec3& q) {
        const double k = 1 + 0.08 * sin(7 * q.x + 3 * q.z);
        q.y *= k, q.z *= k;
      }});
      for (const double sgn : {1, -1}) {
        List<Vec3> C;
        for (const double f : {0.0, 0.3, 0.65, 1.0}) C.push_back(p.clone().add(Vec3(sgn * r * lerp(1.3, -0.5, f), r * (0.55 * sin(f * 2.6) - 0.15), 0)).addScaledVector(n, r * (0.25 + 0.72 * sin(f * 2.4))));
        strand(c.m("main"), C, List<Vec3>(C.size(), n), [=](double f) { return r * 0.4 * hangW(f, 3); }, [=](double f) { return r * 0.24 * hangW(f, 3); }, hd, 1);
      }
    });

  hairPart(
    "sidebraid",
    "Braid over the shoulder",
    [](Ctx& c) { return tiedAt(c, {.front = 0.765, .temple = 0.72, .burn = 0.48, .ear = 0.58, .behind = 0.38, .nape = 0.25}); },
    [](Ctx& c, const Scalp& s) {
      const Dims& d = c.d;
      const Tube& torso = c.t.torso;
      const double hs = d.hs, sgn = tune(c, "part") > 0 ? -1 : 1;
      const int n = many(c, 34);
      const V2 tie{min(T(c, 0.38), c.hatLine().value_or(1) - 0.2), sideOf(sgn, 132)};
      List<V2> roots;
      for (int i = 0; i < n; i++) {
        const double th = tie[1] + ((i + 0.5) / n) * PI * 2;
        roots.push_back({s.line(th) + 0.012, th});
      }
      comb(c, s, roots, tie, 0.0052);
      if (c.hoodUp()) return;
      // from behind the ear, thick, forward over the collarbone and down
      const Vec3 p = onHead(c, tie[0], tie[1], 0.01).p;
      const double r = 0.022 * hs * (0.45 + 0.55 * tune(c, "volume"));
      List<Vec3> pts{p, p.clone().add(Vec3(sgn * 0.01 * hs, -0.024 * hs, 0.004 * hs))};
      const double y0 = min(pts[1].y - 0.015, d.shoulderY + 0.07), yEnd = max(d.hipY + 0.16, d.shoulderY - (d.shoulderY - d.chestY - 0.03) * pow(tune(c, "length"), 1.4));
      double z = -1;
      for (int i = 0; i <= 8; i++) {
        const double y = lerp(y0, yEnd, pow(i / 8.0, 1.25)), th = FRONT - sgn * lerp(1.45, 0.55, smoothstep(0, 0.42, i / 8.0));
        Vec3 q, out;
        torso.surf(torso.tOf(y), th, q, out);
        // (well clear where it goes over the collar and the seam of the shoulder)
        q.addScaledVector(out, wornOver(c) + r * (0.6 + 0.9 * near(i, 2.5, 2.5)));
        if (i >= 3) z = max(z, q.z);
        pts.push_back(Vec3(q.x, y, i >= 3 ? z : q.z));
      }
      plait(c, pts, r, X, [&c](const Vec3& q) { return hangSkin(c, q.y); });
    },
    HAIR_BAND);
}

// ---- shaven, one-sided and piled up ------------------------------------------------

void bringOthers() {
  hairPart(
    "tonsure",
    "Tonsure",
    [](Ctx& c) {
      return Scalp{
        .line = hairline(c, {.front = 0.735, .temple = 0.715, .burn = 0.5, .ear = 0.57, .behind = 0.36, .nape = 0.22}),
        .thick = [](double, double t) { return 0.012 + 0.005 * smoothstep(0.75, 0.55, t); },
        .inner = 0.8,
        .fringe = 0.004,
        .top = [&c] { return 0.885 - 0.03 * (tune(c, "length") - 1); },
      };
    },
    [](Ctx& c, const Scalp& s) {
      cover(c, s, {{.t = 0.865, .n = 28, .len = 0.17, .w = 0.0135, .h = 0.0055}, {.t = 0.72, .n = 22, .len = 0.26, .w = 0.015, .h = 0.005, .phase = 0.5}, {.t = 0.57, .n = 18, .len = 0.25, .w = 0.014, .h = 0.0045}, {.t = 0.43, .n = 15, .len = 0.22, .w = 0.013, .h = 0.004, .phase = 0.5}}, [](LockSpec& o) {
        o.tip = 0.003;
        return true;
      });
    },
    HAIR,
    {},
    {.filed = filed("medieval-sail"), .walks = {"learned"}});

  hairPart(
    "sidecut",
    "Side cut",
    [](Ctx& c) {
      // clipped on one side, long on the other
      const double d = side(c) < 0 ? -1 : 1;
      const auto base = drapedThick(0.019, LONG_GAP, 50);
      const auto bare = [=](double th) { return smoothstep(0.1, 0.35, sin(th - FRONT) * d); };
      return Scalp{
        .line = hairline(c, {.front = 0.765, .temple = 0.72, .burn = 0.5, .ear = 0.58, .behind = 0.38, .nape = 0.24}),
        .thick = [=](double th, double t) { return lerp(base(th, t), 0.0045, bare(th) * smoothstep(0.86, 0.8, t)); },
        .inner = 0.75,
        .drape = [=](double th) { return (1 - bare(th)) * smoothstep(-0.55, -0.2, sin(FRONT - th) * d); },
        .fringe = 0.003,
      };
    },
    [](Ctx& c, const Scalp& s) {
      const Dims& dm = c.d;
      const double d = side(c) < 0 ? -1 : 1, hs = dm.hs;
      const bool capped = bool(c.hatLine());
      const int n = many(c, 22);
      if (c.hoodUp()) return;
      // from a parting high on the clipped side, all of it over the top and down past the ear on the other
      const Tube& head = c.t.head;
      const auto gap = gapOf(c, LONG_GAP);
      const double rest = max(dm.chinY - 0.005 * hs, dm.shoulderY + 0.07);
      const auto lowest = fall(c, T(c, 0.6), [=] { return rest; }, true);
      for (int i = 0; i < n; i++) {
        const double u = (i + 0.5) / n, sa = lerp(38, 172, u) + 5 * (hash(i) - 0.5), th = sideOf(d, sa), odd = i % 2;
        const double root = sideOf(d, lerp(-34, -150, u)), rt = lerp(0.8, 0.9, sin(u * PI)), w = (0.0185 * 22) / n;
        const double y1 = lowest(sa) - 0.014 * hash(i * 3) * hs * tune(c, "mess");
        if (capped) {
          hangLock(c, s, {.th = th, .t0 = 0.72, .y1 = y1, .w = w * 1.1, .h = 0.0065, .gap = gap, .top = T(c, 0.62), .hang = T(c, 0.5), .segs = 9, .wave = 0.0045 * tune(c, "wave"), .cut = 9});
          continue;
        }
        List<Vec3> C, N;
        const int m = thinned(c) ? 7 : 12;
        const Vec3 a = onHead(c, T(c, rt), root).p, b = onHead(c, T(c, 0.62), th).p, mid(0, head.sOf(T(c, 0.6)), dm.headZ);
        for (int j = 0; j <= m; j++) {
          const double f = double(j) / m, g = min(1, f / 0.52);
          Vec3 p, nr;
          if (f <= 0.52) {
            // over the skull: the point of it that lies in the direction the way over has come to
            const Vec3 q = a.clone().lerp(b, g).sub(mid).normalize();
            double r = 0.1 * hs, t = 0.8, ang = 0;
            for (int k = 0; k < 5; k++) {
              t = clamp(head.tOf(mid.y + q.y * r), 0.02, 0.995);
              ang = atan2(q.z, q.x);
              r = head.pos(t, ang).sub(mid).length();
            }
            head.surf(t, ang, p, nr);
            C.push_back(p.clone().addScaledVector(nr, min(limitAt(c, t), (lerp(0.008, 0.016, g) + 0.003 * odd) * hs)));
            N.push_back(nr);
          } else {
            const double h = (f - 0.52) / 0.48, y = lerp(b.y, y1, h), t = max(head.tOf(y), T(c, 0.5)), wave = 0.0055 * tune(c, "wave") * sin(h * 7 + 2 * sin(th * 2)) * h;
            head.surf(t, th + wave / 0.09, p, nr);
            const double l = either(hyp(nr.x, nr.z), 1), out = (gap(fromFront(th)) + 0.003 * odd) * hs;
            Vec3 q(p.x + (nr.x / l) * out, y, p.z + (nr.z / l) * out);
            if (sa < 80) lieOn(c, q, 0.004, true);
            else if (sa > 100) lieOn(c, q, 0.004, false);
            C.push_back(q);
            N.push_back(Vec3(nr.x / l, 0, nr.z / l));
          }
        }
        strand(c.m("main"), C, N, [=](double f) { return w * hs * hangW(f, 9); }, [=](double f) { return 0.0065 * hs * hangW(f, 9); }, [&c](const Vec3& p) { return hangSkin(c, p.y); }, 0.45, thinned(c));
      }
    },
    HAIR,
    {},
    {.filed = filed("modern scifi wasteland")});

  hairPart(
    "beehive",
    "Beehive",
    [](Ctx& c) {
      const bool flat = c.hatLine() || c.hoodUp();
      return Scalp{
        .line = hairline(c, {.front = 0.77, .temple = 0.735, .burn = 0.52, .ear = 0.58, .behind = 0.42, .nape = 0.28}),
        // piled up over the crown
        .thick = [=, &c](double th, double t) {
          Vec3 p, n;
          c.t.head.surf(t, th, p, n);
          return 0.012 + (flat ? 0 : 0.05 * tune(c, "length")) * smoothstep(0.1, 0.95, n.y) * smoothstep(0.68, 0.8, t);
        },
        .inner = 0.85,
        .rows = 22,
      };
    },
    [](Ctx& c, const Scalp& s) {
      // wound round and up, a band of hair to each turn
      slicked(c, s, 0.985);
      if (c.hoodUp()) return;
      const auto [p, n] = onHead(c, T(c, 0.5), BACK, 0.014);
      const double r = 0.022 * c.d.hs;
      ball(c.m("main"), stand(p, n, {r * 1.7, r * 0.6, r}), c.rigid(Head), {.rows = 8, .cols = 14, .warp = [](Vec3& q) { q.y *= 1 + 0.12 * sin(9 * q.x); }});
    },
    HAIR,
    {},
    {.filed = filed("machine modern"), .frame = "feminine"});

  hairPart(
    "spacebuns",
    "Twin buns",
    [](Ctx& c) { return tiedAt(c, {.front = 0.765, .temple = 0.72, .burn = 0.48, .ear = 0.58, .behind = 0.36, .nape = 0.24}); },
    [](Ctx& c, const Scalp& s) {
      const Opt<double> low = c.hatLine();
      const double hs = c.d.hs, t0 = low ? 0.5 : 0.86 + 0.18 * min(0, tune(c, "tie"));
      parted(c, s, t0, 14 * DEG);
      if (c.hoodUp()) return;
      for (const double sgn : {1, -1}) {
        const auto [p, n] = onHead(c, low ? min(T(c, t0), *low - 0.2) : T(c, t0), sideOf(sgn, low ? 128 : 104), 0.018);
        const double r = (low ? 0.024 : 0.031) * hs * (0.5 + 0.5 * tune(c, "volume"));
        knot(c, p, n, r, 0.92);
        ball(c.m("band"), stand(p.clone().addScaledVector(n, -r * 0.64), n, {r * 0.72, r * 0.28, r * 0.72}), c.rigid(Head), {.rows = 5, .cols = 12});
      }
    },
    HAIR_BAND);
}

}  // namespace

}  // namespace fx::parts

namespace fx {
void bring_parts_hairstyles() {
  parts::bringCuts();
  parts::bringCurls();
  parts::bringTied();
  parts::bringOthers();
}
}  // namespace fx
