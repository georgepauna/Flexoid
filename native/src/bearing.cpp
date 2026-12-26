#include "bearing.h"

#include "anim/limits.h"
#include "three/scene.h"
#include "world/legs.h"

namespace fx {

using world::turnBone;

const Named<Posture>& BEARINGS() {
  static const Named<Posture> all = {
    /** As the clip has it. */
    {"easy", {}},
    /** The chest open, the chin a little up: glad of it. */
    {"open", {.nod = -3, .lean = -2, .hunch = -4}},
    /** Drawn up to full height: proud, defiant, above it. */
    {"tall", {.nod = -7, .lean = -6, .hunch = -7}},
    /** The face lifted: to the sky, to a laugh, to something greater. */
    {"lifted", {.nod = -14, .lean = -4, .hunch = -3}},
    /** Leaning in to someone. */
    {"forward", {.nod = -7, .lean = 10}},
    /** Leaning in to something small or far off. */
    {"peering", {.nod = -8, .tilt = 3, .lean = 14, .hunch = 5}},
    /** The head on one side. */
    {"cocked", {.nod = -1, .turn = 4, .tilt = 10}},
    /** The head turned off: somewhere else, or not wishing to be asked. */
    {"aside", {.nod = 4, .turn = 15, .tilt = 2}},
    /** The head turned off to the other side and the eyes left behind (`GLANCES` sends them to the face's own): a sidelong look. */
    {"askance", {.nod = 3, .turn = -17, .tilt = 4, .lean = -2}},
    /** Drawn back from it, the chin in. */
    {"back", {.nod = 6, .lean = -8, .hunch = -2}},
    /** Thrown back and half turned from it, the shoulders up. */
    {"recoil", {.nod = 6, .turn = 7, .lean = -13, .twist = 6, .shrug = 9}},
    /** The head down. */
    {"bowed", {.nod = 18, .lean = 4, .hunch = 4}},
    /** All of it let down: the back round, the head hanging. */
    {"slump", {.nod = 15, .lean = 13, .shrug = -3, .hunch = 9}},
    /** Let go a little: what a breath out leaves. */
    {"sag", {.nod = 7, .lean = 4, .shrug = -3, .hunch = 5}},
    /** Drawn in small, the shoulders up about the neck. */
    {"hunched", {.nod = 7, .lean = 6, .shrug = 12, .hunch = 9}},
    /** Set: the shoulders square, the chin down. */
    {"squared", {.nod = 4, .lean = 1, .hunch = -5}},
    /** Bearing down on someone, looking from under the brows. */
    {"looming", {.nod = 6, .lean = 12, .shrug = 5, .hunch = -3}},
    /** The shoulders up and the head over: who can say. */
    {"shrugged", {.nod = -2, .tilt = 8, .shrug = 14}},
    /** The head ducked and turned into a shoulder. */
    {"tucked", {.nod = 10, .turn = 9, .tilt = 6, .shrug = 5}},
    /** Turned from them, shoulder first. */
    {"away", {.nod = 6, .turn = 24, .tilt = -3, .twist = 9}},
  };
  return all;
}

const List<BearingName>& BEARING_NAMES() {
  static const List<BearingName> all = [] {
    List<BearingName> names;
    for (const auto& [name, posture] : BEARINGS()) names.push_back(name);
    return names;
  }();
  return all;
}

const Named<BodyLanguage>& BODY_LANGUAGE() {
  static constexpr Motion no = Motion::none;
  static constexpr struct { std::string_view face, as; double much = 1; Motion move = Motion::none; Onset onset = Onset::none; } rows[] = {
    {"neutral", "easy"},
    // at ease
    {"calm", "easy"}, {"content", "open", 0.5}, {"smile", "open", 0.6}, {"warm", "forward", 0.5}, {"fond", "cocked", 0.6}, {"tender", "cocked", 0.7},
    {"kind", "forward", 0.5}, {"grateful", "bowed", 0.4, no, Onset::nod}, {"polite", "open", 0.3, no, Onset::nod}, {"greet", "open", 1, no, Onset::nod},
    {"grin", "open", 0.8}, {"chuckle", "open", 0.7, Motion::chuckle}, {"laugh", "lifted", 0.8, Motion::laugh}, {"cheer", "lifted"}, {"delight", "lifted", 0.6},
    {"glee", "open", 1, Motion::chuckle}, {"eager", "forward"}, {"relish", "peering", 0.7}, {"hopeful", "forward", 0.6}, {"relieved", "sag", 0.8, no, Onset::sigh},
    {"flattered", "tucked", 0.5}, {"dreamy", "lifted", 0.5}, {"proud", "tall", 0.8}, {"triumph", "tall"}, {"smug", "tall", 0.6},
    // with a twist
    {"smirk", "cocked", 0.5}, {"amused", "cocked", 0.5}, {"wry", "cocked", 0.6}, {"rueful", "shrugged", 0.5}, {"dry", "back", 0.4}, {"deadpan", "easy"},
    {"stifle", "tucked", 0.5, Motion::chuckle}, {"sly", "askance", 0.7}, {"tease", "cocked", 0.8}, {"wink", "cocked", 0.7, no, Onset::nod},
    // a mind at work
    {"listen", "cocked", 0.5}, {"intent", "forward", 0.7}, {"interest", "forward", 0.6}, {"curious", "cocked", 0.8}, {"intrigued", "cocked", 0.7},
    {"thinking", "aside", 0.6}, {"ponder", "bowed", 0.4}, {"consider", "cocked", 0.6}, {"puzzled", "cocked"}, {"confused", "cocked", 0.9}, {"doubt", "back", 0.7},
    {"skeptic", "askance", 0.8}, {"recall", "lifted", 0.35}, {"realise", "tall", 0.5, no, Onset::start}, {"reading", "bowed", 0.6}, {"peer", "peering"},
    {"rote", "easy"}, {"blank", "easy"},
    // on guard
    {"wary", "back", 0.8}, {"guarded", "squared", 0.6}, {"suspicious", "askance"}, {"evasive", "aside"}, {"uneasy", "hunched", 0.4},
    {"nervous", "hunched", 0.6, Motion::tremble}, {"hesitant", "tucked", 0.5}, {"caught", "back", 0.5, no, Onset::start}, {"sheepish", "tucked", 0.9}, {"shy", "tucked"},
    {"abashed", "bowed", 0.7}, {"sorry", "bowed", 0.5}, {"guilty", "bowed", 0.8}, {"ashamed", "bowed"}, {"hush", "forward", 0.8},
    // low
    {"sad", "slump", 0.6}, {"wistful", "aside", 0.5}, {"letdown", "sag", 0.8, no, Onset::sigh}, {"hurt", "away", 0.5}, {"troubled", "bowed", 0.5},
    {"worried", "hunched", 0.3}, {"concern", "forward", 0.8}, {"pity", "cocked", 0.6}, {"plead", "forward"}, {"lost", "hunched", 0.4}, {"grief", "bowed"},
    {"brave", "squared", 0.4}, {"tearful", "bowed", 0.7, Motion::sob}, {"cry", "slump", 0.8, Motion::sob}, {"sob", "slump", 1, Motion::sob}, {"despair", "slump"},
    {"dread", "recoil", 0.4}, {"resigned", "sag", 1, no, Onset::sigh}, {"tired", "sag", 0.8}, {"weary", "slump", 0.8, no, Onset::sigh}, {"numb", "sag", 0.5},
    {"bored", "sag", 0.6}, {"pout", "tucked", 0.5}, {"sulk", "away"},
    // eyes shut
    {"asleep", "slump", 0.7}, {"peace", "lifted", 0.3}, {"out", "slump"}, {"yawn", "lifted", 0.7}, {"savour", "lifted", 0.4},
    // set and hot
    {"firm", "squared", 0.8, no, Onset::nod}, {"resolve", "squared"}, {"stern", "squared", 0.8}, {"focus", "forward", 0.5}, {"grim", "squared", 0.7},
    {"warn", "forward", 0.7}, {"reproach", "squared", 0.5}, {"blame", "looming", 0.6}, {"defiant", "tall"}, {"stubborn", "squared"},
    {"miffed", "tall", 0.6, no, Onset::huff}, {"indignant", "tall", 1, no, Onset::huff}, {"impatient", "cocked", 0.5, no, Onset::huff},
    {"fedup", "lifted", 0.5, no, Onset::sigh}, {"annoyed", "squared", 0.6}, {"bitter", "away", 0.5}, {"contempt", "tall", 0.7}, {"scorn", "tall", 0.8},
    {"disgust", "back"}, {"appalled", "recoil", 0.7}, {"glare", "looming", 0.7}, {"menace", "looming"}, {"seethe", "looming", 0.6, Motion::tremble},
    {"angry", "looming", 0.8}, {"snarl", "looming"}, {"rage", "looming", 1, Motion::tremble}, {"command", "forward", 0.6}, {"shout", "looming", 0.8},
    // taken aback
    {"oh", "back", 0.3}, {"surprise", "back", 0.7, no, Onset::start}, {"startled", "recoil", 0.8, no, Onset::start}, {"amazed", "open"},
    {"ravenous", "looming", 0.4},
    {"wonder", "lifted", 0.5}, {"awe", "lifted", 0.9}, {"disbelief", "back", 0.6}, {"stunned", "easy"}, {"shock", "recoil", 0.8, no, Onset::start},
    {"alarm", "tall", 0.6, no, Onset::start}, {"urgent", "forward"}, {"steady", "squared", 0.6, Motion::tremble}, {"fear", "recoil", 0.8, Motion::tremble},
    {"panic", "hunched", 0.8, Motion::tremble}, {"horror", "recoil"}, {"terror", "recoil", 1, Motion::tremble},
    // the body
    {"effort", "looming", 0.5}, {"strain", "looming", 0.8, Motion::tremble}, {"grit", "squared", 0.8}, {"puff", "sag", 0.5, Motion::pant}, {"breath", "sag", 0.4, Motion::pant},
    {"sigh", "sag", 0.8, no, Onset::sigh}, {"cold", "hunched", 1, Motion::shiver}, {"sleepy", "sag", 0.8}, {"dizzy", "sag", 0.5, Motion::reel}, {"ill", "slump", 0.6},
    {"sick", "bowed", 0.6}, {"sour", "back", 0.6},
    // struck
    {"wince", "hunched", 0.7}, {"pain", "hunched", 0.8}, {"dazed", "sag", 0.6, Motion::reel},
    // the mouth
    {"whistle", "easy"}, {"ooh", "forward", 0.4}, {"kiss", "forward", 0.6}, {"sip", "bowed", 0.3}, {"chew", "easy"}, {"bite", "forward", 0.3},
    {"sing", "lifted", 0.5}, {"call", "lifted", 0.7},
  };
  static const Named<BodyLanguage> all = [] {
    Named<BodyLanguage> b;
    for (const auto& r : rows) b.emplace_back(r.face, BodyLanguage{Str(r.as), r.much, r.move, r.onset});
    return b;
  }();
  return all;
}

namespace {

enum { NOD, TURN, TILT, LEAN, TWIST, SWAY, SHRUG, HUNCH };
using Eight = std::array<float, POSTURE_COUNT>;

/** A shake that does not repeat to the eye. */
double wob(double t, double hz, double ph) { return 0.6 * sin(6.2832 * hz * t + ph) + 0.4 * sin(6.2832 * hz * 1.73 * t + 2.3 * ph); }
double bump(double t, double len) { return t <= 0 || t >= len ? 0 : pow(sin((PI * t) / len), 2); }

/** What a motion adds at a time, degrees. */
void movingBy(Motion kind, double t, double w, Eight& o) {
  if (kind == Motion::tremble || kind == Motion::shiver) {
    const double k = kind == Motion::shiver ? 1.5 : 1;
    o[NOD] += 0.9 * k * w * wob(t, 9.2, 0);
    o[TILT] += 0.7 * k * w * wob(t, 10.4, 1);
    o[SHRUG] += 0.8 * k * w * wob(t, 8.3, 2);
    // (the cold comes in waves: the shoulders clench and let go)
    if (kind == Motion::shiver) o[SHRUG] += 2 * w * (0.5 + 0.5 * sin(2.2 * t));
  } else if (kind == Motion::laugh || kind == Motion::chuckle) {
    // in bursts: the head goes back with each and the chest shakes
    const double k = kind == Motion::laugh ? 1 : 0.45, round = kind == Motion::laugh ? 2.2 : 1.6, u = mod(t, round) / round;
    const double e = u < 0.7 ? sin((PI * u) / 0.7) : 0, bob = sin(6.2832 * 5 * t);
    o[LEAN] += k * w * e * (-3 + 1.6 * bob);
    o[NOD] += k * w * e * (-4 + 2.2 * bob);
    o[SHRUG] += 2.5 * k * w * e * max(0, bob);
  } else if (kind == Motion::sob) {
    // a breath caught, and let down
    const double u = mod(t, 1.3) / 1.3, held = u < 0.25 ? sin((PI * u) / 0.25) : 0, down = u < 0.25 ? 0 : sin((PI * (u - 0.25)) / 0.75);
    o[LEAN] += w * (-2.5 * held + 1.5 * down);
    o[SHRUG] += w * (4 * held + 0.5 * wob(t, 7, 1));
    o[NOD] += w * (-2 * held + 2 * down);
  } else if (kind == Motion::pant) {
    const double s = sin(6.2832 * 1.3 * t);
    o[LEAN] -= 1.5 * w * s;
    o[SHRUG] += 1.8 * w * max(0, s);
    o[NOD] += 0.8 * w * s;
  } else {
    // reeling: the head and the trunk go round slowly, never the same way twice
    o[SWAY] += 3 * w * sin(1.1 * t);
    o[LEAN] += 2 * w * sin(0.8 * t + 1);
    o[TILT] += 3 * w * sin(0.9 * t + 2);
    o[NOD] += 2 * w * sin(0.7 * t + 3);
  }
}

/** What a motion made once adds, so long after it began. */
void onsetting(Onset kind, double t, double w, Eight& o) {
  if (kind == Onset::sigh) {
    // a breath taken: the shoulders up; and let out: down past where they were
    const double up = smoothstep(0, 0.7, t) * (1 - smoothstep(0.8, 1.5, t)), down = smoothstep(0.8, 1.4, t) * (1 - smoothstep(1.5, 2.6, t));
    o[SHRUG] += w * (5 * up - 2 * down);
    o[LEAN] += w * (-3 * up + 2 * down);
    o[NOD] += w * (-2 * up + 3 * down);
  } else if (kind == Onset::start) {
    const double b = t < 0.07 ? max(0, t) / 0.07 : exp(-(t - 0.07) / 0.16);
    o[LEAN] -= 6 * w * b;
    o[SHRUG] += 7 * w * b;
    o[NOD] -= 3 * w * b;
  } else if (kind == Onset::nod) o[NOD] += 9 * w * bump(t, 0.65);
  else {
    const double b = bump(t, 0.6);
    o[LEAN] -= 3 * w * b;
    o[NOD] -= 6 * w * b;
    o[SHRUG] += 3 * w * b;
  }
}

/** How long a knock is seen, seconds. */
constexpr double JOLT = 0.7;
/** What a knock adds, so long after it. The head is counted from the chest: it is late by a twentieth of a second, and overshoots. */
void jolted(double t, double from, double much, double s, Eight& o) {
  const auto hit = [](double t) { return t <= 0 ? 0 : (t < 0.045 ? t / 0.045 : exp((0.045 - t) / 0.13)) * (1 - smoothstep(0.4, JOLT - 0.05, t)); };
  const double ahead = much * cos(from), left = much * sin(from), chest = hit(t), head = 6 * chest - 13 * hit(t - 0.05);
  o[LEAN] -= 9 * ahead * chest;
  o[SWAY] -= s * 9 * left * chest;
  // (one that does not come square to it takes the nearer shoulder along)
  o[TWIST] += s * 8 * much * sin(2 * from) * chest;
  o[NOD] += ahead * head;
  o[TILT] += s * left * head;
}

}  // namespace

double ONSET_LENGTH(Onset o) {
  switch (o) {
    case Onset::sigh: return 2.6;
    case Onset::start: return 0.9;
    case Onset::nod: return 0.65;
    case Onset::huff: return 0.6;
    case Onset::none: break;
  }
  return 0;
}

namespace {

constexpr std::array<std::string_view, 8> TRUNK = {"Spine", "Chest", "Neck", "Head", "LeftShoulder", "RightShoulder", "LeftUpperArm", "RightUpperArm"};
constexpr std::array<std::string_view, 3> GOES = {"Hips", "LeftUpperLeg", "RightUpperLeg"};

/** Two bones that make one joint, both turned here: brought back into what the joint does. */
void held(Joint* a, Joint* b, bool (*hold)(Quat& a, Quat& b)) {
  Quat qa = a->quaternion, qb = b->quaternion;
  if (!anim::limiting.on || !hold(qa, qb)) return;
  a->quaternion = qa;
  b->quaternion = qb;
  a->updateWorldMatrix(false, true);
}

}  // namespace

Bearing::Bearing(Object3D* root, double seed) : root(root) {
  // (two who tremble do not tremble together)
  t = mod(seed, 97) * 0.37;
  refresh();
}

void Bearing::refresh() {
  std::array<Joint*, 8> found{};
  std::array<Joint*, 3> under{};
  root->traverse([&](Object3D* o) {
    Joint* bone = dynamic_cast<Joint*>(o);
    if (!bone) return;
    for (size_t i = 0; i < TRUNK.size(); i++) if (!found[i] && o->name == TRUNK[i]) found[i] = bone;
    for (size_t i = 0; i < GOES.size(); i++) if (!under[i] && o->name == GOES[i]) under[i] = bone;
  });
  if (includes(found, nullptr)) found = {};
  // (what is known of a bone is known of it as long as it is the same one)
  for (size_t i = 0; i < found.size(); i++) if (found[i] != bones[i]) mine[i].reset();
  bones = found;
  if (includes(under, nullptr)) under = {};
  for (size_t i = 0; i < under.size(); i++) if (under[i] != legs[i]) going[i].reset();
  legs = under;
  steered = false;
  laid = false;
}

void Bearing::settle(const Expression* face) {
  update(0, face, true);
}

void Bearing::jolt(double from, double much) {
  if (!std::isfinite(from) || !std::isfinite(much)) throw Refused("a jolt comes from a side, in degrees, and is so hard");
  if (jolts.size() == 4) jolts.erase(jolts.begin());
  jolts.push_back({0, from * DEG, much});
}

void Bearing::update(double dt, const Expression* face, bool now) {
  if (!bones[0]) return;
  if (face) side = face->side;
  const Opt<FaceName> name = on && follow && face ? face->face : std::nullopt;
  const BodyLanguage* row = name ? &BODY_LANGUAGE().at(*name) : nullptr;
  const double w = row ? clamp(face->amount, 0, 1) * row->much * much : 0;
  if (name != of) of = name, since = 0;
  else since += dt;
  t += dt;
  const auto own = (on && as ? BEARINGS().at(*as) : Posture()).all(), lent = (row ? BEARINGS().at(row->as) : Posture()).all();
  const auto [ahead, aside] = pull;
  const double here = on ? 1 : 0, s = side == Side::R ? -1 : 1;
  double any = abs(steer) * here + square;
  for (int k = 0; k < POSTURE_COUNT; k++) {
    // (the head stays level over a trunk that leans to go)
    const double going = k == LEAN ? ahead : k == NOD ? -0.7 * ahead : k == SWAY ? s * aside : k == TILT ? -0.6 * s * aside : 0;
    goal[k] = static_cast<float>(own[k] * amount + lent[k] * w + going * here);
    if (now) at[k] = goal[k], vel[k] = 0;
    any += abs(double(goal[k])) + abs(double(at[k])) + abs(double(vel[k]));
  }
  // a body comes to a posture as a weight on a spring does: after the face, and settling rather than stopping
  for (double left = now ? 0 : min(dt, 0.25); left > 1e-6; left -= 1.0 / 60) {
    const double h = min(left, 1.0 / 60);
    for (int k = 0; k < POSTURE_COUNT; k++) {
      vel[k] += (64 * (double(goal[k]) - at[k]) - 12.5 * vel[k]) * h;
      at[k] += vel[k] * h;
    }
  }
  out = at;
  const bool moves = row && row->move != Motion::none;
  const double wish = moving && !now && moves ? w : 0;
  if (moves && wish != 0) move.kind = row->move;
  move.w = now ? 0 : move.w + (wish - move.w) * (1 - exp(-dt / 0.3));
  if (move.kind != Motion::none && move.w > 1e-3) movingBy(move.kind, t, move.w, out), any += 1;
  else if (wish == 0) move.kind = Motion::none;
  if (moving && !now && row && row->onset != Onset::none && since < ONSET_LENGTH(row->onset)) onsetting(row->onset, since, w, out), any += 1;
  for (Jolt& j : jolts) j.t += dt, jolted(j.t, j.from, j.much, s, out), any += 1;
  std::erase_if(jolts, [&](const Jolt& j) { return now || !(j.t < JOLT); });
  shown = {.nod = out[NOD], .turn = out[TURN], .tilt = out[TILT], .lean = out[LEAN], .twist = out[TWIST], .sway = out[SWAY], .shrug = out[SHRUG], .hunch = out[HUNCH]};
  if (any < 1e-4) {
    // nothing asked and nothing left of it: the bones are the clip's again
    if (laid) for (size_t i = 0; i < bones.size(); i++) back(static_cast<int>(i)), mine[i].reset();
    unsteer();
    laid = false;
    return;
  }
  lay(out);
}

void Bearing::back(int i) {
  // what the world laid on the bone comes off first
  world::clipsOwn(bones[i]);
  const Opt<Kept>& k = mine[i];
  if (k && bones[i]->quaternion.equals(k->ours)) bones[i]->quaternion = k->clip;
}

void Bearing::backLeg(int i) {
  world::clipsOwn(legs[i]);
  const Opt<Kept>& k = going[i];
  if (k && legs[i]->quaternion.equals(k->ours)) legs[i]->quaternion = k->clip;
}
void Bearing::unsteer() {
  if (steered) for (size_t i = 0; i < legs.size(); i++) backLeg(static_cast<int>(i)), going[i].reset();
  steered = false;
}

void Bearing::lay(const Eight& p) {
  const auto [spine, chest, neck, head, leftCollar, rightCollar, leftUpper, rightUpper] = bones;
  const auto& e = root->matrixWorld.elements;
  const double s = side == Side::R ? -1 : 1;
  std::array<Quat, 8> was;
  for (size_t i = 0; i < bones.size(); i++) back(static_cast<int>(i));
  for (size_t i = 0; i < bones.size(); i++) was[i] = bones[i]->quaternion;
  const Vec3 X = Vec3(e[0], e[1], e[2]).normalize(), Y = Vec3(e[4], e[5], e[6]).normalize(), Z = Vec3(e[8], e[9], e[10]).normalize();
  const auto about = [](const Vec3& axis, double degrees) { return Quat().setFromAxisAngle(axis, degrees * DEG); };
  // a turn in the body's own frame: so far about its up (to the left), so far over to its left, so far down in front
  const auto turned = [&](double yaw, double aside, double down) { return about(Y, yaw).multiply(about(Z, -aside)).multiply(about(X, down)); };
  // the legs another way than the clip has them, under a back that stays as it is
  const double turn = on && legs[0] ? steer : 0;
  if (turn != 0) {
    std::array<Quat, 3> had;
    for (size_t i = 0; i < legs.size(); i++) backLeg(static_cast<int>(i));
    for (size_t i = 0; i < legs.size(); i++) had[i] = legs[i]->quaternion;
    turnBone(legs[0], about(Y, 0.5 * turn));
    turnBone(spine, about(Y, -0.5 * turn));
    for (const int i : {1, 2}) turnBone(legs[i], about(Y, 0.5 * turn)), legs[i]->updateWorldMatrix(false, true);
    for (size_t i = 0; i < legs.size(); i++) going[i] = Kept{had[i], legs[i]->quaternion};
    steered = true;
  } else unsteer();
  // the trunk: the waist takes a little less of it than the chest
  spine->parent->updateWorldMatrix(true, false);
  spine->updateWorldMatrix(false, true);
  if (square != 0) {
    // (the way the hips face, but for what the back has made up for already, and as much of it taken out of the waist)
    const auto& m = spine->parent->matrixWorld.elements;
    const Vec3 f(m[8], m[9], m[10]);
    const double by = (0.5 * turn - atan2(f.dot(X), f.dot(Z)) / DEG) * square;
    turnBone(spine, turned(0.5 * by, 0, 0));
    turnBone(chest, turned(0.5 * by, 0, 0));
  }
  turnBone(spine, turned(0.45 * s * p[TWIST], 0.45 * s * p[SWAY], 0.45 * p[LEAN]));
  turnBone(chest, turned(0.55 * s * p[TWIST], 0.55 * s * p[SWAY], 0.55 * p[LEAN]));
  held(spine, chest, anim::clampSpine);
  // the shoulders: up and forward, each its own way round; the arm hangs on as it hung
  if (p[SHRUG] != 0 || p[HUNCH] != 0) {
    for (const bool right : {false, true}) {
      Joint *collar = right ? rightCollar : leftCollar, *upper = right ? rightUpper : leftUpper;
      const double way = right ? -1 : 1;
      const Quat hung = upper->getWorldQuaternion();
      turnBone(collar, about(Z, way * p[SHRUG]).multiply(about(Y, -way * p[HUNCH])));
      upper->quaternion = collar->getWorldQuaternion().invert().multiply(hung);
      Quat qc = collar->quaternion, qu = upper->quaternion;
      if (anim::limiting.on && anim::clampShoulder(right, qc, qu, 0)) collar->quaternion = qc, upper->quaternion = qu;
      collar->updateWorldMatrix(false, true);
    }
  }
  // the head: the neck takes the smaller part
  turnBone(neck, turned(0.4 * s * p[TURN], 0.4 * s * p[TILT], 0.4 * p[NOD]));
  turnBone(head, turned(0.6 * s * p[TURN], 0.6 * s * p[TILT], 0.6 * p[NOD]));
  held(neck, head, anim::clampNeck);
  for (size_t i = 0; i < bones.size(); i++) mine[i] = Kept{was[i], bones[i]->quaternion};
  laid = true;
}

}  // namespace fx
