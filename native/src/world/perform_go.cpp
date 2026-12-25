// A performer's frame: where it means to go and the step there, then the clip, the face, the feet, the look and the reach.
#include "perform_arm.h"

namespace fx::world {

namespace {
/** Of the way round to what it watches, how much a trunk that turns to it takes (`watch` with `trunk`), the most it takes (degrees: a back twists some 50), and how much of that is the waist's and not the chest's. */
constexpr double TRUNK_SHARE = 0.55, TRUNK_MOST = 42, WAIST_SHARE = 0.45;
/** Held to so much either way. */
double held(double v, double most) { return max(-most, min(most, v)); }
}  // namespace

double Performer::heading(const FaceTo& face) const {
  if (face.yaw()) return *face.yaw();
  const Vec3 p = face.on()->spot();
  return atan2(p.x - at().x, p.z - at().z);
}

void Performer::turnBy(double by, Fn<void()> then) {
  this->then = std::move(then);
  const double size = abs(by);
  spin = std::make_shared<Spin>(Spin{.from = yaw(), .by = by, .t = 0, .len = 0.3});
  if (size < 1 * DEG) return turnedRound();
  state = State::turning;
  // a little way round is a shuffle of the feet where it stands; more is a step round, or several
  if (size < SHUFFLE) return;
  const ClipName name = by > 0 ? "TurnLeft" : "TurnRight";
  const anim::ClipInfo& info = anim::CLIP_INFO().at(name);
  const double full = abs(orElse(info.turn, 90)) * DEG;
  const double steps = ceil(size / (1.25 * full)), each = size / steps / full, len = info.duration * steps * min(1.1, max(0.62, each));
  clip(name, {{.fade = 0.15, .loop = steps > 1, .speed = (info.duration * steps) / len}});
  spin = std::make_shared<Spin>(Spin{.from = yaw(), .by = by, .t = 0, .len = len, .clip = true});
}
void Performer::turnedRound() {
  const Fn<void()> then = std::exchange(this->then, nullptr);
  const bool stepped = spin && spin->clip;
  spin = nullptr;
  state = State::still;
  if (then) return then();
  if (stepped) rest(0.25);
  finish();
}

void Performer::think(double dt) {
  const double K = size();
  room.radius = 0.28 * K;
  room.height = flexoid.rig.params.height;
  room.mass = 70 * pow(K, 3);
  // (a frame of no time: it is going where it was going, and has met whom it had met)
  if (dt <= 0) return;
  room.going.set(0, 0, 0);
  met->yaw = yaw();
  met->planted = state != State::going;
  met->away = fixed;
  if (led) {
    led->t += dt;
    if (!fixed && !shift && !hitch) follow(dt);
  }
  act(dt);
  if (const auto h = hitch; h && seat) {
    // two hitches, each a quick pull and a rest: what it sits on is moved, and the sitter goes with the seat
    const double u = min(1, (h->t += dt) / h->len), k = 0.5 * (ease(min(1, u / 0.36)) + ease(max(0, min(1, (u - 0.52) / 0.36))));
    const Vec3 step = h->by.clone().multiplyScalar(k - h->done);
    h->done = k;
    setInward(h->from + (h->to - h->from) * k);
    if (sitsOn) shove(sitsOn->thing.get(), step);
    else drawn.add(step);
    if (u >= 1) {
      hitch = nullptr;
      unsteady();
      if (sitsOn) cast.tell({.kind = CastEvent::Kind::moved, .who = shared_from_this(), .part = sitsOn->thing});
      if (h->then) h->then();
    }
  }
  if (waitUp && !(sitsOn && movedByAnother(sitsOn->thing.get()))) std::exchange(waitUp, nullptr)();
  if (owed) owe();
  if (seat && !shift) onSeat();
  // (sliding back onto a seat on something, to where that seat is now)
  if (seat && shift && sitsOn) *mine = seatOf(sitsOn->thing.get(), sitsOn->index), shift->to = under(*mine).add(drawn);
  // (after the rest: a shift begun this frame goes with the fade of the clip that began with it)
  if (const auto s = shift) {
    s->t += dt;
    at().lerpVectors(s->from, s->to, min(1, s->t / s->len));
    if (s->t >= s->len) {
      shift = nullptr;
      if (s->then) s->then();
    }
  }
}

void Performer::follow(double dt) {
  const auto led = this->led;
  const double x = at().x, z = at().z;
  // there by the time the next place is due
  const double k = led->every > led->t ? dt / (led->every - led->t + dt) : 1;
  at().lerp(led->to, k);
  const double e = 1 - exp(-dt / 0.12);
  Vec3& go = led->going;
  go.x += ((at().x - x) / dt - go.x) * e;
  go.z += ((at().z - z) / dt - go.z) * e;
  if (go.lengthSq() < 1e-6) go.set(0, 0, 0);
  room.going = go;
  const double speed = go.length(), walk = legs.walk();
  if (led->yaw) setYaw(yaw() + wrap(*led->yaw - yaw()) * k);
  else if (speed > 0.2 * walk) setYaw(yaw() + held(wrap(atan2(go.x, go.z) - yaw()), 4.5 * dt));
  if (state == State::acting || state == State::turning) return;
  state = sidle(dt, go, led) ? State::going : State::still;
}
bool Performer::sidle(double dt, const Vec3& go, const std::shared_ptr<Steps>& st) {
  const double speed = go.length(), walk = this->legs.walk();
  const double off = abs(wrap(atan2(go.x, go.z) - yaw())) / DEG;
  const bool left = go.x * cos(yaw()) - go.z * sin(yaw()) > 0;
  const Str was = st->legs, gait = "gait";
  Str legs;
  if (speed > (was.empty() ? 0.2 : 0.14) * walk) legs = off < 62 + (was == gait ? 12 : 0) ? gait : off > 118 - (was == "WalkBack" ? 12 : 0) ? "WalkBack" : left ? "StrafeLeft" : "StrafeRight";
  if (legs != was) {
    st->legs = legs;
    st->action = nullptr;
    // (the legs come to a stand by themselves where they were a gait's, if the gait has not yet)
    if (legs.empty() && (was != gait || includes(this->legs.gaits(), this->legs.clip))) rest(0.25);
    if (was == gait) this->legs.reset();
    if (!legs.empty() && legs != gait) st->action = clip(legs, {{.fade = 0.22}});
  }
  // (moved from outside, or as it has eased into already: the legs are at that speed at once)
  if (legs == gait) this->legs.update(dt, speed, true);
  else if (!legs.empty() && st->action) st->action->timeScale = max(0.45, min(1.4, speed / max(this->legs.speedOf(legs), 1e-3)));
  return !legs.empty();
}

void Performer::act(double dt) {
  const double K = size();
  Vec3& at = this->at();
  // (falling, it does nothing of its own; down from a fall on its way, it goes on once the landing is taken)
  if (air) return;
  if (landing) {
    landing = flexoid.renewed(landing);
    if (state == State::going && landing->time < landing->getClip()->duration - 0.3) return;
    landing = nullptr;
    legs.reset();
  }
  if (hop) {
    // (with somewhere to go after it, it is off again as soon as the landing is taken)
    const Hop was = *hop;
    legs.update(dt, was.off ? 0.3 * K : 0);
    if (legs.busy()) return;
    hop.reset();
    if (was.then) was.then();
    return;
  }
  if (state == State::turning && spin) {
    const auto s = spin;
    s->t += dt;
    setYaw(s->from + s->by * min(1, s->t / s->len));
    if (s->t >= s->len) turnedRound();
  } else if (state == State::going && bound) {
    const auto b = bound;
    // a mark on the way is passed near it, the last one is gone to
    while (way.size() > 1 && hyp(way[0].x - at.x, way[0].z - at.z) < 0.3 * K) passed = way[0], way.erase(way.begin()), making = false;
    double near = hyp(way[0].x - at.x, way[0].z - at.z);
    // (no nearer the next mark for a while: steered round the others to behind a solid, the way is found again from here)
    if (!making || near < best - 0.01 * K) making = true, best = near, stall = 0;
    else if ((stall += dt) > 1.2 && !b->straight && !clearTo(way[0])) {
      way = wayRound(at, goal, solids(), 0.34 * K, room.height);
      passed.reset(), making = true, best = near = hyp(way[0].x - at.x, way[0].z - at.z), stall = 0;
    }
    Vec3 d(way[0].x - at.x, 0, way[0].z - at.z);
    double left = near;
    for (size_t i = 1; i < way.size(); i++) left += way[i].distanceTo(way[i - 1]);
    // (how far it is ahead: of the way it faces, or of the way it goes where it faces something else)
    const double gone = b->facing ? b->go.length() : 0;
    const double ahead = b->facing ? (gone > 1e-3 ? (d.x * b->go.x + d.z * b->go.z) / gone : 1) : d.x * sin(yaw()) + d.z * cos(yaw());
    // there: the last of it is taken up as it comes to a stand (and a place it has walked past by a little is not circled)
    if (way.size() == 1 && (near < 0.1 * K || (near < 0.45 * K && ahead < 0.02 && walked > 0.3))) return arrive();
    // (told to sprint, it sprints; told a speed, it goes at that as its legs would: past a fast run, in leaps)
    legs.top = !b->pace.speed && b->pace.clip == "Sprint" ? Top::sprint : Top::leaps;
    const double pace = b->pace.speed ? *b->pace.speed : legs.speedOf(b->pace.clip);
    const double slow = 0.5 * legs.walk();
    List<const Room*> others;
    for (const auto& p : cast.all) if (p.get() != this && !p->fixed) p->room.at = p->at(), others.push_back(&p->room);
    room.at = at;
    // (a corner passed a little early, and straight on from here is too near what it went round: along the way, a step ahead)
    if (passed && !clearTo(way[0])) {
      const Vec3 p = *passed;
      const double len = p.distanceTo(way[0]), u = ((at.x - p.x) * (way[0].x - p.x) + (at.z - p.z) * (way[0].z - p.z)) / max(len, 1e-6) + 0.3 * K;
      if (u < len) d.set(p.x + ((way[0].x - p.x) * u) / len - at.x, 0, p.z + ((way[0].z - p.z) * u) / len - at.z);
    }
    const double most = min(pace, max(slow, left * 2.2)) / max(d.length(), 1e-6);
    Vec3 want = steer(room, others, d.multiplyScalar(most), b->care, 1.6);
    if (b->facing) {
      // facing something all the way: it turns to that as it goes, and its legs step the way it is moved, no
      // faster than a step back or aside can be taken
      setYaw(yaw() + (held(wrap(heading(*b->face) - yaw()), 4.5 * dt) + met->pivot));
      const double most = !b->legs.empty() && b->legs != "gait" ? 1.3 * legs.speedOf(b->legs) : pace, e = 1 - exp(-dt / 0.12);
      want.multiplyScalar(met->slow).clampLength(0, most);
      b->go.x += (want.x - b->go.x) * e;
      b->go.z += (want.z - b->go.z) * e;
      room.going = b->go;
      at.addScaledVector(b->go, dt);
      walked += b->go.length() * dt;
      sidle(dt, b->go, b);
      return;
    }
    double asked = want.length();
    if (asked > 0.05) {
      const double off = wrap(atan2(want.x, want.z) - yaw());
      setYaw(yaw() + (held(off, 4.5 * dt) + met->pivot));
      // a turn still to be made holds the step back: it does not set off sideways
      asked *= max(0.3, cos(off));
    }
    // (a thing in a hand that has caught on something holds it where it is until it is clear)
    const bool fast = std::any_of(std::begin(SIDES), std::end(SIDES), [&](Hand h) { return arms[h]->held && arms[h]->held->blocked; });
    gap(left);
    double speed = legs.update(dt, fast ? 0 : asked * met->slow);
    if (const auto j = across; j && legs.airborne) {
      // over the gap: the leap is up for as long as takes it to the other side at the speed it ran (`leap(far)`), and
      // what is left of the way is fitted to what is left of that time (no foot is down to slip), by a little
      if (!j->off) j->off = true, j->y = at.y, cast.tell({.kind = CastEvent::Kind::leapt, .who = shared_from_this()});
      speed = min(1.15 * speed, max(speed, hyp(j->to.x - at.x, j->to.z - at.z) / max(legs.flight, dt)));
    } else if (j && (j->off || (j->t += dt) > 0.8)) across = nullptr;  // (down again; or the legs never found the foot for it)
    const double go = fast ? 0 : max(speed, min(asked, 0.3 * K));
    room.going.set(sin(yaw()) * go, 0, cos(yaw()) * go);
    at.x += sin(yaw()) * speed * dt;
    at.z += cos(yaw()) * speed * dt;
    walked += speed * dt;
  } else if (state == State::acting && part) {
    // (baked again for new proportions, the clip goes on in another action)
    const auto p = part;
    const ActionPtr a = p->action = flexoid.renewed(p->action);
    // (one that is told to wait somewhere, `Flexoid.pause`, is not over, wherever that is)
    if (!flexoid.staying() && (a->paused || a->time >= a->getClip()->duration - 1e-3)) {
      const anim::ClipInfo& info = anim::CLIP_INFO().at(p->name);
      const Str into = info.into;
      part = nullptr;
      state = State::still;
      // (one that ends where it began, a blow out of the guard, changes nothing of how it stood)
      if (!into.empty() && into != info.from && !info.holds) clip(into, {{.fade = 0.1}});
      else if (!p->hold && !info.holds) rest(0.3);
      finish();
    }
  }
}

void Performer::gap(double left) {
  // (far off, one gait at a time does)
  legs.blend = every <= 1;
  const auto In = across || !leaps ? Opt<Locomotion::LeapIn>() : legs.leapIn();
  if (!In) {
    if (!across) legs.trim = 1;
    return;
  }
  const double K = size(), sx = sin(yaw()), cz = cos(yaw()), by = 0.1 * K, drop = DROP * K;
  const Vec3& at = this->at();
  // (a step with the strides as they are drawn)
  const double full = In->step / legs.trim;
  const auto down = [&](double d) { return at.y - cast.terrain.ground(at.x + sx * d, at.z + cz * d, at.y) > drop; };
  // the edge: looked for three strides out in long steps, then found to a few centimetres
  const double out = In->to + In->step + 2 * full;
  double edge = 3 * by;
  while (edge <= out && !down(edge)) edge += 3 * by;
  // (none, or one its way ends short of)
  if (edge > out || edge - 3 * by > left) return void(legs.trim = 1);
  for (edge -= 2 * by; !down(edge); edge += by);
  if (edge > left) return void(legs.trim = 1);
  if (down(edge - by / 2)) edge -= by / 2;
  // where the last foot is to push off (`aim`, a hand's breadth short of the edge) and no later than where (`last`);
  // and the other side, as far over its edge as a foot is long: no further than a leap can be stretched
  const double last = edge - by / 2, aim = last - by, x = aim - In->to;
  double far = edge + by;
  while (far <= aim + In->most && down(far)) far += by;
  const double to = far + 0.25 * K;
  if (down(far) || to - aim > In->most || In->to > last) return void(legs.trim = 1);
  // other feet come down before it: so many strides, each as much shorter as brings the last of them to the edge
  const double n = ceil(x / full), less = n > 0 ? x / n / full : 0;
  if (less >= 0.5) return void(legs.trim = min(1, less));
  // this is the last foot before it (as far short of the edge as it is, where it came on the gap too late to fit its strides)
  if (to - In->to > In->most) return;
  legs.leap(to - In->to);
  across = std::make_shared<Across>(Across{.to = Vec3(at.x + sx * to, cast.terrain.ground(at.x + sx * to, at.z + cz * to, at.y), at.z + cz * to), .off = false, .t = 0, .y = at.y});
}

bool Performer::unfooted(double drop) {
  const Vec3& at = this->at();
  const auto& ground = cast.terrain.ground;
  const double K = size(), x = sin(yaw()) * 0.15 * K, z = cos(yaw()) * 0.15 * K;
  return at.y - ground(at.x + x, at.z + z, at.y) > drop && at.y - ground(at.x - x, at.z - z, at.y) > drop;
}

void Performer::fall(double dt, double ground) {
  Vec3& at = this->at();
  if (!air) {
    const bool on = state == State::going && bound;
    air = std::make_shared<Air>(Air{.v = Vec3(room.going.x, 0, room.going.z), .from = at.y, .on = on});
    across = nullptr, landing = nullptr;
    if (on) legs.reset(), legs.trim = 1;
    else halt(false);
    cast.tell({.kind = CastEvent::Kind::fell, .who = shared_from_this()});
  }
  const auto air = this->air;
  air->t += dt;
  at.addScaledVector(air->v, dt).y -= 0.5 * G * dt * dt;
  air->v.y -= G * dt;
  room.going.set(air->v.x, 0, air->v.z);
  // (a moment with nothing under it is a long step down; after that it is a body that falls)
  if (!air->clip && air->t > 0.12 && at.y > ground) air->clip = true, clip("Fall", {{.fade = 0.15}});
  if (at.y > ground) return;
  const double drop = air->from - ground;
  at.y = ground;
  this->air = nullptr;
  feet.reset();
  cast.tell({.kind = CastEvent::Kind::landed, .who = shared_from_this(), .drop = drop});
  // (the way it has still to go is found again from where it is now)
  if (air->on && bound) way = bound->straight ? List<Vec3>{goal} : wayRound(at, goal, solids(), 0.34 * size(), room.height), passed.reset(), making = false;
  if (air->clip && air->on) landing = clip("Land", {{.fade = 0.06}});
  else if (air->clip) play("Land", {.fade = 0.06});
}

void Performer::arrive() {
  const Vec3 to = way[0];
  const Opt<FaceTo> face = bound->face;
  slide.set(to.x - at().x, 0, to.z - at().z);
  way.clear();
  bound = nullptr;
  making = false;
  stall = 0;
  state = State::still;
  legs.reset();
  const double by = face ? wrap(heading(*face) - yaw()) : 0;
  // (a turn round has its own clip, and the stance comes after it; a shuffle is done standing)
  if (abs(by) < SHUFFLE) rest(0.3);
  if (face) turnBy(by, nullptr);
  else finish();
}

void Performer::makeUp() {
  if (unposed <= 0) return;
  flexoid.update(unposed);
  unposed = 0;
  posed = false;
}

void Performer::stood(double dt) {
  Vec3& at = this->at();
  const double K = size();
  at.x += met->push.x;
  at.z += met->push.z;
  // the last hand's breadth to the place, as it comes to a stand
  if (slide.lengthSq() > 0) {
    const double k = 1 - exp(-dt / 0.12);
    at.addScaledVector(slide, k);
    slide.multiplyScalar(1 - k);
    if (slide.lengthSq() < 1e-6) slide.set(0, 0, 0);
  }
  // held off what is solid, each as far as it is held off it (`holdOf`)
  const double near = 0.17 * K, h = room.height;
  const bool last = way.size() <= 1;
  for (const auto& o : solids()) keepOut(at, *o, holdOf(o, near, last), h);
  // on the ground: down a step with it, and up one. Over a gap in a leap, it comes to the height of the other
  // side as it flies, as high above the straight way there as its time in the air has it thrown; with nothing
  // under it otherwise, it falls
  const auto j = across;
  if (legs.airborne && !j) {
    // a jump of its own: as high over where it stood as its time in the air has it
    if (!lift) lift = Lift{.base = at.y}, cast.tell({.kind = CastEvent::Kind::leapt, .who = shared_from_this()});
    lift->v = (legs.rise - lift->y) / dt, lift->y = legs.rise;
  } else if (lift) {
    // (down; or taken out of it by something else in the air, the rest of the way down)
    lift->v -= G * dt;
    lift->y += lift->v * dt;
    if (lift->y <= 0) at.y = lift->base, lift.reset();
  }
  const double from = lift ? lift->base : at.y, ground = cast.terrain.ground(at.x, at.z, from);
  const bool gone = from - ground > DROP * K;
  if (j && j->off && legs.airborne) j->y += (j->to.y - j->y) * min(1, dt / max(legs.flight, dt)), at.y = j->y + legs.rise;
  else if (lift) {
    if (!gone) lift->base += (ground - lift->base) * min(1, dt / max(legs.flight, dt));
    at.y = lift->base + lift->y;
  } else if (air || (gone && unfooted(DROP * K))) fall(dt, ground);
  // (a crack narrower than a foot is stood over)
  else if (!gone) at.y = ground;
}

void Performer::settle(double dt) {
  Flexoid& f = flexoid;
  const double K = size();
  if (!fixed && !led && dt > 0) stood(dt);
  // (where it is now, also where something else has put it: on a seat, moved by the scene)
  if (dt > 0) nighNow();
  // one posed only every few frames waits for its turn, and then makes up the time (a new one is posed at once)
  const int every = static_cast<int>(max(1, round(this->every)));
  if (dt > 0) {
    unposed += dt;
    if (every > 1 && posed && (cast.frame + turn) % every) return;
    dt = unposed;
    unposed = 0;
    posed = true;
  }
  // ---- the look: the eyes go there; the head takes most of the turn, the chest what the neck has not got ----
  // (a hand on its way to a thing has the eyes, whatever else is watched)
  const Opt<Gaze> g = glance ? Gaze{.on = glance->on, .head = 0.7, .chest = 0.4, .trunk = 0, .firm = false} : gaze;
  auto& l = looks;
  double head = 0, down = 0, chest = 0, waist = 0;
  Opt<Vec3> seen;
  // (asked while it watches, and after for as long as it lies: what is left of a look goes out about what it came in about)
  // (and not in a frame of no time, which asks nothing again: what it turns about is what it turned about)
  bool lying = lies;
  if ((g || lies) && dt > 0) root->updateWorldMatrix(true, false), lying = lie();
  if (g) {
    seen = g->on.spot();
    const Vec3 from = eyes();
    const double dx = seen->x - from.x, dz = seen->z - from.z;
    double to = wrap(atan2(dx, dz) - yaw()) / DEG, dip = atan2(from.y - seen->y, hyp(dx, dz)) / DEG;
    // (one that lies has its own left, ahead and up: where the thing is, is asked in those)
    if (lying) {
      const auto& m = lain.elements;
      const Vec3 way = seen->clone().sub(from);
      const double x = way.x * m[0] + way.y * m[1] + way.z * m[2], y = way.x * m[4] + way.y * m[5] + way.z * m[6], z = way.x * m[8] + way.y * m[9] + way.z * m[10];
      to = atan2(x, z) / DEG, dip = atan2(-y, hyp(x, z)) / DEG;
    }
    // (not at what is behind it; and once it has let go, not again until that is well round to the side)
    if (abs(to) < (lost ? 110 : 128)) {
      lost = false;
      // (the chest's own help, or the half and more that a trunk turned to it takes: whichever is more. Of that the
      // waist has what the trunk was asked for, a little under half of it, and the chest the rest)
      const double turned = min(TRUNK_MOST, abs(to) * TRUNK_SHARE) * g->trunk;
      waist = sign(to) * turned * WAIST_SHARE;
      chest = sign(to) * max(turned, min(28, max(0, abs(to) - 38) * 0.5) * g->chest) - waist;
      head = held(to - chest - waist, 66) * g->head;
      down = max(-32, min(38, dip)) * g->head * 0.85;
    } else lost = true;
  }
  // (the eyes are this one's to send only while it watches something; a frame of no time sends them nowhere new)
  if (dt > 0 || (g && !eyed)) {
    if (g || eyed) f.expression().lookAt(seen, g && g->firm);
    eyed = !!g;
  }
  f.update(dt);
  const anim::PerHand<double> fed = feeding(dt);
  feet.terrain = cast.terrain;
  // (in the air, of a fall or of a leap over a gap, no foot is put anywhere)
  feet.on = !fixed && planting && every == 1 && !air && !lift && !(across && across->off && legs.airborne);
  feet.update(dt);
  root->updateWorldMatrix(true, false);
  // (a frame of no time, as while a game is paused, moves nothing on)
  const double k = dt > 0 ? 1 - exp(-dt / 0.16) : 0, kc = dt > 0 ? 1 - exp(-dt / 0.28) : 0;
  l.head += (head - l.head) * k;
  l.down += (down - l.down) * k;
  l.chest += (chest - l.chest) * kc;
  l.waist += (waist - l.waist) * kc;
  const auto small = [](double v) { return abs(v) < 0.05 ? 0 : v; };
  // ---- the reach: what the arm has not the length for, the trunk leans to ----
  double back = 0, aside = 0;
  // The trunk as it is turned to what is watched and leant to what a hand is sent to (the waist is given back to the
  // clip once it is neither), and the chest and the head on it. A trunk that bows to a thing has already taken the
  // head that far down: the look is at the thing, not at the floor under it.
  const bool swung = leant[2] != 0;
  leant[2] = small(l.waist);
  const auto trunk = [&](bool lean, double bowed) {
    if (lean) leanTrunk(f, root, leant[0], leant[1], leant[2], about());
    turnChest(f, about(), small(met->turn + l.chest), small(met->lean));
    turnHead(f, about(), small(l.head), small(l.down + bowed * cos(l.head * DEG)));
  };
  // What a hand is sent to may be on the body itself (its own face, a thing that rides its chest): it is asked
  // where it is on the trunk as this frame has it, turned to what is watched and leant as it last was, not on the
  // clip's. Asked on the clip's, a hand goes to where its face would be if it looked nowhere.
  const auto own = [&](Hand hand) {
    const Arm& arm = *arms[hand];
    return arm.on && !arm.stay && !coming(hand) && (arm.on.isFn() || arm.on.thing());
  };
  const double bowed = leant[0];
  List<Hand> found;
  if (std::any_of(std::begin(SIDES), std::end(SIDES), own)) trunk(bent || swung || leant[2] || bowed || leant[1], bowed);
  // (what is to be said is said last, and not where something said before it has sent the arm off since, or reset it)
  List<Fn<void()>> there;
  const auto tell = [&, epoch = epoch](Opt<Hand> hand, Fn<void()> then) {
    const auto arm = hand ? arms[*hand] : nullptr;
    const int errand = arm ? arm->errand : 0;
    there.push_back([=, this, then = std::move(then)] { if (this->epoch == epoch && (!hand || (arms[*hand] == arm && arm->errand == errand))) then(); });
  };
  List<Hand> reaching;
  for (const Hand hand : SIDES) {
    Arm& arm = *arms[hand];
    // (a wait that is up is still on through this frame: what it hands over to begins with the next)
    if (arm.wait && dt > 0 && arm.wait->t > 0 && (arm.wait->t -= dt) <= 0) {
      tell(hand, [a = arms[hand], w = arm.wait] { if (a->wait == w) a->wait = nullptr, w->then(); });
    }
    if (!arm.on && arm.weight <= 0) continue;
    const double step = dt > 0 ? dt / max(arm.ease, 1e-3) : 0;
    arm.weight = max(0, min(1, arm.weight + (arm.on ? step : -step)));
    if (arm.fingers && !f.holding(hand)) f.shape(hand, arm.fingers, arm.weight > 0 ? max(1e-3, ease(arm.weight)) : 0);
    if (arm.weight <= 0) { arm.fingers.reset(), drop(hand); continue; }
    // (fingers that have let go open off the thing, and are the clip's again as the hand comes away)
    if (arm.let && !f.holding(hand)) {
      arm.let->t += max(dt, 0);
      f.shape(hand, arm.let->open, max(1e-3, arm.let->t < OPEN ? arm.let->t / OPEN : ease(arm.weight)));
    }
    // (a thing just taken comes out from where it was before the hand brings it back)
    if (arm.held && arm.held->out && arm.stay && dt > 0) {
      auto& out = *arm.held->out;
      const double u = min(1, (out.t += dt) / out.len);
      arm.stay->at.copy(out.from).addScaledVector(out.way, out.to * ease(u));
      if (u >= 1) tell(hand, out.then), arm.held->out.reset();
    }
    // (a frame of no time asks nothing again: the place is where it was last found, unless the hand has only now
    // been sent. What it is sent to may have moved on since it was asked, by someone posed later in the frame)
    if (arm.stay) arm.at = arm.stay->at;
    else if (coming(hand)) { if (dt > 0 || !arm.grab->grip) comeTo(hand, dt); }
    else if (arm.on && (dt > 0 || arm.foundFor != arm.errand)) arm.at = arm.on.spot(), arm.foundFor = arm.errand, found.push_back(hand);
    reaching.push_back(hand);
  }
  if (!reaching.empty() || bent) {
    // (measured on the trunk as the clip has it)
    leanTrunk(f, root, 0, 0);
    f.getBone(Spine)->updateWorldMatrix(true, true);
    for (const Hand hand : reaching) {
      Arm& arm = *arms[hand];
      // (to where the hand itself is going, which for a thing it puts down is not where the thing will stand: the
      // place it was last sent, or is on its way to from another. In the frame it is sent on, where to is not yet
      // known, the trunk stays as it was)
      // (nor is it asked again in a frame of no time, once it has been for this errand)
      if (!arm.sentOn && (dt > 0 || arm.leantFor != arm.errand)) {
        const V2 b = bowFor(hand, arm.sentFor == arm.errand ? arm.sent : arm.at);
        const double k = ease(arm.weight);
        arm.leans = {b[0] * k, b[1] * k}, arm.leantFor = arm.errand;
      }
      if (abs(arm.leans[0]) > abs(back)) back = arm.leans[0];
      if (abs(arm.leans[1]) > abs(aside)) aside = arm.leans[1];
    }
    bent = abs(back) + abs(aside) > 0.05;
    leant[0] = small(back), leant[1] = small(aside);
  } else leant[0] = leant[1] = 0;
  trunk(!reaching.empty() || bent || swung || leant[2], back);
  // (and where the trunk has leant on since, what is on it has gone with it)
  if (leant[0] != bowed || back != bowed) for (const Hand hand : found) if (own(hand)) arms[hand]->at = arms[hand]->on.spot();
  // where the face is for a camera (`head`): what the head does on its neck is followed slowly, a shake of it hardly
  // (and at a stroke where the body was put somewhere, or posed anew)
  f.getBone(Head)->updateWorldMatrix(true, false);
  // (in a frame of no time: where it is not exactly where it was)
  const Vec3 eyes = this->eyes(), from = root->worldToLocal(eyes.clone());
  const bool sudden = from.distanceTo(eyesWere) > (dt > 0 ? 6 * dt : 1e-6);
  const Vec3 off = eyes.clone().sub(headStill()).applyQuaternion(root->getWorldQuaternion().invert());
  if (!headOff || sudden) headOff = off;
  else headOff->lerp(off, 1 - exp(-dt / 1.2));
  eyesWere = from;
  for (const Hand hand : SIDES) this->hand(hand, dt, fed[hand]);
  // a hand that is there says so; one that stays short of it is given up on, sooner where it was there and lost it
  const auto fellShort = [&](Hand hand, double by) {
    const Arm& arm = *arms[hand];
    cast.tell({.kind = CastEvent::Kind::fellShort, .who = shared_from_this(), .hand = hand, .thing = arm.grab ? arm.grab->thing : nullptr, .by = by});
    return arm.fail ? Fn<void()>([fail = arm.fail] { fail(Unable::tooShort); }) : Fn<void()>();
  };
  for (const Hand hand : SIDES) {
    Arm& arm = *arms[hand];
    // (asked as it was sent: one that cannot get there at all, as the body stands, is given up on before it sets off)
    if (arm.on && arm.cannot > 0 && dt > 0) {
      const Fn<void()> fail = fellShort(hand, arm.cannot);
      arm.cannot = 0;
      // (and it does not go: it is the clip's, or comes back from where it was out to)
      this->back(hand, arm.ease);
      if (fail) tell(hand, fail);
      continue;
    }
    // (on its way: coming up to it, or sent on to it from somewhere else)
    if (!arm.on || arm.weight < 1 || arm.lag.lengthSq() > pow(GAP * K * 0.5, 2)) {
      arm.shortFor = 0;
      continue;
    }
    // (told that it falls short it is not there again for a hair's breadth: a body that breathes and looks about would have it told over and over)
    if (arm.gap <= GAP * K * (arm.shortFor >= 0.25 && !arm.then && !arm.fail ? 0.5 : 1)) {
      arm.shortFor = 0;
      // (a frame of no time calls nothing)
      if (arm.then && dt > 0) tell(hand, std::exchange(arm.then, nullptr));
      continue;
    }
    const double was = arm.shortFor, most = arm.then ? 0.6 : 0.25;
    if (dt > 0 && (arm.shortFor += dt) >= most && was < most) {
      const Fn<void()> fail = fellShort(hand, arm.gap);
      arm.fail = nullptr, arm.then = nullptr;
      if (fail) tell(hand, fail);
    }
  }
  // gestures that have played out
  const List<ActionPtr> playing = gestured.empty() ? List<ActionPtr>() : f.gestureActions();
  std::erase_if(gestured, [&](Gestured& g) {
    // (where it begins to let go, at the speed it plays at now; baked again for new proportions, it goes on in another action)
    const ActionPtr a = g.action = f.renewed(g.action);
    const double end = a->getClip()->duration - g.fade * abs(a->timeScale) - 1e-3;
    // (played again from the start, or stopped before its end, though it fades out past that: overtaken)
    if (a->time < g.t - 1e-6 || (!includes(playing, a) && a->time < end)) return true;
    g.t = a->time;
    if (a->loop != LoopOnce || a->time < end) return false;
    // (and not where something said before it has played it again)
    tell({}, [this, a, t = a->time, then = g.then] { if (flexoid.renewed(a)->time >= t - 1e-6) then(); });
    return true;
  });
  // (told last, when the frame is whole: what they ask for begins with the next one)
  for (const Fn<void()>& then : there) then();
}

}  // namespace fx::world
