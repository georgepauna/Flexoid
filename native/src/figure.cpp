#include "figure.h"

#include "anim/fit.h"
#include "cord.h"
#include "core/face.h"
#include "core/math.h"
#include "core/turn.h"
#include "game/pack.h"
#include "host.h"
#include "userdata.h"

namespace fx {

namespace {
/** Every character's own object: what is in one of them (a hand, a holster) is not somewhere in the scene to go back to. */
struct Body : Group {};

/** What a fist closes on of a thing: as asked, as the thing says, or as it is found to be on its meshes (and kept on it). */
Opt<FistGirth> girthFor(Object3D* object, const Opt<FistGirth>& thick, double hand) {
  if (thick) return girthOf(*thick);
  UserData& of = said(object);
  if (!of.girth) of.girth = girthIn(object, hand);
  return of.girth;
}

bool inBody(const Object3D* o) {
  for (const Object3D* p = o; p; p = p->parent) if (dynamic_cast<const Body*>(p)) return true;
  return false;
}

bool alike(const Opt<FingerTurns>& a, const FingerTurns& b) {
  return a && a->size() == b.size() && std::equal(a->begin(), a->end(), b.begin(), [](const FingerTurn& x, const FingerTurn& y) { return x.bone == y.bone && x.q == y.q; });
}

bool isCarry(std::string_view name) {
  return std::any_of(std::begin(CARRY_NAMES), std::end(CARRY_NAMES), [&](const auto& c) { return c.second == name; });
}

/** What a cord does not go through on a body: from one joint to another, and how far round that, metres on one of 1.75 m. */
struct Solid { Bone from, to; double r; };
constexpr Solid SOLID[] = {{Hips, Chest, 0.135}, {Chest, Neck, 0.13}, {Head, Head, 0.12}, {LeftUpperLeg, LeftLowerLeg, 0.085}, {RightUpperLeg, RightLowerLeg, 0.085}, {LeftLowerLeg, LeftFoot, 0.06}, {RightLowerLeg, RightFoot, 0.06}};

constexpr Bone lowerArm(Hand h) { return h == Hand::L ? LeftLowerArm : RightLowerArm; }
constexpr Bone handBone(Hand h) { return h == Hand::L ? LeftHand : RightHand; }

/** How far a thing on its way into the hand has got. */
double arrived(const Held& h) { return h.into ? smoothstep(0, 1, h.into->t / h.into->len) : 1; }
}  // namespace

Figure::Figure(Str name) : object(std::make_shared<Body>()), mixer(object.get()) {
  object->name = std::move(name);
  List<std::shared_ptr<Joint>> all;
  for (const Bone b : BONES()) {
    all.push_back(std::make_shared<Joint>());
    all.back()->name = boneName(b);
    bones[b] = all.back().get();
  }
  for (const Bone b : BONES()) if (parentOf(b) != NO_BONE) bones[parentOf(b)]->add(all[b]);
  object->add(all[Root]);
  for (const Hand hand : SIDES) {
    auto grip = std::make_shared<Object3D>();
    grip->name = gripName(hand);
    grips[hand] = grip.get();
    bones[handBone(hand)]->add(grip);
  }
  skeleton = std::make_shared<Skeleton>(List<Joint*>(bones.begin(), bones.end()), List<Mat4>(BONE_COUNT));
}

Figure::~Figure() {
  mixer.stopAllAction();
  object->clear();
}

Opt<game::GameSettings> Figure::gameOptions() const {
  if (!game()) return {};
  return game::gameSettings(*game(), detail, faceted());
}

List<game::GameSettings> Figure::levels() const {
  List<game::GameSettings> all;
  for (const Rung& l : ladder) all.push_back(game::gameSettings(l.game, detail, faceted()));
  return all;
}

void Figure::setLevel(int i) {
  if (i < 0 || i >= int(ladder.size()))
    throw Refused(!ladder.empty() ? "Level " + std::to_string(i) + " of a character with " + std::to_string(ladder.size()) + ": give `game` as a list of options to have more" : "A full build has no levels: make the character with `game`");
  if (i == at) return;
  at = i;
  const auto kept = parked.find(i);
  if (kept == parked.end()) return build();
  Parked next = std::move(kept->second);
  parked.erase(kept);
  show(std::move(next));
  refreshThings(nullptr);
  settle(false);
}

anim::Stance Figure::stance() const { return anim::stanceOf(rig); }

Vec3 Figure::eyePoint(bool world) {
  const Vec3 eye = eyeOf(rig), head = rig.joints[Head];
  const double K = rig.K;
  object->updateWorldMatrix(true, true);
  Vec3 out(0, (eye.y - head.y) * K, (eye.z - head.z) * K);
  out.applyMatrix4(bones[Head]->matrixWorld);
  if (!world) object->worldToLocal(out);
  return out;
}

void Figure::turnShoulders() {
  for (const auto& [cap, half, arm] : TURN_BONES) armTurn(bones[arm]->quaternion, arm == RightUpperArm, bones[cap]->quaternion, bones[half]->quaternion);
}

// ---- clips ---------------------------------------------------------------------

Figure::Blend* Figure::blendOf(const AnimationAction* a) {
  for (Blend& b : blend) if (b.action.get() == a) return &b;
  return nullptr;
}

ActionPtr Figure::start(const ClipPtr& clip, bool loop, const StartOptions& opts, bool apart) {
  const ActionPtr next = mixer.clipAction(clip);
  next->reset();
  next->setLoop(loop ? LoopRepeat : LoopOnce, INF);
  next->clampWhenFinished = !loop;
  next->timeScale = orElse(opts.speed, 1);
  if (opts.at != 0) next->time = min(opts.at, clip->duration);
  const double fade = orElse(opts.fade, 0.25);
  if (action && (action != next || apart) && fade > 0) {
    // everything that still has some of the body goes out, from as much as it has, in the time the new one comes in:
    // of clips asked for one right after the other none leaps in, and none is left to go out in a time of its own
    if (!blendOf(action.get())) blend.push_back({action, 1, 0, 0});
    const Blend* had = blendOf(next.get());
    const double was = had ? had->w : 0;
    for (Blend& b : blend) b.to = 0, b.rate = b.w / fade;
    const Blend in{next, was, 1, (1 - was) / fade};
    if (Blend* b = blendOf(next.get())) *b = in;
    else blend.push_back(in);
    next->setEffectiveWeight(was);
  } else if (action != next || apart || !blendOf(next.get())) {
    for (const Blend& b : blend) if (b.action != next) b.action->stop();
    if (action && action != next) action->stop();
    blend.clear();
    next->setEffectiveWeight(1);
  }
  next->play();
  action = next;
  stays.reset();
  return next;
}
bool Figure::pace(double speed) {
  if (!(speed >= 0 && speed < INF)) throw Refused("a clip goes at a speed of 0 or more, not " + text(speed));
  AnimationAction* a = timed();
  if (a) a->timeScale = speed;
  return a;
}
bool Figure::pause(const Opt<double>& at) {
  const AnimationAction* a = timed();
  if (!a) return false;
  const double to = at ? max(0, min(*at, a->getClip()->duration)) : a->time;
  stays = Stays{a->loop == LoopOnce ? max(to, a->time) : to, false};
  return true;
}
bool Figure::resume() {
  const Opt<Stays> was = std::exchange(stays, {});
  if (was && was->there && action) action->paused = false;
  return was.has_value();
}
void Figure::stay(double dt) {
  // (a one-shot that has run out stands still by itself)
  if (!stays || stays->there || !action || action->paused) return;
  AnimationAction& a = *action;
  const double to = a.time + dt * mixer.timeScale * a.timeScale, round = stays->at < a.time ? a.getClip()->duration : 0;
  if (to < stays->at + round) return;
  a.time = stays->at, a.paused = true, stays->there = true;
}

void Figure::cross(double dt) {
  for (Blend& b : blend) {
    b.w = b.to ? min(1.0, b.w + b.rate * dt) : max(0.0, b.w - b.rate * dt);
    b.action->setEffectiveWeight(b.w);
    if (b.w == b.to && !b.to) b.action->stop();
  }
  std::erase_if(blend, [](const Blend& b) { return b.w == b.to; });
}

void Figure::limber(double dt) {
  // body language over the clip, before the hands are settled on what they hold
  if (carriage) carriage->update(dt, live.get());
  for (const Hand hand : SIDES) {
    // a thing on its way into the hand, and fingers on their way open
    if (held[hand] && held[hand]->into && (held[hand]->into->t += dt) >= held[hand]->into->len) held[hand]->into.reset(), lay(hand);
    auto& l = loose[hand];
    if (l && l->rate != 0 && (l->w -= l->rate * dt) <= 0) l->fingers->release(), l.reset();
  }
  settleHands();
  trail(dt);
  turnShoulders();
}

List<Object3D*> Figure::corded() {
  List<Object3D*> all;
  for (const Hand hand : SIDES) if (held[hand]) all.push_back(held[hand]->object.get());
  return all;
}

void Figure::trail(double dt) {
  Opt<CordAround> around;
  for (Object3D* thing : corded()) {
    for (Cord* cord : cordsOf(thing)) {
      if (!around) {
        object->updateWorldMatrix(true, false);
        const double size = object->matrixWorld.getMaxScaleOnAxis() * rig.K;
        solid.resize(std::size(SOLID) * 7);
        for (int i = 0; i < int(std::size(SOLID)); i++) {
          const auto& [from, to, r] = SOLID[i];
          bones[from]->getWorldPosition().toArray(solid, i * 7);
          bones[to]->getWorldPosition().toArray(solid, i * 7 + 3);
          // (a head is a ball about its middle, not about the joint under it)
          if (from == to) {
            const Vec3 middle = bones[from]->localToWorld(Vec3(0, 0.1 * rig.K, 0.01));
            middle.toArray(solid, i * 7), middle.toArray(solid, i * 7 + 3);
          }
          solid[i * 7 + 6] = float(r * size);
        }
        around.emplace();
        around->ground = Vec3().setFromMatrixPosition(object->matrixWorld).y;
        around->solids = &solid;
      }
      around->other.reset();
      if (cord->def.other) around->other = grips[thing == holding(Hand::L) ? Hand::R : Hand::L]->getWorldPosition();
      cord->update(dt, *around);
    }
  }
}

void Figure::stop() {
  mixer.stopAllAction();
  blend.clear();
  action.reset();
  stays.reset();
  resetPose();
}

void Figure::resetPose() {
  for (Joint* b : bones) {
    b->quaternion = Quat();
    b->scale.set(1, 1, 1);
  }
  placeBones();
  settleHands();
  turnShoulders();
}

// ---- the face at run time ------------------------------------------------------

Expression& Figure::expression() {
  if (!live) {
    live = std::make_unique<Expression>(object.get(), seed);
    giveFace();
    live->refresh();
  }
  return *live;
}

void Figure::giveFace() {
  if (data && data->eye) live->eyeAt = Vec3(*data->eye);
}

Bearing& Figure::bearing() {
  if (!carriage) carriage = std::make_unique<Bearing>(object.get(), seed ? *seed : double(anySeed()));
  return *carriage;
}

void Figure::express(const Opt<FaceName>& face, const ExpressOptions& opts) {
  if (face) expression().wear({{*face, opts.amount}}, opts.over);
  else expression().wear({}, opts.over);
  if (!opts.body) return;
  bearing().follow = *opts.body != 0;
  bearing().much = *opts.body;
}

// ---- things in hands ---------------------------------------------------------

void Figure::hold(Object3D* thing, Hand hand, HoldOptions opts) {
  if (!canHold(hand)) return;
  const std::shared_ptr<Object3D> own = thing->shared_from_this();
  // (a prop of the library is held its own way where nothing else is said: a key between two fingers, a sheet on the open hand)
  const Opt<Known> prop = known(thing);
  if (prop && !opts.fingers && !opts.grip) opts.fingers = prop->fingers;
  // (where it is now, for one that goes into the hand over a moment)
  Object3D* node = grips[hand];
  Opt<Mat4> was;
  if (opts.ease > 0 && thing->parent) thing->updateWorldMatrix(true, false), was = thing->matrixWorld;
  for (const Hand h : SIDES) {
    if (!held[h]) continue;
    if (held[h]->object == own) release(h);
    else if (h == hand) putAway(h);
  }
  if (saidBy(thing).stowed) {
    thing->visible = true;
    said(thing).stowed = false;
  }
  Object3D* parent = thing->parent;
  const bool free = !opts.place && parent;
  Held h{.object = own};
  if (parent && !inBody(parent)) h.from = parent->weak_from_this();
  if (!free) node->add(own);
  // a thing that says how it is taken is held so: as asked, or by the first of its grasps this hand may use
  const bool usual = !opts.fingers || *opts.fingers == Fingers::closed;
  if (usual) {
    h.grip = opts.grip;
    if (!h.grip) if (const auto grasps = graspsFor(thing, hand); !grasps.empty()) h.grip = std::make_shared<Grip>(gripOn(rig, hand, thing, grasps[0]));
  }
  // a fist is closed as far as the thing in it is thick: as said, as the thing says, or as it is found to be
  if (usual && !h.grip) h.girth = girthFor(thing, opts.thick, handSize(rig));
  if (h.girth) h.fist = fistOn(rig, hand, *h.girth);
  if (!opts.fingers || *opts.fingers != Fingers::open)
    h.fingers = std::make_shared<HandGrip>(object.get(), hand, opts.fingers && *opts.fingers == Fingers::pinch ? Fingers::pinch : Fingers::closed, h.grip ? Opt<FingerTurns>(h.grip->fingers) : h.fist ? Opt<FingerTurns>(h.fist->fingers) : std::nullopt);
  if (auto& l = loose[hand]) {
    if (h.fingers) h.fingers->after(*l->fingers);
    else l->fingers->release();
    l.reset();
  }
  if (free) h.free.emplace();
  h.hangs = !h.grip && (opts.hangs ? *opts.hangs : prop && prop->hangs);
  if (was) {
    node->updateWorldMatrix(true, false);
    h.into = Held::Into{.t = 0, .len = opts.ease};
    Vec3 scale;
    was->premultiply(node->matrixWorld.clone().invert()).decompose(h.into->at, h.into->turn, scale);
  }
  held[hand] = std::move(h);
  lay(hand);
  settleHands();
}

bool Figure::canHold(Hand hand) const { return !missing || missing->hand != hand || parts.has("falsehand"); }

void Figure::lay(Hand hand) {
  Held& h = *held[hand];
  Object3D* node = grips[hand];
  // (one the scene has put somewhere else is not the hand's to place: it stays where the scene put it)
  if (!h.free && h.object->parent != node) return;
  h.at.set(0, 0, 0);
  h.turn = Quat();
  if (h.fingers && h.fingers->how == Fingers::pinch) h.at = h.fingers->pinchAt();
  else if (h.fist) h.at = Vec3(h.fist->at);
  else if (h.grip) {
    // the hand on the thing, turned round: the thing from the hand, and from the grip point on that
    const Quat back = node->quaternion.clone().invert();
    h.turn.copy(h.grip->quaternion).invert();
    h.at.copy(h.grip->position).applyQuaternion(h.turn).negate().sub(node->position).applyQuaternion(back);
    h.turn.premultiply(back);
  }
  const double k = arrived(h);
  Vec3& at = h.free ? h.free->at : h.object->position;
  Quat& turn = h.free ? h.free->turn : h.object->quaternion;
  // (what hangs from the hand, a pail by its bail, hangs straight down from it whatever the arm and the trunk have just done,
  // and the forearm is turned to have the bar level in the fist)
  if (h.hangs) h.level = levelBar(bones[lowerArm(hand)], bones[handBone(hand)], node, hand == Hand::R, h.level, k);
  const Quat to = h.hangs ? plumb(node, h.turn, HANG_CANT) : h.turn;
  if (h.into) at.lerpVectors(h.into->at, h.at, k), turn.slerpQuaternions(h.into->turn, to, k);
  else at = h.at, turn = to;
}

std::shared_ptr<Object3D> Figure::release(Hand hand, double ease) {
  if (!held[hand]) return nullptr;
  const Held h = std::move(*held[hand]);
  held[hand].reset();
  if (ease > 0 && h.fingers) loose[hand] = Loose{h.fingers, 1, 1 / ease};
  else if (h.fingers) h.fingers->release();
  if (h.level) undoLevel(bones[lowerArm(hand)], bones[handBone(hand)], h.level);
  // (one the scene has taken out of the hand meanwhile stays where the scene put it)
  if (!h.free && h.object->parent == grips[hand]) {
    if (const auto from = h.from.lock()) from->attach(h.object);
    else h.object->removeFromParent();
  }
  return h.object;
}

Object3D* Figure::fromOf(Hand hand) const { return held[hand] ? held[hand]->from.lock().get() : nullptr; }

Opt<Mat4> Figure::carried(Hand hand) {
  const auto& h = held[hand];
  if (!h || !h->free) return {};
  Object3D* node = grips[hand];
  node->updateWorldMatrix(true, false);
  return Mat4().compose(h->free->at, h->free->turn, Vec3(1, 1, 1)).premultiply(node->matrixWorld);
}

void Figure::putAway(Hand hand) {
  if (!held[hand]) return;
  const std::shared_ptr<Object3D> o = held[hand]->object;
  // (one the scene has taken out of the hand meanwhile stays where the scene put it)
  if (!held[hand]->free && o->parent == grips[hand])
    for (const auto& [id, thing] : things) if (thing == o && carry.has(id)) return stow(o.get(), id);
  release(hand);
}

std::shared_ptr<const Grip> Figure::gripOf(Hand hand) const { return held[hand] ? held[hand]->grip : nullptr; }

void Figure::regrip(Hand hand, const std::shared_ptr<const Grip>& grip) {
  auto& h = held[hand];
  if (!h || !h->grip || h->grip == grip) return;
  if (h->fingers && !alike(h->fingers->fingers, grip->fingers)) h->fingers->fingers = grip->fingers, h->fingers->refresh();
  h->grip = grip;
  lay(hand);
  // (and the fingers lie on it so now, not from the next `update`: a frame behind the thing they are on)
  if (h->fingers) h->fingers->apply(arrived(*h));
}

void Figure::shape(Hand hand, const Opt<FingerTurns>& fingers, double weight) {
  if (held[hand]) return;
  auto& l = loose[hand];
  if (!fingers || weight <= 0) {
    if (l) l->fingers->release(), l.reset();
    return;
  }
  // (fingers that are letting go of a thing are not these, though the two be shaped alike: a hand as wide open as it goes)
  if (!l || l->rate != 0 || !alike(l->fingers->fingers, *fingers)) {
    auto next = std::make_shared<HandGrip>(object.get(), hand, Fingers::closed, fingers);
    if (l) next->after(*l->fingers);
    l = Loose{next, 0, 0};
  }
  // (on their way back to the clip's they do not go by how the thing they let go of had them)
  if (weight < l->w) l->fingers->arrived();
  l->w = weight;
  l->rate = 0;
  // (shaped now, and not by the next `update`: a frame later the hand would be a frame behind the arm that takes it there)
  l->fingers->apply(smoothstep(0, 1, l->w));
}

Object3D* Figure::thing(const CarryId& id) {
  const auto* g = things.find(id);
  return g ? g->get() : nullptr;
}
List<Object3D*> Figure::thingsOut() {
  List<Object3D*> all;
  for (const auto& [id, g] : things) all.push_back(g.get());
  return all;
}

void Figure::stow(Object3D* what, const CarryId& id) {
  const Carry* at = carry.find(id);
  if (!at) throw Refused("This outfit has no carry point \"" + id + "\" (see flexoid.carry)");
  if (!what) return;
  const std::shared_ptr<Object3D> own = what->shared_from_this();
  for (const Hand h : SIDES) if (holding(h) == what) release(h);
  own->position.set(0, 0, 0);
  own->quaternion = Quat();
  at->node->add(own);
  // in a pocket or a bag it is out of sight
  if (at->inside && own->visible) {
    own->visible = false;
    said(what).stowed = true;
  }
}
void Figure::stow(Hand what, const CarryId& id) { stow(holding(what), id); }

void Figure::settleHands() {
  HandGrip* aid = aidGrip && !held[aidGrip->hand] ? aidGrip.get() : nullptr;
  for (const Hand hand : SIDES) {
    if (auto& h = held[hand]) {
      if (h->into || h->hangs || (h->grip && firmly[hand])) lay(hand);
      if (h->fingers) h->fingers->apply(arrived(*h));
    } else if (loose[hand]) loose[hand]->fingers->apply(smoothstep(0, 1, loose[hand]->w));
    else if (aid && aid->hand == hand) aid->apply();
  }
  settleWorn();
  for (const Hand hand : SIDES) if (held[hand] && saidBy(holding(hand)).strung) draw(hand);
}

void Figure::draw(Hand hand) {
  Object3D* thing = holding(hand);
  const Strung& s = *saidBy(thing).strung;
  const double far = s.on ? clamp((thing->worldToLocal(grips[other(hand)]->getWorldPosition()).z - s.nock[2]) / s.reach, 0, 1.2) : 0;
  for (const auto& c : thing->children) {
    if (Mesh* mesh = dynamic_cast<Mesh*>(c.get()); mesh && !mesh->morphTargetInfluences.empty()) mesh->morphTargetInfluences[0] = far;
    if (includes(s.with, saidBy(c.get()).channel)) c->visible = s.on;
  }
}

void Figure::gripAid(const Opt<Hand>& hand) {
  if (hand == (aidGrip ? Opt<Hand>(aidGrip->hand) : std::nullopt)) {
    if (aidGrip) aidGrip->refresh();
    return;
  }
  if (aidGrip) aidGrip->release();
  aidGrip = hand ? std::make_shared<HandGrip>(object.get(), *hand) : nullptr;
  settleHands();
}

// ---- what is shown ---------------------------------------------------------------

void Figure::placeBones() {
  for (const Bone b : BONES()) {
    Vec3 at = rig.joints[b];
    if (parentOf(b) != NO_BONE) at.sub(rig.joints[parentOf(b)]);
    bones[b]->position = at.multiplyScalar(rig.K);
  }
}

List<SkinnedMesh*> Figure::getMeshes(std::string_view owner) const {
  List<SkinnedMesh*> all;
  for (const auto& [key, mesh] : meshes) if (startsWith(key, Str(owner) + "_")) all.push_back(mesh.get());
  return all;
}

bool Figure::fit(const BodyParams& body) {
  const double real = naturalOf(style.shape);
  const RigKey key{body, real};
  if (rigKey == key) return false;
  rigKey = key;
  rig = buildRig(body, real);
  const auto& joints = rig.joints;
  const double K = rig.K;
  placeBones();  // (a running clip that is baked again for it takes over again)
  for (const Hand hand : SIDES) {
    Object3D* grip = grips[hand];
    const GripFrame frame = gripFrame(rig, hand);
    grip->position = frame.position;
    grip->quaternion = frame.quaternion;
    said(grip).closed = closedHand(rig, hand);
    said(grip).pinched = pinchedHand(rig, hand);
    // a thing held by a grasp is held by it again, with the hand this body has
    if (auto& h = held[hand]) {
      if (h->grip) {
        h->grip = std::make_shared<Grip>(gripOn(rig, hand, h->object.get(), h->grip->grasp, h->grip->spin, h->grip->roll, h->grip->lift));
        if (h->fingers) h->fingers->fingers = h->grip->fingers;
      }
      if (h->girth && h->fingers) h->fist = fistOn(rig, hand, *h->girth), h->fingers->fingers = h->fist->fingers;
      if (h->fingers) h->fingers->refresh();
    }
    if (aidGrip && aidGrip->hand == hand) aidGrip->refresh();
    if (held[hand]) lay(hand);
    if (loose[hand]) loose[hand]->fingers->release(), loose[hand].reset();
  }
  const Tube& skull = rig.tubes.head;
  Vec3 lips, normal;
  skull.surf(skull.tOf(rig.dims.chinY + FM * rig.dims.hh), PI / 2, lips, normal);
  mouthAt.set(0, (lips.y - joints[Head].y) * K, (lips.z + 0.004 - joints[Head].z) * K);
  for (const Bone b : BONES()) skeleton->boneInverses[b].makeTranslation(-joints[b].x * K, -joints[b].y * K, -joints[b].z * K);
  return true;
}

void Figure::show(Parked next, int of) {
  // the build shown so far stays at hand if it is another level of the character as it is now
  if (shown && data && shown->at != at && shown->rev == rev && of == rev) {
    Meshes off;
    for (const auto key : GAME_MESHES) {
      const auto* mesh = meshes.find(key);
      if (!mesh) continue;
      off[key] = *mesh;
      drop(key);
    }
    parked[shown->at] = {.data = data, .meshes = std::move(off), .baked = baked};
  }
  data = next.data;
  shown = Shown{of, at};
  gameStats = data->stats;
  setCarry(data->carry ? *data->carry : List<KeptData>());
  setEyes(data->beforeEye ? *data->beforeEye : V2{0, 0});
  if (next.meshes) {
    for (const auto key : GAME_MESHES) drop(key);
    for (const auto& [key, mesh] : *next.meshes) {
      object->add(mesh);
      meshes[key] = mesh;
    }
    baked = std::move(next.baked);
  } else {
    const auto built = game::meshesOf(data, next.share);
    place("game_opaque", built->opaque.geometry, built->opaque.material);
    if (built->glass) place("game_glass", built->glass->geometry, built->glass->material);
    else drop("game_glass");
    if (built->face) place("game_face", built->face->geometry, built->face->material);
    else drop("game_face");
    // the things that are out: `refreshThings`, which every build ends with, hangs them on their groups
    baked = built->things;
  }
  if (data->eye && live) live->eyeAt = Vec3(*data->eye);
  if (live) live->refresh();
}

void Figure::drop(std::string_view key) {
  const auto* mesh = meshes.find(key);
  if (!mesh) return;
  object->remove(mesh->get());
  std::erase_if(meshes, [&](const auto& m) { return m.first == key; });
}

bool Figure::setEyes(const V2& before) {
  const std::array<int, 2> now{toInt(round(before[0] * 1000)), toInt(round(before[1] * 1000))};
  if (now == eyes) return false;
  eyes = now;
  return true;
}

List<KeptData> Figure::setCarry(const List<KeptData>& list) {
  const double K = rig.K;
  List<CarryId> seen;
  List<KeptData> used;
  for (const KeptData& k : list) {
    // where two parts keep something at the same place, the first worn has it
    if (includes(seen, k.id)) continue;
    seen.push_back(k.id);
    const Carry* had = carry.find(k.id);
    const std::shared_ptr<Object3D> node = had ? had->node->shared_from_this() : std::make_shared<Object3D>();
    node->name = carryName(k.id);
    node->position = Vec3(k.at).sub(rig.joints[k.bone]).multiplyScalar(K);
    node->quaternion = Quat(k.q);
    Carry c;
    static_cast<CarryInfo&>(c) = {.id = k.id, .slot = k.slot, .holds = k.holds, .pull = {k.pull[0] * K, k.pull[1] * K, k.pull[2] * K}, .thing = k.thing, .filled = k.thing && k.filled, .inside = k.inside};
    said(node.get()).carry = static_cast<const CarryInfo&>(c);
    if (node->parent != bones[k.bone]) bones[k.bone]->add(node);
    c.node = node.get();
    c.bone = k.bone;
    carry[k.id] = std::move(c);
    used.push_back(k);
  }
  std::erase_if(carry, [&](const auto& c) {
    if (includes(seen, c.first)) return false;
    gone.push_back(c.second.node->removeFromParent());
    return true;
  });
  return used;
}

void Figure::refreshThings(const List<Str>* fresh) {
  for (const CarryId& id : List<CarryId>(out)) {
    const Carry* point = carry.find(id);
    const auto* had = things.find(id);
    std::shared_ptr<Group> g = had ? *had : nullptr;
    if (!point || !point->thing) {
      // what sat on the carry point went with it; what is in a hand or was put somewhere else is left there, the user's from now on
      std::erase(out, id);
      std::erase_if(things, [&](const auto& t) { return t.first == id; });
      if (g && g->parent && !g->parent->parent && isCarry(g->parent->name)) scrap(*g);
      continue;
    }
    if (!g) {
      g = std::make_shared<Group>();
      things[id] = g;
      point->node->add(g);
    }
    g->name = point->holds;
    if (g->children.empty() || !fresh || includes(*fresh, point->slot)) makeThing(id, *g);
  }
  gone.clear();
  tintThings();
}

bool Figure::makeThing(const CarryId& id, Group& g) {
  scrap(g, true);
  const Carry& at = carry.at(id);
  if (otherWay(id, at.slot)) said(&g).mirrored = true;
  else if (g.userData) g.userData->mirrored = false;
  const game::GameMesh* made = baked.find(id);
  if (!made) return false;
  auto mesh = std::make_shared<Mesh>(made->geometry, made->material);
  mesh->name = "thing_" + at.holds;
  mesh->castShadow = mesh->receiveShadow = true;
  g.add(mesh);
  return true;
}

bool Figure::otherWay(const CarryId& id, const Str& slot) const {
  const PartSelection* sel = parts.find(slot);
  const Carry* at = carry.find(id);
  return sel && at && includes(SLEEVED, at->holds) && (sel->mirror ? *sel->mirror : leftHanded);
}

void Figure::scrap(Group& g, bool keep) {
  g.clear();
  if (!keep) g.removeFromParent();
}

void Figure::place(const Str& key, std::shared_ptr<Geometry> geometry, std::shared_ptr<Material> material) {
  if (auto* had = meshes.find(key)) {
    SkinnedMesh& mesh = **had;
    mesh.geometry = std::move(geometry);
    mesh.material = std::move(material);
    // (face shapes are the geometry's own)
    mesh.morphTargetInfluences.clear();
    mesh.morphTargetDictionary.clear();
    mesh.updateMorphTargets();
    return;
  }
  auto mesh = std::make_shared<SkinnedMesh>(std::move(geometry), std::move(material));
  mesh->name = key;
  mesh->castShadow = mesh->receiveShadow = true;
  mesh->bind(skeleton, Mat4());
  object->add(mesh);
  meshes[key] = std::move(mesh);
}

Figure::Stats Figure::stats() const {
  Stats s;
  for (const auto& [key, m] : meshes) {
    s.triangles += int(m->geometry->index.size() / 3);
    s.vertices += m->geometry->count();
  }
  s.meshes = int(meshes.size());
  s.game = gameStats;
  return s;
}

}  // namespace fx
