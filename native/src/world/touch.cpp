#include "touch.h"
#include "legs.h"
#include "../hands.h"
#include "../hold.h"

namespace fx::world {

const Named<BodySpot>& BODY_SPOTS() {
  static const Named<BodySpot> all{
    {"hand", {"gripL"}},
    {"forearm", {"armL", 0.68, 60, 0.02}},
    {"upperArm", {"armL", 0.32, 60, 0.025}},
    {"shoulder", {"armL", 0.09, 80, 0.025}},
    {"chest", {"torso", 0.72, 70, 0.03}},
    {"belly", {"torso", 0.42, 90, 0.03}},
    {"back", {"torso", 0.72, -70, 0.03}},
    {"head", {"head", 0.86, 90, 0.03}},
    {"forehead", {"head", 0.81, 90, 0.028, 0.6}},
    {"cheek", {"head", 0.42, 35, 0.02}},
    {"thigh", {"legL", 0.28, 60, 0.03}},
    {"shin", {"legL", 0.68, 80, 0.02}},
  };
  return all;
}

namespace {
bool isGrip(const BodySpot& s) { return s.on == "gripL" || s.on == "gripR"; }
Str otherOf(const Str& on) {
  const char last = on.back();
  return last == 'L' || last == 'R' ? on.substr(0, on.size() - 1) + (last == 'L' ? "R" : "L") : on;
}
}  // namespace

BodySpot mirrorSpot(const BodySpot& spot, const Rig& rig) {
  BodySpot out = spot;
  out.on = otherOf(spot.on);
  if (isGrip(spot)) return out;
  const Tube& tube = rig.tubes[tubeOf(spot.on)];
  out.round = std::abs(tube.u.x) > 0.5 ? 180 - spot.round : std::abs(tube.v.x) > 0.5 ? -spot.round : spot.round;
  return out;
}
BodySpot spotOf(const Str& name, Hand side, const Rig& rig) {
  const BodySpot* spot = BODY_SPOTS().find(name);
  if (!spot) throw Refused("there is no spot \"" + name + "\" on a body");
  return side == Hand::R ? mirrorSpot(*spot, rig) : *spot;
}

Vec3 bodySpot(const Flexoid& f, const BodySpot& spot, Vec3* off) {
  if (isGrip(spot)) return f.grips[spot.on == "gripL" ? Hand::L : Hand::R]->getWorldPosition();
  const Tube& tube = f.rig.tubes[tubeOf(spot.on)];
  Vec3 p, n;
  tube.surf(spot.t, spot.round * DEG, p, n);
  p.addScaledVector(n, spot.off);
  Skin skin{};
  tube.skinAt(tube.sOf(spot.t), skin);
  Vec3 out;
  if (off) *off = {};
  for (int i = 0; i < BONE_COUNT; i++) {
    if (skin[i] == 0) continue;
    const Mat4& matrixWorld = f.getBone(Bone(i))->matrixWorld;
    out.addScaledVector(Vec3(p).sub(f.rig.joints[i]).multiplyScalar(f.rig.K).applyMatrix4(matrixWorld), skin[i]);
    if (off) off->addScaledVector(Vec3(n).transformDirection(matrixWorld), skin[i]);
  }
  if (off) off->normalize();
  return out;
}

namespace {
/** The hands of whoever helps somebody up, laid on them for as long as that goes on: the left one lower on the body than the right. */
List<Touch> tending(BodySpot low, BodySpot high, const Str& hand) {
  low.off = high.off = 0.05;
  return {
    {.hand = Hand::L, .spot = low, .from = 0.8, .to = 2.2, .was = Vec3(-0.25, 0.25, 0.47)},
    {.hand = Hand::R, .spot = high, .from = 0.8, .to = 2.2, .was = Vec3(-0.45, 0.205, 0.49)},
    {.hand = Hand::L, .spot = {hand}, .from = 2.6, .to = 3.85},
  };
}
}  // namespace

const Named<Named<List<Touch>>>& TOUCHES() {
  static const Named<Named<List<Touch>>> all = [] {
    constexpr Hand L = Hand::L, R = Hand::R;
    Named<Named<List<Touch>>> t;
    t["HelpUpGive"]["HelpUpTake"] = tending({"torso", 0.14, 60}, {"torso", 0.5, 60}, "gripL");
    t["HelpUpGive"]["HelpUpTakeFront"] = tending({"torso", 0.1, 228}, {"torso", 0.44, 232}, "gripR");
    t["HelpUpGive"]["HelpUpTakeSide"] = tending({"torso", 0.08, 160}, {"torso", 0.4, 160}, "gripR");
    t["ReviveGive"]["ReviveTake"] = {
      {.hand = L, .spot = {"torso", 0.54, 38, 0.05}, .from = 0.75, .to = 2.3, .was = Vec3(-0.2, 0.41, 0.48)},
      {.hand = R, .spot = {"torso", 0.72, 70, 0.065}, .from = 1.35, .to = 1.95},
      {.hand = L, .spot = {"gripL"}, .from = 2.75, .to = 4.3},
    };
    // (the collar, a fist either side of the neck)
    t["Drag"]["Dragged"] = {{.hand = L, .spot = {"torso", 0.87, 306, 0.025}}, {.hand = R, .spot = {"torso", 0.87, 234, 0.025}}};
    // (what the cord goes round: the wrists, one from either side, and the right hand on its way about them)
    t["BindHands"]["YieldBound"] = {
      {.hand = L, .spot = {"armR", 0.95, 150, 0.04}, .from = 1.45, .to = 3.3, .was = Vec3(-0.033, 0.588, 0.327)},
      {.hand = R, .spot = {"armL", 0.95, 150, 0.04}, .from = 1.45, .to = 3.3, .was = Vec3(0.014, 0.554, 0.382)},
    };
    // (a loaf is between the two: the hand comes under the other end of it)
    t["Take"]["Give"] = {{.hand = R, .spot = {"gripR"}, .from = 0.5, .to = 0.75, .by = Vec3(0.11, 0, 0.03), .ease = 0.3}};
    t["Handshake"]["Handshake"] = {{.hand = R, .spot = {"gripR"}, .from = 0.5, .to = 1.8, .clasp = 0.5, .ease = 0.35}};
    t["HighFive"]["HighFive"] = {{.hand = R, .spot = {"gripR"}, .from = 0.56, .to = 0.7, .clasp = 0.05, .ease = 0.16}};
    // (the near forearm held; a ring on the one wrist, and on the other)
    t["Cuff"]["Cuffed"] = {
      {.hand = L, .spot = {"armR", 0.88, 160, 0.045}, .from = 0.6, .to = 2.3},
      {.hand = R, .spot = {"armL", 0.94, 90, 0.05}, .from = 0.98, .to = 1.25, .was = Vec3(-0.077, 0.962, 0.589)},
      {.hand = R, .spot = {"armR", 0.94, 90, 0.05}, .from = 1.6, .to = 1.9, .was = Vec3(0.026, 0.94, 0.589)},
    };
    return t;
  }();
  return all;
}

namespace {
/** So far from where the clip has it a hand still goes for the other's body, and so far it no longer does: the two then do not stand as the clips are drawn for. */
constexpr double NEAR = 0.4, FAR = 0.65;
/** What the clip's hand does about its spot, at most. */
constexpr double ABOUT = 0.12;
/** The trunk goes along by so many degrees at most, found in so many goes; from the waist to the shoulders it is so long. */
constexpr double MOST = 25, TRUNK = 0.42;
constexpr int LEANS = 3;
/** A hand that is held comes so far to meet the one that holds it and does not reach it, metres: a tall one's arm ends above where a small one's hangs. */
constexpr double MEET = 0.35;

/** The grip point of a hand is so far out of its palm, metres of a body of 1.75 m: a palm that lies on a spot has it that much in the skin. */
constexpr double PALM = 0.034;
/** An arm from the shoulder to the grip point when it is straight, metres of the same body. */
constexpr double ARM = 0.635;
/** Two flat hands palm to palm have their grip points so far past each other, each on the other's side, and nearer to each other the more the fingers are closed, which are between the two; a palm on the back of a hand has its own so far off that one's. */
constexpr double PALMS(double curl) { return 0.03 - 0.08 * curl; }
constexpr double OVER = 0.032;
/** How far the fingers are closed that lie on a head or a trunk, and round an arm, a leg or a hand; and the thumb. */
constexpr double FLAT = 0.16, ROUND = 0.42, CLASP = 0.5, THUMB = 0.25;
/** The fingers of a hand that lies on something. */
const FingerTurns& laidHand(const Rig& rig, Hand hand, double curl) {
  struct Laid : std::map<std::pair<Hand, double>, FingerTurns> {};
  Laid& all = knownOf<Laid>(rig);
  const auto had = all.find({hand, curl});
  return had != all.end() ? had->second : all[{hand, curl}] = closedHand(rig, hand, curl, THUMB);
}
/** The turn of a hand whose back faces `back` and whose fingers go `along`, as nearly as that is square to it. */
Quat handTurn(Hand hand, const Vec3& back, const Vec3& along) {
  const Vec3 x = Vec3(along).addScaledVector(back, -along.dot(back)).normalize().multiplyScalar(hand == Hand::L ? 1 : -1);
  return Quat().setFromRotationMatrix(Mat4().makeBasis(x, back, Vec3().crossVectors(x, back)));
}
/** Which way the back of a hand, its fingers and its thumb are, as the hand is turned. */
Vec3 backOf(const Quat& q) { return Vec3(0, 1, 0).applyQuaternion(q); }
Vec3 fingersOf(const Quat& q, Hand hand) { return Vec3(hand == Hand::L ? 1 : -1, 0, 0).applyQuaternion(q); }
/** Which way somebody faces. */
Vec3 aheadOf(const Flexoid& f) { return Vec3(0, 0, 1).transformDirection(f.object->matrixWorld); }
Quat wristOf(const Flexoid& f, Hand hand) { return f.getBone(hand == Hand::L ? LeftHand : RightHand)->getWorldQuaternion(); }
/** Where the elbow of an arm is that holds a hand: behind it, and below one that is raised. Left to the solver it goes over from side to side as the arm swings by the body. */
Vec3 elbowAt(const Flexoid& f) { return Vec3(0, -1, -1.5).transformDirection(f.object->matrixWorld); }
Vec3 chestOf(const Flexoid& f) { return Vec3().setFromMatrixPosition(f.getBone(Chest)->matrixWorld); }
Vec3 shoulderOf(const Flexoid& f, Hand hand) { return Vec3().setFromMatrixPosition(f.getBone(hand == Hand::L ? LeftUpperArm : RightUpperArm)->matrixWorld); }
}  // namespace

List<Toucher::Now> Toucher::touches() const {
  List<Now> out;
  const auto mine = who.playing(), theirs = other ? other->playing() : std::nullopt;
  if (!mine || !theirs) return out;
  const Named<List<Touch>>* by = TOUCHES().find(*mine);
  const List<Touch>* rows = by ? by->find(*theirs) : nullptr;
  if (!rows) return out;
  const double t = who.clipTime();
  for (const Touch& touch : *rows) {
    const double come = touch.from ? smoothstep(*touch.from - touch.ease, *touch.from, t) : 1, go = touch.to ? smoothstep(*touch.to, *touch.to + touch.ease, t) : 0;
    out.push_back({&touch, come * (1 - go)});
  }
  return out;
}

void Toucher::update() {
  const List<Now> rows = weight > 0 ? touches() : List<Now>{};
  const bool flip = who.clipMirrored();
  who.object->updateWorldMatrix(true, false);
  if (!rows.empty()) other->object->updateWorldMatrix(true, true);
  for (const Hand hand : {Hand::L, Hand::R}) if (held[hand]) held[hand]->of->object->updateWorldMatrix(true, true);
  if (leant) leanTrunk(who, who.object, back, aside), leant = false;
  part();
  bool any = false;
  for (const Hand hand : {Hand::L, Hand::R}) {
    shortBy[hand] = 0;
    Now row;
    if (!held[hand]) for (const Now& r : rows) if ((flip ? r.touch->hand != hand : r.touch->hand == hand) && r.weight > row.weight) row = r;
    double much = held[hand] ? held[hand]->weight : row.weight * weight;
    if (much <= 0) {
      if (on[hand]) handEnd(who, hand);
      on[hand] = to[hand].turn = false;
      continue;
    }
    To& goes = to[hand];
    goes.turn = goes.theirs = false;
    now[hand] = held[hand];
    if (held[hand] && held[hand]->palm) handClear(who, hand), lay(hand, *held[hand]);
    else if (held[hand]) goes.at = bodySpot(*held[hand]->of, held[hand]->spot);
    else {
      const Touch& touch = *row.touch;
      goes.at = bodySpot(*other, flip ? mirrorSpot(touch.spot, other->rig) : touch.spot);
      handClear(who, hand);
      Vec3 own = who.grips[hand]->getWorldPosition();
      if (touch.clasp) {
        much *= 1 - smoothstep(2 * NEAR, 2 * FAR, own.distanceTo(goes.at));
        now[hand] = Held{flip ? mirrorSpot(touch.spot, other->rig) : touch.spot, much, other, MEET};
        lay(hand, *now[hand], touch.clasp);
        goes.weight = much, any = on[hand] = true;
        continue;
      }
      much *= 1 - smoothstep(NEAR, FAR, own.distanceTo(goes.at));
      if (touch.by) goes.at.add(Vec3(flip ? -touch.by->x : touch.by->x, touch.by->y, touch.by->z).multiplyScalar(who.rig.K).applyQuaternion(who.object->getWorldQuaternion()));
      if (touch.was) goes.at.add(own.sub(who.object->localToWorld(Vec3(flip ? -touch.was->x : touch.was->x, touch.was->y, touch.was->z))).clampLength(0, ABOUT));
    }
    goes.weight = much, any = on[hand] = true;
  }
  if (!any) return fingers();
  // the arms first, and where they are too short the trunk goes along, towards what is out of reach
  double ahead = 0, left = 0, last = INFINITY, wasAhead = 0, wasLeft = 0;
  for (int pass = 0;; pass++) {
    Vec3 own;
    for (const Hand hand : {Hand::L, Hand::R}) {
      if (!on[hand]) continue;
      const To& goes = to[hand];
      shortBy[hand] = goes.turn ? handTo(who, hand, goes.at, goes.weight, {.turn = goes.as, .pole = goes.theirs ? Opt<Vec3>(elbowAt(who)) : Opt<Vec3>(), .firm = false}) : handTo(who, hand, goes.at, goes.weight);
      // (what a held hand comes to meet it by, the trunk has not to go)
      const double lacks = meets(hand) ? std::max(0.0, shortBy[hand] - (goes.theirs ? goes.meet : now[hand]->meet)) : shortBy[hand];
      // (which way it is short: from the shoulder to the spot, along the floor)
      Vec3 from = Vec3().setFromMatrixPosition(who.getBone(hand == Hand::L ? LeftUpperArm : RightUpperArm)->matrixWorld), way = goes.at;
      who.object->worldToLocal(from), who.object->worldToLocal(way).sub(from).setY(0);
      if (way.lengthSq() > 1e-8) own.addScaledVector(way.normalize(), lacks);
    }
    const double much = own.length();
    if (much >= last) {
      // (a trunk that is as low as it goes takes the arms no nearer: as it was before)
      if (ahead == wasAhead && left == wasLeft) break;
      ahead = wasAhead, left = wasLeft, last = INFINITY, pass = LEANS - 1;
      leanTrunk(who, who.object, back - ahead, aside + left);
      continue;
    }
    if (pass >= LEANS || much < 0.004) break;
    last = much, wasAhead = ahead, wasLeft = left;
    const double more = much / (TRUNK * who.rig.K) / DEG;
    ahead += (own.z / much) * more, left += (own.x / much) * more;
    const double all = hypot(ahead, left);
    if (all > MOST) ahead *= MOST / all, left *= MOST / all;
    leanTrunk(who, who.object, back - ahead, aside + left), leant = true;
  }
  for (const Hand hand : {Hand::L, Hand::R}) {
    const Opt<Hand> theirs = meets(hand);
    const double lacks = shortBy[hand];
    To& goes = to[hand];
    if (!theirs || (lacks < 1e-4 && !goes.theirs)) continue;
    // by as much as is missing, towards the hand that is held out
    const Held& h = *now[hand];
    if (goes.theirs) {
      // (and turned to it: this one's place is a palm's thickness and its own from theirs)
      Vec3 at = who.grips[hand]->getWorldPosition().sub(goes.at).clampLength(0, std::min(lacks, goes.meet)).add(goes.stays);
      const Vec3 was = h.of->grips[*theirs]->getWorldPosition();
      at.sub(was).multiplyScalar(h.weight).add(was);
      const Quat turn = wristOf(*h.of, *theirs).slerp(goes.other, h.weight);
      Vec3 between = Vec3(goes.at).sub(goes.stays);
      handTo(*h.of, *theirs, at, 1, {.turn = turn, .pole = elbowAt(*h.of), .firm = false}), met[hand] = Met{h.of, *theirs};
      // (what that arm cannot do of it, for its length or its wrist, this one makes up for: the two hands keep their hold)
      const Vec3 there = h.of->grips[*theirs]->getWorldPosition();
      const Quat off = wristOf(*h.of, *theirs).multiply(Quat(turn).invert());
      between.applyQuaternion(off);
      if (there.distanceTo(at) > 0.002 || std::abs(off.w) < 0.9999) handTo(who, hand, Vec3(there).add(between), h.weight, {.turn = goes.as.premultiply(off), .pole = elbowAt(who), .firm = false});
      // (and once more with its hand as its wrist lets it be, where that has cost it some of the way)
      const Vec3 rest = h.of->grips[*theirs]->getWorldPosition().add(between);
      if (h.weight >= 1 && who.grips[hand]->getWorldPosition().distanceTo(rest) > 0.004) handTo(who, hand, rest, 1, {.turn = wristOf(who, hand), .pole = elbowAt(who), .firm = false});
      shortBy[hand] = h.weight >= 1 ? who.grips[hand]->getWorldPosition().sub(between).distanceTo(h.of->grips[*theirs]->getWorldPosition()) : std::max(0.0, lacks - goes.meet);
      continue;
    }
    Vec3 own = who.grips[hand]->getWorldPosition();
    const Vec3 was = h.of->grips[*theirs]->getWorldPosition();
    const double far = own.distanceTo(was), by = std::min(lacks, h.meet);
    if (far < 1e-6 || by <= 0) continue;
    handTo(*h.of, *theirs, own.sub(was).multiplyScalar(std::min(1.0, by / far)).add(was)), met[hand] = Met{h.of, *theirs};
    if (h.weight >= 1) shortBy[hand] = who.grips[hand]->getWorldPosition().distanceTo(h.of->grips[*theirs]->getWorldPosition());
    else shortBy[hand] = lacks - by;
  }
  fingers();
}
void Toucher::lay(Hand hand, Held& on, const Opt<double>& clasp) {
  To& goes = to[hand];
  const Flexoid& of = *on.of;
  const BodySpot& spot = on.spot;
  const Opt<Hand> theirs = meets(hand);
  const double K = who.rig.K;
  goes.turn = true;
  const Vec3 own = shoulderOf(who, hand), UP(0, 1, 0);
  if (!theirs) {
    Vec3 off;
    goes.at = bodySpot(of, spot, &off);
    Vec3 way = Vec3(goes.at).sub(own).normalize().addScaledVector(UP, 0.3);
    way.addScaledVector(off, -way.dot(off));
    const bool limb = spot.on != "torso" && spot.on != "head";
    const double across = spot.across.value_or(limb ? 0.85 : 0);
    if (across != 0) {
      // (round an arm or a leg, not along it)
      BodySpot above = spot, below = spot;
      above.t += 0.04, below.t -= 0.04;
      const Vec3 axis = bodySpot(of, above).sub(bodySpot(of, below)).normalize();
      way.addScaledVector(axis, -across * way.dot(axis));
    }
    if (way.lengthSq() < 1e-4) way = fingersOf(wristOf(who, hand), hand);
    goes.as = handTurn(hand, off, way), goes.curl = limb ? ROUND : FLAT;
    goes.at.addScaledVector(off, -PALM * K);
    return;
  }
  Vec3& grip = goes.at;
  grip = of.grips[*theirs]->getWorldPosition();
  const Quat mine = wristOf(who, hand), its = wristOf(of, *theirs);
  if (clasp) grip.lerp(who.grips[hand]->getWorldPosition(), 0.5);
  if (on.meet > 0) {
    // Palm to palm, each hand turned about as far as the other. `off` is where this palm faces: as the clips have the two, but for what
    // would have them reach past each other; where that says nothing (both palms face home) and side by side the taller one's faces back,
    // which a raised arm's cannot, and stays so however the two swing
    const Vec3 from = shoulderOf(of, *theirs), side = chestOf(of).sub(chestOf(who)).setY(0).normalize();
    Vec3 off = backOf(its).sub(backOf(mine));
    off.addScaledVector(side, -std::min(0.0, off.dot(side)));
    // Held hands swing little: where theirs hangs from its shoulder, the hold is nearer under it than the hand of one who walks alone
    const double beside = 1 - smoothstep(0.3, 0.8, std::max(std::abs(aheadOf(who).dot(side)), std::abs(aheadOf(of).dot(side))));
    const double none = 1 - std::min(1.0, off.length() / 2) * (1 - beside);
    off.multiplyScalar(1 - beside);
    const Vec3 ahead = aheadOf(of);
    const double hangs = beside * smoothstep(0.84, 0.93, grip.distanceTo(from) / (ARM * of.rig.K));
    const Vec3 clips = grip;
    grip.addScaledVector(ahead, -0.85 * hangs * Vec3(grip).sub(from).dot(ahead));
    // and it is where both arms get to: no further off than this one is long, and no nearer to their shoulder than an arm folds with ease
    grip.sub(own).clampLength(0, 0.97 * ARM * K).add(own).sub(from);
    const double most = 0.5 * ARM * of.rig.K, far = grip.dot(ahead), less = most * most - grip.lengthSq();
    if (less > 0) grip.addScaledVector(ahead, std::sqrt(far * far + less) - far).add(from).sub(own).clampLength(0, 0.97 * ARM * K).add(own);
    else grip.add(from);
    goes.meet = on.meet - grip.sub(clips).clampLength(0, on.meet).length(), grip.add(clips);
    Vec3 way = Vec3(grip).sub(own).normalize();
    const double back = of.rig.K > who.rig.K ? -none : none;
    off.addScaledVector(aheadOf(who).add(ahead), -0.5 * back).addScaledVector(UP, -0.35 * back).normalize();
    Vec3 axis = Vec3(grip).sub(from).normalize();
    // (two that hang side by side lie along each other: the fingers are between them, and would come out at the other's back)
    const double along = std::max(0.0, way.dot(axis));
    goes.curl = clasp.value_or(CLASP);
    goes.as = handTurn(hand, Vec3(off).negate(), way.addScaledVector(side, 0.8 - 0.5 * beside)), goes.other = handTurn(*theirs, off, axis.addScaledVector(side, 0.5 * beside - 0.8));
    goes.theirs = true, goes.stays = grip;
    grip.addScaledVector(off, (PALMS(goes.curl) - 0.024 * along) * K);
    return;
  }
  Vec3 way = Vec3(grip).sub(own).normalize();
  // a hand that lies still is taken from the side that faces the one who takes it, the fingers across it: the back of it, or the palm
  Vec3 off = backOf(its);
  const double faces = -way.dot(off);
  on.over = on.over ? faces > -0.25 : faces > 0.25;
  grip.addScaledVector(off, (on.over ? OVER : PALMS(CLASP)) * of.rig.K);
  if (!on.over) off.negate();
  const Vec3 axis = fingersOf(its, *theirs);
  way.addScaledVector(off, -way.dot(off)), way.addScaledVector(axis, -0.85 * way.dot(axis));
  if (way.lengthSq() < 1e-4) way = fingersOf(mine, hand);
  goes.as = handTurn(hand, off, way), goes.curl = CLASP;
}
void Toucher::fingers() {
  List<Met> last = std::move(shaped);
  shaped.clear();
  const auto lay = [&](Flexoid& of, Hand hand, double curl, double weight) { of.shape(hand, laidHand(of.rig, hand, curl), weight), shaped.push_back({&of, hand}); };
  for (const Hand hand : {Hand::L, Hand::R}) {
    const To& goes = to[hand];
    if (!on[hand] || !goes.turn) continue;
    lay(who, hand, goes.curl, goes.weight);
    if (goes.theirs && met[hand]) lay(*met[hand]->of, met[hand]->hand, goes.curl, goes.weight);
  }
  for (const Met& s : last) if (std::none_of(shaped.begin(), shaped.end(), [&](const Met& n) { return n.of == s.of && n.hand == s.hand; })) s.of->shape(s.hand, {});
}
bool Toucher::minds(const Flexoid* f) const {
  if (other == f) return true;
  for (const Hand hand : {Hand::L, Hand::R}) if ((held[hand] && held[hand]->of == f) || (now[hand] && now[hand]->of == f) || (met[hand] && met[hand]->of == f)) return true;
  return std::any_of(shaped.begin(), shaped.end(), [&](const Met& s) { return s.of == f; });
}
void Toucher::gone(const Flexoid* f) {
  if (!f) return;
  if (other == f) other = nullptr;
  for (const Hand hand : {Hand::L, Hand::R}) {
    if (held[hand] && held[hand]->of == f) held[hand] = {};
    if (now[hand] && now[hand]->of == f) now[hand] = {};
    if (met[hand] && met[hand]->of == f) met[hand] = {};
  }
  std::erase_if(shaped, [&](const Met& s) { return s.of == f; });
}
Opt<Hand> Toucher::meets(Hand hand) const {
  if (!now[hand]) return {};
  const Str& on = now[hand]->spot.on;
  return on == "gripL" ? Opt<Hand>(Hand::L) : on == "gripR" ? Opt<Hand>(Hand::R) : Opt<Hand>();
}
void Toucher::part() {
  for (const Hand hand : {Hand::L, Hand::R}) if (met[hand]) handEnd(*met[hand]->of, met[hand]->hand), met[hand] = {};
}

void Toucher::clear() {
  if (leant) leanTrunk(who, who.object, back, aside), leant = false;
  part();
  for (const Hand hand : {Hand::L, Hand::R}) if (on[hand]) handClear(who, hand);
}

void Toucher::release() {
  held = {};
  part();
  for (const Hand hand : {Hand::L, Hand::R}) if (on[hand]) handEnd(who, hand), on[hand] = false;
  fingers();
  if (leant) leanTrunk(who, who.object, back, aside), leant = false;
}

}  // namespace fx::world
