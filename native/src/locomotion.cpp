#include "locomotion.h"
#include "anim/clips.h"
#include "anim/going.h"
#include "anim/manner.h"
#include "anim/weight.h"
#include "core/math.h"

namespace fx {

using anim::CLIP_INFO, anim::GAIT, anim::GAITS_AT, anim::GRAVITY, anim::mannerOf, anim::paceOf;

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
/** Seconds one gait takes to become the next; a leap to hand the legs back; how far into its crouch a jump on the spot begins. */
constexpr double CHANGE = 0.18, OUT = 0.32, CROUCHED = 0.12, HASTE = 1.35, HURRY = 0.68;
/** The part of the way to the push-off that a leap may still be joined in: later than that there is no time to gather for it, and it goes off the next foot. */
constexpr double GATHER = 0.6;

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
    : top(opts.top), idle(std::move(opts.idle)), accel(opts.accel), brake(opts.brake), lean(opts.lean), blend(opts.blend), flex(flex), own(std::move(opts.gaits)), play(std::move(opts.play)) {
  if (!play) play = [of = &flex](const Str& name, const PlayOptions& o) { return of->play(name, o); };
}

double Locomotion::size() const { return flex.rig.params.height / 1.75; }
double Locomotion::shareOf(const Str& name) const {
  const double* w = share.find(name);
  return w ? *w : 0;
}

const List<Str>& Locomotion::gaits() const { return own.empty() ? LADDER[top == Top::sprint] : own; }
double Locomotion::walk() const { return speedOf(includes(gaits(), "Walk") ? "Walk" : gaits()[0]); }
double Locomotion::most() const {
  const Str& last = gaits().back();
  return speedOf(last) * (GAIT().has(last) ? 1.18 - 0.2 * mannerOf(flex.rig.params).old : 1.4);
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
  if (key == now) return ladder;
  ladder.clear();
  for (const Str& name : now.gaits) {
    Str way = name;
    if (blend) for (const auto& g : GAITS_AT) if (g.name == name) way = g.way == anim::Way::walk ? "walk" : "run";  // (a leap is a way of running)
    const double v = speedOf(name);
    ladder.push_back({name, way, v, v * CLIP_INFO().at(name).duration});
  }
  key = std::move(now);
  return ladder;
}
/** How far a stride goes, metres. */
double Locomotion::length() {
  double L = 0, sum = 0;
  for (const Rung& r : rungs()) {
    const double w = shareOf(r.name);
    L += w * r.stride, sum += w;
  }
  return (sum != 0 ? L / sum : 1) * stride * trim;
}

/** The gait for a speed: how much of each clip, come to over `dt` seconds. `aim`: the speed it is on its way to. */
void Locomotion::shares(double speed, double aim, double dt) {
  const List<Rung>& all = rungs();
  List<Str> kinds;
  for (const Rung& r : all) if (!includes(kinds, r.kind)) kinds.push_back(r.kind);
  const auto of = [&](const Str& kind) {
    List<const Rung*> out;
    for (const Rung& r : all) if (r.kind == kind) out.push_back(&r);
    return out;
  };
  // it walks or it runs: from one to the other quickly, and not back until the speed is clearly the other's
  size_t i = std::find(kinds.begin(), kinds.end(), kind) - kinds.begin();
  const bool settled = i < kinds.size();
  if (!settled) i = 0;
  const auto edge = [&](size_t j) { return sqrt(of(kinds[j]).back()->speed * of(kinds[j + 1])[0]->speed); };
  while (i + 1 < kinds.size() && aim > edge(i) * (settled ? 1.05 : 1)) i++;
  while (i > 0 && aim < edge(i - 1) * (settled ? 0.95 : 1)) i--;
  kind = kinds[i];
  const auto set = of(kind);
  size_t j = 0;
  while (j + 2 < set.size() && speed > set[j + 1]->speed) j++;
  const Rung *a = set[j], *b = set[j + 1 < set.size() ? j + 1 : set.size() - 1];
  const double k = a == b ? 0 : clamp((speed - a->speed) / (b->speed - a->speed), 0, 1);
  const bool now = share.empty() || dt == INF;
  const double most = dt / CHANGE;
  for (const Rung& r : all) {
    const double to = (&r == a ? 1 - k : 0) + (&r == b && a != b ? k : 0), was = shareOf(r.name), w = now ? to : was + clamp(to - was, -most, most);
    if (w > 1e-4) share[r.name] = w;
    else std::erase_if(share, [&](const auto& e) { return e.first == r.name; });
  }
}
/** What plays: the gait at its moment of the stride, and the jump over as much of it as it has. */
void Locomotion::put(double over, double fade) {
  List<MixPart> parts;
  double sum = 0;
  for (const auto& [name, w] : share) sum += w;
  if (over < 1) for (const auto& [name, w] : share) parts.push_back({.name = name, .weight = ((1 - over) * w) / sum, .time = u * CLIP_INFO().at(name).duration});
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
  pull(lean * pushed * (pushed > 0 ? 1.5 : 1), lean * bank * 26);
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
  double next = now ? want : clamp(want, speed - down, speed + up);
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
  const List<Rung>& all = rungs();
  const Rung& least = *std::find_if(all.begin(), all.end(), [&](const Rung& r) { return r.kind == kind; });
  next = max(next, (least.kind == "walk" ? 0.35 : 0.5) * least.speed * stride);
  speed = next;
  // the first step: the body is over one foot and the other is on its way past it, which is nearest to standing
  // (standing on the right leg, as Idle does, it is the left that goes first)
  if (first) {
    const anim::Going* g = GAIT().find(least.name);
    u = g ? 0.5 + g->down * 0.5 : 0;
  }
  // (told to jump, its steps up to the push are shorter and quicker: it is off the ground the sooner)
  if (told && !told->far) hurry = kind == "walk" ? HURRY : 0.85;
  else if (doing == Doing::gait || (arc && arc->since != 0)) hurry = min(1, hurry + dt / 0.2);
  const double step = (next * dt) / length() / hurry;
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
