#include "serpent.h"

namespace fx::animals::serpent_clips {

using namespace serpents;

namespace {

using A = ClipContext;

/** Round on the spot: it goes along a ring about the origin that has a wave on it, and what carries it turns after it (`way` 1: to its left). */
void turnRound(Line& l, double u, int way) {
  const double waves = 5, R = max(0.42, l.long_ / 5), wide = 0.12 * R, on = (u * TAU) / waves, head = 1.05;
  const auto at = [&](double s) -> V2 {
    const double q = s / R, r = R + wide * sin(waves * q);
    return {-r * cos(q), r * sin(q)};
  };
  l.follow(at, (head + on) * R - l.skel.joint[l.skel.mid]);
  l.turn((-on * 180) / PI);
  l.steady(0.35, 0.6, (head * 180) / PI + 10);
  if (way < 0) l.mirror();
  carry(l, 0.1);
  l.nod.left += 14 * way;
}
/** Its mouth over something that lies before it, `k` of the way: the lower jaw level, the rest of the head thrown back; `more` degrees of that. */
void maw(Line& l, double k, double more = 0) {
  ease(l);
  l.lift([&](double s) { return 19 * k * smoothstep(0.5, 0.12, s); });
  l.face.up = 25 * k + more;
}

}  // namespace

AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, LineFn fn, const ClipMore& more) {
  return clipOf(label, kind, length, loop, [=](APose& p, double t, double u, const A& a) {
    Line l = lying(p, t, u);
    fn(p, t, u, a, l);
    l.set(p);
  }, more);
}
Line& twitch(Line& l, double much, double at) {
  return l.bend([&](double s) { return much * smoothstep(l.long_ * 0.84, l.long_, s) * wave(at - s / l.long_); });
}
Line& peer(Line& l, double left, double long_) {
  l.nod.left += left * 0.35;
  return l.bend([&](double s) { return left * 0.65 * (1 - smoothstep(0, long_, s)); });
}
Line& nest(Line& l, double k, double down, double late) {
  ease(l, 0, 1, 1 - k);
  coiled(l, k, {.neck = 0.34}, k > 0 && k < 1 ? late : 0);
  if (down > 0) l.bend([&](double s) { return 120 * down * k * smoothstep(0.62, 0.04, s); });
  l.face = {.left = lerp(0, 118 * down, k), .up = 2 - 4 * down, .tilt = 7 * down};
  return l;
}
Line& stand(Line& l, double k, const Rear& o) {
  const SerpentStyle& w = l.style;
  const double g = w.guard, long_ = orElse(o.long_, w.rear);
  ease(l, 0, 1, 1 - k);
  if (g > 0) coiled(l, k, {.neck = long_ * 0.96, .in = lerp(3.4, 2.3, g), .out = w.coil[1] * lerp(1.75, 1, g)}, k > 0 && k < 1 ? 0.35 : 0);
  if (w.flag) l.lift([&](double s) { return -w.flag * k * smoothstep(l.long_ * 0.83, l.long_ * 0.93, s); });
  l.rear(k, o);
  l.face = {.left = o.way * 0.5 * k, .up = 0};
  return l;
}
Line& dead(Line& l, double k) {
  ease(l, 0.06 * k, 1 - 0.3 * k, 1 - k);
  const double still = l.style.still;
  l.twist([&](double s) { return 168 * k * smoothstep(still, still + 0.73, s) * (1 - 0.55 * smoothstep(l.long_ * 0.75, l.long_, s)); });
  l.lift([&](double s) { return 6 * k * smoothstep(0.45, 0.1, s); });
  l.face = {.left = 14 * k, .up = -2 * k, .tilt = 34 * k * (still > 0.3 ? 0.35 : 1)};
  return l;
}
Line& ball(Line& l, double k) {
  ease(l, 0, 1, 1 - k);
  l.to(k, [](Line& b) {
    b.over = -1;
    b.coil({.neck = 0, .ahead = 160, .r = [](double f) { return lerp(1.45, 3, smoothstep(0.08, 0.14, f)) - 1.5 * smoothstep(0.5, 0.75, f); }});
  });
  return l.centre();
}

const Clips& SERPENT() {
  static const Clips all{
    {"Stand", clip("Lie at ease", "stand", 1, true, [](APose&, double, double, const A&, Line& l) { ease(l); })},
    {"Idle", clip("Lie about", "stand", 6, true, [](APose&, double t, double u, const A&, Line& l) {
      ease(l, 0, 1, 1 + 0.35 * wave(u + 0.1));
      breathe(l, u * 2);
      peer(l, 11 * wave(u) + 5 * wave(u * 2 + 0.2));
      twitch(l, 16 * hold(t, 2, 2.6, 4, 4.8), u * 6);
      flick(l, t, 0.7, 1.35, 4.1);
    })},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose&, double t, double u, const A&, Line& l) {
      const double k = hold(t, 0, 0.9, 5.9, 7), left = keys(t, {{0, 0}, {0.8, 0}, {1.6, 46}, {2.8, 40}, {3.8, -36}, {5, -48}, {6.1, 0}, {7, 0}});
      ease(l, 0, 1, 1 - k);
      l.rear(0.62 * k, {.long_ = l.style.rear * 0.8, .way = left * 0.45, .high = 72});
      l.face = {.left = left * 0.85, .up = 4 * k + 4 * wave(u * 2)};
      breathe(l, u * 3);
      twitch(l, 9, u * 3);
      flick(l, t, 1.9, 2.4, 4.3, 4.85);
    })},
    {"Alert", clip("Up and watchful", "stand", 4, true, [](APose&, double t, double u, const A&, Line& l) {
      stand(l, 0.86, {.long_ = l.style.rear * 0.94, .way = 5 * wave(u), .high = 82});
      l.face = {.left = 6 * wave(u - 0.08), .up = 3};
      l.hood = 0.35;
      breathe(l, u * 3, 0.7);
      twitch(l, 7, u * 2);
      flick(l, t, 0.5, 1.05, 2.6);
    })},

    {"Walk", clip("Glide", "move", "crawl", true, [](APose&, double t, double u, const A& a, Line& l) {
      glide(l, l.style.glide, a.gaits["crawl"].stride, u);
      carry(l, l.style.carry * 1.5);
      l.nod.left += 5 * wave(u + 0.2);
      flick(l, t, 0.12);
    })},
    {"Run", clip("Glide fast", "move", "slither", true, [](APose& p, double, double u, const A& a, Line& l) {
      glide(l, l.style.dash, a.gaits["slither"].stride, u, 0.6);
      carry(l, l.style.carry * 2.3, 0.55);
      l.nod.left += 4 * wave(u + 0.2);
      l.nod.up -= 3;
      p.blink(0.16);
    })},
    {"TurnLeft", clip("Turn on the spot, left", "move", "crawl", true, [](APose&, double, double u, const A&, Line& l) { turnRound(l, u, 1); })},
    {"TurnRight", clip("Turn on the spot, right", "move", "crawl", true, [](APose&, double, double u, const A&, Line& l) { turnRound(l, u, -1); })},
    {"Sneak", clip("Creep on its belly", "move", "creep", true, [](APose& p, double t, double u, const A& a, Line& l) {
      // hardly a bend: the plates of the belly take it on, wave after wave of them
      glide(l, 24, a.gaits["creep"].stride, u, 0.6);
      carry(l, 0.012);
      l.each([&](double s, int i) { l.fat[i] += 0.045 * wave(s / 0.5 + u * 5); });
      l.nod.left += 7 * wave(u * 2);
      p.blink(0.3);
      flick(l, t * 5.4, 0.7, 3.3);
    })},
    {"Swim", clip("Swim", "water", "paddle", true, [](APose&, double, double u, const A& a, Line& l) {
      // (the water gives way, so it goes less far than its wave is long; and the wave grows to the tail)
      l.wave({.swing = 46, .long_ = a.gaits["paddle"].stride * 1.16, .at = u, .much = [&](double s) { return 0.35 + 0.65 * smoothstep(0, l.long_ * 0.7, s); }});
      l.centre();
      l.float_ = true;
      l.y = -0.03 + 0.012 * wave(u * 2);
      l.lift([](double s) { return 20 * smoothstep(0.45, 0.2, s) * (1 - 1.2 * smoothstep(0.2, 0, s)); });
      l.steady(0.45, 0.6);
      l.face = {.left = 3 * wave(u), .up = 6};
    }, {.speed = 0.86})},

    {"Coil", clip("Coil up", "rest", 2.6, false, [](APose&, double t, double, const A&, Line& l) { nest(l, keys(t, {{0, 0}, {1.2, 0.42}, {2.4, 1.01}, {2.6, 1}})); }, {.into = "Coiled"})},
    {"Coiled", clip("Lie coiled", "rest", 6, true, [](APose&, double t, double u, const A&, Line& l) {
      nest(l, 1);
      breathe(l, u * 2, 1.3);
      peer(l, 10 * wave(u), 0.3);
      l.nod.up += 3 * wave(u * 2 + 0.3);
      flick(l, t, 1.2, 1.8, 4.7);
    })},
    {"Uncoil", clip("Uncoil", "rest", 2.2, false, [](APose&, double t, double, const A&, Line& l) {
      nest(l, 1 - keys(t, {{0, 0}, {1.8, 1.01}, {2.2, 1}}));
      flick(l, t, 0.3);
    }, {.into = "Idle"})},
    {"FallAsleep", clip("Fall asleep", "rest", 2.8, false, [](APose& p, double t, double, const A&, Line& l) {
      nest(l, 1, keys(t, {{0, 0}, {0.8, 0.2}, {1.1, 0.16}, {2.3, 1}}));
      p.blink(keys(t, {{0, 0}, {0.8, 0.6}, {1.2, 0.3}, {2.1, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep in a coil", "rest", 5, true, [](APose& p, double, double u, const A&, Line& l) {
      nest(l, 1, 1);
      l.swell(l.long_ * 0.42, 0.045 * (1 + wave(u)), l.long_ * 0.3);
      l.nod.up += 1.2 * wave(u - 0.1);
      p.blink(1);
    })},
    {"GetUp", clip("Wake and uncoil", "rest", 2.8, false, [](APose& p, double t, double, const A&, Line& l) {
      nest(l, 1 - ramp(t, 0.9, 2.7), 1 - ramp(t, 0.1, 0.9));
      p.blink(1 - ramp(t, 0, 0.5));
      flick(l, t, 0.75, 1.3);
    }, {.into = "Idle"})},

    {"EatStart", clip("Open wide", "eat", 1.3, false, [](APose& p, double t, double, const A&, Line& l) {
      const double up = hold(t, 0, 0.45, 0.6, 1.2);
      maw(l, ramp(t, 0, 1.3), 18 * up);
      l.lift([&](double s) { return 16 * up * smoothstep(0.5, 0.1, s); });
      p.jaw(78 * hold(t, 0.35, 0.8, 0.95, 1.3) + 36 * ramp(t, 1, 1.3));
      l.fangs = 0.25;
    }, {.into = "Eat"})},
    {"Eat", clip("Swallow", "eat", 4, true, [](APose& p, double, double u, const A&, Line& l) {
      // one half of the jaw and then the other walks on over it; and what went down goes on down
      const double w = wave(u * 4);
      maw(l, 1, 5 * wave(u * 8));
      p.jaw(36 + 9 * wave(u * 8));
      l.nod.left = 8 * w;
      l.nod.tilt = 9 * w;
      l.bend([&](double s) { return -10 * w * smoothstep(0.45, 0.1, s); });
      for (double d : {0.0, 0.5}) gulp(l, mod(u + d, 1), 0.62);
      l.swell(0.05, 0.16 + 0.1 * wave(u * 2), 0.09);
      breathe(l, u * 2, 0.6);
      l.fangs = 0.25;
    })},
    {"EatEnd", clip("Shut, and set the jaw right", "eat", 2.6, false, [](APose& p, double t, double, const A&, Line& l) {
      maw(l, 1 - ramp(t, 0, 0.7), 18 * hold(t, 0.7, 1.2, 1.4, 1.9));
      gulp(l, ramp(t, 0, 2.3), 0.6);
      p.jaw(36 * (1 - ramp(t, 0, 0.5)) + 62 * hold(t, 0.8, 1.2, 1.35, 1.7));
      l.nod.tilt = 16 * hold(t, 0.9, 1.25, 1.25, 1.55) * wave(t * 1.6);
      l.lift([&](double s) { return 14 * hold(t, 0.6, 1.2, 1.5, 2.2) * smoothstep(0.5, 0.1, s); });
      l.fangs = 0.25 * (1 - ramp(t, 0, 0.6));
      flick(l, t, 1.95);
    }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 3, true, [](APose& p, double, double u, const A&, Line& l) {
      ease(l, 0, 1, 0);
      l.face.up = -5 + 1.2 * wave(u * 6);
      p.jaw(4 + 3.5 * wave(u * 6));
      l.each([&](double s, int i) { l.fat[i] += 0.13 * max(0, wave(u * 6 - s / 0.32)) * smoothstep(0.75, 0.05, s); });
      twitch(l, 6, u * 2);
    })},
    {"Sniff", clip("Taste the air", "eat", 3, true, [](APose&, double t, double u, const A&, Line& l) {
      ease(l, 0, 1, 1.4 + 0.8 * wave(u + 0.25));
      peer(l, 26 * wave(u), 0.6);
      l.nod.up += 4 * wave(u * 2);
      flick(l, t, 0.15, 0.75, 1.35, 1.95, 2.42);
      breathe(l, u * 2, 0.6);
    })},

    {"Call", clip("Hiss", "voice", 1.9, false, [](APose& p, double t, double, const A&, Line& l) {
      const double k = hold(t, 0.05, 0.42, 1.35, 1.9), s = hold(t, 0.32, 0.45, 1.15, 1.4);
      ease(l, 0, 1, 1 - k);
      // drawn back into its bends, blown up, and let go
      l.rear(0.55 * k, {.long_ = l.style.rear * 0.72, .bow = 34 * k, .high = 66});
      l.face = {.left = 0, .up = 6 * k};
      l.swell(l.long_ * 0.36, 0.14 * hold(t, 0.05, 0.35, 0.5, 1.5) + 0.012 * s * wave(t * 13), l.long_ * 0.24);
      p.jaw(42 * s + 1.6 * s * wave(t * 13));
      l.tongue = 0.9 * s;
      l.lick = 9 * s * wave(t * 6.5);
      l.hood = 0.7 * k;
      p.blink(0.3 * k);
    }, {.marks = {{"call", 0.35}}})},
    {"Yawn", clip("Yawn", "voice", 2.8, false, [](APose& p, double t, double, const A&, Line& l) {
      const double k = hold(t, 0.3, 1.1, 1.6, 2.4);
      ease(l);
      l.lift([&](double s) { return 20 * k * smoothstep(0.55, 0.1, s); });
      l.face.up = 22 * k;
      l.nod.tilt = 8 * k * wave(t * 0.7);
      p.jaw(96 * hold(t, 0.4, 1.15, 1.6, 2.05));
      l.fangs = 0.55 * k;
      p.blink(0.7 * hold(t, 0.6, 1, 1.7, 2.3));
      flick(l, t, 2.15);
    })},

    {"Happy", clip("Happy", "feel", 2.4, true, [](APose& p, double t, double u, const A&, Line& l) {
      // it dances: the raised part one way and the head the other, and the end of the tail beats time
      ease(l, 0, 0.9, 0);
      l.rear(0.92, {.long_ = l.style.rear * 0.82, .way = 26 * wave(u * 2), .bow = 16 * wave(u * 2 + 0.25), .high = 78});
      l.face = {.left = -14 * wave(u * 2), .up = 8 + 5 * wave(u * 4), .tilt = 15 * wave(u * 2 + 0.1)};
      l.lift([&](double s) { return -34 * smoothstep(l.long_ * 0.84, l.long_ * 0.95, s); });
      l.bend([&](double s) { return 26 * smoothstep(l.long_ * 0.8, l.long_, s) * wave(u * 4); });
      l.swell(l.long_ * 0.35, 0.03 * (1 + wave(u * 4)), l.long_ * 0.15);
      p.jaw(9 + 4 * wave(u * 4));
      p.blink(0.42);
      flick(l, t, 0.25, 1.45);
    })},
    {"Scared", clip("Hide in a ball", "feel", 2.8, true, [](APose& p, double t, double u, const A&, Line& l) {
      ball(l, 1);
      for (int i = 0; i < l.n; i++) l.yaw[i] += 0.7 * sin(t * TAU * 10 + i * 1.9);
      l.swell(l.long_ * 0.45, 0.03 * (1 + wave(u * 5)), l.long_ * 0.3);
      p.blink(0.5);
    })},
    {"Stretch", clip("Stretch", "feel", 3.2, false, [](APose& p, double t, double, const A&, Line& l) {
      const double k = hold(t, 0.1, 1.3, 1.9, 3.1);
      ease(l, 0, 1 - 0.9 * k);
      l.lift([&](double s) { return 16 * k * smoothstep(0.5, 0.1, s); });
      l.swell(lerp(0.1, l.long_ * 0.8, ramp(t, 0.6, 2.4)), 0.1 * k, 0.3);
      p.jaw(26 * hold(t, 0.9, 1.4, 1.6, 2));
      p.blink(hold(t, 0.7, 1.2, 1.8, 2.3));
      twitch(l, 22 * hold(t, 1.2, 1.5, 1.9, 2.3), t * 3);
    })},

    {"RearUp", clip("Rise", "fight", 1.2, false, [](APose& p, double t, double, const A&, Line& l) {
      stand(l, keys(t, {{0, 0}, {0.85, 1.03}, {1.2, 1}}));
      l.hood = keys(t, {{0.35, 0}, {0.8, 1.08}, {1.2, 1}});
      l.rattle = ramp(t, 0.4, 0.8);
      p.blink(0.28 * ramp(t, 0.2, 0.7));
      flick(l, t, 0.55);
    }, {.into = "Threaten"})},
    {"Threaten", clip("Threaten", "fight", 3.2, true, [](APose& p, double t, double u, const A&, Line& l) {
      const double s = hold(t, 1.75, 1.95, 2.45, 2.75);
      stand(l, 1, {.way = 15 * wave(u), .lean = l.style.lean + 7 * wave(u * 2 + 0.2) + 7 * s});
      l.face = {.left = -4 * wave(u), .up = 2 + 4 * s, .tilt = 4 * wave(u)};
      l.hood = 1;
      l.rattle = 1;
      breathe(l, u * 3, 1.4);
      p.jaw(27 * s);
      p.blink(0.28);
      flick(l, t, 0.35, 0.9);
    })},
    {"Settle", clip("Lie down again", "fight", 1.4, false, [](APose&, double t, double, const A&, Line& l) {
      stand(l, 1 - ramp(t, 0.1, 1.4));
      l.hood = 1 - ramp(t, 0, 0.6);
    }, {.into = "Idle"})},
    {"Attack", clip("Strike", "fight", 1.7, false, [](APose& p, double t, double, const A&, Line& l) {
      // gathered in folds; out in a tenth of a second, the head first and its weight left behind; and back as fast as it can
      const SerpentStyle& w = l.style;
      const double k = max(0, keys(t, {{0, 0}, {0.5, 1}, {0.6, 1.04}, {0.7, 1}, {1.7, 0}})), out = keys(t, {{0.62, 0}, {0.72, 1}, {0.82, 0.97}, {1.15, 0.12}, {1.5, 0}}), high = lerp(46, 29, smoothstep(0.6, 1, w.rear));
      stand(l, k, {.lean = lerp(w.lean, 0, out), .bow = 58 * (1 - out) * k, .top = lerp(0.72, 0.9, out), .high = lerp(80, 13, out)});
      for (int i = 0; i < l.n; i++) if (const double s = l.skel.joint[i]; s < w.rear) l.pitch[i] = lerp(l.pitch[i], high - 44 * (1 - s / w.rear), out * w.reach);
      l.face = {.left = 0, .up = lerp(4, 26, hold(t, 0.6, 0.67, 0.74, 0.84))};
      p.jaw(112 * hold(t, 0.6, 0.68, 0.735, 0.77) + 24 * hold(t, 0.74, 0.77, 0.85, 1.05));
      l.fangs = hold(t, 0.58, 0.66, 0.8, 1.05);
      l.hood = 0.8 * k * (1 - 0.8 * out);
      l.rattle = 1 - ramp(t, 0.6, 1.2);
      p.blink(0.35 * k);
    }, {.marks = {{"bite", 0.72}}})},
    {"Hurt", clip("Hit", "fight", 0.85, false, [](APose& p, double t, double, const A&, Line& l) {
      const double k = keys(t, {{0, 0}, {0.09, 1}, {0.3, 0.6}, {0.65, -0.05}, {0.85, 0}});
      ease(l);
      l.bend([&](double s) { return 74 * k * exp(-pow((s - 0.62) / 0.3, 2)) - 58 * k * exp(-pow((s - 1.2) / 0.3, 2)); });
      l.lift([&](double s) { return 34 * k * smoothstep(0.7, 0.2, s); });
      l.face = {.up = 18 * k};
      l.nod.tilt = 18 * k;
      p.jaw(40 * hold(t, 0, 0.07, 0.2, 0.45));
      twitch(l, 40 * max(0, k), t * 6);
      p.blink(hold(t, 0, 0.06, 0.3, 0.5));
    })},
    {"Die", clip("Writhe and lie dead", "fight", 3, false, [](APose& p, double t, double, const A&, Line& l) {
      const double w = hold(t, 0.05, 0.4, 1.1, 2.1), k = ramp(t, 0.9, 2.2);
      dead(l, k);
      l.wave({.swing = 62 * w, .long_ = 1.05, .at = t * 1.5});
      l.lift([&](double s) { return 30 * w * smoothstep(0.8, 0.2, s) * max(0, wave(t * 1.4)); });
      l.centre();
      l.nod.tilt += 14 * w * wave(t * 3) + 8 * ring(t - 2.2, 2.5, 0.5) * ramp(t, 2.2, 2.25);
      p.jaw(38 * hold(t, 0.05, 0.25, 0.9, 1.5) + 17 * k);
      l.tongue = max(0.9 * k, 0.9 * w * hold(t, 0.4, 0.5, 0.6, 0.8));
      p.blink(0.62 * ramp(t, 1.7, 2.5));
    }, {.into = "Dead", .marks = {{"fall", 1.9}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A&, Line& l) {
      dead(l, 1);
      p.jaw(17);
      l.tongue = 0.9;
      p.blink(0.62);
    })},
  };
  return all;
}

}  // namespace fx::animals::serpent_clips

namespace fx {
void bring_animals_clips_serpent() {
  if (animals::CLIP_PLANS().has("serpent")) return;
  // (put here because gaits that only these have are of no use to anybody else. `stride` is the length of the wave as well: it cannot slip)
  animals::registerGaits({
    {"crawl", {.time = 2.3, .stride = 1.02, .down = 1, .lift = 0}},
    {"slither", {.time = 1.02, .stride = 1.12, .down = 1, .lift = 0}},
    {"creep", {.time = 5.4, .stride = 1.5, .down = 1, .lift = 0}},
    {"paddle", {.time = 1.25, .stride = 1.05, .down = 1, .lift = 0}},
  });
  animals::registerPlan("serpent", animals::serpent_clips::SERPENT());
}
}  // namespace fx
