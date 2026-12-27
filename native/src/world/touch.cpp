#include "touch.h"
#include "legs.h"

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

Vec3 bodySpot(const Flexoid& f, const BodySpot& spot) {
  if (isGrip(spot)) return f.grips[spot.on == "gripL" ? Hand::L : Hand::R]->getWorldPosition();
  const Tube& tube = f.rig.tubes[tubeOf(spot.on)];
  Vec3 p, n;
  tube.surf(spot.t, spot.round * DEG, p, n);
  p.addScaledVector(n, spot.off);
  Skin skin{};
  tube.skinAt(tube.sOf(spot.t), skin);
  Vec3 out;
  for (int i = 0; i < BONE_COUNT; i++) if (skin[i] != 0) out.addScaledVector(Vec3(p).sub(f.rig.joints[i]).multiplyScalar(f.rig.K).applyMatrix4(f.getBone(Bone(i))->matrixWorld), skin[i]);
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
      on[hand] = false;
      continue;
    }
    To& goes = to[hand];
    if (held[hand]) goes.at = bodySpot(*held[hand]->of, held[hand]->spot);
    else {
      const Touch& touch = *row.touch;
      goes.at = bodySpot(*other, flip ? mirrorSpot(touch.spot, other->rig) : touch.spot);
      handClear(who, hand);
      Vec3 own = who.grips[hand]->getWorldPosition();
      much *= 1 - smoothstep(NEAR, FAR, own.distanceTo(goes.at));
      if (touch.was) goes.at.add(own.sub(who.object->localToWorld(Vec3(flip ? -touch.was->x : touch.was->x, touch.was->y, touch.was->z))).clampLength(0, ABOUT));
    }
    goes.weight = much, any = on[hand] = true;
  }
  if (!any) return;
  // the arms first, and where they are too short the trunk goes along, towards what is out of reach
  double ahead = 0, left = 0, last = INFINITY, wasAhead = 0, wasLeft = 0;
  for (int pass = 0;; pass++) {
    Vec3 own;
    for (const Hand hand : {Hand::L, Hand::R}) {
      if (!on[hand]) continue;
      const To& goes = to[hand];
      shortBy[hand] = handTo(who, hand, goes.at, goes.weight);
      // (what a held hand comes to meet it by, the trunk has not to go)
      const double lacks = meets(hand) ? std::max(0.0, shortBy[hand] - held[hand]->meet) : shortBy[hand];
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
    if (!theirs || lacks < 1e-4) continue;
    // by as much as is missing, towards the hand that is held out
    const Held& h = *held[hand];
    Vec3 own = who.grips[hand]->getWorldPosition();
    const Vec3 was = h.of->grips[*theirs]->getWorldPosition();
    const double far = own.distanceTo(was), by = std::min(lacks, h.meet);
    if (far < 1e-6 || by <= 0) continue;
    handTo(*h.of, *theirs, own.sub(was).multiplyScalar(std::min(1.0, by / far)).add(was)), met[hand] = Met{h.of, *theirs};
    if (h.weight >= 1) shortBy[hand] = who.grips[hand]->getWorldPosition().distanceTo(h.of->grips[*theirs]->getWorldPosition());
    else shortBy[hand] = lacks - by;
  }
}
Opt<Hand> Toucher::meets(Hand hand) const {
  if (!held[hand]) return {};
  const Str& on = held[hand]->spot.on;
  return on == "gripL" ? Opt<Hand>(Hand::L) : on == "gripR" ? Opt<Hand>(Hand::R) : Opt<Hand>();
}
void Toucher::part() {
  for (const Hand hand : {Hand::L, Hand::R}) if (met[hand]) handEnd(*met[hand]->of, met[hand]->hand), met[hand] = {};
}

void Toucher::release() {
  held = {};
  part();
  for (const Hand hand : {Hand::L, Hand::R}) if (on[hand]) handEnd(who, hand), on[hand] = false;
  if (leant) leanTrunk(who, who.object, back, aside), leant = false;
}

}  // namespace fx::world
