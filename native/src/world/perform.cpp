// What is solid and the way round it, and the cast: who is in it, what lies, what is told.
#include "perform.h"

#include "perform_arm.h"

namespace fx::world {

// ---- what is solid -------------------------------------------------------------------------------------------------

Opt<Footprint> footprint(const Solid& o, double y, double height) {
  const double top = o.at.y + o.tall();
  if (o.at.y > y + height || top < y + 0.12) return {};
  const double yaw = o.size ? o.yaw : 0;
  return Footprint{o.at.x, o.at.z, o.size ? o.size->x / 2 : o.radius, o.size ? o.size->z / 2 : o.radius, cos(yaw), sin(yaw)};
}

namespace {
V2 local(const Footprint& b, double x, double z) { return {(x - b.x) * b.c - (z - b.z) * b.s, (x - b.x) * b.s + (z - b.z) * b.c}; }
double clear(const Footprint& b, double x, double z) {
  const V2 l = local(b, x, z);
  return max(abs(l[0]) - b.hx, abs(l[1]) - b.hz);
}
/** How much of the straight way from one point to another, as a part of it, lies in a box grown by `grow`. */
double span(const Footprint& b, double x0, double z0, double x1, double z1, double grow) {
  const V2 a = local(b, x0, z0), c = local(b, x1, z1), half{b.hx + grow, b.hz + grow};
  double t0 = 0, t1 = 1;
  for (int i = 0; i < 2; i++) {
    const double p = a[i], d = c[i] - a[i], h = half[i];
    if (abs(d) < 1e-9) {
      if (abs(p) >= h) return 0;
      continue;
    }
    const double u = (-h - p) / d, v = (h - p) / d;
    t0 = max(t0, min(u, v));
    t1 = min(t1, max(u, v));
    if (t0 >= t1) return 0;
  }
  return t1 - t0;
}
}  // namespace

double clearOf(const Solid& o, const Vec3& p, double height) {
  const Opt<Footprint> b = footprint(o, p.y, height);
  return b ? clear(*b, p.x, p.z) : INF;
}
bool within(const Footprint& b, double x, double z, double grow) {
  const V2 l = local(b, x, z);
  return abs(l[0]) < b.hx + grow && abs(l[1]) < b.hz + grow;
}
bool crosses(const Footprint& b, double x0, double z0, double x1, double z1, double grow) { return span(b, x0, z0, x1, z1, grow) > 0; }

Vec3& keepOut(Vec3& p, const Solid& solid, double room, double height) {
  const Opt<Footprint> b = footprint(solid, p.y, height);
  if (!b) return p;
  const V2 l = local(*b, p.x, p.z);
  const double ox = b->hx + room - abs(l[0]), oz = b->hz + room - abs(l[1]);
  if (ox <= 0 || oz <= 0) return p;
  const bool along = ox < oz;
  const double sx = along ? either(sign(l[0]), 1) * ox : 0, sz = along ? 0 : either(sign(l[1]), 1) * oz;
  p.x += sx * b->c + sz * b->s;
  p.z += -sx * b->s + sz * b->c;
  return p;
}
Vec3& keepOut(Vec3& p, const Solids& solids, double room, double height) {
  for (const auto& o : solids) keepOut(p, *o, room, height);
  return p;
}

namespace {
/** What a way may be out by where it runs just as near as a body is held, and how much longer a stretch of it counts that is nearer something than it need be. */
constexpr double SLACK = 0.004, TIGHT = 1;

/** The ways there are from one spot to another, over marks off the corners of what stands between. */
struct Search {
  const Vec3 &from, &to;
  List<Footprint> boxes;
  /** Half the room a body takes: as near as it is held to anything. */
  double hold;
  /** How far the start and the place are clear of each box; how far off each the way keeps where it can. */
  Doubles c0, c1, ease;
  /** Nearer than this the start, or the place, lies right up against a box. */
  double close;

  // of one search: how far off each a body is held, the marks (the start, the place, then the corners), and how far each is clear of each box
  Doubles keep;
  List<V2> nodes;
  List<Doubles> off;

  Search(const Vec3& from, const Vec3& to, const Solids& solids, double room, double height) : from(from), to(to), hold(room / 2), close(room * (0.19 / 0.34)) {
    for (const auto& o : solids) if (const auto b = footprint(*o, from.y, height)) boxes.push_back(*b);
    for (const Footprint& b : boxes) {
      c0.push_back(clear(b, from.x, from.z)), c1.push_back(clear(b, to.x, to.z));
      ease.push_back((c0.back() < room || c1.back() < room ? hold : room) + 0.03);
    }
  }

  /**
   * How long a leg counts, INF where a body is not let go it: from a mark it is nearer a box than it is held off
   * it, no nearer (it is not thrown out, and does not come nearer); the last leg, as near as the place lies.
   */
  double leg(size_t a, size_t c) const {
    const double x0 = nodes[a][0], z0 = nodes[a][1], x1 = nodes[c][0], z1 = nodes[c][1];
    double tight = 0;
    for (size_t i = 0; i < boxes.size(); i++) {
      const Footprint& b = boxes[i];
      const double g = min(off[a][i], c == 1 ? c1[i] : INF, keep[i]) - SLACK;
      if (b.hx + g > 0 && b.hz + g > 0 && span(b, x0, z0, x1, z1, g) > 0) return INF;
      tight += span(b, x0, z0, x1, z1, ease[i] - SLACK);
    }
    return hyp(x1 - x0, z1 - z0) * (1 + TIGHT * tight);
  }
  /** A mark off a box, unless it is nearer another than a body could be there. */
  void mark(size_t i, double lx, double lz) {
    const Footprint& b = boxes[i];
    const double x = b.x + lx * b.c + lz * b.s, z = b.z - lx * b.s + lz * b.c;
    Doubles far;
    for (const Footprint& o : boxes) far.push_back(clear(o, x, z));
    for (size_t k = 0; k < far.size(); k++) if (k != i && far[k] < min(keep[k], c0[k]) - SLACK) return;
    nodes.push_back({x, z}), off.push_back(std::move(far));
  }

  /** The shortest way; none where there is no way. `loose`: a body is only kept out of what the start or the place lies right up against. */
  List<Vec3> find(bool loose) {
    keep.clear();
    for (size_t i = 0; i < boxes.size(); i++) keep.push_back(loose && (c0[i] < close || c1[i] < close) ? 0.02 : hold);
    nodes = {{from.x, from.z}, {to.x, to.z}}, off = {c0, c1};
    if (leg(0, 1) <= from.distanceTo(to) + 1e-9) return {to};
    for (size_t i = 0; i < boxes.size(); i++) {
      const Footprint& b = boxes[i];
      // its corners: as far off as the way keeps where it can, and as near as a body is held (a gap it just fits)
      for (const int sx : {-1, 1}) for (const int sz : {-1, 1}) for (const double o : {ease[i], max(keep[i], hold)}) mark(i, sx * (b.hx + o), sz * (b.hz + o));
      // nearer than that the start or the place lies along one of its sides: the ends of that side, as near as that
      // lies, for the way out along it and the way in
      for (const size_t n : {0, 1}) {
        const double c = off[n][i];
        if (c >= keep[i]) continue;
        const V2 l = local(b, nodes[n][0], nodes[n][1]);
        if (abs(l[1]) - b.hz >= abs(l[0]) - b.hx) for (const int s : {-1, 1}) mark(i, s * (b.hx + keep[i]), either(sign(l[1]), 1) * (b.hz + c));
        else for (const int s : {-1, 1}) mark(i, either(sign(l[0]), 1) * (b.hx + c), s * (b.hz + keep[i]));
      }
    }
    // the shortest way over them
    const int n = static_cast<int>(nodes.size());
    Doubles far(n, INF);
    std::vector<int> by(n, -1);
    std::vector<char> done(n, false);
    far[0] = 0;
    for (;;) {
      int at = -1;
      for (int i = 0; i < n; i++) if (!done[i] && far[i] < INF && (at < 0 || far[i] < far[at])) at = i;
      if (at < 0 || at == 1) break;
      done[at] = true;
      for (int i = 1; i < n; i++) {
        if (done[i] || far[at] + hyp(nodes[i][0] - nodes[at][0], nodes[i][1] - nodes[at][1]) >= far[i]) continue;
        const double d = far[at] + leg(at, i);
        if (d < far[i]) far[i] = d, by[i] = at;
      }
    }
    if (far[1] == INF) return {};
    List<Vec3> way;
    for (int i = 1; i > 0; i = by[i]) way.insert(way.begin(), Vec3(nodes[i][0], to.y, nodes[i][1]));
    way.back() = to;
    return way;
  }
};
}  // namespace

List<Vec3> wayRound(const Vec3& from, const Vec3& to, const Solids& solids, double room, double height) {
  Search search(from, to, solids, room, height);
  List<Vec3> way = search.find(false);
  if (way.empty()) way = search.find(true);
  if (way.empty()) way = {to};
  return way;
}

// ---- what is told, and shown ----------------------------------------------------------------------------------------

Sight::Sight(Object3D* thing) { if (thing) on.emplace<2>(thing->shared_from_this()); }
Sight::Sight(Performer* who) { if (who) on.emplace<3>(who->shared_from_this()); }
const std::shared_ptr<Object3D>& Sight::thing() const {
  static const std::shared_ptr<Object3D> none;
  return on.index() == 2 ? std::get<2>(on) : none;
}
const std::shared_ptr<Performer>& Sight::performer() const {
  static const std::shared_ptr<Performer> none;
  return on.index() == 3 ? std::get<3>(on) : none;
}
Vec3 Sight::spot() const {
  if (const auto& who = performer()) return who->eyes();
  if (isFn()) return std::get<4>(on)();
  if (const auto& o = thing()) return o->getWorldPosition();
  return on.index() == 1 ? std::get<1>(on) : Vec3();
}

Quat handTurn(Hand hand, const Vec3& fingers, const Vec3& back) {
  const int s = hand == Hand::L ? 1 : -1;
  const Vec3 x = fingers.clone().normalize(), y = back.clone().addScaledVector(x, -back.dot(x)).normalize();
  return Quat().setFromRotationMatrix(Mat4().makeBasis(x.clone().multiplyScalar(s), y, Vec3().crossVectors(x, y).multiplyScalar(s)));
}

Where hanging(Object3D* thing, const Where& wants, const Vec3& by) {
  Vec3 w = weightOf(handlingOf(thing).get()).applyQuaternion(wants.turn).add(wants.at).sub(by);
  if (w.lengthSq() < 1e-10) return wants;
  const Quat q = Quat().setFromUnitVectors(w.normalize(), {0, -1, 0});
  return {wants.at.clone().sub(by).applyQuaternion(q).add(by), wants.turn.clone().premultiply(q)};
}

bool inside(const Object3D* o, const Object3D* of) {
  for (const Object3D* p = o; p; p = p->parent) if (p == of) return true;
  return false;
}
const Object3D* topOf(const Object3D* o) {
  while (o->parent) o = o->parent;
  return o;
}

// ---- the cast ------------------------------------------------------------------------------------------------------

void writeInto(Object3D* thing, const Mat4& world, Written) {
  Mat4 m = world;
  if (Object3D* p = thing->parent) p->updateWorldMatrix(true, false), m = p->matrixWorld.clone().invert().multiply(world);
  Vec3 scale;
  m.decompose(thing->position, thing->quaternion, scale);
}

Cast::Cast(const CastOptions& opts) : terrain(orElse(opts.terrain, FLAT())), own(opts.solids), write(opts.write ? opts.write : Write(writeInto)), loose(opts.loose) {}
Cast::~Cast() {
  // (what they were told may hold on to others of them, or to themselves)
  for (const auto& p : all) {
    p->gaze.reset(), p->glance.reset(), p->arms = {}, p->bound.reset(), p->part.reset(), p->shift.reset(), p->hitch.reset(), p->rising.reset(), p->hop.reset();
    p->then = p->waitUp = nullptr, p->after.reset(), p->gestured.clear();
  }
}

bool Cast::has(const Performer* p) const {
  return std::any_of(all.begin(), all.end(), [&](const auto& q) { return q.get() == p; });
}

std::shared_ptr<Performer> Cast::add(Flexoid& flexoid, const PerformerOptions& opts) {
  const auto p = std::make_shared<Performer>(*this, flexoid, opts);
  all.push_back(p);
  return p;
}
void Cast::remove(Performer* p) {
  if (!has(p)) return;
  const auto kept = p->shared_from_this();
  for (const Hand hand : SIDES) {
    if (Object3D* thing = p->flexoid.holding(hand)) letGo(thing, LetWhy::freed);
    else p->ended(hand, LetWhy::taken);
  }
  p->leave();
  // (what a give says as it ends may change the cast: it is looked up again after)
  for (const auto& g : List<std::shared_ptr<const Giving>>(gives)) if (includes(gives, g) && (g->a == p || g->b == p)) g->end();
  if (has(p)) std::erase(all, kept), rooms.remove(p->met.get());
}
Fn<void()> Cast::giving(Giving g) {
  const auto kept = std::make_shared<const Giving>(std::move(g));
  gives.push_back(kept);
  return [this, one = std::weak_ptr(kept)] { std::erase(gives, one.lock()); };
}

Fn<void()> Cast::on(Fn<void(const CastEvent&)> fn) {
  const auto kept = std::make_shared<const Fn<void(const CastEvent&)>>(std::move(fn));
  told.push_back(kept);
  return [this, kept] { std::erase(told, kept); };
}

void Cast::update(double dt) {
  // (one taken out of the cast, or added, by something said on the way is left out of, or waits for, the next step)
  const auto now = all;
  const auto each = [&](void (Performer::*does)(double)) { for (const auto& p : now) if (has(p.get())) (p.get()->*does)(dt); };
  if (dt > 0) {
    frame++;
    // those posed only every few frames take turns among themselves, whoever else is in the cast: counted by their
    // place among all, two of them with one between would fall to the same frame of every two
    int turn = 0;
    for (const auto& p : now) if (p->every >= 1.5) p->turn = turn++;
  }
  each(&Performer::think);
  // (in a frame of no time nobody meets anybody: what the last one found, a bump to be told of, a step aside, is still to come)
  if (dt > 0) {
    for (const auto& p : all) p->room.at = p->at();
    rooms.update(dt);
  }
  each(&Performer::settle);
  // (one ended by what another said, or by a reset, is not looked at again)
  if (dt > 0) for (const auto& g : List<std::shared_ptr<const Giving>>(gives)) if (includes(gives, g)) g->check();
  // and last, what the hands have is put where they have it, and what was put down comes to lie
  each(&Performer::carry);
  lie(dt);
  events = std::move(coming);
  coming.clear();
  if (events.empty()) return;
  const auto happened = events;
  for (const CastEvent& e : happened) for (const auto hears = told; const auto& fn : hears) (*fn)(e);
}

void Cast::reset() {
  unlay(nullptr, LetWhy::reset);
  gives.clear();
  // (where each is to stand is worked out before anyone is moved: one on a bench stands as far out as it is drawn in)
  const auto now = all;
  List<Vec3> at;
  for (const auto& p : now) at.push_back(p->standing());
  tucks.clear();
  for (size_t i = 0; i < now.size(); i++) now[i]->reset(at[i]);
}

std::shared_ptr<Performer> Cast::holder(const Object3D* thing) const {
  for (const auto& p : all) if (p->flexoid.holding(Hand::L) == thing || p->flexoid.holding(Hand::R) == thing) return p;
  return nullptr;
}
bool Cast::bodily(const Object3D* thing) const {
  return !thing->parent || std::any_of(all.begin(), all.end(), [&](const auto& p) { return inside(thing->parent, p->flexoid.object.get()); });
}
void Cast::letGo(Object3D* thing, LetWhy why) { letGo(thing, why, OPEN); }
void Cast::letGo(Object3D* thing, LetWhy why, double open) {
  const auto kept = thing->shared_from_this();
  for (const auto now = all; const auto& p : now)
    for (const Hand hand : SIDES) {
      if (p->flexoid.holding(hand) != thing) continue;
      const Mat4 m = p->heldMatrix(hand);
      const bool mine = thing->parent == p->flexoid.grips[hand];
      p->flexoid.release(hand, open);
      p->ended(hand, why, thing);
      Object3D* into = mine && bodily(thing) ? (loose ? loose.get() : p->root->parent) : nullptr;
      if (into) into->add(kept), write(thing, m, Written::held);
    }
}

void Cast::lay(const std::shared_ptr<Object3D>& thing, const Mat4& from, const Vec3& at, const Quat& turn, double len, const std::shared_ptr<Object3D>& onto, Performer& who, Hand hand, bool own) {
  unlay(thing.get(), LetWhy::put);
  const auto l = std::make_shared<Laid>(Laid{.thing = thing, .who = who.shared_from_this(), .hand = hand, .own = own, .from = {}, .was = {}, .at = at, .turn = turn, .t = 0, .len = len, .onto = onto, .parent = thing->parent, .wrote = {}});
  Vec3 scale;
  from.decompose(l->from, l->was, scale);
  laid.push_back(l);
  if (len <= 0) lie(0);
}
void Cast::unlay(const Object3D* thing, LetWhy why) {
  std::erase_if(laid, [&](const auto& l) { return (!thing || l->thing.get() == thing) && (laidOut(*l, why), true); });
}
void Cast::laidOut(const Laid& l, LetWhy why) {
  if (l.own) tell({.kind = CastEvent::Kind::let, .who = l.who, .hand = l.hand, .thing = l.thing, .why = why});
}
void Cast::lie(double dt) {
  if (laid.empty()) return;
  const auto now = laid;
  List<std::shared_ptr<Laid>> still;
  for (const auto& l : now) {
    // (taken up again, or moved by the scene meanwhile: it is not lying down any more, but it was put)
    if (holder(l->thing.get()) || l->thing->parent != l->parent || (l->wrote && l->thing->position.distanceToSquared(*l->wrote) > 1e-6)) { laidOut(*l, LetWhy::put); continue; }
    const double k = l->len > 0 ? ease(min(1, (l->t += dt) / l->len)) : 1;
    write(l->thing.get(), Mat4().compose(Vec3().lerpVectors(l->from, l->at, k), Quat().slerpQuaternions(l->was, l->turn, k), {1, 1, 1}), Written::held);
    l->wrote = l->thing->position;
    if (k < 1) { still.push_back(l); continue; }
    if (l->onto && l->thing->parent != l->onto.get()) l->onto->attach(l->thing);
    laidOut(*l, LetWhy::put);
  }
  laid = std::move(still);
}

}  // namespace fx::world
