#include "locomotion.h"
#include "anim/clips.h"
#include "anim/facing.h"
#include "anim/going.h"
#include "anim/manner.h"
#include "anim/weight.h"
#include "core/math.h"

namespace fx {

using anim::CLIP_INFO, anim::FACED, anim::FACING_WAYS, anim::GAIT, anim::GAITS_AT, anim::GRAVITY, anim::mannerOf, anim::paceOf;

namespace {

using Pair = std::array<Str, 2>;

const std::array<List<Str>, 2> LADDER = {{
  {"Amble", "Saunter", "Walk", "Stride", "Jog", "Run", "Dash", "Bounding", "Soaring"},
  {"Amble", "Saunter", "Walk", "Stride", "Jog", "Run", "Dash", "Sprint"},
}};
/** The jump out of each gait, as the gait would have it and for height; the same on the spot. */
const Named<Pair> LEAPS = {
  {"Amble", {"Hop", "HopHigh"}}, {"Saunter", {"Hop", "HopHigh"}}, {"Walk", {"Hop", "HopHigh"}}, {"Stride", {"Hop", "HopHigh"}},
  {"Jog", {"Leap", "LeapHigh"}}, {"Run", {"Leap", "LeapHigh"}},
  {"Dash", {"Bound", "BoundHigh"}}, {"Sprint", {"Bound", "BoundHigh"}}, {"Bounding", {"Bound", "BoundHigh"}}, {"Soaring", {"Soar", "SoarHigh"}},
};
const Pair STANDING = {"Jump", "JumpHigh"};
/** How much longer than its clip has it a leap over a gap may be in the air, to get further (`leap(far)`): past that no body throws itself. */
constexpr double HANG = 1.6;
/** The highest and the lowest jump that can be asked for, metres at 1.75 m. */
constexpr V2 HEIGHTS = {0.04, 3};
/** How much of its stride a step takes at the least, whichever way that comes to go; degrees a second the legs are turned about under the hips at the most; seconds in which the feet of two ways come to be on the ground together. */
constexpr double LEAST = 0.85, ROUND = 600, EVEN = 0.1;
/** Seconds one gait takes to become the next, and one that goes another way; a leap to hand the legs back; how far into its crouch a jump on the spot begins. */
constexpr double CHANGE = 0.18, TURNED = 0.28, OUT = 0.32, CROUCHED = 0.12, HASTE = 1.35, HURRY = 0.68;
/** The part of the way to the push-off that a leap may still be joined in: later than that there is no time to gather for it, and it goes off the next foot. */
constexpr double GATHER = 0.6;

/** Past this far to a side it goes backwards, and it goes ahead again only once it is less than the other: between the two the hips would have to be both ways at once. */
constexpr double BACK = 108, FORTH = 98;
double wrap(double a) { return a > 180 || a <= -180 ? a - 360 * ceil((a - 180) / 360) : a; }
bool ways(double heading) { return abs(heading) > 100; }
double half(double down) { return down < 0.5 ? down : down - 0.5; }

/** Seconds in the air for a jump so high (metres at 1.75 m): up and down again, and on the spot, where the landing is taken deep in the knees, a little further down than up. */
double airFor(double height, bool deep) {
  return sqrt((2 * height) / GRAVITY) + sqrt((2 * (height + (deep ? min(0.25, 0.07 + 0.3 * height) : 0))) / GRAVITY);
}

/** When a jump's clip leaves the ground and meets it, and for one out of a gait the seconds of that gait's stride and the moment of it (0..1) the foot pushes off. */
struct Timing { double up, down, air, off, stride; };
Timing timing(const Str& name) {
  const anim::ClipInfo& info = CLIP_INFO().at(name);
  const auto at = [&](const char* kind) {
    for (const auto& m : info.marks) if (m.kind == kind) return m.t;
    throw Refused("\"" + name + "\" has no '" + kind + "'");
  };
  const double up = at("leap"), down = at("land"), stride = info.from.empty() ? 1 : CLIP_INFO().at(info.from).duration;
  return {up, down, down - up, up / stride, stride};
}

PlayOptions options(double fade, double at = 0, Opt<bool> mirror = {}) {
  PlayOptions o;
  o.fade = fade, o.at = at, o.mirror = mirror;
  return o;
}

}  // namespace

Locomotion::Locomotion(Flexoid& flex, LocomotionOptions opts)
    : top(opts.top), idle(std::move(opts.idle)), accel(opts.accel), brake(opts.brake), lean(opts.lean), blend(opts.blend), fit(opts.fit), flex(flex), own(std::move(opts.gaits)), play(std::move(opts.play)) {
  if (!play) play = [of = &flex](const Str& name, const PlayOptions& o) { return of->play(name, o); };
}

double Locomotion::size() const { return flex.rig.params.height / 1.75; }
double Locomotion::shareOf(const Str& name) const {
  const double* w = share.find(name);
  return w ? *w : 0;
}

const List<Str>& Locomotion::ladder(Top top) { return LADDER[top == Top::sprint]; }
const List<Str>& Locomotion::gaits() const { return own.empty() ? ladder(top) : own; }
double Locomotion::walk() const { return speedOf(includes(gaits(), "Walk") ? "Walk" : gaits()[0]); }
double Locomotion::most() const {
  const Str& last = gaits().back();
  const double off = abs(wrap(heading));
  // (facing another way nobody runs as fast as looking where they go)
  if (off > 0) return lerp(mostOf(last), mostOf("RunLeft"), min(off / 45, 1));
  return mostOf(last);
}
double Locomotion::mostOf(const Str& last) const {
  return speedOf(last) * (GAIT().has(last) || FACED().has(last) ? 1.18 - 0.2 * mannerOf(flex.rig.params).old : 1.4);
}
double Locomotion::speedOf(const Str& name) const {
  const anim::ClipInfo& info = CLIP_INFO().at(name);
  const double K = size();
  // (what the baked clip says of itself, without baking it)
  if (info.paced) return *info.speed * paceOf(mannerOf(flex.rig.params)) * K;
  const auto clip = flex.getClip(name);
  return (clip->userData && clip->userData->speed ? *clip->userData->speed : info.speed.value_or(0)) * K;
}

void Locomotion::jump(Opt<double> height) {
  if (!busy()) asked = Asked{.height = height}, patience = 0.7;
}
void Locomotion::leap(double far) {
  if (!busy()) asked = Asked{.far = far}, patience = 0.7;
}
void Locomotion::roll() {
  if (!busy()) asked = Asked{.roll = true}, patience = 0.6;
}
void Locomotion::reset() {
  clip.clear();
  action = nullptr;
  doing = Doing::gait;
  asked.reset(), arc.reset();
  airborne = false;
  flight = rise = 0;
  speed = 0;
  share.clear();
  kind.clear();
  back = false;
  way = wrap(heading);
  flex.bearing().steer = 0;
  pull(0, 0);
}

Opt<Locomotion::LeapIn> Locomotion::leapIn() {
  const Pair* pair = leapsAt();
  if (busy() || !pair || speed == 0) return {};
  const auto [up, down, air, off, stride] = timing((*pair)[0]);
  const double v = mod(u, 0.5), L = length();
  return LeapIn{(v < GATHER * off ? off - v : off + 0.5 - v) * L, 0.5 * L, air * speed, HANG * air * speed};
}
const Pair* Locomotion::leapsAt() const {
  const Str* of = nullptr;
  double most = 0;
  for (const auto& [name, w] : share) if (w > most) most = w, of = &name;
  return of ? LEAPS.find(*of) : nullptr;
}

const List<Locomotion::Rung>& Locomotion::rungs() {
  For now{gaits(), blend, size(), paceOf(mannerOf(flex.rig.params))};
  if (key == now) return steps;
  steps.clear();
  for (const Str& name : now.gaits) {
    Str way = name;
    if (blend) for (const auto& g : GAITS_AT) if (g.name == name) way = g.way == anim::Way::walk ? "walk" : "run";  // (a leap is a way of running)
    const double v = speedOf(name);
    const anim::Going* g = GAIT().find(name);
    steps.push_back({name, way, v, v * CLIP_INFO().at(name).duration, 0, 0, g ? half(g->down) : 0.25});
  }
  asides.clear();
  for (const List<Str>& names : FACING_WAYS()) {
    List<Rung>& aside = asides.emplace_back();
    for (const Str& name : names) {
      const anim::ClipInfo& info = CLIP_INFO().at(name);
      const anim::Faced& faced = FACED().at(name);
      const double v = speedOf(name);
      aside.push_back({name, blend ? Str(aside.empty() ? "walk" : "run") : name, v, v * info.duration, *info.heading, faced.hips, half(faced.down)});
    }
  }
  key = std::move(now);
  return steps;
}
Locomotion::Between Locomotion::columns() {
  const List<Rung>& all = rungs();
  const double off = abs(way);
  back = back ? off > FORTH : off > BACK;
  const auto near = [&](double deg) {
    const auto of = [](double heading, const List<Rung>& rungs) {
      Column c{heading, {}};
      for (const Rung& r : rungs) c.rungs.push_back(&r);
      return c;
    };
    if (deg == 0) return of(0, all);
    const double heading = deg == 180 || way > 0 ? deg : -deg;
    for (const List<Rung>& aside : asides) if (aside[0].heading == heading) return of(heading, aside);
    throw Refused("no gait goes that way");
  };
  if (off == 0) return {{near(0)}, 0};
  const V2 ends = back ? V2{135, 180} : off < 45 ? V2{0, 45} : V2{45, 90};
  const double t = clamp((off - ends[0]) / (ends[1] - ends[0]), 0, 1);
  if (!blend) return {{near(t < 0.5 ? ends[0] : ends[1])}, 0};
  if (t <= 0) return {{near(ends[0])}, 0};
  if (t >= 1) return {{near(ends[1])}, 0};
  return {{near(ends[0]), near(ends[1])}, t};
}
/** How far the legs of a gait are turned from the way they were drawn for, degrees: past the last way there is, there is no other to blend with. */
double Locomotion::steers(double heading) const {
  const double off = abs(way), s = way < 0 ? -1 : 1;
  return !blend ? 0 : ways(heading) ? s * min(0, off - 135) : s * max(0, off - 90);
}
List<const Locomotion::Rung*> Locomotion::every() {
  List<const Rung*> all;
  for (const Rung& r : rungs()) all.push_back(&r);
  for (const List<Rung>& aside : asides) for (const Rung& r : aside) all.push_back(&r);
  return all;
}
/**
 * Gaits that are down for longer and shorter are mixed foot on the ground with foot on the ground and flight with flight: each
 * a little ahead of the stride or behind it. Straight ahead they go by the stride alone, and it comes in over the first degrees.
 */
Locomotion::Evens Locomotion::evens() {
  const double on = even;
  double off = 0, sum = 0;
  if (on != 0) for (const Rung* r : every()) {
    const double w = shareOf(r->name);
    off += w * r->off, sum += w;
  }
  return {sum != 0 ? on : 0, sum != 0 ? off / sum : 0.25};
}
/** How far a stride goes, metres; `now`: at the rate it goes at this moment of it. */
double Locomotion::length(bool now) {
  const auto [on, off] = evens();
  const bool down = mod(u, 0.5) < off;
  double L = 0, sum = 0, hips = 0, full = 0;
  if (way == 0) {
    for (const Rung& r : rungs()) {
      const double w = shareOf(r.name);
      L += w * r.stride, sum += w, full += w * r.stride;
    }
  } else {
    // (what is mixed is how the bones are turned: the hips come to lie between, and the strides are added up as they lie to them)
    const auto all = every();
    for (const Rung* r : all) {
      const double w = shareOf(r->name);
      hips += w * r->hips, sum += w;
    }
    hips = sum != 0 ? hips / sum : 0, sum = 0;
    const double steer = flex.bearing().steer;
    for (const Rung* r : all) {
      const double w = shareOf(r->name);
      // (of a gait that goes another way, as much as it goes this one)
      if (w != 0) L += w * r->stride * cos((r->heading - r->hips + hips + steer - way) * DEG) * (now ? 1 + on * ((down ? r->off / off : (0.5 - r->off) / (0.5 - off)) - 1) : 1);
      sum += w, full += w * r->stride;
    }
  }
  // (told all at once to go another way, its steps are still those of the old one for a moment, and come to little or less than nothing the new way: it goes on at the pace of its steps, and slips)
  if (now) L = max(L, LEAST * full);
  // (a stride is as long as this body's legs make it, which its height alone does not say; ahead it goes by that unless told to `fit`)
  const double legs = lerp(1, (flex.rig.K * 1.75) / flex.rig.params.height, fit ? 1 : min(1, abs(way) / 5));
  return (sum != 0 ? L / sum : 1) * legs * stride * trim;
}

/** The gait for a speed: how much of each clip, come to over `dt` seconds. `aim`: the speed it is on its way to. */
void Locomotion::shares(double speed, double aim, double dt) {
  const auto [cols, t] = columns();
  const List<const Rung*>& lead = cols[t < 0.5 ? 0 : 1].rungs;
  List<Str> kinds;
  for (const Rung* r : lead) if (!includes(kinds, r->kind)) kinds.push_back(r->kind);
  const auto among = [](const List<const Rung*>& rungs, const Str& kind) {
    List<const Rung*> out;
    for (const Rung* r : rungs) if (r->kind == kind) out.push_back(r);
    return out;
  };
  const auto of = [&](const Str& kind) { return among(lead, kind); };
  // it walks or it runs: from one to the other quickly, and not back until the speed is clearly the other's
  size_t i = std::find(kinds.begin(), kinds.end(), kind) - kinds.begin();
  const bool settled = i < kinds.size();
  if (!settled) i = 0;
  const auto edge = [&](size_t j) { return sqrt(of(kinds[j]).back()->speed * of(kinds[j + 1])[0]->speed); };
  while (i + 1 < kinds.size() && aim > edge(i) * (settled ? 1.05 : 1)) i++;
  while (i > 0 && aim < edge(i - 1) * (settled ? 0.95 : 1)) i--;
  kind = kinds[i];
  // what goes each way at this speed: the two gaits next to it, the stride they make together and how the hips lie in it
  struct Next { const Rung *a, *b; double k, heading, stride, hips; };
  List<Next> next;
  for (const Column& c : cols) {
    const auto set = among(c.rungs, kind);
    // (gaits of somebody's own that do not blend with these are gone in by themselves)
    if (set.empty()) continue;
    size_t j = 0;
    while (j + 2 < set.size() && speed > set[j + 1]->speed) j++;
    const Rung *a = set[j], *b = set[j + 1 < set.size() ? j + 1 : set.size() - 1];
    const double k = a == b ? 0 : clamp((speed - a->speed) / (b->speed - a->speed), 0, 1);
    next.push_back({a, b, k, abs(c.heading), lerp(a->stride, b->stride, k), abs(lerp(a->hips, b->hips, k)) * (ways(c.heading) ? -1 : 1)});
  }
  // so much of the second way that the two together go the way asked
  double part = 0;
  if (next.size() > 1) {
    const Next &m = next[0], &n = next[1];
    const double x = (m.heading - m.hips) * DEG, y = (n.heading - n.hips) * DEG;
    const auto goes = [&](double p) {
      const double u = (1 - p) * m.stride, v = p * n.stride;
      return lerp(m.hips, n.hips, p) + atan2(u * sin(x) + v * sin(y), u * cos(x) + v * cos(y)) / DEG;
    };
    double by = 0.5;
    for (int i = 0; i < 12; i++, by /= 2) if (goes(part + by) < abs(way)) part += by;
  }
  const auto goal = [&](const Rung* r) {
    for (size_t i = 0; i < next.size(); i++) {
      const double p = i ? part : 1 - part;
      if (r == next[i].b && next[i].a != next[i].b) return p * next[i].k;
      if (r == next[i].a) return p * (1 - next[i].k);
    }
    return 0.0;
  };
  const auto headingOf = [](const Str& name) { return CLIP_INFO().at(name).heading.value_or(0); };
  // (a way that has nothing to do with the last one takes longer to come to: every step is another, and a foot has as much as a metre to go)
  const bool turns = std::any_of(share.begin(), share.end(), [&](const auto& e) {
    return std::none_of(cols.begin(), cols.end(), [&](const Column& c) { return std::any_of(c.rungs.begin(), c.rungs.end(), [&](const Rung* r) { return r->name == e.first; }); });
  });
  const bool now = share.empty() || dt == INF;
  const double most = dt / (turns ? TURNED : CHANGE);
  const auto all = every();
  // (then all of them come to it together: each at a pace of its own, those that go are gone at once and what is left leaps to be the whole)
  double far = 0;
  if (turns) for (const Rung* r : all) far = max(far, abs(goal(r) - shareOf(r->name)));
  const double by = far <= most ? 1 : most / far;
  for (const Rung* r : all) {
    const double to = goal(r), was = shareOf(r->name), w = now ? to : turns ? was + by * (to - was) : was + clamp(to - was, -most, most);
    if (w > 1e-4) share[r->name] = w;
    else std::erase_if(share, [&](const auto& e) { return e.first == r->name; });
  }
  double steer = 0, sum = 0;
  for (const auto& [name, w] : share) steer += w * steers(headingOf(name)), sum += w;
  double& lies = flex.bearing().steer;
  const double to = steer / sum, on = blend ? min(1, abs(way) / 5) : 0;
  lies = now ? to : lies + clamp(to - lies, -ROUND * dt, ROUND * dt);
  even = now ? on : even + clamp(on - even, -dt / EVEN, dt / EVEN);
}
/** What plays: the gait at its moment of the stride, and the jump over as much of it as it has. */
void Locomotion::put(double over, double fade) {
  List<MixPart> parts;
  double sum = 0;
  for (const auto& [name, w] : share) sum += w;
  const auto [on, off] = evens();
  const double v = mod(u, 0.5);
  const auto all = on != 0 ? every() : List<const Rung*>();
  const auto at = [&, on = on, off = off](const Str& name) {
    if (on == 0) return u;
    const double own = (*std::find_if(all.begin(), all.end(), [&](const Rung* r) { return r->name == name; }))->off;
    return u + on * ((v < off ? (v * own) / off : own + ((v - off) * (0.5 - own)) / (0.5 - off)) - v);
  };
  if (over < 1) for (const auto& [name, w] : share) parts.push_back({.name = name, .weight = ((1 - over) * w) / sum, .time = at(name) * CLIP_INFO().at(name).duration});
  if (over > 0) for (MixPart& p : arcParts(over)) parts.push_back(std::move(p));
  lay(parts, fade);
}
List<MixPart> Locomotion::arcParts(double over) const {
  const Arc& a = *arc;
  List<MixPart> out;
  for (int i = 0; i < 2; i++) {
    const Str& name = a.pair[i];
    const auto [up, down, air, off, stride] = timing(name);
    const double v = mod(u + (a.side ? 0.5 : 0), 1);
    const double time = airborne ? up + ((down - up) * a.t) / a.T : doing == Doing::jump ? (a.since > 0 ? down + a.since : a.from) : a.since > 0 ? down + (v - 0.5) * stride : min(v, off) * stride;
    out.push_back({.name = name, .weight = over * (i ? a.high : 1 - a.high), .time = min(time, CLIP_INFO().at(name).duration), .mirror = a.side});
  }
  return out;
}
void Locomotion::lay(const List<MixPart>& parts, double fade) {
  const MixPart* most = &parts.at(0);
  for (const MixPart& p : parts) if (p.weight > most->weight) most = &p;
  // (come to from something else, the clip goes by whoever stands between)
  if (!action || !mixing) action = play(most->name, options(fade, most->time, most->mirror.value_or(false)));
  mixing = true;
  if (!action) {
    clip = most->name;
    return;
  }
  action = flex.mix(parts, fade);
  clip = flex.playing().value_or(most->name);
}
void Locomotion::start(const Str& name, const PlayOptions& opts) {
  mixing = false;
  action = play(name, opts);
  clip = name;
  share.clear();
  kind.clear();
  back = false;
  flex.bearing().steer = 0;
}

/** The trunk's lean: how it speeds up, and how it turns. */
void Locomotion::pull(double ahead, double aside) {
  auto& pull = flex.bearing().pull;
  pull.ahead = ahead, pull.aside = aside;
}
void Locomotion::feel(double dt, double was) {
  if (dt <= 0) return;
  const auto& e = flex.object->matrixWorld.elements;
  const double K = size(), yaw = atan2(e[8], e[10]);
  double turn = std::isnan(this->yaw) ? 0 : yaw - this->yaw;
  turn = atan2(sin(turn), cos(turn)) / dt;
  this->yaw = yaw;
  const double k = 1 - exp(-dt / 0.09), grip = airborne ? 0 : 1;
  pushed += (clamp((speed - was) / dt / K, -14, 10) * grip - pushed) * k;
  bank += (clamp((turn * speed) / GRAVITY / K, -0.5, 0.5) * grip - bank) * k;
  const double tip = lean * pushed * (pushed > 0 ? 1.5 : 1), a = way * DEG;
  pull(way != 0 ? tip * cos(a) : tip, lean * bank * 26 + (way != 0 ? tip * sin(a) : 0));
}

double Locomotion::update(double dt, double want, bool now) {
  const double was = speed;
  go(dt, max(0, want), now);
  feel(dt, was);
  return speed;
}

void Locomotion::go(double dt, double want, bool now) {
  const double K = size();
  // (baked again for new proportions, the clip goes on in another action)
  if (action) action = flex.renewed(action);
  if (doing == Doing::roll) {
    if (action && action->time < action->getClip()->duration - max(dt * action->timeScale, 1e-3)) return;
    doing = Doing::gait;
    u = 0;
    mixing = false;
    if (want > 0.14 * K) {
      shares(speed, max(want, speed), INF);
      return put(0, 0.2);
    }
    start(idle, options(0.25));
    speed = 0;
    return;
  }
  if (asked && (patience -= dt) < 0) asked.reset();
  const bool moving = !share.empty();
  if (asked && asked->roll) {
    asked.reset();
    if (CLIP_INFO().has("Roll")) {
      doing = Doing::roll;
      // rolled at the speed it came in with, as far as a roll can be hurried or held back
      const double own = speedOf("Roll");
      rate = clamp(speed / own, 0.8, 1.3);
      PlayOptions o = options(0.12);
      o.speed = rate;
      start("Roll", o);
      speed = own * rate;
      return;
    }
  }
  if (doing == Doing::jump) return spring(dt, want);
  const Opt<Asked> told = asked;
  if (!moving && told) {
    asked.reset();
    doing = Doing::jump;
    speed = 0;
    arc = arcOf(STANDING, told->height, 0, false, CROUCHED);
    mixing = false;
    return lay(arcParts(1), 0.12);
  }

  // ---- the speed: as fast as a body picks it up and loses it ----
  if (doing == Doing::leap && airborne) return fly(dt, want);
  if (!moving && want < 0.14 * K) {
    if (clip != idle) start(idle, options(0.25));
    speed = 0;
    return;
  }
  const double top = most() * stride, up = accel * K * dt, down = brake * K * dt;
  want = min(want, top);
  double next = toward(want, up, down, now || !moving);
  if (now) next = want;
  // (it comes to a stand out of a slow step, not out of a run)
  if (want < 0.14 * K && next < 0.45 * K && doing == Doing::gait) {
    start(idle, options(0.3));
    speed = 0;
    return;
  }
  // ---- the gait for it, and the stride that takes it that far ----
  const bool first = !moving;
  shares(next / stride, max(want, next) / stride, first ? INF : dt);
  // (no gait is played slower than it can be watched: a run sets off at half a jog)
  const auto [cols, t] = columns();
  const Rung* slowest = nullptr;
  for (const Column& c : cols) for (const Rung* r : c.rungs) if (!slowest && r->kind == kind) slowest = r;
  const Rung& least = *slowest;
  next = max(next, (least.kind == "walk" ? 0.35 : 0.5) * least.speed * stride);
  speed = next;
  // the first step: the body is over one foot and the other is on its way past it, which is nearest to standing
  // (standing on the right leg, as Idle does, it is the left that goes first)
  if (first) {
    const anim::Going* g = GAIT().find(least.name);
    const anim::Faced* f = FACED().find(least.name);
    u = g ? 0.5 + g->down * 0.5 : f ? 0.5 + f->down * 0.5 : 0;
  }
  // (told to jump, its steps up to the push are shorter and quicker: it is off the ground the sooner)
  if (told && !told->far) hurry = kind == "walk" ? HURRY : 0.85;
  else if (doing == Doing::gait || (arc && arc->since != 0)) hurry = min(1, hurry + dt / 0.2);
  const double step = (next * dt) / length(true) / hurry;
  if (told && doing == Doing::gait) {
    const Pair* pair = leapsAt();
    const double v = mod(u, 0.5);
    if (pair && v < GATHER * timing((*pair)[0]).off) {
      asked.reset();
      doing = Doing::leap;
      arc = arcOf(*pair, told->height, told->far.value_or(0), u >= 0.5, v);
    }
  }
  if (doing == Doing::leap) return strides(step, dt);
  u = mod(u + step, 1);
  put(0);
}

/** The speed a moment later, and the way with it: a body that is to go another way gets round as fast as it picks up speed and loses it. */
double Locomotion::toward(double want, double up, double down, bool now) {
  const double to = wrap(heading), a = (to - way) * DEG;
  if (a == 0 || now) {
    way = to;
    return clamp(want, speed - down, speed + up);
  }
  double ahead = want * cos(a) - speed, aside = want * sin(a);
  const double l = hyp(ahead, aside), k = min(1, (ahead < 0 ? down : up) / max(l, 1e-9));
  ahead = speed + ahead * k, aside *= k;
  const double next = hyp(ahead, aside);
  // (one that turns back on itself is at a stand for a moment, and sets off the other way)
  if (want > 0 && (k == 1 || (ahead < 0.5 * size() && cos(a) < 0.3))) way = to;
  else way = wrap(way + atan2(aside, ahead) / DEG);
  return next;
}

/** A jump `height` metres high or `far` metres long, out of the clips that are drawn for it. */
Locomotion::Arc Locomotion::arcOf(const Pair& pair, Opt<double> height, double far, bool side, double from) const {
  const double K = size(), low = timing(pair[0]).air, top = timing(pair[1]).air;
  // (each step of a run is a leap already: a jump out of one is no shorter than that)
  double own = 0, sum = 0;
  for (const auto& [name, w] : share) {
    const anim::Going* g = GAIT().find(name);
    sum += w, own += g ? w * max(0, 0.5 - g->down) * g->time : 0;
  }
  const double T0 = sum != 0 ? own / sum : 0;
  const double T = max(1.12 * T0, height ? airFor(clamp(*height / K, HEIGHTS[0], HEIGHTS[1]), pair == STANDING) : clamp(far / max(speed, 1e-3), low, HANG * low));
  const double high = clamp((T * T - low * low) / (top * top - low * low), 0, 1);
  return {.pair = pair, .high = high, .T = T, .drawn = lerp(low * low, top * top, high), .t = 0, .side = side, .from = from, .since = 0};
}
/** Off the ground: how far above its clips the body is, for being up for longer than they are (a thrown thing's height). */
void Locomotion::aloft() {
  const Arc& a = *arc;
  const double k = a.t / a.T;
  flight = a.T - a.t;
  rise = 0.5 * GRAVITY * size() * (a.T * a.T - a.drawn) * k * (1 - k);
}
void Locomotion::landed(double over) {
  airborne = false;
  flight = rise = 0;
  arc->since = max(over, 1e-6);
}

/** In a leap with a foot on the ground: the strides up to the push, and the first after it. */
void Locomotion::strides(double step, double dt) {
  Arc& a = *arc;
  const double off = timing(a.pair[0]).off, half = a.side ? 0.5 : 0;
  const double v = mod(u + half, 1);
  if (a.since == 0) {
    if (v + step < off) {
      u = mod(u + step, 1);
      return put(smoothstep(0, 1, (v + step - a.from) / (off - a.from)));
    }
    // it pushes off
    a.t = min(((v + step - off) / max(step, 1e-6)) * dt, a.T);
    u = mod(off + half, 1);
    airborne = true;
    aloft();
    return put(1);
  }
  a.since += dt;
  u = mod(u + step, 1);
  const double left = 1 - smoothstep(0, 1, a.since / OUT);
  if (left <= 0 || mod(u + half, 1) < 0.5) arc.reset(), doing = Doing::gait;
  put(arc ? left : 0);
}
void Locomotion::fly(double dt, double want) {
  Arc& a = *arc;
  a.t += dt;
  if (a.t >= a.T) {
    landed(a.t - a.T);
    u = mod(0.5 + (a.side ? 0.5 : 0), 1);
    // (it comes down into the gait it goes on in)
    shares(speed / stride, max(want, speed) / stride, INF);
    u = mod(u + (speed * a.since) / length(), 1);
  } else aloft();
  put(1);
}
/** The jump on the spot: its crouch, its flight and its landing, and off again from that where it is to go. */
void Locomotion::spring(double dt, double want) {
  Arc& a = *arc;
  const double up = timing(a.pair[0]).up;
  if (airborne) {
    a.t += dt;
    if (a.t >= a.T) landed(a.t - a.T);
    else aloft();
  } else if (a.since == 0) {
    // (told to jump it is quicker about its crouch than one that takes its time over it)
    a.from += dt * (a.from < 0.4 ? 1.7 : HASTE);
    if (a.from >= up) airborne = true, a.t = min((a.from - up) / HASTE, a.T), aloft();
  } else a.since += dt;
  const double K = size();
  double end = -INF;
  for (const Str& n : a.pair) end = max(end, CLIP_INFO().at(n).duration - timing(n).down);
  if (a.since > (want > 0.14 * K ? 0.2 : end)) {
    doing = Doing::gait;
    arc.reset();
    mixing = false;
    if (want <= 0.14 * K) start(idle, options(0.25));
    return;
  }
  lay(arcParts(1), 0.12);
}

}  // namespace fx
