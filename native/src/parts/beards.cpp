#include "beards.h"

#include "../anim/pose.h"
#include "../core/math.h"
#include "hair.h"

namespace fx::parts {

void moustache(Ctx& c, double size, double droop, double width, double curl) {
  const Tube& head = c.t.head;
  const double hs = c.d.hs;
  List<Vec3> pts;
  const int n = 12;
  for (int i = 0; i <= n; i++) {
    const double u = (double(i) / n) * 2 - 1;
    const double au = abs(u);
    // on the upper lip (the styles are drawn in reference head t: see hair.ts)
    const double t = T(c, 0.27 - 0.04 * droop * au * au + curl * 0.07 * smoothstep(0.7, 1, au));
    Vec3 p, normal;
    head.surf(t, FRONT + u * width * DEG, p, normal);
    pts.push_back(p.addScaledVector(normal, (0.0035 + 0.0015 * size) * hs));
  }
  sweep(c.m("main"), pts, [&](double f) {
    const double au = abs(f * 2 - 1);
    // two fat lobes that run out to points
    const double w = (0.6 + 0.4 * smoothstep(0, 0.3, au)) * (1 - 0.86 * smoothstep(0.4, 1, au));
    return Girth(0.0046 * hs * size * w, 0.0082 * hs * size * w);
  }, c.rigid(Head), {.cols = 8, .caps = true, .up = Vec3(0, 0, 1)});
}

void jawBeard(Ctx& c, const Fn<double(double a)>& top, double thick, double reach, double chin) {
  const double hs = c.d.hs;
  c.loft("main", "head", {
    .from = 0,
    .to = [top, &c](double th) { return T(c, top(fromFront(th))); },
    .rows = 10,
    .cols = 44,
    .theta = V2{FRONT - reach * DEG, FRONT + reach * DEG},
    .offset = [=](double k, double th) {
      const double a = fromFront(th);
      const double edge = (1 - smoothstep(0.62, 1, k)) * (1 - smoothstep(reach - 22, reach, a));
      // the chin and the mound round the mouth stand proud of the head's own surface
      const double relief = 0.0045 * (1 - smoothstep(18, 50, a));
      return (0.0015 + relief + (thick + chin * (1 - smoothstep(0, 55, a)) * (1 - k)) * edge) * hs;
    },
  });
}

double tuftW(double f) { return (0.5 + 0.5 * smoothstep(0, 0.3, f)) * pow(max(0, 1 - pow(f, 2.2)), 0.85); }

double jawT(const Ctx& c, double th) {
  for (double t = 0.01; t < 0.3; t += 0.01) {
    Vec3 p, n;
    c.t.head.surf(t, th, p, n);
    if (n.y > -0.45) return t;
  }
  return 0.3;
}

void tuft(Ctx& c, const Tuft& o) {
  const double hs = c.d.hs;
  const Skin& hd = c.rigid(Head);
  List<Vec3> C, N;
  Doubles h;
  const int n = 5;
  for (int i = 0; i <= n; i++) {
    const double f = double(i) / n;
    Vec3 p, normal;
    c.t.head.surf(lerp(o.t0, o.t1, f), lerp(o.th0, o.th1, f), p, normal);
    p.addScaledVector(normal, o.lift * hs * (0.2 + 0.8 * smoothstep(0, 0.4, f)));
    p.y -= o.hang * hs * f * f;
    p.z += o.fwd * hs * f * f;
    C.push_back(p);
    N.push_back(normal);
    h.push_back(o.h * hs * tuftW(f));
  }
  if (guide({.C = C, .N = N, .w = o.w * hs, .h = h, .tuft = 0.3, .cut = 0.5, .skin = [hd = hd] { return hd; }})) return;
  strand(c.m("main"), C, N, [&](double f) { return o.w * hs * tuftW(f); }, [&](double f) { return o.h * hs * tuftW(f); }, hd);
}

void jawTufts(Ctx& c, const Fn<double(double a)>& top, double thick, double reach, double len, double chin) {
  double seed = 3;
  for (const auto& [count, row] : {std::array{9, 0}, std::array{12, 1}}) {
    for (int i = 0; i < count; i++) {
      const double sa = lerp(-reach + 10, reach - 10, (i + 0.5) / count) + 5 * (hash(seed++) - 0.5);
      const double a = abs(sa);
      const double th = FRONT + sa * DEG;
      const double tTop = T(c, top(a));
      const double tJaw = jawT(c, th);
      const double mid = 1 - smoothstep(0, 55, a);
      const double r = hash(seed++);
      const double lift = thick + 0.004 + chin * mid * 0.8;
      if (row == 0) {
        // cheeks; the mouth is left clear
        if (a < 26 || tTop - tJaw < 0.06) continue;
        tuft(c, {.th0 = th, .t0 = lerp(tJaw, tTop, 0.86), .th1 = th + sign(sa) * -0.08, .t1 = lerp(tJaw, tTop, 0.3), .w = 0.017, .h = 0.006, .lift = lift * 0.8});
      } else {
        tuft(c, {
          .th0 = th,
          .t0 = lerp(tJaw, tTop, a < 26 ? 0.75 : 0.5),
          .th1 = th * 0.92 + FRONT * 0.08,
          .t1 = max(0.012, tJaw - 0.012),
          .w = 0.018 + 0.004 * mid,
          .h = 0.0075,
          .lift = lift,
          .hang = len * (0.55 + 0.45 * mid) * (0.8 + 0.4 * r),
          .fwd = 0.004 * mid,
        });
      }
    }
  }
}

double FULL_TOP(double a) {
  static const anim::Curve top = anim::curve({{0, 0.152}, {14, 0.156}, {22, 0.18}, {30, 0.232}, {42, 0.285}, {58, 0.345}, {78, 0.43}, {98, 0.44}});
  return top(a);
}

namespace {

void bring() {
  registerPart({
    .id = "moustache",
    .slot = "beard",
    .label = "Moustache",
    .channels = BEARD,
    .build = [](Ctx& c) { moustache(c, 1.15, 1, 22); },
  });

  registerPart({
    .id = "goatee",
    .slot = "beard",
    .label = "Goatee",
    .tags = {"jaw"},
    .channels = BEARD,
    .build = [](Ctx& c) {
      groomed(c, [&] {
        moustache(c, 0.95, 1.5, 20);
        jawBeard(c, [](double a) { return 0.16 - 0.1 * smoothstep(8, 34, a); }, 0.01, 36, 0.01);
        // the tuft: a few locks drawn to a point under the chin (they end at the edge of the jaw and hang from there: taken
        // on under it to the throat they are a spike down to the collar)
        for (const auto& [sa, len, w] : {V3{0, 0.025, 0.017}, V3{-9, 0.017, 0.013}, V3{9, 0.018, 0.013}}) {
          const double th = FRONT + sa * DEG, th1 = FRONT + sa * 0.5 * DEG;
          tuft(c, {.th0 = th, .t0 = T(c, 0.13), .th1 = th1, .t1 = max(0.012, jawT(c, th1) - 0.012), .w = w, .h = w * 0.75, .lift = 0.011, .hang = len, .fwd = 0.006});
        }
      });
    },
  });

  registerPart({
    .id = "full",
    .slot = "beard",
    .label = "Full beard",
    .tags = {"jaw", "wide"},
    .channels = BEARD,
    .build = [](Ctx& c) {
      groomed(c, [&] {
        moustache(c, 1.1, 1.2, 22);
        jawBeard(c, FULL_TOP, 0.012);
        jawTufts(c, FULL_TOP, 0.012, 98, 0.022);
      });
    },
  });

  registerPart({
    .id = "long",
    .slot = "beard",
    .label = "Long beard",
    .tags = {"jaw", "wide", "long"},
    .channels = BEARD,
    .build = [](Ctx& c) {
      groomed(c, [&] {
        const auto& d = c.d;
        const double hs = d.hs;
        const Tube& torso = c.t.torso;
        moustache(c, 1.2, 1.8, 23);
        jawBeard(c, FULL_TOP, 0.015, 98, 0.018);
        jawTufts(c, FULL_TOP, 0.015, 98, 0.03, 0.018);
        // the long part rests on the chest, in front of whatever is worn there: heights under the chin, how far behind
        // the chin it may be there and how far before what is worn
        const double chin = d.chinY;
        struct Fall { double y, back, over; };
        constexpr Fall FALL[] = {{0.035, 0.012, 0}, {-0.01, 0.004, 0.02}, {-0.06, 0.006, 0.03}, {-0.12, 0.014, 0.03}, {-0.18, 0.026, 0.026}, {-0.235, 0.04, 0.02}};
        // it starts on the front of the chin and falls from there
        Vec3 p0, n0;
        c.t.head.surf(c.t.head.tOf(chin + FALL[0].y * hs), FRONT, p0, n0);
        const double chinZ = p0.z;
        List<Vec3> pts;
        for (const Fall& at : FALL) {
          const double y = chin + at.y * hs;
          double z = chinZ - at.back * hs;
          if (!pts.empty()) {
            const double tt = torso.tOf(y);
            z = max(z, tt < torso.m("neckBase") ? torso.pos(tt, FRONT).z + topLayer(c) + at.over * hs : 0);
          }
          pts.push_back(Vec3(0, y, z));
        }
        // (by value: the hair is combed when all of it is drawn, and asks for it then)
        const auto skinAt = [chin, neckY = d.neckY](const Vec3& p) {
          const double hd = smoothstep(neckY - 0.01, chin + 0.01, p.y);
          Skin s{};
          s[Head] = float(0.35 + 0.65 * hd);
          s[Chest] = float(0.65 * (1 - hd));
          return s;
        };
        // the body of it, then thick locks over it that end in points at different lengths
        const Vec3 fwd(0, 0, 1);
        sweep(c.m("main"), {pts.begin(), pts.begin() + 5}, [&](double f) {
          const double w = sin(PI * pow(lerp(0.12, 1, f), 0.8));
          return Girth((0.01 + 0.02 * w) * hs, (0.012 + 0.046 * w) * hs);
        }, skinAt, {.cols = 10, .caps = true, .up = fwd});
        const int n = static_cast<int>(pts.size());
        for (const V3& lock : {V3{0, 1, 1.15}, V3{-0.42, 0.86, 1}, V3{0.42, 0.82, 1}, V3{-0.8, 0.64, 0.85}, V3{0.8, 0.68, 0.85}}) {
          const double u = lock[0], len = lock[1], wide = lock[2];
          List<Vec3> C;
          Doubles h;
          for (int j = 0; j < 9; j++) {
            const double f = j / 8.0;
            const double g = f * len * (n - 1);
            const int j0 = std::min(static_cast<int>(floor(g)), n - 2);
            Vec3 p = pts[j0].clone().lerp(pts[j0 + 1], g - j0);
            const double w = sin(PI * pow(lerp(0.1, 0.96, f), 0.8));
            p.x += u * (0.012 + 0.05 * w) * hs;
            p.z += (0.012 + 0.014 * w - 0.014 * abs(u)) * hs;
            C.push_back(p);
            h.push_back(0.012 * hs * tuftW(f));
          }
          const List<Vec3> N(C.size(), fwd);
          if (guide({.C = C, .N = N, .w = 0.024 * wide * hs, .h = h, .tuft = 0.2, .cut = 0.5, .hangs = true, .skin = skinAt})) continue;
          strand(c.m("main"), C, N, [&](double f) { return 0.024 * wide * hs * tuftW(f * 0.9 + 0.1 * f * f); }, [&](double f) { return 0.012 * hs * tuftW(f); }, skinAt, 0.6);
        }
      });
    },
  });

  registerPart({
    .id = "chops",
    .slot = "beard",
    .label = "Mutton chops",
    .tags = {"jaw", "wide"},
    .channels = BEARD,
    .build = [](Ctx& c) {
      groomed(c, [&] {
        const double hs = c.d.hs;
        moustache(c, 1.1, 1.3, 26);
        const anim::Curve lo = anim::curve({{24, 0.2}, {44, 0.1}, {60, 0.07}, {96, 0.12}});
        const anim::Curve hi = anim::curve({{24, 0.27}, {44, 0.33}, {70, 0.42}, {96, 0.46}});
        for (const double sgn : {1, -1}) {
          c.loft("main", "head", {
            .from = [lo, &c](double th) { return T(c, lo(fromFront(th))); },
            .to = [hi, &c](double th) { return T(c, hi(fromFront(th))); },
            .rows = 7,
            .cols = 12,
            .theta = sgn > 0 ? V2{FRONT - 96 * DEG, FRONT - 24 * DEG} : V2{FRONT + 24 * DEG, FRONT + 96 * DEG},
            .offset = [hs](double k, double th) {
              const double a = fromFront(th);
              const double edge = pow(sin(PI * k), 0.6) * smoothstep(24, 36, a) * (1 - smoothstep(84, 96, a));
              return (0.003 + 0.012 * edge) * hs;
            },
          });
          // tufts along the jaw, swept forward to a point
          for (int i = 0; i < 5; i++) {
            const double a = lerp(34, 88, i / 4.0);
            const double th = FRONT - sgn * a * DEG;
            const double tLo = T(c, lo(a));
            const double tHi = T(c, hi(a));
            tuft(c, {.th0 = th, .t0 = lerp(tLo, tHi, 0.8), .th1 = th + sgn * 0.16, .t1 = tLo - 0.025, .w = 0.017, .h = 0.007, .lift = 0.014, .hang = 0.008, .fwd = 0.003});
          }
        }
      });
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_beards() { parts::bring(); } }
