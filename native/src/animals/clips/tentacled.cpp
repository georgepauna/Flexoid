#include "tentacled.h"

namespace fx::animals::tentacled_clips {

using tentacled::Going;
using tentacled::Pace;

namespace {

using A = ClipContext;
/** One of several arms: the way it goes, and how much of a round, or how many seconds, it is later than the first. */
struct Late { double way, later; };

void play(const TentFn& fn, APose& p, double t, double u, const A& a) {
  Moment m(tentacled::skelOf(p.skel), p);
  m.t = t, m.u = u;
  p.through = true;
  fn(p, t, u, a, m);
  m.set();
}
/** Its place in a round, 0 to 1. */
double part(double v) { return v - floor(v); }
/** The arm as it is modelled, to say something of its own of. */
Arm fresh(const Moment& m, const Arm& a) { return Arm(m.skel, a.info); }
/** An arm held ahead with the others, a little apart, its end hanging; `wide` how far apart (1). */
Arm& trail(Arm& a, double at, double much = 1, double wide = 1) {
  a.flat(-90, 1).lift([&](double f) { return wide * (30 * pow(1 - f, 1.4) + 16 * (a.h - 0.4) * f); });
  return a.droop(12 * wide + 20 * wide * a.h).wave({.at = at + a.h, .up = 9 * much, .side = 9 * much, .turns = 0.7, .from = 0.25});
}
/** On its back in the sand, which is where it lives: arms up, the bell a saucer under it. */
void garden(Moment& m, double at, double much, double k = 0.4) {
  m.p.roll += 180;
  m.y -= m.skel.high - m.style.low;
  m.each([&](Arm& a) { a.flat(-64 + 16 * a.h, 1).lift([&](double f) { return 26 * f * a.h; }).wave({.at = at + a.h, .up = 9 * much, .side = 11 * much, .turns = 0.8, .from = 0.1}); }, "arm");
  m.each([&](Arm& a) { a.flat(-58 + 10 * a.h, 1).lift([](double f) { return 34 * f; }).wave({.at = at + a.h, .up = 7 * much, .side = 9 * much, .turns = 0.7, .from = 0.1}); }, "lip");
  // it beats where it lies, to have fresh water over it
  const double c = squeeze(at * 3) * k;
  m.each([&](Arm& a) { a.lift([&](double f) { return -(16 + 30 * f) * c + 8; }); }, "rim");
}
/** How far out its arms go. */
double span(const Moment& m) {
  const auto& a = m.skel.arms[0];
  return a.long_ + hypot(a.joint[0].x, a.joint[0].z);
}

}  // namespace

AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, TentFn fn, const ClipMore& more) {
  return clipOf(label, kind, length, loop, [=](APose& p, double t, double u, const A& a) { play(fn, p, t, u, a); }, more);
}
void grow(APose& p, std::string_view bone, double x, double y, double z) {
  if (!p.skel.has(bone)) return;
  const V3* w = p.scales.get(bone);
  p.scales.set(bone, w ? V3{(*w)[0] * x, (*w)[1] * y, (*w)[2] * z} : V3{x, y, z});
}
void breathe(Moment& m, double at, double much) {
  const double v = part(at), s = v < 0.6 ? smoothstep(0, 0.6, v) : 1 - smoothstep(0.6, 1, v), g = 0.055 * much;
  grow(m.p, "Mantle", 1 + g * (s - 0.35), 1 + 0.4 * g * (s - 0.35));
  grow(m.p, "Siphon", 1 + 0.16 * much * hold(v, 0.55, 0.68, 0.8, 0.98));
}
void sack(APose& p, double back, double left, double late) { p.turn("Mantle", -back, 0, -left).turn("Mantle2", -back * late, 0, -left * late); }
void gaze(APose& p, double left, double up, double tilt) {
  p.turn("Head", -up * 0.6, left * 0.6, -tilt);
  p.look(clamp(left * 0.45, -24, 24), clamp(up * 0.5, -18, 18));
}
Arm& lie(Arm& a, const Moment& m, double at, double much, double wind, double curl) {
  const TentStyle& s = m.style;
  a.flat(0, 0).bend([&](double f) { return s.wind * wind * smoothstep(0.12, 0.6, f) * sin(TAU * (0.7 * f + a.h * 1.3)); });
  a.wave({.at = at + a.h, .side = 9 * much, .turns = 0.7, .from = 0.4});
  // (one is nearly straight, the next a crosier)
  return a.curl(s.curl * curl * (0.25 + 1.1 * mod(a.h * 3.7, 1)) + 24 * much * wave(at + a.h * 1.7), 0.58);
}
Step step(double at, double down) {
  const double v0 = part(at);
  if (v0 < down) return {1 - (2 * v0) / down, 0};
  const double v = (v0 - down) / (1 - down), v2 = v * v, v3 = v2 * v, k = (-2 / down) * (1 - down);
  return {-(2 * v3 - 3 * v2 + 1) + (v3 - 2 * v2 + v) * k + (-2 * v3 + 3 * v2) + (v3 - v2) * k, pow(sin(PI * pow(v, 0.85)), 1.2)};
}

// ---- four ways of being one ----------------------------------------------------------------------------------------------------------------------
const TentStyle& STANDING() {
  static const TentStyle way{
    .hold = "stand",
    .ease = [](Moment& m, double at, double much) {
      m.each([&](Arm& a) { lie(a, m, at, much).plant(1); });
      m.fins = {at * 3, 0.3 * much, 0};
      breathe(m, at * 2, much);
      m.y += 0.008 * much * wave(at * 2 + 0.2);
      sack(m.p, 2.4 * much * wave(at * 2 - 0.1), 1.6 * much * wave(at + 0.3));
    },
    .go = [](Moment& m, double u, const Pace& g, const Going& o) {
      const double fast = o.fast, turn = o.turn;
      const double half = (g.stride * m.skel.high * g.down) / 2;
      APose& p = m.p;
      m.each([&](Arm& a, int i) {
        const Step s = step(u + (i % 2 ? 0.5 : 0) + 0.2 * (a.h - 0.5), g.down);
        const Vec3& r = a.info.stand;
        const double l = either(hypot(r.x, r.z), 1), go = s.way * half;
        lie(a, m, u, 0.5, 0.75, 0.6);
        a.plant(1, {.spread = 0.96, .x = turn ? (go * turn * r.z) / l : 0, .y = g.lift * s.up, .z = turn ? (go * turn * -r.x) / l : go, .arch = m.style.arch + 22 * s.up, .land = m.style.land * (1 - 0.7 * s.up)});
        // the end of an arm that is lifted trails, and rolls out again as it comes down ahead
        a.curl(95 * s.up * (0.6 + 0.6 * a.h), 0.5).sweep(-26 * s.way * a.left() * (1 - fast * 0.5), 0.45);
      });
      m.y += (0.014 + 0.02 * fast) * wave(u * 2 + 0.1) - 0.02 * fast;
      m.x += 0.012 * wave(u);
      if (!turn) m.z += 0.01 * wave(u * 2 + 0.35);
      m.fins = {u * 2 + 0.2, 0.35 + 0.3 * fast, 0.2 + 0.4 * fast};
      p.up -= 3 + 9 * fast;
      p.roll += 2.2 * wave(u + 0.05);
      sack(p, (turn ? 0 : 3 + 7 * fast) + (3 + 4 * fast) * wave(u * 2 - 0.12), 3 * wave(u - 0.12) + 5 * turn);
      p.turn("Head", -(3 + 8 * fast) - 1.5 * wave(u * 2), 7 * turn);
      breathe(m, u * 2, 0.8 + fast);
    },
    .swim = [](Moment& m, double u, double fast) {
      // the mantle leads and the arms trail; they are spread as an umbrella is and shut with a snap
      APose& p = m.p;
      const double open = keys(u, {{0, 0.16}, {0.34, 1}, {0.42, 1}, {0.6, 0.02}, {0.8, 0}, {1, 0.16}}) * lerp(1, 0.72, fast), v = keys(u, {{0, 0}, {0.4, -1}, {0.62, 0.9}, {1, 0}});
      m.float_ = true;
      m.y += m.style.hover;
      m.fins = {u * 2 + 0.1, 1 - 0.3 * fast, 0.2 + 0.4 * fast};
      p.up -= 78 - 5 * v;
      m.z += 0.07 * v;
      m.each([&](Arm& a) {
        a.flat(-88, 1).lift([&](double f) { return open * (78 * pow(1 - f, 0.8) + 16 - 46 * f); });
        a.wave({.at = u + a.h * 0.25, .up = 9 + 5 * (1 - open), .side = 7, .turns = 0.9, .from = 0.2});
        a.bend([&](double f) { return 16 * f * sin(TAU * a.h); });
      });
      grow(p, "Mantle", 1 + 0.07 * open - 0.05 * (1 - open), 1 - 0.03 * open + 0.04 * (1 - open));
      grow(p, "Siphon", 1 + 0.25 * hold(u, 0.4, 0.5, 0.65, 0.8));
      sack(p, -6 + 5 * v);
      p.turn("Head", -20);
    },
    .hide = [](Moment& m, double k, double at) {
      m.to(k, [&](Moment& b) {
        b.sit(1);
        b.fins = {at, 0.12, 0.7};
        b.each([&](Arm& a, int i) {
          // drawn in and wound round it as a rope is laid up, each over the one before
          const int odd = i % 2;
          a.flat(0, 0).plant(1, {.spread = 0.86 + 0.12 * odd, .arch = 4, .land = 30}).bend([&](double f) { return (86 + 14 * odd) * smoothstep(0.32, 0.56, f) + 130 * smoothstep(0.5, 1, f); }).lift([&](double f) { return (4 + 14 * a.h) * smoothstep(0.55, 0.8, f) - 12 * smoothstep(0.75, 1, f); });
        });
        grow(b.p, "Mantle", 0.98, 0.9, 1);
        breathe(b, at, 0.8);
        sack(b.p, 9 + 1.5 * wave(at));
        b.p.turn("Head", 6);
        b.p.blink(0.5);
      });
    },
    .show = [](Moment& m, double k, double at) {
      m.to(k, [&](Moment& b) {
        b.y += 0.07;
        b.p.up += 9;
        b.each([&](Arm& a) {
          // the ones behind hold it up, the ones ahead are spread as wide as they go, suckers out
          const double fore = smoothstep(-0.55, 0.1, a.ahead());
          lie(a, b, at, 0.4, 0.5).plant(1 - fore, {.spread = 0.84});
          if (fore > 0) a.to(fore, fresh(b, a).flat(26 + 16 * a.h, 1).curl(74 + 46 * a.h + 9 * wave(at + a.h), 0.42).wave({.at = at + a.h, .up = 8, .side = 8, .turns = 0.6}));
        });
        grow(b.p, "Mantle", 1.06, 1.08);
        breathe(b, at * 2, 1.4);
        sack(b.p, -7);
      });
    },
    .limp = [](Moment& m, double k) {
      m.to(k, [](Moment& b) {
        b.sit(1);
        b.p.roll += 9;
        b.p.up += 5;
        b.each([](Arm& a) { a.flat(0, 0).plant(0.75, {.spread = 1.12, .arch = 12, .land = 14}).bend([&](double f) { return 34 * sin(TAU * (0.55 * f + a.h)) * smoothstep(0.1, 0.5, f); }); });
        grow(b.p, "Mantle", 1.03, 0.86);
        sack(b.p, 24, 16, 1.2);
        b.p.turn("Head", 4, 0, 6);
        b.p.blink(0.62);
      });
    },
  };
  return way;
}

const TentStyle& LEVEL() {
  static const TentStyle way{
    .hold = "hang",
    .ease = [](Moment& m, double at, double much) {
      APose& p = m.p;
      m.float_ = true;
      m.y += m.style.hover + 0.018 * much * wave(at);
      m.z += 0.014 * much * wave(at + 0.3);
      p.up += 2 + 2.4 * much * wave(at + 0.15);
      p.roll += 2.2 * much * wave(at + 0.4);
      m.each([&](Arm& a) { trail(a, at, much); });
      breathe(m, at * 2, 0.8 * much);
      m.fins = {at * 4, 0.55 * much, 0};
    },
    .go = [](Moment& m, double u, const Pace&, const Going& o) {
      const double fast = o.fast, turn = o.turn;
      APose& p = m.p;
      m.float_ = true;
      m.y += m.style.hover + 0.012 * wave(u * 2);
      p.up -= 3 + 4 * fast;
      p.roll += 2 * wave(u) + 7 * turn;
      m.each([&](Arm& a) { trail(a, u, 0.6, 0.45 - 0.3 * fast).bend([&](double f) { return 24 * turn * f * cos(a.info.way * 0.01745); }); });
      breathe(m, u * 2, 1 + fast);
      m.fins = {u * 2, 1 + 0.4 * fast, 0.1};
    },
    .swim = [](Moment& m, double u, double fast) {
      if (!fast) return LEVEL().go(m, u, {.stride = 1, .down = 1, .lift = 0}, {.fast = 0.5, .turn = 0});
      // turned about, the mantle ahead: filled, and emptied at a stroke
      APose& p = m.p;
      const double fill = keys(u, {{0, 0.15}, {0.36, 1}, {0.44, 1}, {0.6, -0.1}, {0.8, 0}, {1, 0.15}}), v = keys(u, {{0, 0}, {0.42, -1}, {0.62, 0.9}, {1, 0}});
      m.float_ = true;
      m.y += m.style.hover;
      p.left += 180;
      m.z += 0.08 * v;
      p.up += 3 * v;
      m.each([&](Arm& a) { a.flat(-88, 1).lift([&](double f) { return 20 * max(0, fill) * sin(PI * f); }).wave({.at = u + a.h, .up = 6, .side = 6, .turns = 0.8, .from = 0.3}); });
      grow(p, "Mantle", 1 + 0.09 * fill, 1 + 0.09 * fill, 1 - 0.03 * fill);
      grow(p, "Siphon", 1 + 0.35 * hold(u, 0.42, 0.5, 0.64, 0.8));
      m.fins = {u, 0.35, 1};
    },
    .hide = [](Moment& m, double k, double at) {
      m.to(k, [&](Moment& b) {
        b.sit(1);
        b.p.up -= 2;
        b.each([&](Arm& a) { trail(a, at, 0.25, 0.3).droop(18, 0); });
        breathe(b, at, 0.8);
        b.fins = {at * 2, 0.2, 0.4};
        b.p.blink(0.5);
      });
    },
    .show = [](Moment& m, double k, double at) {
      m.to(k, [&](Moment& b) {
        LEVEL().ease(b, at, 0.6);
        b.p.up += 16;
        b.each([&](Arm& a) { a.flat(-28 + 14 * a.h, 1).curl(60 + 50 * a.h + 8 * wave(at + a.h), 0.35).wave({.at = at + a.h, .up = 7, .side = 9, .turns = 0.6}); });
        grow(b.p, "Mantle", 1.08, 1.08, 1);
        b.fins = {at * 6, 0.8, -0.4};
      });
    },
    .limp = [](Moment& m, double k) {
      m.to(k, [](Moment& b) {
        b.sit(1);
        // (belly up; one in a shell falls on its side)
        b.p.roll += b.p.skel.has("LeftFin") || b.p.skel.has("LeftSkirt1") ? 163 : 82;
        b.each([](Arm& a) { a.flat(-84 + 26 * a.h, 1).bend([&](double f) { return 40 * f * sin(TAU * a.h); }); });
        grow(b.p, "Mantle", 0.94, 0.94, 1);
        b.fins = {0, 0, 0.5};
        b.p.blink(0.62);
      });
    },
    .own = {
      // the long two throw out for a morsel and hand it to the short ones, which pass it in
      {"Eat", [](APose& p, double t, double u, const A&, Moment& m) {
        m.ease(u, 0.6);
        const double k = hold(u, 0.12, 0.34, 0.5, 0.72), chew = max(0, wave(u * 6)) * hold(u, 0.4, 0.55, 0.85, 0.98);
        m.each([&](Arm& a) { a.curl(-190 * k, 0.3).lift(8 * k); }, "club");
        m.each([&](Arm& a) { a.lift([&](double f) { return 26 * hold(u, 0.05, 0.25, 0.36, 0.5) * (1 - f); }).curl(-(90 + 40 * a.h) * hold(u, 0.4, 0.55, 0.85, 0.98) - 30 * chew, 0.3); }, "arm");
        m.z += 0.02 * k;
        p.up -= 5;
        gaze(p, 0, -5);
        p.blink(max(0.2, blinks(t, 1.4)));
      }},
      // it rocks and rolls, its arms a fan that opens and shuts
      {"Happy", [](APose& p, double, double u, const A&, Moment& m) {
        m.ease(u, 0.5);
        p.roll += 16 * wave(u);
        p.up += 7 * wave(u * 2 + 0.1);
        m.y += 0.025 * wave(u * 2);
        m.each([&](Arm& a) { a.lift([&](double f) { return (22 + 20 * wave(u * 2)) * (1 - 0.6 * f); }).curl(70 + 50 * wave(u * 2 + a.h), 0.4); });
        m.fins = {u * 4, 1.1, 0};
        p.blink(0.35);
      }},
      {"Stretch", [](APose& p, double t, double u, const A&, Moment& m) {
        m.ease(u, 0.6);
        const double k = hold(t, 0.2, 1.2, 1.9, 2.9);
        p.up += 7 * k;
        m.each([&](Arm& a) {
          a.to(hold(t, 0.15 + 0.4 * a.h, 1.1 + 0.3 * a.h, 1.9, 2.8), fresh(m, a).flat(-90, 1).lift([](double f) { return 34 - 30 * f; }));
          a.curl(90 * hold(t, 1.9, 2.15, 2.3, 2.9) * a.h, 0.6);
        });
        grow(p, "Mantle", 1 - 0.05 * k, 1 - 0.05 * k, 1 + 0.1 * k);
        m.fins.back = -0.5 * k;
        p.blink(hold(t, 0.7, 1.1, 1.8, 2.2));
      }},
      // drawn back, and the long two shot out as straight as rods (or all of them at once, where it has none)
      {"Attack", [](APose& p, double t, double u, const A&, Moment& m) {
        m.ease(u, 0.5);
        const double g = keys(t, {{0, 0}, {0.45, 1}, {0.52, 1}, {0.68, -1}, {0.9, -0.8}, {1.5, 0}}), back = max(0, g), out = max(0, -g);
        const bool clubs = std::ranges::any_of(m.arms, [](const Arm& a) { return a.info.kind == "club"; });
        m.z += -0.02 * back + 0.03 * out;
        p.up += 9 * back - 3 * out;
        m.each([&](Arm& a) { a.curl(-230 * back, 0.15).to(out, fresh(m, a).flat(-90, 1).lift([](double f) { return 5 - 10 * f; })); }, "club");
        m.each([&](Arm& a) { a.lift([&](double f) { return (clubs ? 40 * out : 62 * back - 12 * out) * (1 - f * 0.4); }).curl(clubs ? 70 * out : 90 * back, 0.4); }, "arm");
        m.fins.back = back * 0.7 - out * 0.4;
        p.blink(0.3 * hold(t, 0.1, 0.3, 0.9, 1.3));
      }},
      // it turns over and sinks
      {"Die", [](APose& p, double t, double u, const A&, Moment& m) {
        const double w = hold(t, 0, 0.3, 0.6, 1.3);
        m.ease(u, 0.4 * (1 - ramp(t, 0.6, 1.6)));
        m.each([&](Arm& a) { a.lift([&](double f) { return 40 * w * (1 - f); }).curl(90 * w * wave(t * 1.6 + a.h), 0.3); });
        m.style.limp(m, ramp(t, 0.3, 2.2));
        m.float_ = false;
        p.blink(0.4 * ramp(t, 0.9, 1.6));
      }},
    },
  };
  return way;
}

double squeeze(double v) { return keys(part(v), {{0, 0}, {0.2, 1}, {0.3, 0.94}, {0.78, 0}, {1, 0}}); }
void beat(Moment& m, double v, double k) {
  const double c = squeeze(v) * k, f0 = part(v);
  m.each([&](Arm& a) { a.lift([&](double f) { return -(20 + 44 * f) * c + 9 * k * hold(f0, 0.62, 0.78, 0.86, 1); }); }, "rim");
  grow(m.p, "Crown", 1 - 0.06 * c, 1 + 0.13 * c);
  m.y += 0.055 * k * keys(f0, {{0, -0.5}, {0.12, -0.42}, {0.36, 0.5}, {0.52, 0.55}, {1, -0.5}});
  m.each([&](Arm& a) { a.lift([&](double f) { return k * (6 + 26 * f) * (0.5 - squeeze(v - 0.12 - 0.42 * f)); }); }, "arm");
  m.each([&](Arm& a) { a.lift([&](double f) { return k * 0.6 * (6 + 26 * f) * (0.5 - squeeze(v - 0.12 - 0.42 * f)); }); }, "lip");
}
void hangs(Moment& m, double at, double much, double wide, double stiff) {
  m.each([&](Arm& a) { a.flat(-90, stiff).lift([&](double f) { return wide * (0.6 + 0.8 * a.h) * (1 - 0.6 * f); }).wave({.at = at + a.h, .up = 9 * much, .side = 13 * much, .turns = 1.05, .from = 0.06}); }, "arm");
  m.each([&](Arm& a) { a.flat(-90, stiff).lift([&](double f) { return wide * 0.5 * (1 - f); }).wave({.at = at + a.h + 0.3, .up = 8 * much, .side = 9 * much, .turns = 0.9, .from = 0.05}); }, "lip");
}
const TentStyle& HANGING() {
  static const TentStyle way{
    .hold = "hang",
    .ease = [](Moment& m, double at, double much) {
      if (m.style.over) return garden(m, at, much);
      m.float_ = true;
      m.y += m.style.hover;
      hangs(m, at * 2, much);
      beat(m, at * 3, 0.42 * much);
      m.p.up += 3 * much * wave(at + 0.1);
      m.p.roll += 3.5 * much * wave(at * 2 + 0.35);
    },
    .go = [](Moment& m, double u, const Pace&, const Going& o) {
      const double fast = o.fast, turn = o.turn;
      m.float_ = true;
      m.y += m.style.hover;
      hangs(m, u, 0.8, 6, 0.55 + 0.3 * fast);
      beat(m, u, 0.75 + 0.25 * fast);
      // (its top goes first)
      m.p.up -= lerp(24, 62, fast) * (turn ? 0.4 : 1) + 7 * squeeze(u) - 3;
      m.p.roll += 3 * wave(u + 0.2) + 14 * turn;
      if (turn) m.each([&](Arm& a) { a.sweep(-34 * turn, 0.1); }, "arm");
    },
    .swim = [](Moment& m, double u, double fast) {
      m.float_ = true;
      m.y += m.style.hover;
      hangs(m, u, 0.7, 5, 0.7);
      beat(m, u, 1);
      m.p.up -= 34 + 30 * fast;
      m.z += (0.03 + 0.03 * fast) * keys(u, {{0, -0.5}, {0.12, -0.45}, {0.36, 0.5}, {0.5, 0.55}, {1, -0.5}});
      m.p.roll += 4 * wave(u + 0.1);
    },
    .hide = [](Moment& m, double k, double at) {
      // (what touches the ground on the way down lies down on it)
      if (k > 0) m.float_ = false;
      m.to(k, [&](Moment& b) {
        if (b.style.over) {
          garden(b, at, 0.2, 0.12);
          b.each([](Arm& a) { a.curl(120, 0.15); }, "arm");
          b.each([](Arm& a) { a.curl(90, 0.15); }, "lip");
          return;
        }
        // the bell down on its heap of threads like a tea cosy
        b.sit(1);
        b.each([](Arm& a) { a.flat(-60, 0).lift([](double f) { return 58 * smoothstep(0, 0.3, f); }).bend([&](double f) { return (a.info.i % 2 ? 1 : 0.8) * 120 * f * f + 30 * sin(TAU * (f + a.h)); }); }, "arm");
        b.each([](Arm& a) { a.flat(-60, 0).lift([](double f) { return 60 * smoothstep(0, 0.4, f); }).bend([](double f) { return 150 * f; }); }, "lip");
        b.each([&](Arm& a) { a.lift([&](double f) { return 6 + 5 * f - 5 * wave(at); }); }, "rim");
        grow(b.p, "Crown", 1.03, 0.9 + 0.03 * wave(at));
        b.p.roll += 4;
        b.p.up += 3 * wave(at);
        b.p.blink(0.5);
      });
    },
    .show = [](Moment& m, double k, double at) {
      m.to(k, [&](Moment& b) {
        if (b.style.over) {
          garden(b, at, 1.4, 0.8);
          b.each([](Arm& a) { a.lift(26).curl(50, 0.4); }, "arm");
          return;
        }
        b.float_ = true;
        b.y += b.style.hover + 0.08 + 0.02 * wave(at * 2);
        // open as wide as it goes, and everything that stings held out
        b.each([&](Arm& a) { a.lift([&](double f) { return 16 + 22 * f + 4 * wave(at * 3); }); }, "rim");
        b.each([&](Arm& a) { a.flat(-30 + 16 * a.h, 0.4).curl(-46 - 30 * a.h, 0.35).wave({.at = at * 2 + a.h, .up = 13, .side = 15, .turns = 1, .from = 0.1}); }, "arm");
        b.each([&](Arm& a) { a.flat(-74, 0.4).wave({.at = at * 2 + a.h, .up = 12, .side = 14, .turns = 1.1}); }, "lip");
        grow(b.p, "Crown", 1.05, 0.94);
      });
    },
    .limp = [](Moment& m, double k) {
      if (k > 0) m.float_ = false;
      m.to(k, [](Moment& b) {
        const bool over = b.style.over;
        b.sit(1);
        b.p.roll += over ? 164 : 12;
        b.each([&](Arm& a) { a.lift([&](double f) { return over ? 10 : 14 + 18 * f; }); }, "rim");
        for (const char* kind : {"arm", "lip"}) b.each([](Arm& a) { a.flat(-50, 0).lift([](double f) { return 47 * smoothstep(0, 0.3, f); }).bend([&](double f) { return 60 * sin(TAU * (0.7 * f + a.h)); }); }, kind);
        grow(b.p, "Crown", 1.1, 0.55);
        b.p.blink(0.62);
      });
    },
    .own = {
      // a thread with something on it is drawn up to the middle, and the frills pass it on
      {"Eat", [](APose& p, double t, double u, const A&, Moment& m) {
        m.ease(u, 0.6);
        for (const auto& [w, d] : {Late{30, 0}, Late{-60, 0.5}}) m.near(w).curl(-230 * hold(mod(u + d, 1), 0.1, 0.4, 0.55, 0.85), 0.05, 0.9);
        m.each([&](Arm& a) { a.curl(-40 * hold(u, 0.25, 0.45, 0.7, 0.9)).wave({.at = u * 6 + a.h, .up = 9, .side = 5, .turns = 1.4, .from = 0.2}); }, "lip");
        p.blink(max(0.2, blinks(t, 1.4)));
      }},
      // it spins, and all it has flies out round it
      {"Happy", [](APose& p, double, double u, const A&, Moment& m) {
        m.ease(u, 0.5);
        const bool over = m.style.over;
        if (!over) p.left += 360 * u;
        else p.roll += 6 * wave(u);
        beat(m, u * 2, 0.8);
        m.each([&](Arm& a) { a.lift([&](double f) { return 34 + 12 * wave(u * 2 - 0.3 * f); }).sweep(over ? 0 : -34, 0.1); }, "arm");
        m.each([&](Arm& a) { a.lift(16).sweep(over ? 20 * wave(u) : -26, 0.1); }, "lip");
        p.blink(0.35);
      }},
      {"Stretch", [](APose& p, double t, double u, const A&, Moment& m) {
        const double k = hold(t, 0.2, 1.3, 1.9, 2.9);
        m.ease(u, 1 - 0.7 * k);
        m.each([&](Arm& a) { a.lift(-22 * k + 34 * hold(t, 1.8, 2.1, 2.3, 2.9)); }, "rim");
        grow(p, "Crown", 1 - 0.06 * k, 1 + 0.24 * k);
        m.y += 0.05 * k;
        p.blink(hold(t, 0.7, 1.1, 1.8, 2.2));
      }},
      // the threads on the near side are drawn up and thrown
      {"Attack", [](APose& p, double t, double u, const A&, Moment& m) {
        m.ease(u, 0.5);
        const double g = keys(t, {{0, 0}, {0.45, 1}, {0.52, 1}, {0.72, -1}, {0.95, -0.8}, {1.5, 0}}), back = max(0, g), out = max(0, -g);
        const bool over = m.style.over;
        p.up += (over ? -8 : 1) * (-12 * back + 22 * out) * (over ? 0.1 : 1);
        m.each([&](Arm& a) {
          const double w = pow(max(0, a.ahead()), 0.6);
          if (w > 0.05) a.curl(200 * back * w, 0.05, 0.8).to(out * w, fresh(m, a).flat(over ? -50 : -12 - 10 * a.h, 0).lift([](double f) { return 8 - 16 * f; }));
        }, "arm");
        m.each([&](Arm& a) { a.lift([&](double f) { return 16 * out * f - 30 * back * f; }); }, "rim");
        m.z += 0.05 * out - 0.03 * back;
        p.blink(0.3 * hold(t, 0.1, 0.3, 0.9, 1.3));
      }},
      // shut tight, and everything pulled up under it
      {"Scared", [](APose& p, double t, double u, const A&, Moment& m) {
        m.ease(u, 0.3);
        m.each([&](Arm& a) { a.lift([&](double f) { return -(18 + 34 * f) + 3 * wave(u * 10); }); }, "rim");
        m.each([](Arm& a) { a.curl(-300 - 60 * a.h, 0.1, 0.9); }, "arm");
        m.each([](Arm& a) { a.curl(-220, 0.1, 0.9); }, "lip");
        grow(p, "Crown", 0.95, 1.08);
        p.x += 0.008 * sin(t * TAU * 5);
        p.roll += 1.4 * wave(u * 12);
        p.blink(0.2);
      }},
      {"Hurt", [](APose& p, double t, double u, const A&, Moment& m) {
        const double k = keys(t, {{0, 0}, {0.12, 1}, {0.35, 0.5}, {0.7, -0.06}, {0.9, 0}});
        m.ease(u, 0.4);
        m.z -= 0.12 * k;
        p.up += (m.style.over ? 6 : 20) * k;
        m.each([&](Arm& a) { a.lift([&](double f) { return -(14 + 34 * f) * k; }); }, "rim");
        m.each([&](Arm& a) { a.curl(-170 * k * (0.5 + a.h), 0.2); }, "arm");
        p.blink(0.85 * hold(t, 0, 0.11, 0.35, 0.6));
      }},
      {"Die", [](APose& p, double t, double u, const A&, Moment& m) {
        m.ease(u, 1 - ramp(t, 0.3, 1.2));
        beat(m, t * 1.4, 0.8 * hold(t, 0, 0.2, 0.5, 1));
        m.style.limp(m, ramp(t, 0.3, 2.2));
        m.float_ = false;
        p.blink(0.4 * ramp(t, 0.9, 1.6));
      }},
    },
  };
  return way;
}

void edge(Moment& m, double up, double spin, double over) { m.p.turn("Disc", up, 0, 0).turn("Disc", 0, spin, 0).turn("Disc", 0, 0, over); }
const TentStyle& LYING() {
  static const TentStyle way{
    .hold = "flat",
    .ease = [](Moment& m, double at, double much) {
      const double w = m.style.wind;
      m.each([&](Arm& a) {
        // most of an arm lies; the tip has a look round now and then
        const double feel = hold(mod(at * 2 + a.h * 3, 1), 0.2, 0.34, 0.5, 0.7) * much;
        a.flat(-3, 0).bend([&](double f) { return w * smoothstep(0.15, 0.7, f) * sin(TAU * (0.75 * f + a.h * 1.3)) + 7 * much * f * wave(at + a.h); });
        a.curl(m.style.curl * (0.4 + 0.9 * mod(a.h * 3.7, 1)) + 46 * feel, 0.6).sweep(24 * feel * wave(at * 6 + a.h), 0.65);
      });
      m.y += 0.006 * much * wave(at * 2);
      grow(m.p, "Disc", 1, 1 + 0.035 * much * wave(at * 2));
    },
    .go = [](Moment& m, double u, const Pace& g, const Going& o) {
      const double fast = o.fast, turn = o.turn;
      const double w = m.style.wind;
      const bool row = w > 20;
      m.each([&](Arm& a, int i) {
        const Step s = step(u + (row ? 0.5 * (i % 2) : i * 0.4), row ? 0.55 : g.down);
        const double side = -a.left() * s.way;
        a.flat(-3, 0);
        if (row) a.bend([&](double f) { return w * 0.7 * sin(TAU * (0.8 * f - u + a.h)) * smoothstep(0.1, 0.5, f) + (turn ? 26 * turn * s.way : (30 + 14 * fast) * side) * (0.4 + 0.6 * f); }).lift([&](double f) { return 34 * s.up * (1 - f) - 20 * s.up * f; });
        // (the feet do the walking: an arm only bends the way it is taken, and its tip feels ahead)
        else a.bend([&](double f) { return (turn ? 15 * turn * s.way : (15 + 12 * fast) * side) * smoothstep(0, 0.8, f); }).lift([&](double f) { return (24 + 14 * fast) * s.up * smoothstep(0.25, 1, f); }).curl(16 + 30 * s.up, 0.6);
      });
      m.y += (row ? 0.035 : 0.008) + 0.007 * (1 + fast) * wave(u * 2);
      m.z += turn ? 0 : 0.008 * (1 + fast) * wave(u * 2 + 0.3);
      edge(m, (row ? 3 : 2) * (1 + fast) * wave(u * 2 + 0.15));
      m.p.turn("Disc", 0, 5 * wave(u) * (row ? 1 : 0.5), 2.5 * wave(u + 0.2));
    },
    .swim = [](Moment& m, double u, double fast) {
      // no swimmer: it flaps like a hat somebody has thrown
      m.float_ = true;
      m.y += m.style.hover + 0.05 * wave(u + 0.6);
      edge(m, 16 + 14 * fast + 6 * wave(u + 0.2));
      m.each([&](Arm& a) { a.flat(-4, 1).lift([&](double f) { return (18 + 44 * f) * wave(u - 0.22 * f) * (0.85 + 0.3 * a.h); }).bend([&](double f) { return 14 * f * wave(u + a.h); }); });
    },
    .hide = [](Moment& m, double k, double at) {
      m.to(k, [&](Moment& b) {
        // shut like a flower at night
        b.sit(1);
        if (b.style.wind > 20) b.each([&](Arm& a) { a.flat(0, 0).bend([&](double f) { return (300 + 60 * a.h + 6 * wave(at)) * pow(f, 1.5); }).lift([&](double f) { return 5 * wave(at + a.h) * f; }); });
        else b.each([&](Arm& a) { a.flat(4 + 4 * wave(at), 0).curl(150 + 40 * a.h, 0.12, 0.85).bend([](double f) { return 34 * f * f; }); });
        grow(b.p, "Disc", 0.99, 1.05 + 0.03 * wave(at));
        b.p.blink(0.5);
      });
    },
    .show = [](Moment& m, double k, double at) {
      m.to(k, [&](Moment& b) {
        // up on two of its arms, the others spread, as big as it can be
        b.y += cos(0.63) * span(b) * 0.96 + 0.3 * b.skel.wide(b.skel.arms[0], 0.8)[0] + 0.012 - b.p.skel.where("Disc").y;
        edge(b, 84, 5 * wave(at));
        b.each([&](Arm& a) {
          if (a.ahead() <= 0.6) a.flat(6, 1).curl(-26 - 14 * wave(at * 2 + a.h), 0.3).wave({.at = at * 2 + a.h, .up = 6, .side = 10, .turns = 0.5});
          else if (abs(a.left()) < 0.45) a.flat(0, 1).lift([](double f) { return 26 + 60 * f; });
          else a.flat(0, 1).lift(-4);
        });
      });
    },
    .limp = [](Moment& m, double k) {
      m.to(k, [](Moment& b) {
        b.sit(1);
        edge(b, 0, 0, 180);
        const V3 w = b.skel.wide(b.skel.arms[0], 0.1);
        b.y += max(0, w[1] - w[2]) + 0.012;
        b.each([](Arm& a) { a.flat(-(10 + 12 * a.h), 1).curl(-(26 + 60 * a.h), 0.35).bend([&](double f) { return 20 * sin(TAU * a.h) * f; }); });
        b.p.blink(0.62);
      });
      // (over on its edge, half of it is under its middle)
      m.y += (0.5 * span(m) + 0.04) * sin(PI * clamp(k, 0, 1));
    },
    .own = {
      // over its dinner, humped up on its tips
      {"Eat", [](APose& p, double t, double u, const A&, Moment& m) {
        const double k = 0.85 + 0.15 * wave(u * 2);
        m.y += 0.35 * m.skel.high * k + 0.014;
        m.each([&](Arm& a) { a.flat(-22 * k, 0).lift([&](double f) { return -30 * sin(PI * f) * 0.6 + 26 * f + 10 * f * wave(u * 2 + a.h); }).curl(20 * (1 + wave(u + a.h)), 0.75); });
        edge(m, 4 * wave(u), 5 * wave(u + 0.25));
        grow(p, "Disc", 1, 1.03 + 0.03 * wave(u * 4));
        p.blink(max(0.3, blinks(t, 1.4)));
      }},
      // on two arms, dancing
      {"Happy", [](APose& p, double, double u, const A&, Moment& m) {
        const double b = abs(wave(u * 2));
        m.show(1, 0);
        m.y += 0.05 * m.skel.high * (b - 0.6);
        m.x += 0.16 * m.skel.high * wave(u);
        p.turn("Disc", 0, 13 * wave(u), 0);
        m.each([&](Arm& a) { if (a.ahead() < 0.6) a.flat(0, 1).bend([&](double f) { return (26 + 30 * f) * wave(u * 2 + 0.25 * f + (a.left() > 0 ? 0 : 0.5)); }); });
        p.blink(0.3 * b);
      }},
      {"Stretch", [](APose& p, double t, double u, const A&, Moment& m) {
        m.ease(u, 0.6);
        const double k = hold(t, 0.2, 1.2, 1.9, 2.9);
        // every arm for itself, right down to the tip
        m.each([&](Arm& a) { a.to(hold(t, 0.1 + 0.6 * a.h, 0.9 + 0.5 * a.h, 1.9, 2.8), fresh(m, a).flat(-2, 0).lift([](double f) { return 34 * sin(PI * min(1, f * 1.2)) * (1 - f); }).curl(-20, 0.7)); });
        m.y += 0.12 * m.skel.high * k;
        grow(p, "Disc", 0.96, 1 + 0.1 * k);
        p.blink(hold(t, 0.7, 1.1, 1.8, 2.2));
      }},
      // the two ahead go up together and come down flat
      {"Attack", [](APose& p, double t, double u, const A&, Moment& m) {
        m.ease(u, 0.4);
        const double g = keys(t, {{0, 0}, {0.5, 1}, {0.6, 1}, {0.76, -0.2}, {0.95, 0}, {1.5, 0}});
        edge(m, -24 * g);
        m.y += 0.24 * m.skel.high * max(0, g);
        m.z += 0.1 * m.skel.high * keys(t, {{0, 0}, {0.5, -0.6}, {0.78, 1}, {1.5, 0}});
        m.each([&](Arm& a) {
          const double w = smoothstep(0.1, 0.7, a.ahead());
          a.lift([&](double f) { return w * (g > 0 ? 62 * g * (0.4 + f) : 10 * g); }).curl(w * -40 * max(0, g), 0.5);
        });
        p.blink(0.3 * hold(t, 0.1, 0.3, 0.9, 1.3));
      }},
      {"Scared", [](APose& p, double t, double u, const A&, Moment& m) {
        m.hide(1, u * 3);
        p.x += 0.012 * sin(t * TAU * 5);
        p.roll += 1.2 * wave(u * 12);
      }},
    },
  };
  return way;
}

// ---- the clips -------------------------------------------------------------------------------------------------------------------------------------
Pace gaitOf(const A& a, std::string_view name) {
  const Gait& g = a.gaits[name];
  return {g.stride, g.down, g.lift[0]};
}

namespace {

/** The clips of the plan, each of which first looks whether the animal has one by that name of its own. */
Clips orOwn(Clips clips) {
  for (auto& [name, c] : clips) c.fn = [name = name, usual = c.fn](APose& p, double t, double u, const A& a) {
    if (const auto* own = tentacled::skelOf(p.skel).style.own.find(name)) play(*own, p, t, u, a);
    else usual(p, t, u, a);
  };
  return clips;
}

}  // namespace

const Clips& TENTACLED() {
  static const Clips all = orOwn({
    {"Stand", clip("As modelled", "stand", 1, true, [](APose&, double, double, const A&, Moment&) {})},
    {"Idle", clip("Idle", "stand", 6, true, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u);
      gaze(p, 9 * wave(u + 0.1) * hold(u, 0.05, 0.2, 0.7, 0.9), 3 * wave(u * 2));
      p.blink(blinks(t, 1.7, 4.6));
    })},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, const A&, Moment& m) {
      const double l = keys(t, {{0, 0}, {0.7, 0}, {1.5, 46}, {2.7, 40}, {3.7, -36}, {5, -46}, {6.1, 0}, {7, 0}}), v = keys(t, {{0, 0}, {1.4, 8}, {3.2, -5}, {4.8, 12}, {7, 0}});
      m.ease(u, 0.8);
      m.y += 0.025 * hold(t, 0.4, 1.2, 5.6, 6.6);
      p.left += l * 0.42;
      gaze(p, l * 0.7, v, l * 0.08);
      sack(p, 0, -l * 0.08);
      p.blink(blinks(t, 1.1, 3.2, 5.7));
    })},
    {"Alert", clip("Up and watchful", "stand", 4, true, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.35);
      m.y += 0.055;
      m.each([](Arm& a) { if (a.stand.k > 0) a.plant(1, {.spread = 0.9}); });
      sack(p, -8);
      gaze(p, 14 * hold(t, 1.3, 1.45, 2.6, 2.8) - 9 * hold(t, 3, 3.1, 3.6, 3.8), 5);
      p.blink(blinks(t, 2.7));
    })},

    {"Walk", clip("Walk", "move", "amble", true, [](APose& p, double, double u, const A& a, Moment& m) {
      m.style.go(m, u, gaitOf(a, "amble"), {});
      p.blink(hold(u, 0.56, 0.68, 0.7, 0.86));
    })},
    {"Run", clip("Hurry", "move", "scurry", true, [](APose&, double, double u, const A& a, Moment& m) { m.style.go(m, u, gaitOf(a, "scurry"), {.fast = 1}); })},
    {"TurnLeft", clip("Turn on the spot, left", "move", "amble", true, [](APose& p, double, double u, const A& a, Moment& m) { m.style.go(m, u, gaitOf(a, "amble"), {.turn = 1}), gaze(p, 22); })},
    {"TurnRight", clip("Turn on the spot, right", "move", "amble", true, [](APose& p, double, double u, const A& a, Moment& m) { m.style.go(m, u, gaitOf(a, "amble"), {.turn = -1}), gaze(p, -22); })},
    {"Sneak", clip("Creep", "move", "tiptoe", true, [](APose& p, double, double u, const A& a, Moment& m) {
      m.style.go(m, u, gaitOf(a, "tiptoe"), {});
      if (m.style.hold == "stand") m.sit(0.55), sack(p, 13);
      gaze(p, 10 * wave(u), 4);
      p.blink(0.3);
    })},
    {"Swim", clip("Swim", "water", "pulse", true, [](APose&, double, double u, const A&, Moment& m) { m.style.swim(m, u, 0); })},
    {"SwimFast", clip("Shoot away", "water", "jet", true, [](APose&, double, double u, const A&, Moment& m) { m.style.swim(m, u, 1); })},

    {"LieDown", clip("Settle down", "rest", 2, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.6);
      m.hide(keys(t, {{0, 0}, {0.4, -0.06}, {1.6, 1.03}, {2, 1}}));
      p.blink(0.5 * ramp(t, 0.6, 1.8));
    }, {.into = "Lie"})},
    {"Lie", clip("Rest", "rest", 6, true, [](APose& p, double t, double u, const A&, Moment& m) {
      m.hide(1, u);
      gaze(p, 8 * wave(u) * hold(u, 0.1, 0.3, 0.7, 0.9));
      p.blink(blinks(t, 2.1, 4.9));
    })},
    {"GetUp", clip("Get up", "rest", 1.8, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.6);
      m.hide(1 - keys(t, {{0, 0}, {1.2, 1.04}, {1.8, 1}}));
      p.blink(0.5 * (1 - ramp(t, 0.1, 0.9)));
    }, {.into = "Idle"})},
    {"FallAsleep", clip("Fall asleep", "rest", 2.6, false, [](APose& p, double t, double, const A&, Moment& m) {
      m.hide(1);
      m.y -= 0.01 * ramp(t, 0, 2.2);
      sack(p, 5 * ramp(t, 0.4, 2.4));
      p.blink(keys(t, {{0, 0.5}, {0.7, 0.8}, {1.1, 0.55}, {2.1, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double t, double u, const A&, Moment& m) {
      m.hide(1, u);
      m.y -= 0.01;
      breathe(m, u, 1.5);
      sack(p, 5 + 1.6 * wave(u - 0.1));
      // (it dreams: a tip twitches)
      m.near(35).curl(40 * hold(t, 2, 2.15, 2.4, 2.8) * (0.7 + 0.3 * wave(t * 5)), 0.7);
      p.blink(1);
    })},
    {"WakeUp", clip("Wake up", "rest", 1.6, false, [](APose& p, double t, double, const A&, Moment& m) {
      m.hide(1);
      m.y -= 0.01 * (1 - ramp(t, 0, 0.8));
      sack(p, 5 * (1 - ramp(t, 0, 1)) - 4 * hold(t, 0.3, 0.7, 0.9, 1.5));
      p.blink(keys(t, {{0, 1}, {0.5, 0.4}, {0.8, 0.9}, {1.3, 0.5}}));
    }, {.into = "Lie"})},

    {"Eat", clip("Eat", "eat", 4.4, true, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.6);
      m.sit(0.25);
      Vec3 mouth = m.skel.body;
      mouth.y -= m.skel.high * 0.32;
      mouth.z += 0.06;
      // two arms by turns: out over the ground for a morsel, and in under itself to where the beak is
      for (const auto& [w, d] : {Late{22, 0}, Late{-22, 0.5}}) {
        Arm& a = m.near(w);
        const Vec3& r = a.info.stand;
        const double v = mod(u * 2 + d, 1), k = keys(v, {{0, 0}, {0.24, 0}, {0.55, 1}, {0.7, 1}, {1, 0}});
        a.flat(0, 0).curl(-120 * k, 0.6).grip({lerp(r.x * 1.35, mouth.x, k), lerp(0.03, mouth.y, k) + 0.1 * sin(PI * k), lerp(r.z * 1.35, mouth.z, k)}, {.f = 0.72, .leave = {sin(w * 0.0175), 0.5, 1}, .come = {0, -0.9 + 0.4 * k, 1 - 1.9 * k}, .wrap = 90 + 90 * hold(v, 0.2, 0.35, 0.7, 0.85)});
      }
      m.y += 0.008 * wave(u * 6);
      p.up -= 5 + 2 * wave(u * 2);
      gaze(p, 5 * wave(u * 2), -9);
      p.blink(max(0.2, blinks(t, 1.4)));
    })},

    {"Call", clip("Call", "voice", 1.6, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.5);
      const double k = keys(t, {{0, 0}, {0.45, 1}, {0.62, 1.05}, {0.8, -0.25}, {1.1, 0.06}, {1.6, 0}});
      grow(p, "Mantle", 1 + 0.16 * k, 1 + 0.06 * k);
      grow(p, "Siphon", 1 + 0.5 * hold(t, 0.6, 0.7, 0.9, 1.3));
      m.y += 0.03 * k;
      sack(p, 7 * k);
      p.blink(0.8 * hold(t, 0.55, 0.65, 0.9, 1.1));
    }, {.marks = {{"call", 0.66}}})},
    {"Happy", clip("Happy", "feel", 2, true, [](APose& p, double, double u, const A&, Moment& m) {
      m.ease(u, 0.6);
      const double b = abs(wave(u));
      m.y += 0.05 * b - 0.02;
      p.roll += 7 * wave(u);
      sack(p, 4 * wave(u * 2 + 0.2), 9 * wave(u - 0.1));
      // four of them wave over its head by turns
      for (const auto& [w, d] : {Late{50, 0}, Late{-50, 0.5}, Late{80, 0.28}, Late{-80, 0.78}}) {
        Arm& a = m.near(w);
        a.to(1, fresh(m, a).flat(62, 0).bend(22 * wave(u + d)).curl(70 + 60 * wave(u * 2 + d), 0.4).wave({.at = u * 2 + d, .up = 10, .side = 16, .turns = 0.8}));
      }
      p.turn("Head", -5 * b, 0, 5 * wave(u));
      p.blink(0.35);
    })},
    {"Scared", clip("Afraid", "feel", 2.4, true, [](APose& p, double t, double u, const A&, Moment& m) {
      m.hide(1, u * 3);
      p.x += 0.012 * sin(t * TAU * 5);
      p.roll += 1.2 * wave(u * 12);
      gaze(p, 22 * keys(t, {{0, 1}, {0.5, 1}, {0.6, -1}, {1.3, -1}, {1.4, 0.4}, {2, 0.4}, {2.1, 1}, {2.4, 1}}), 4);
    })},
    {"Stretch", clip("Stretch", "feel", 3, false, [](APose& p, double t, double u, const A&, Moment& m) {
      const double k = hold(t, 0.2, 1.2, 1.9, 2.9);
      m.ease(u, 1 - k);
      m.y -= 0.05 * k;
      // (one after the other as far out as they go, the tips last)
      m.each([&](Arm& a) {
        Arm far = fresh(m, a);
        lie(far, m, 0, 0, 0.1, 0).plant(1, {.spread = 1.25, .arch = 14, .land = 20}).curl(-14, 0.7);
        a.to(hold(t, 0.15 + 0.4 * a.h, 1.1 + 0.3 * a.h, 1.9, 2.8), far);
        a.curl(120 * hold(t, 1.9, 2.15, 2.3, 2.9) * a.h, 0.6);
      });
      grow(p, "Mantle", 1 - 0.05 * k, 1 + 0.12 * k);
      sack(p, 10 * k);
      p.blink(hold(t, 0.7, 1.1, 1.8, 2.2));
    })},

    {"Threaten", clip("Threaten", "fight", 3, true, [](APose& p, double t, double u, const A&, Moment& m) {
      m.show(1, u);
      m.x += 0.02 * wave(u);
      p.roll += 3 * wave(u);
      gaze(p, 5 * wave(u + 0.2), 3);
      p.blink(max(0.28, blinks(t, 1.6)));
    })},
    {"Attack", clip("Lash out", "fight", 1.5, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.5);
      const double g = keys(t, {{0, 0}, {0.42, 1}, {0.5, 1}, {0.64, -1}, {0.85, -0.85}, {1.5, 0}}), back = max(0, g), out = max(0, -g);
      m.z += keys(t, {{0, 0}, {0.4, -0.04}, {0.72, 0.09}, {0.9, 0.08}, {1.5, 0}});
      p.up += 13 * back - 9 * out;
      sack(p, -9 * back + 16 * out);
      for (const auto& [w, late] : {Late{22, 0}, Late{-22, 0.05}, Late{60, 0.1}}) {
        Arm& a = m.near(w);
        const double v = t - late, k = hold(v, 0, 0.3, 1, 1.4), o = keys(v, {{0.46, 0}, {0.62, 1}, {0.84, 0.95}, {1.2, 0}});
        a.to(k, fresh(m, a).flat(lerp(78, 8, o), 0).lift([&](double f) { return lerp(-40 * f, 10 * f, o); }).curl(lerp(170, -30, o), lerp(0.2, 0.6, o)));
      }
      p.blink(0.3 * hold(t, 0.1, 0.3, 0.9, 1.3));
    }, {.marks = {{"hit", 0.62}}})},
    {"Hurt", clip("Hit", "fight", 0.9, false, [](APose& p, double t, double u, const A&, Moment& m) {
      const double k = keys(t, {{0, 0}, {0.1, 1}, {0.35, 0.5}, {0.7, -0.06}, {0.9, 0}});
      m.ease(u, 0.4);
      m.z -= 0.3 * m.skel.high * k;
      m.y -= 0.14 * m.skel.high * k;
      p.roll -= 12 * k;
      sack(p, -18 * k + 6 * ring(t - 0.1, 3.5, 0.6) * hold(t, 0.1, 0.2, 0.7, 0.9), 14 * k);
      m.each([&](Arm& a) { a.curl(150 * k * (0.4 + a.h), 0.4); });
      p.blink(0.85 * hold(t, 0, 0.11, 0.35, 0.6));
    })},
    {"Die", clip("Go limp", "fight", 2.4, false, [](APose& p, double t, double u, const A&, Moment& m) {
      const double w = hold(t, 0, 0.3, 0.6, 1.3);
      m.ease(u, 0.4 + w);
      m.each([&](Arm& a) { a.curl(120 * w * (0.4 + a.h) * wave(t * 1.6 + a.h), 0.3); });
      m.y += 0.04 * w;
      m.style.limp(m, keys(t, {{0.5, 0}, {1.5, 1.03}, {1.75, 0.985}, {2.1, 1}}));
      p.blink(0.4 * ramp(t, 0.9, 1.6));
    }, {.into = "Dead", .marks = {{"fall", 1.45}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose&, double, double, const A&, Moment& m) { m.style.limp(m, 1); })},
  });
  return all;
}

}  // namespace fx::animals::tentacled_clips

namespace fx {
void bring_animals_clips_tentacled() {
  if (animals::CLIP_PLANS().has("tentacled")) return;
  // (put here because gaits that only these have are of no use to anybody else; `lift` in units over the ground)
  animals::registerGaits({
    {"amble", {.time = 3.4, .stride = 1.5, .down = 0.62, .lift = 0.1, .tip = 0}},
    {"scurry", {.time = 1.7, .stride = 2.4, .down = 0.5, .lift = 0.13, .tip = 0}},
    {"tiptoe", {.time = 6.2, .stride = 1, .down = 0.74, .lift = 0.07, .tip = 0}},
    {"strut", {.time = 2.8, .stride = 1.5, .down = 0.58, .lift = 0.1, .tip = 0}},
    {"waft", {.time = 3, .stride = 0.9, .down = 1, .lift = 0, .tip = 0}},
    {"creep", {.time = 5, .stride = 0.85, .down = 0.62, .lift = 0, .tip = 0}},
    {"pulse", {.time = 4.4, .stride = 3.6, .down = 1, .lift = 0, .tip = 0}},
    {"jet", {.time = 2.2, .stride = 5.5, .down = 1, .lift = 0, .tip = 0}},
  });
  animals::registerPlan("tentacled", animals::tentacled_clips::TENTACLED());
}
}  // namespace fx
