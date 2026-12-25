// What a performer is told: where to go, sit and look, what to take, put down and give.
#include "perform_arm.h"

namespace fx::world {

namespace {
using Said = std::shared_ptr<const Fn<void()>>;
Said said(Fn<void()> then) { return then ? std::make_shared<const Fn<void()>>(std::move(then)) : nullptr; }
void call(const Fn<void()>& then) { if (then) then(); }
void call(const Fn<void(Unable)>& fail, Unable why) { if (fail) fail(why); }
/** How far off the upright a trunk is, degrees, where a look begins to turn about the body's own length, and where it does so wholly. */
constexpr V2 LIES{35, 65};
}  // namespace

Performer::Performer(Cast& cast, Flexoid& flexoid, const PerformerOptions& opts)
    : cast(cast), flexoid(flexoid), root(opts.root ? opts.root : flexoid.object),
      clip([this, play = opts.play ? opts.play : Fn<ActionPtr(const ClipName&, const PlayOptions&)>([f = &flexoid](const ClipName& name, const PlayOptions& o) { return f->play(name, o); })](const ClipName& name, const PlayOptions& o) { return makeUp(), play(name, o); }),
      feet(flexoid, cast.terrain),
      // (the legs come to a stand in this one's own stance)
      legs(flexoid, {.play = [this](const ClipName& name, const PlayOptions& o) { return name == "Idle" ? clip(stance, asStood(o)) : clip(name, o); }}),
      room{.at = root->position, .radius = 0.28, .height = 1.75, .going = {}, .mass = 70}, met(cast.rooms.add(room, this)), stance(opts.stance),
      flipped(opts.mirror), turn(static_cast<int>(cast.all.size())) {
  for (const Hand hand : SIDES) arms[hand] = std::make_shared<Arm>();
  // (the hands are turned here to where a thing is to be: it stays in them as it was taken)
  firm = flexoid.firmly;
  flexoid.firmly.L = flexoid.firmly.R = true;
  met->planted = true;
  rest(0);
}
Performer::~Performer() = default;

ActionPtr Performer::rest(double fade) { return clip(stance, asStood({{.fade = fade}})); }
PlayOptions Performer::asStood(PlayOptions o) const {
  if (flipped) o.mirror = flipped;
  return o;
}

double Performer::yaw() {
  if (!(root->quaternion == turnedAs)) {
    turned.setFromQuaternion(turnedAs = root->quaternion);
    // (turned more than a quarter round, the angles come out as tipped right over twice: the same turn, said the plain way)
    if (abs(turned.x) > PI / 2 && abs(turned.z) > PI / 2) turned.set(turned.x - PI * sign(turned.x), (turned.y < 0 ? -PI : PI) - turned.y, turned.z - PI * sign(turned.z));
    // (upright is no turn about these two: 0, where the angles of such a turn come out as -0)
    turned.x += 0, turned.z += 0;
  }
  return turned.y;
}
void Performer::setYaw(double v) {
  yaw();
  turned.y = v;
  turnedAs = root->quaternion.setFromEuler(turned);
}
bool Performer::busy() const { return state != State::still || shift || hitch || waitUp || air || slide.lengthSq() > 1e-6; }
Vec3 Performer::eyes() { return flexoid.getBone(Head)->localToWorld(flexoid.expression().eyeAt.clone()); }
Vec3 Performer::head() {
  if (!headOff) return eyes();
  return headStill().add(headOff->clone().applyQuaternion(root->getWorldQuaternion()));
}
bool Performer::lie() {
  Flexoid& f = flexoid;
  const auto &r = root->matrixWorld.elements, &h = f.getBone(Hips)->matrixWorld.elements;
  Vec3 up = Vec3().setFromMatrixPosition(f.getBone(Neck)->matrixWorld).sub(Vec3().setFromMatrixPosition(f.getBone(Hips)->matrixWorld)).normalize();
  const double off = acos(max(-1, min(1, up.x * r[4] + up.y * r[5] + up.z * r[6]))) / DEG;
  const double w = max(0, min(1, (off - LIES[0]) / (LIES[1] - LIES[0]))), k = w * w * (3 - 2 * w);
  if (k <= 0) return lies = false;
  up.multiplyScalar(k).add(Vec3(r[4], r[5], r[6]).multiplyScalar(1 - k)).normalize();
  Vec3 ahead = Vec3(h[8], h[9], h[10]).multiplyScalar(k).add(Vec3(r[8], r[9], r[10]).multiplyScalar(1 - k));
  ahead.addScaledVector(up, -ahead.dot(up)).normalize();
  lain.makeBasis(Vec3().crossVectors(up, ahead), up, ahead);
  return lies = true;
}
Vec3 Performer::headStill() {
  Flexoid& f = flexoid;
  const Vec3 off = f.expression().eyeAt.clone().applyAxisAngle({1, 0, 0}, looks.down * DEG).applyAxisAngle({0, 1, 0}, facing());
  return f.getBone(Neck)->getWorldPosition().add(off).add(f.getBone(Head)->position.clone().applyQuaternion(f.getBone(Chest)->getWorldQuaternion()));
}
double Performer::facing() { return yaw() + (looks.head + looks.chest + looks.waist) * DEG; }

Performer& Performer::place(double x, double z, Opt<double> facing, Opt<double> height) {
  const double yaw = facing ? *facing : this->yaw(), y = height ? *height : cast.terrain.ground(x, z, INF);
  at().set(x, y, z);
  setYaw(yaw);
  // (off a seat at a stroke, standing: what it sat on is left as it is, for the scene to put back)
  forsake(true);
  drawn.set(0, 0, 0);
  if (seat || rising) seat = nullptr, fixed = false, stance = upright, flipped = uprightFlipped, rest(0);
  sitsOn.reset(), going.reset();
  owed = false;
  free.clear();
  // (and is left where it is put, right up against something or in it)
  nighNow();
  // (hands that were on a seat come off it at once: it is somewhere else now)
  unsteady(0);
  halt();
  air = nullptr, across = nullptr, landing = nullptr, lift.reset();
  feet.reset();
  looks = {};
  // (one that is led stays where it was put until it is led on)
  if (led) led->to.set(x, y, z), led->yaw = yaw, led->going.set(0, 0, 0);
  return *this;
}

Performer& Performer::lead(std::nullptr_t) {
  if (led) led = nullptr, halt();
  return *this;
}
Performer& Performer::lead(double x, double z, Opt<double> yaw, Opt<double> y) {
  const bool first = !led;
  if (first) led = std::make_shared<Led>();
  const auto led = this->led;
  // (it walks nowhere of its own while it is led)
  if (bound || spin) halt(false);
  led->to.set(x, y ? *y : cast.terrain.ground(x, z, at().y), z);
  led->yaw = yaw;
  if (first || hyp(x - at().x, z - at().z) > 3 * size()) {
    if (!fixed) {
      at() = led->to;
      if (yaw) setYaw(*yaw);
      feet.reset();
    }
    led->going.set(0, 0, 0);
    led->every = 0;
  } else led->every = led->every > 0 ? led->every + (min(led->t, 0.5) - led->every) * 0.5 : min(led->t, 0.5);
  led->t = 0;
  return *this;
}

Performer::Front Performer::seatFront(const Seat& seat) {
  const V3 c = flexoid.contacts("Sit")->seat;
  const double s = sin(seat.yaw), co = cos(seat.yaw), step = seatStep();
  return {seat.at.x - (c[0] * co + c[2] * s) + s * step, seat.at.z - (-c[0] * s + c[2] * co) + co * step, seat.yaw};
}

Performer& Performer::stand(const ClipName& name, const StandOptions& opts) {
  // (getting up: it is how it stands once it is up)
  if (rising) upright = name, uprightFlipped = opts.mirror;
  if (seat && rising) return *this;
  stance = name;
  flipped = opts.mirror;
  // (sitting down: it is how it sits once down, and the sitting down goes on)
  if (seat && part && part->down) return *this;
  // (in a jump on the spot: it stands so once it is down)
  if (hop) return *this;
  if (state == State::still || state == State::acting) {
    part = nullptr;
    state = State::still;
    rest(opts.fade);
  }
  return *this;
}

ActionPtr Performer::play(const ClipName& name, const ActOptions& opts) {
  if (orElse(opts.loop, anim::CLIP_INFO().at(name).loop)) return stand(name, {.fade = orElse(opts.fade, 0.35), .mirror = opts.mirror}), nullptr;
  halt(false);
  after = said(opts.then);
  const ActionPtr action = clip(name, {{.fade = opts.fade, .loop = opts.loop, .speed = opts.speed, .at = opts.at}, opts.mirror});
  if (action) part = std::make_shared<Part>(Part{.action = action, .name = name, .hold = opts.hold}), state = State::acting;
  return action;
}

Performer& Performer::goTo(double x, double z, const GoOptions& opts) {
  // (one who sits gets up first)
  if (seat || rising) return rise([=, this] { goTo(x, z, opts); });
  if (hop) return hop = Hop{.then = [=, this] { goTo(x, z, opts); }, .off = true}, *this;
  const Vec3 to(x, at().y, z);
  const double K = size();
  led = nullptr;
  halt(false);
  after = said(opts.then);
  free = against(to);
  goal = to;
  way = opts.straight ? List<Vec3>{to} : wayRound(at(), to, solids(), 0.34 * K, room.height);
  passed.reset(), making = false;
  stall = 0;
  const bool facing = opts.facing && opts.face;
  bound = std::make_shared<Bound>(Bound{{}, opts.pace, opts.face, opts.care, opts.straight, facing, {}});
  const Vec3 first = way[0];
  const double off = wrap(atan2(first.x - at().x, first.z - at().z) - yaw());
  const auto start = [this] { state = State::going, walked = 0, legs.reset(); };
  if (!facing && abs(off) > 75 * DEG && at().distanceTo(first) > 0.25 * K) turnBy(off, start);
  else start();
  return *this;
}

Performer& Performer::jump(Opt<double> height, Fn<void()> then) {
  if (seat || rising) return rise([=, this] { jump(height, then); });
  if (state != State::going && !led) {
    if (hop || air) return *this;
    halt(false);
    hop = Hop{.then = then, .off = false};
  }
  legs.jump(height);
  return *this;
}

Performer& Performer::turnTo(const FaceTo& face, Fn<void()> then) {
  if (seat || rising) return rise([=, this] { turnTo(face, then); });
  led = nullptr;
  halt(false);
  after = said(std::move(then));
  turnBy(wrap(heading(face) - yaw()), nullptr);
  return *this;
}

// ---- sitting ---------------------------------------------------------------------------------------

Performer& Performer::sit(Object3D* thing, const SitOptions& opts) { return sit(thing->shared_from_this(), nullptr, opts); }
Performer& Performer::sit(std::shared_ptr<const Seat> seat, const SitOptions& opts) { return sit(nullptr, seat, opts); }
Performer& Performer::sit(const std::shared_ptr<Object3D>& thing, const std::shared_ptr<const Seat>& on, const SitOptions& opts) {
  Opt<Pick> pick;
  if (thing) {
    const auto how = handlingOf(thing.get());
    const int n = how && how->seats ? static_cast<int>(how->seats->size()) : 0;
    if (!n) throw Refused("Nothing to sit on here: say where with handled(thing, { seats })");
    const int index = opts.seat ? *opts.seat : freeSeat(thing.get(), n);
    if (index < 0 || taken(thing.get(), index)) return call(opts.fail, Unable::taken), *this;
    pick = Pick{thing, index};
  }
  // (one who sits somewhere else gets up first, the seat its own meanwhile)
  if ((this->seat || rising) && !opts.now) {
    rise([=, this] {
      SitOptions then = opts;
      if (pick) then.seat = pick->index;
      sit(thing, on, then);
    });
    if (rising) rising->pick = pick;
    return *this;
  }
  if (pick) *mine = seatOf(thing.get(), pick->index);
  const std::shared_ptr<const Seat> seat = pick ? mine : on;
  const Vec3 there = under(*seat);
  const auto down = [=, this] {
    this->seat = seat, sitsOn = pick, going.reset(), fixed = true, slide.set(0, 0, 0);
    if (stance != "Sit") upright = stance, uprightFlipped = flipped;
    stance = "Sit", flipped.reset();
  };
  if (opts.now) {
    // (put back on what it sits on, that stays as far in as it is: a thing, or the same seat that is part of nothing)
    const bool same = pick ? this->on(thing.get()) : on == this->seat && !sitsOn;
    const double kept = same ? inward() : 0;
    const Opt<Vec3> was = same && !pick ? Opt<Vec3>(drawn) : Opt<Vec3>();
    place(there.x, there.z, seat->yaw, there.y);
    down();
    if (kept) setInward(kept);
    if (was) drawn = *was, onSeat();
    clip("Sit", {{.fade = 0}});
    call(opts.then);
    return *this;
  }
  const double step = seatStep(), s = sin(seat->yaw), co = cos(seat->yaw);
  const auto sitDown = [=, this] {
    // (where the seat is now: what it is part of may have moved while this one came)
    if (pick) *mine = seatOf(thing.get(), pick->index);
    const Vec3 to = pick ? under(*seat) : there;
    // the clip begins standing that step ahead of where it sits: the root goes back under it as the clip comes in
    down();
    setYaw(seat->yaw);
    const ActionPtr action = clip("SitDown", {{.fade = 0.2}});
    if (action) part = std::make_shared<Part>(Part{.action = action, .name = "SitDown", .down = true}), state = State::acting;
    // (where there is no clip to sit down with, it sits as it slides back onto the seat, and is down once there)
    // (and down, as it was asked to sit meanwhile, `stand`: with no clip to sit down with, it is so already)
    const Said seated = said([=, this] {
      if (action && stance != "Sit") rest(0.3);
      draw(1, opts.then);
    });
    shift = std::make_shared<Shift>(Shift{.from = at(), .to = to, .t = 0, .len = 0.2, .then = action ? Fn<void()>() : Fn<void()>([=, this] { if (after == seated) finish(); })});
    after = seated;
    if (!action) rest(0.2);
  };
  // (one that is led was brought before the seat by whoever leads it)
  if (led) return halt(false), sitDown(), *this;
  goTo(there.x + s * step, there.z + co * step, {.pace = opts.pace, .face = seat->yaw, .care = opts.care, .then = sitDown});
  // (the seat is this one's from now: nobody else sent to the same thing goes for it)
  going = pick;
  return *this;
}

Performer& Performer::rise(Fn<void()> then) {
  if (rising) return rising->then = std::move(then), rising->pick.reset(), *this;
  if (!seat) return call(then), *this;
  // (what it was at as it sat, sitting down or a clip, is overtaken)
  after = nullptr;
  const auto r = std::make_shared<Rising>(Rising{std::move(then), {}});
  const auto up = [=, this] {
    // (a slide back onto the seat that is still under way goes on under the clip)
    halt(false);
    rising = r;
    const ActionPtr action = clip("StandUp", {{.fade = 0.2}});
    if (action) part = std::make_shared<Part>(Part{.action = action, .name = "StandUp", .hold = true}), state = State::acting;
    after = said([=, this] {
      // the clip ends standing a step ahead of the seat: the root comes forward under it as the stance comes in
      // (less what another still has drawn in of a thing several sit on; still sliding back onto the seat, where it stood)
      const Vec3 to = standing();
      seat = nullptr, sitsOn.reset();
      drawn.set(0, 0, 0);
      stance = upright;
      flipped = uprightFlipped;
      free = against(to);
      goal = to;
      rest(0.25);
      // (one that is led stands there until it is led on)
      if (led) led->to = to, led->yaw = yaw(), led->going.set(0, 0, 0);
      shift = std::make_shared<Shift>(Shift{.from = at(), .to = to, .t = 0, .len = 0.25, .then = [=, this] {
        fixed = false, feet.reset(), rising = nullptr;
        call(Fn<void()>(r->then));
      }});
    });
    if (!action) finish();
  };
  rising = r;
  // (a seat being drawn in is drawn in, and then pushed back as far)
  if (hitch) hitch->then = hitch->to > hitch->from ? Fn<void()>([=, this] { draw(-1, up); }) : Fn<void()>(up);
  else draw(-1, up);
  return *this;
}

void Performer::draw(int way, Fn<void()> then) {
  const std::shared_ptr<const Seat> seat = this->seat;
  Object3D* on = sitsOn ? sitsOn->thing.get() : nullptr;
  const bool moving = on && movedByAnother(on);
  if (!seat || !seat->tuck) return call(then);
  // (a thing several sit on: in already, or being moved, or another still to sit on it, it is drawn in once it can
  // be, by the last to sit; one who gets up as another moves it waits for that, then pushes it back, the others on it)
  if (way > 0 && (inward() > 0 || moving || (on && !mayDraw(on)))) return owed = true, call(then);
  if (way < 0 && moving) return void(waitUp = [=, this] { draw(-1, then); });
  const double to = way > 0 ? 1 : 0, far = to - inward();
  if (abs(far) < 1e-6) return call(then);
  const V3 c = flexoid.contacts("Sit")->seat;
  const double K = size();
  hitch = std::make_shared<Hitch>(Hitch{.by = Vec3(sin(seat->yaw), 0, cos(seat->yaw)).multiplyScalar(seat->tuck * far), .from = inward(), .to = to, .done = 0, .t = 0, .len = 0.5 + 1.6 * seat->tuck * abs(far), .then = std::move(then)});
  steady.clear();
  for (const Hand hand : SIDES) if (!flexoid.holding(hand) && !arms[hand]->on) steady.push_back({hand, 0});
  for (Steady& s : steady) {
    reach(s.hand, [this, on = Vec3((s.hand == Hand::L ? 0.2 : -0.2) * K, c[1] - 0.02 * K, c[2] + 0.04 * K)] { return root->localToWorld(on.clone()); }, {.ease = 0.25});
    s.errand = arms[s.hand]->errand;
  }
}
double Performer::inward() const {
  const auto t = cast.tucks.find(tucked());
  return t == cast.tucks.end() ? 0 : t->second;
}
void Performer::setInward(double v) {
  if (v > 1e-6) cast.tucks[tucked()] = v;
  else cast.tucks.erase(tucked());
}
bool Performer::movedByAnother(const Object3D* thing) const {
  return std::any_of(cast.all.begin(), cast.all.end(), [&](const auto& p) { return p.get() != this && p->on(thing) && p->hitch; });
}
bool Performer::nearing(const Object3D* thing) const {
  return (going && going->thing.get() == thing) || (rising && rising->pick && rising->pick->thing.get() == thing);
}
void Performer::forsake(bool placed) {
  cast.tucks.erase(this);
  for (const Opt<Pick>& of : {sitsOn, going, rising ? rising->pick : Opt<Pick>()}) {
    const Object3D* t = of ? of->thing.get() : nullptr;
    if (t && std::none_of(cast.all.begin(), cast.all.end(), [&](const auto& p) { return p.get() != this && (p->on(t) || (!placed && p->nearing(t))); })) cast.tucks.erase(t);
  }
}
bool Performer::mayDraw(Object3D* on) {
  const auto how = handlingOf(on);
  const int n = how && how->seats ? static_cast<int>(how->seats->size()) : 0;
  const double K = size();
  struct Before { double x, z, s, c; };
  List<Before> seats;
  for (int i = 0; i < n; i++) {
    const Seat s = seatOf(on, i);
    seats.push_back({s.at.x, s.at.z, sin(s.yaw), cos(s.yaw)});
  }
  // (before a seat: ahead of it as far as one stands up from it, and within a body's breadth of it to the side)
  const auto before = [&](const Performer& p) {
    return std::any_of(seats.begin(), seats.end(), [&](const Before& s) {
      const double dx = p.at().x - s.x, dz = p.at().z - s.z, f = s.s * dx + s.c * dz;
      return f > -0.1 * K && f < 0.75 * K && abs(s.c * dx - s.s * dz) < 0.55 * K;
    });
  };
  return std::none_of(cast.all.begin(), cast.all.end(), [&](const auto& p) {
    return p.get() != this && (p->nearing(on) || (p->on(on) ? p->hitch || p->rising || p->shift || p->state != State::still : !p->seat && before(*p)));
  });
}
void Performer::owe() {
  Object3D* on = sitsOn ? sitsOn->thing.get() : nullptr;
  if (!on || !seat || rising) return void(owed = false);
  if (state != State::still || hitch || shift) return;
  if (movedByAnother(on)) return;
  if (inward() > 0) return void(owed = false);
  if (!mayDraw(on)) return;
  owed = false;
  draw(1);
}
void Performer::unsteady(double ease) {
  for (const Steady& s : steady) if (const Arm& arm = *arms[s.hand]; arm.errand == s.errand && arm.on && !arm.stay) reach(s.hand, nullptr, {.ease = ease});
  steady.clear();
}
Seat Performer::seatOf(Object3D* thing, int index) const {
  const Handling::Seat s = handlingOf(thing)->seats->at(index);
  thing->updateWorldMatrix(true, false);
  // (the way it faces turned in the thing's own frame: on a thing that is mirrored, mirrored with it)
  const double t = s.turn * DEG;
  const Vec3 d = Vec3(sin(t), 0, cos(t)).transformDirection(thing->matrixWorld);
  return {.at = Vec3(s.at).applyMatrix4(thing->matrixWorld), .yaw = atan2(d.x, d.z), .tuck = s.tuck};
}
bool Performer::taken(const Object3D* thing, int index) const {
  const auto is = [&](const Opt<Pick>& s) { return s && s->thing.get() == thing && s->index == index; };
  return std::any_of(cast.all.begin(), cast.all.end(), [&](const auto& p) { return p.get() != this && (is(p->sitsOn) || is(p->going) || (p->rising && is(p->rising->pick))); });
}
int Performer::freeSeat(Object3D* thing, int n) const {
  int best = -1;
  double far = INF;
  for (int i = 0; i < n; i++) {
    if (taken(thing, i)) continue;
    const double d = seatOf(thing, i).at.distanceTo(at());
    if (d < far) far = d, best = i;
  }
  return best;
}
Vec3 Performer::under(const Seat& seat) {
  const V3 c = flexoid.contacts("Sit")->seat;
  const double s = sin(seat.yaw), co = cos(seat.yaw);
  return {seat.at.x - (c[0] * co + c[2] * s), seat.at.y - c[1], seat.at.z - (-c[0] * s + c[2] * co)};
}
void Performer::onSeat() {
  if (sitsOn) *mine = seatOf(sitsOn->thing.get(), sitsOn->index);
  const Seat s = sitsOn ? *mine : *seat;
  at() = under(s).add(drawn);
  setYaw(s.yaw);
}
void Performer::shove(Object3D* thing, const Vec3& by) {
  thing->updateWorldMatrix(true, false);
  Mat4 m = thing->matrixWorld;
  m.elements[12] += by.x, m.elements[13] += by.y, m.elements[14] += by.z;
  cast.write(thing, m, Written::part);
}
double Performer::seatStep() { return flexoid.contacts("Sit")->feet.L.heel[2] - flexoid.rig.joints[LeftFoot].z * flexoid.rig.K; }

// ---- held off what is solid ------------------------------------------------------------------------

Solids Performer::against(const Vec3& p) const {
  const double near = 0.19 * size();
  Solids out;
  for (const auto& o : solids()) if (const auto b = footprint(*o, p.y, room.height); b && within(*b, p.x, p.z, near)) out.push_back(o);
  return out;
}
double Performer::holdOf(const std::shared_ptr<Solid>& o, double near, bool last) const {
  const auto known = std::find_if(nigh.begin(), nigh.end(), [&](const auto& n) { return n.first == o; });
  const double was = min(near, known == nigh.end() ? near : known->second), h = room.height;
  if (!last || !includes(free, o)) return was;
  const auto b = state == State::going && stall > 0.5 ? footprint(*o, at().y, h) : Opt<Footprint>();
  return min(was, clearOf(*o, goal, h), b && !crosses(*b, at().x, at().z, goal.x, goal.z, 0) ? 0 : near);
}
void Performer::nighNow() {
  const double near = 0.17 * size(), h = room.height;
  nigh.clear();
  for (const auto& o : solids()) {
    const double c = clearOf(*o, at(), h);
    if (c < near) nigh.push_back({o, c});
  }
}
bool Performer::clearTo(const Vec3& to) const {
  const double h = room.height, near = 0.17 * size();
  const bool last = way.size() <= 1;
  const Solids all = solids();
  return std::none_of(all.begin(), all.end(), [&](const auto& o) {
    const auto b = footprint(*o, at().y, h);
    const double g = holdOf(o, near, last) - 0.01;
    return b && b->hx + g > 0 && b->hz + g > 0 && crosses(*b, at().x, at().z, to.x, to.z, g);
  });
}
Solids Performer::solids() const {
  Skip skip{root.get()};
  for (const Hand h : SIDES) if (Object3D* o = flexoid.holding(h)) skip.push_back(o);
  return cast.around(skip);
}

void Performer::finish() {
  const Said then = std::exchange(after, nullptr);
  if (then) (*then)();
}
Performer& Performer::halt(bool stand) {
  const State was = state;
  // (stopped as it came up off the seat: it stands where it has got to; stopped as it drew the seat in or pushed it
  // back: the seat stays where it has got to, and the hands on it come away)
  if (rising && !seat) fixed = false, feet.reset();
  unsteady();
  way.clear(), making = false;
  bound = nullptr, spin = nullptr, then = nullptr, part = nullptr, after = nullptr, hitch = nullptr, going.reset(), rising = nullptr, waitUp = nullptr;
  // (a slide back onto the seat it has sat down on goes on: it is seated)
  if (!seat) shift = nullptr;
  slide.set(0, 0, 0);
  state = State::still;
  landing = nullptr;
  const bool hopping = !!hop;
  hop.reset();
  legs.reset();
  legs.trim = 1;
  if (led) led->legs = "", led->action = nullptr;
  if (stand && (was != State::still || hopping)) rest(0.25);
  return *this;
}

// ---- the look and the hands ------------------------------------------------------------------------

Performer& Performer::watch(const Sight& on, const WatchOptions& opts) {
  if (on) gaze = Gaze{.on = on, .head = opts.head, .chest = opts.chest, .trunk = opts.trunk, .firm = opts.firm};
  else gaze.reset();
  return *this;
}

Performer& Performer::reach(Hand hand, const Sight& on, const ReachOptions& opts) {
  Arm& arm = *arms[hand];
  const auto& thing = on.thing();
  // (called back, where it was last sent is still where it comes back from)
  if (arm.sentFor == arm.errand && !on) arm.sentFor++;
  arm.errand++;
  arm.on = on;
  arm.ease = opts.ease;
  arm.then = on ? opts.then : nullptr;
  arm.fail = on ? opts.fail : nullptr;
  arm.shortFor = arm.cannot = 0;
  arm.fresh = !!on;
  arm.late = false;
  // (sent on from where it is out to, it goes on from there: not there at a stroke, and not home first)
  arm.sentOn = on && arm.weight > 0 && arm.ease > 0;
  if (!arm.sentOn && on) arm.arrived();
  arm.set.reset(), arm.stay.reset(), arm.wait = nullptr;
  // (a thing still coming out from where it was stops coming out: the hand is somewhere else now)
  if (arm.held) arm.held->out.reset();
  // (sent somewhere else, a hand that pointed is a hand again)
  if (on && arm.fingers) flexoid.shape(hand, arm.fingers, 0), arm.fingers.reset();
  if (on) {
    arm.how = opts.turn, arm.pole = opts.pole, arm.wrist = opts.wrist, arm.point = opts.by;
    arm.let.reset();
    if (thing && opts.grasp && !flexoid.holding(hand) && !graspsFor(thing.get(), hand).empty()) arm.grab = Arm::Grab{.thing = thing};
    else arm.grab.reset();
  }
  // (at once: there, or gone, before the next frame)
  if (arm.ease <= 0) {
    arm.weight = on ? 1 : 0;
    if (!on) drop(hand), handEnd(flexoid, hand), arm.live = false;
  }
  if (glance && glance->hand == hand) glance.reset();
  return *this;
}
void Performer::drop(Hand hand) {
  Arm& arm = *arms[hand];
  arm.grab.reset(), arm.set.reset(), arm.stay.reset(), arm.turn.reset(), arm.let.reset();
  flexoid.shape(hand, {});
}
void Performer::back(Hand hand, double ease) {
  Arm& arm = *arms[hand];
  arm.on = nullptr, arm.then = nullptr, arm.fail = nullptr;
  arm.ease = ease;
  if (glance && glance->hand == hand) glance.reset();
}
void Performer::stay(Hand hand) {
  Arm& arm = *arms[hand];
  arm.stay = Arm::Stay{arm.sent, arm.turn};
  arm.on = arm.sent;
  arm.grab.reset(), arm.set.reset(), arm.then = nullptr, arm.fail = nullptr;
}

Opt<double> Performer::close(Hand hand, const std::shared_ptr<Object3D>& thing, const HeldHow& hold, const std::shared_ptr<const Grip>& mine, const Opt<Keep>& keep) {
  Flexoid& f = flexoid;
  Arm& arm = *arms[hand];
  if (!f.canHold(hand)) return {};
  // (it has it already: nothing changes hands)
  if (f.holding(hand) == thing.get()) {
    if (keep && arm.held) arm.held->keep = *keep;
    return 0;
  }
  // (a hold the hand has lost by other means than the cast's is over)
  if (arm.held && arm.held->thing.get() != f.holding(hand)) ended(hand, LetWhy::taken);
  const std::shared_ptr<const Grip> grip = mine ? mine : arm.grab && arm.grab->thing == thing && !hold.fingers ? arm.grab->grip : nullptr;
  // (one the scene has moved, or taken out of the scene, since the cast last put it where a hand has it is the
  // scene's again: taken from nobody)
  std::shared_ptr<Performer> from = cast.holder(thing.get());
  if (from && from->lapsed(thing.get())) from = nullptr;
  // (from its own other hand, that had it as the hand's own, it stays its own: an outfit's pistol can still go back)
  if (const Hand h = other(hand); f.holding(h) == thing.get() && thing->parent == f.grips[h]) ended(h, LetWhy::given, thing.get());
  else cast.letGo(thing.get(), LetWhy::given);
  cast.unlay(thing.get(), LetWhy::put);
  // (a hand that has something else lets go of it there: an outfit's pistol goes back to its holster, a thing the
  // hand had as its own stays where the hand had it, and one the scene has taken meanwhile stays the scene's)
  const std::shared_ptr<Object3D> old = f.holding(hand) ? f.holding(hand)->shared_from_this() : nullptr;
  const Mat4 was = old ? heldMatrix(hand) : Mat4();
  const bool own = old && old->parent == f.grips[hand];
  if (old) ended(hand, arm.held && arm.held->thing == old && strayed(hand, *arm.held, old.get(), !!f.carried(hand)) ? LetWhy::taken : LetWhy::freed);
  f.hold(thing.get(), hand, {.fingers = hold.fingers, .thick = hold.thick, .grip = hold.grip ? hold.grip : grip, .ease = hold.ease ? *hold.ease : grip && !mine ? CLOSE : 0, .place = hold.place ? *hold.place : cast.bodily(thing.get()), .hangs = hold.hangs});
  Object3D* into = own && (!old->parent || (cast.bodily(old.get()) && !inside(old->parent, f.object.get()))) ? (cast.loose ? cast.loose.get() : root->parent) : nullptr;
  if (into) into->add(old), cast.write(old.get(), was, Written::held);
  // (a thing that says it hangs does, where nobody said how it is kept)
  const auto how = handlingOf(thing.get());
  arm.held = std::make_shared<Holding>(thing, keep ? *keep : arm.next ? arm.next : how && how->hangs && *how->hangs ? Keep(hanging) : Keep(), true);
  const auto got = f.gripOf(hand);
  arm.lift = got ? got->lift : 1;
  // (one that is carried level is so from the first: the hand that took it has it as it lay, and it is the reach
  // alone that takes it from there to where it is carried, not the clip's wrist by the way)
  if (how && how->level && *how->level) arm.carry = 1;
  // (one that stays in the scene is where it was taken: moved from there before the cast has put it anywhere, it is the scene's)
  if (f.carried(hand)) arm.held->wrote = thing->position;
  arm.next = nullptr;
  arm.keeping = 0;
  cast.tell({.kind = CastEvent::Kind::took, .who = shared_from_this(), .hand = hand, .thing = thing, .from = from});
  if (!grip || mine) return 0;
  stay(hand);
  return CLOSE;
}

Performer& Performer::point(Hand hand, const Sight& on, const PointOptions& opts) {
  if (!on) return reach(hand, nullptr, {.ease = opts.ease});
  const auto turn = std::make_shared<Quat>();
  const auto aim = [=, this, in = opts.palm == PointOptions::Palm::in]() -> Vec3 {
    const int s = hand == Hand::L ? 1 : -1;
    const Vec3 S = flexoid.getBone(sided(hand, LeftUpperArm))->getWorldPosition(), fore = flexoid.getBone(sided(hand, LeftLowerArm))->getWorldPosition(), wrist = flexoid.getBone(sided(hand, LeftHand))->getWorldPosition();
    const double far = S.distanceTo(fore) + fore.distanceTo(wrist) + flexoid.grips[hand]->getWorldPosition().distanceTo(wrist);
    const Vec3 way = on.spot().sub(S).normalize();
    // the back of the hand up (or out, the thumb up), square to the way; straight up or down, it is turned to the front
    Vec3 back = Vec3(0, 1, 0).addScaledVector(way, -way.y);
    if (back.lengthSq() < 0.04) back.set(sin(yaw()), 0, cos(yaw())), back.addScaledVector(way, -back.dot(way));
    back.normalize();
    if (in) back.copy(Vec3().crossVectors(way, back)).multiplyScalar(-s);
    *turn = handTurn(hand, way, back);
    return S.clone().addScaledVector(way, far * 0.95);
  };
  reach(hand, aim, {.ease = opts.ease, .turn = [turn] { return *turn; }, .then = opts.then, .fail = opts.fail});
  // (an arm that points is not asked whether it can get there: it points as near that way as an arm goes)
  arms[hand]->fresh = false;
  arms[hand]->fingers = handPads(flexoid.rig, hand, opts.hand == PointOptions::With::open ? HandShape{.curl = 0.04, .thumb = 0.1} : HandShape{.curl = 0.95, .index = 0, .thumb = 0.75}).q;
  return *this;
}

void Performer::ended(Hand hand, Opt<LetWhy> why, const Object3D* thing) {
  Arm& arm = *arms[hand];
  const auto h = arm.held;
  if (!h) return;
  if (thing && h->thing.get() != thing) why = LetWhy::taken;
  arm.held = nullptr;
  arm.keeping = 0;
  // (gone from the hand while it was still coming out from where it was: the hand comes back without it)
  if (h->out) back(hand, arm.ease);
  if (h->own && why) cast.tell({.kind = CastEvent::Kind::let, .who = shared_from_this(), .hand = hand, .thing = h->thing, .why = *why, .velocity = h->velocity});
}
Mat4 Performer::heldMatrix(Hand hand) {
  if (const Opt<Mat4> m = flexoid.carried(hand)) return *m;
  Object3D* thing = flexoid.holding(hand);
  thing->updateWorldMatrix(true, false);
  return thing->matrixWorld;
}
Where Performer::as(Hand hand) {
  Where out;
  Vec3 scale;
  heldMatrix(hand).decompose(out.at, out.turn, scale);
  return out;
}

Performer& Performer::take(Hand hand, Object3D* it, const TakeOptions& opts) {
  const double ease = opts.ease;
  Flexoid& f = flexoid;
  const auto thing = it->shared_from_this();
  // (a hand that is not there does not go for it; one that has it already has it)
  if (!f.canHold(hand)) return call(opts.fail, Unable::tooShort), *this;
  if (f.holding(hand) == it && !lapsed(it)) {
    // (what the hand was doing with it, a put or a give, is overtaken: it comes back with it)
    if (arms[hand]->on) reach(hand, nullptr, {.ease = ease});
    if (opts.keep) keep(hand, *opts.keep);
    return call(opts.then), *this;
  }
  if (opts.now) {
    reach(hand, nullptr, {.ease = 0});
    const Vec3 left = Vec3(1, 0, 0).applyQuaternion(root->quaternion), shoulder = f.getBone(sided(hand, LeftUpperArm))->getWorldPosition();
    const auto grip = !graspsFor(it, hand).empty() && !opts.hold.fingers ? std::make_shared<const Grip>(bestGrip(f.rig, hand, it, shoulder, left)) : nullptr;
    if (!close(hand, thing, opts.hold, grip, opts.keep)) call(opts.fail, Unable::tooShort);
    else call(opts.then);
    return *this;
  }
  reach(hand, thing, {
    .ease = ease,
    .then = [=, this] {
      const Opt<double> wait = close(hand, thing, opts.hold, nullptr, opts.keep);
      if (!wait) return back(hand, ease), call(opts.fail, Unable::tooShort);
      const auto home = [=, this] { back(hand, ease), call(opts.then); };
      // (out from where it was first, where it would catch on that coming straight back)
      const auto done = [=, this] {
        Arm& arm = *arms[hand];
        const Vec3 way = orElse(opts.way, UP).normalize();
        // (gone from the hand while the fingers closed: it comes back without it, and says nothing)
        if (!arm.held || arm.held->thing != thing) return back(hand, ease);
        const double to = arm.stay ? outOf(hand, thing.get(), way, opts.by ? *opts.by : opts.way ? 0.5 : 0.2) : 0;
        if (to > 0) arm.held->out = Holding::Out{.from = arm.stay->at, .way = way, .to = to, .t = 0, .len = 0.15 + to / 0.55, .then = home};
        else home();
      };
      if (*wait > 0) arms[hand]->wait = std::make_shared<Arm::Wait>(Arm::Wait{*wait, done});
      else done();
    },
    .fail = [=, this] { back(hand, ease), call(opts.fail, Unable::tooShort); },
  });
  // (a hand that has something else goes to it by its grasp all the same: it lets go of the other there)
  Arm& a = *arms[hand];
  if (!a.grab && f.holding(hand) && !graspsFor(it, hand).empty()) a.grab = Arm::Grab{.thing = thing};
  if (a.grab) a.grab->take = true;
  if (opts.look) glance = Glance{thing, hand};
  return *this;
}
double Performer::outOf(Hand hand, Object3D* thing, const Vec3& way, double most) {
  const Terrain& t = cast.terrain;
  const auto how = handlingOf(thing);
  const double K = size();
  if (!how || !how->box || !t.overlap || !t.sweep) return 0;
  const Where where = as(hand);
  Box box{.at = Vec3(orElse(how->box->at, P3{})).applyQuaternion(where.turn).add(where.at), .size = Vec3(how->box->size), .turn = where.turn};
  // where it is when the hand is back: beside the hip, as an arm hangs (the same wherever along the way it starts)
  const Vec3 grip = flexoid.grips[hand]->getWorldPosition(), home = root->localToWorld(Vec3((hand == Hand::L ? 0.2 : -0.2) * K, 0.8 * K, 0.08 * K));
  const Vec3 start = box.at, there = start.clone().add(home).sub(grip);
  const Skip skip{thing, root.get()};
  for (double s = 0; s <= most * K + 1e-9; s += 0.02) {
    box.at.copy(start).addScaledVector(way, s);
    const Opt<Hit> hit = t.overlap(box, skip);
    if ((hit && hit->depth > SKIN) || t.sweep(box, there, skip)) continue;
    return s > 0 ? min(most * K, s + 0.03 * K) : 0;
  }
  return most * K;
}

Performer& Performer::keep(Hand hand, const Keep& keep) {
  Arm& arm = *arms[hand];
  Object3D* thing = flexoid.holding(hand);
  if (!thing) return arm.next = keep, *this;
  // (a thing put in the hand by other means than the cast's is held from now as the cast sees it)
  if (!arm.held || arm.held->thing.get() != thing) ended(hand, LetWhy::taken), arm.held = std::make_shared<Holding>(thing->shared_from_this(), nullptr, false);
  arm.held->keep = keep;
  return *this;
}
std::shared_ptr<const Hold> Performer::has(Hand hand) const { return arms[hand]->held; }

Performer& Performer::put(Hand hand, const Sight& at, const PutOptions& opts) {
  const double ease = opts.ease;
  Flexoid& f = flexoid;
  const auto had = f.holding(hand) ? f.holding(hand)->shared_from_this() : nullptr;
  // the turn asked for, in the scene: it is given in the frame of what it will lie in (a thing the hand has as its
  // own will lie in what it was taken from in the scene, or else in what the hand's holder stands in)
  const auto asked = [=, this](const Object3D* thing) -> Opt<Quat> {
    if (!opts.turn) return {};
    Object3D *p = thing ? thing->parent : nullptr, *frame = opts.onto.get();
    if (!frame) frame = p && p != flexoid.grips[hand] ? p : flexoid.fromOf(hand);
    if (!frame) frame = cast.loose ? cast.loose.get() : root->parent;
    return frame ? frame->getWorldQuaternion().multiply(*opts.turn) : Quat(*opts.turn);
  };
  const auto lies = [lie = opts.lie](const Object3D* thing) -> Opt<Handling::Lie> {
    const auto how = lie.empty() ? nullptr : handlingOf(thing);
    const Handling::Lie* one = how && how->lies ? how->lies->find(lie) : nullptr;
    return one ? Opt<Handling::Lie>(*one) : Opt<Handling::Lie>();
  };
  reach(hand, at, {
    .ease = ease,
    .then = [=, this] {
      Flexoid& f = flexoid;
      Arm& arm = *arms[hand];
      Object3D* thing = f.holding(hand);
      const auto how = handlingOf(thing);
      const auto done = [=, this] { back(hand, ease), call(opts.then); };
      // (taken out of the hand on the way: there is nothing to put down, and nothing to say)
      // (or moved, or taken out of the scene, by the scene this frame: out of the hand where the scene put it)
      if (thing != had.get() || (thing && lapsed(thing))) return back(hand, ease);
      if (const auto grip = f.gripOf(hand); how && grip) arm.let = Arm::Let{grip->open};
      if (thing) {
        // how it is to lie: as asked, or as it was brought; its base (or what it lies on) where it was put
        const Mat4 was = heldMatrix(hand);
        const Opt<Quat> told = asked(thing);
        const Quat turn = told ? *told : arm.set ? arm.set->now : Quat().setFromRotationMatrix(was);
        const Opt<Handling::Lie> lie = lies(thing);
        const Vec3 place = at.spot().sub(Vec3(lie ? lie->base : how && how->base ? *how->base : P3{}).applyQuaternion(turn));
        const bool own = arm.held && arm.held->thing.get() == thing && arm.held->own;
        f.release(hand, how ? OPEN : 0);
        // (the fingers open off it from how they had it, from this frame on)
        if (arm.let) f.shape(hand, arm.let->open, 1e-3);
        ended(hand, {});
        // (one the hand had as its own lies in what its holder stands in)
        if (cast.bodily(thing)) if (Object3D* into = opts.onto ? opts.onto.get() : cast.loose ? cast.loose.get() : root->parent) into->add(had);
        cast.lay(had, was, place, turn, how ? OPEN : 0, opts.onto, *this, hand, own);
      }
      if (!how) return done();
      stay(hand);
      arm.wait = std::make_shared<Arm::Wait>(Arm::Wait{OPEN * 0.8, done});
    },
    .fail = [=, this] { back(hand, ease), call(opts.fail, Unable::tooShort); },
  });
  const Opt<Handling::Lie> lie = lies(had.get());
  if (handlingOf(had.get())) arms[hand]->set = Arm::Set{.turn = asked(had.get()), .now = {}, .up = lie ? Opt<P3>(lie->up) : Opt<P3>(), .base = lie ? Opt<P3>(lie->base) : Opt<P3>(), .face = opts.face};
  if (opts.look) glance = Glance{at, hand};
  return *this;
}

Performer& Performer::give(Hand hand, Performer& to, const GiveOptions& opts) {
  const double ease = opts.ease;
  const auto shoulder = [](Performer& of, Hand h) { return of.flexoid.getBone(sided(h, LeftUpperArm))->getWorldPosition(); };
  // (a hand that is not there is not held out)
  List<Hand> can, empty;
  for (const Hand h : SIDES) if (to.flexoid.canHold(h)) {
    can.push_back(h);
    if (!to.flexoid.holding(h)) empty.push_back(h);
  }
  if (can.empty() || (opts.hand && !includes(can, *opts.hand))) return call(opts.fail, Unable::tooShort), *this;
  const Vec3 from = shoulder(*this, hand);
  const auto far = [&](Hand h) { return shoulder(to, h).distanceTo(from); };
  const List<Hand>& of = empty.empty() ? can : empty;
  const Hand other = opts.hand ? *opts.hand : of.size() > 1 && far(of[1]) < far(of[0]) ? of[1] : of[0];
  // between the two shoulders, a hand's length under the lower of them
  const auto meet = [=, this, to = &to]() -> Vec3 {
    const Vec3 a = shoulder(*this, hand), b = shoulder(*to, other);
    return {(a.x + b.x) / 2, min(a.y, b.y) - 0.16 + abs(a.y - b.y) * 0.35, (a.z + b.z) / 2};
  };
  // a thing that says how it is taken is taken so, by the other where the giver holds it out (a full hand as well)
  const auto thing = flexoid.holding(hand) ? flexoid.holding(hand)->shared_from_this() : nullptr;
  const bool grasped = thing && !graspsFor(thing.get(), other).empty();
  // going to meet, the fingers closing on it there, or over; each side is on it for as long as its hand has not been
  // sent elsewhere since, and each that is still on it comes back at the end
  struct Give {
    Performer *a, *b;
    Hand hand, other;
    double ease;
    std::shared_ptr<Object3D> thing;
    Fn<void()> then;
    Fn<void(Unable)> fail;
    int there = 0;
    enum { going, waiting, done } phase = going;
    std::weak_ptr<Arm::Wait> wait;
    /** The two arms, and which errand of theirs it is. */
    std::weak_ptr<Arm> armA, armB;
    int errandA = 0, errandB = 0;
    Fn<void()> forget;

    bool giver() const { return a->arms[hand] == armA.lock() && a->arms[hand]->errand == errandA; }
    bool taker() const { return b->arms[other] == armB.lock() && b->arms[other]->errand == errandB; }
    bool has() const { return a->flexoid.holding(hand) == thing.get(); }
    void over(const Fn<void()>& say = {}) {
      if (phase == done) return;
      if (giver()) a->back(hand, ease);
      if (taker()) b->back(other, ease);
      phase = done;
      forget();
      call(say);
    }
    void given() { over(then); }
    void failed() { over([this] { call(fail, Unable::tooShort); }); }
    // (a reach that falls short in the frame the giver's hand is sent elsewhere: nothing is said, as below)
    void fellShort() { giver() && has() ? failed() : over(); }
    /**
     * Once a frame, and as the hands meet: a give one side has gone on from is over. The giver's hand sent elsewhere
     * (or the thing gone from it) before it is given: nothing is said. The other's: it is given up on; once the thing
     * has changed hands, done.
     */
    void check() {
      if (phase == going) {
        // (the other has taken it by other means: it is given)
        if (thing && !has() && (b->flexoid.holding(Hand::L) == thing.get() || b->flexoid.holding(Hand::R) == thing.get())) given();
        else if (!has() || !giver()) over();
        else if (!taker()) fellShort();
      } else if (phase == waiting) {
        const auto w = wait.lock();
        if (!w || b->arms[other]->wait != w || !taker()) given();
      }
    }
  };
  const auto g = std::make_shared<Give>(Give{.a = this, .b = &to, .hand = hand, .other = other, .ease = ease, .thing = thing, .then = opts.then, .fail = opts.fail});
  const auto meets = [g, this] {
    if (++g->there < 2 || g->phase != Give::going) return;
    // (moved or taken out of the scene since the cast last put it in the hand: the scene's, and not given)
    if (g->thing) lapsed(g->thing.get());
    g->check();
    if (g->phase != Give::going) return;
    // (the giver's fingers open off it as the other's close)
    const auto grip = flexoid.gripOf(g->hand);
    const Opt<double> wait = g->thing ? g->b->close(g->other, g->thing) : Opt<double>(0);
    if (!wait) return g->fellShort();
    if (*wait <= 0) return g->given();
    if (grip) arms[g->hand]->let = Arm::Let{grip->open};
    stay(g->hand);
    g->phase = Give::waiting;
    g->wait = g->b->arms[g->other]->wait = std::make_shared<Arm::Wait>(Arm::Wait{*wait, [g] { g->given(); }});
  };
  const auto fails = [g] { g->fellShort(); };
  g->forget = cast.giving({.a = this, .b = &to, .check = [g] { g->check(); }, .end = [g] { g->phase == Give::waiting ? g->given() : g->failed(); }});
  reach(hand, meet, {.ease = ease, .then = meets, .fail = fails});
  to.reach(other, grasped ? Sight(thing) : Sight(meet), {.ease = ease, .then = meets, .fail = fails});
  Arm& t = *to.arms[other];
  if (grasped && !t.grab) t.grab = Arm::Grab{.thing = thing};
  if (t.grab) t.grab->take = true;
  // (what the other goes to is still at the giver's side: whether it can get to it is seen when the two have met)
  t.late = true;
  g->armA = arms[hand], g->errandA = arms[hand]->errand, g->armB = to.arms[other], g->errandB = t.errand;
  if (opts.look) glance = Glance{meet, hand}, to.glance = Glance{meet, other};
  return *this;
}

ActionPtr Performer::gesture(const ClipName& name, const ShowOptions& opts) {
  const ActionPtr action = flexoid.gesture(name, {{.fade = opts.fade, .loop = opts.loop, .speed = opts.speed, .part = opts.part, .hold = opts.hold}, opts.mirror});
  // (played again: what was to be said of it before is not)
  if (action) std::erase_if(gestured, [&](const Gestured& g) { return flexoid.renewed(g.action) == action; });
  if (action && opts.then) gestured.push_back({.action = action, .then = opts.then, .fade = orElse(opts.fade, 0.25), .t = action->time});
  return action;
}
void Performer::letGo(const ShowOptions& opts) { flexoid.letGo({{.fade = opts.fade, .loop = opts.loop, .speed = opts.speed, .part = opts.part, .hold = opts.hold}, opts.mirror}); }

Vec3 Performer::standing() {
  Vec3 at = this->at();
  if (seat && shift) return shift->from;
  if (seat) {
    const double step = seatStep() - seat->tuck * inward();
    at.set(at.x + sin(yaw()) * step, 0, at.z + cos(yaw()) * step);
    at.y = cast.terrain.ground(at.x, at.z, INF);
  } else if (rising && shift) at = shift->to;
  return at;
}
void Performer::reset(const Vec3& at) {
  epoch++;
  for (const Hand hand : SIDES) {
    if (Object3D* thing = flexoid.holding(hand)) cast.letGo(thing, LetWhy::reset, 0);
    else ended(hand, LetWhy::taken);
    reach(hand, nullptr, {.ease = 0});
    arms[hand] = std::make_shared<Arm>();
  }
  gestured.clear();
  letGo({.fade = 0});
  gaze.reset(), glance.reset();
  fed.L = fed.R = 0;
  place(at.x, at.z, yaw(), at.y);
  // (and is let into what it stands right up against, as one sent there is)
  free = against(this->at());
  goal = this->at();
  rest(0);
}
void Performer::leave() {
  Flexoid& f = flexoid;
  // (what it sat on stays drawn in for another on it, or on the way to it, to push back as it gets up)
  forsake();
  epoch++;
  halt(false);
  for (const Hand hand : SIDES) reach(hand, nullptr, {.ease = 0});
  gestured.clear();
  if (eyed) f.expression().lookAt({});
  gaze.reset(), glance.reset();
  eyed = bent = false;
  looks = {};
  turnHead(f, root, 0, 0);
  turnChest(f, root, 0, 0);
  leanTrunk(f, root, 0, 0);
  feet.reset();
  f.firmly = firm;
}

}  // namespace fx::world
