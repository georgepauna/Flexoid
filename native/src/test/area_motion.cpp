// How a figure moves, where the other areas have only the clips as they are first baked: all that is said of a clip, the clips
// made otherwise and laid over each other, going, weight, the face and the bearing over time. Node's half, line for line the
// same and with the reasons, is native/test/motion.ts.
//   python native/port.py check motion --match '^clip ' --as NAME --jobs 2
#include "../Flexoid.h"
#include "../anim/clips.h"
#include "../anim/face.h"
#include "../anim/fit.h"
#include "../anim/layer.h"
#include "../anim/limits.h"
#include "../anim/motion.h"
#include "../anim/respond.h"
#include "../bearing.h"
#include "../limbs.h"
#include "../locomotion.h"
#include "../props/index.h"
#include "../three/scene.h"
#include "notes.h"

namespace fx::test {

namespace {
using namespace anim;

const Str PEOPLE[] = {"usual", "child", "elder"};
FlexoidConfig configOf(const Str& who) {
  FlexoidConfig config;
  if (who != "usual") config.age = who;
  return config;
}
const Rig& rigOf(const Str& who) {
  static std::map<Str, Rig> rigs;
  if (!rigs.count(who)) rigs[who] = Flexoid(configOf(who), {.faceResolution = 64}).rig;
  return rigs[who];
}

// ---- what is said of a clip ------------------------------------------------------------------------------------------------
/** All that a table says, a line each and by its path; what is false, empty or a function is left out. */
class Said {
  List<Str> lines;
  void at(const Str& p, double v) { lines.push_back(p + "=" + text(v)); }
  void at(const Str& p, bool v) { if (v) lines.push_back(p + "=yes"); }
  void at(const Str& p, const Str& v) { if (!v.empty()) lines.push_back(p + "=" + v); }
  void at(const Str& p, Hand v) { at(p, Str(letter(v))); }
  void at(const Str& p, Bone v) { at(p, boneName(v)); }
  /** What TypeScript does not say where it is nothing. */
  void some(const Str& p, double v) { if (v != 0) at(p, v); }
  template <class T, size_t N> void at(const Str& p, const std::array<T, N>& all) { for (size_t i = 0; i < N; i++) at(p + "." + std::to_string(i), all[i]); }
  template <class T> void at(const Str& p, const Opt<T>& v) { if (v) at(p, *v); }
  template <class T> void at(const Str& p, const List<T>& all) { for (size_t i = 0; i < all.size(); i++) at(p + "." + std::to_string(i), all[i]); }
  template <class T> void at(const Str& p, const PerHand<T>& both) { at(p + ".L", both.L), at(p + ".R", both.R); }
  void at(const Str& p, const HandUse& u) { at(p + ".thing", u.thing), at(p + ".grip", u.grip), at(p + ".from", u.from), at(p + ".to", u.to), at(p + ".mouth", u.mouth), at(p + ".prop", u.prop), at(p + ".also", u.also), at(p + ".hangs", u.hangs); }
  void at(const Str& p, const HandUses& u) { at(p + ".L", u.L), at(p + ".R", u.R); }
  void at(const Str& p, const SeatInfo& s) { at(p + ".on", s.on), at(p + ".thing", s.thing), at(p + ".wheel", s.wheel), at(p + ".desk", s.desk); }
  void at(const Str& p, const ClipPlace::Made& m) { at(p + ".tall", m.tall), at(p + ".across", m.across); }
  void at(const Str& p, const ClipPlace& c) {
    at(p + ".thing", c.thing), at(p + ".at", c.at), at(p + ".prop", c.prop), at(p + ".up", c.up), at(p + ".fwd", c.fwd), at(p + ".end", c.end), at(p + ".from", c.from), at(p + ".time", c.time);
    at(p + ".holds", c.holds), at(p + ".lets", c.lets), at(p + ".again", c.again), at(p + ".made", c.made), at(p + ".body", c.body), at(p + ".hand", c.hand), at(p + ".goes", c.goes);
  }
  void at(const Str& p, const ClipWhirl& w) { at(p + ".cord", w.cord), at(p + ".from", w.from), at(p + ".to", w.to), at(p + ".turns", w.turns), at(p + ".round", w.round), at(p + ".leaves", w.leaves); }
  void at(const Str& p, const ClipToss::Flight& f) { at(p + ".from", f.from), at(p + ".to", f.to), at(p + ".into", f.into), at(p + ".bounce", f.bounce), some(p + ".spin", f.spin); }
  void at(const Str& p, const ClipToss& t) { at(p + ".prop", t.prop), at(p + ".also", t.also), at(p + ".hand", t.hand), at(p + ".ways", t.ways); }
  void at(const Str& p, const ClipInfo::Borne& b) { at(p + ".prop", b.prop), at(p + ".bone", b.bone), at(p + ".spot", b.spot), at(p + ".at", b.at), at(p + ".up", b.up), at(p + ".fwd", b.fwd), at(p + ".hangs", b.hangs); }
  void at(const Str& p, const ClipMark& m) { at(p + ".t", m.t), at(p + ".kind", m.kind), at(p + ".bone", m.bone); }
  void at(const Str& p, const ClipTakes& o) { at(p + ".height", o.height), at(p + ".ahead", o.ahead); }
  void at(const Str& p, const BlowInfo& o) { at(p + ".free", o.free), at(p + ".reach", o.reach), at(p + ".arc", o.arc), at(p + ".by", o.by); }
  void at(const Str& p, const ClipOther& o) { at(p + ".clip", o.clip), at(p + ".left", o.left), at(p + ".ahead", o.ahead), at(p + ".yaw", o.yaw); }
  void at(const Str& p, const ClipCarry& c) { at(p + ".hand", c.hand), at(p + ".points", c.points), at(p + ".holds", c.holds), at(p + ".both", c.both); }
  void at(const Str& p, const GunWork& w) { at(p + ".prop", w.prop), at(p + ".hand", w.hand), at(p + ".part", w.part), at(p + ".keys", w.keys), at(p + ".held", w.held), at(p + ".gone", w.gone); }
  void at(const Str& p, const Workplace& w) { at(p + ".height", w.height), at(p + ".deep", w.deep), at(p + ".across", w.across), at(p + ".handle", w.handle), at(p + ".ahead", w.ahead), at(p + ".fire", w.fire); }
  void at(const Str& p, const FaceKey& k) { at(p + ".t", k.t), at(p + ".face", k.face), at(p + ".amount", k.amount), at(p + ".look", k.look), at(p + ".dart", k.dart), at(p + ".talk", k.talk), at(p + ".blink", k.blink), at(p + ".ease", k.ease); }
  void at(const Str& p, const FaceTrack& f) { at(p + ".keys", f.keys), at(p + ".rounds", f.rounds); }
  void at(const Str& p, const Response& r) { at(p + ".clip", r.clip), at(p + ".as", r.as), at(p + ".at", r.at), at(p + ".apart", r.apart), at(p + ".after", r.after), at(p + ".touch", r.touch), at(p + ".comes", r.comes); }
  void at(const Str& p, const ClipContacts::Sole& s) { at(p + ".heel", s.heel), at(p + ".ball", s.ball); }
  void at(const Str& p, const ClipContacts::Wheel& w) { at(p + ".at", w.at), at(p + ".radius", w.radius); }
  void at(const Str& p, const ClipContacts& c) { at(p + ".seat", c.seat), at(p + ".depth", c.depth), at(p + ".bounce", c.bounce), at(p + ".back", c.back), at(p + ".feet", c.feet), at(p + ".hands", c.hands), at(p + ".wheel", c.wheel), at(p + ".desk", c.desk), at(p + ".girth", c.girth); }
  void at(const Str& p, const TossWay& w) { at(p + ".from", w.from), at(p + ".to", w.to), at(p + ".into", w.into), at(p + ".bounce", w.bounce), some(p + ".spin", w.spin), at(p + ".a", w.a), at(p + ".b", w.b); }
  void at(const Str& p, const ClipInfo& i) {
    at(p + ".label", i.label), at(p + ".group", i.group), at(p + ".duration", i.duration), at(p + ".loop", i.loop), at(p + ".holds", i.holds), at(p + ".speed", i.speed), at(p + ".heading", i.heading), at(p + ".travels", i.travels), at(p + ".turn", i.turn), at(p + ".ends", i.ends), at(p + ".loops", i.loops), at(p + ".takes", i.takes), at(p + ".blow", i.blow), at(p + ".with", i.with), at(p + ".hands", i.hands);
    at(p + ".seat", i.seat), at(p + ".world", i.world), at(p + ".whirl", i.whirl), at(p + ".tossed", i.tossed), at(p + ".work", i.work), at(p + ".borne", i.borne), at(p + ".sized", i.sized), at(p + ".toEye", i.toEye), at(p + ".gesture", i.gesture), at(p + ".squares", i.squares), at(p + ".marks", i.marks), at(p + ".carry", i.carry);
    at(p + ".from", i.from), at(p + ".into", i.into), at(p + ".paced", i.paced), at(p + ".fine", i.fine), at(p + ".mirrored", i.mirrored), at(p + ".armed", i.armed), at(p + ".works", i.works), at(p + ".face", i.face), at(p + ".body", i.body);
  }
 public:
  template <class T> Said& say(const Str& path, const T& what) { return at(path, what), *this; }
  Str all() { std::sort(lines.begin(), lines.end()); return join(lines, "\n"); }
};
template <class T> Str said(const T& what) { return Said().say("", what).all(); }

template <class T> Log& orElse(Log& to, const Opt<T>& x, const char* other) { return x ? to << *x : to << other; }
void told(Notes& to, const Str& n) {
  const ClipInfo& info = CLIP_INFO().at(n);
  const FaceTrack& face = *info.face;
  Workplace fire;
  fire.height = 0.62, fire.ahead = 0.5, fire.fire = 0.6;
  to.say("info", said(info));
  to.say("responses", said(RESPONSES().at(n)));
  to.say("places", said(placesOf(n)));
  to.say("at", said(placesOf(n, &fire)));
  Log hands, moments;
  hands << isHanded(n) << swings(n);
  for (const Opt<Hand>& h : {itemHand(n), itemHand(n, true), mouthHand(n), actingHand(n, rigOf("child"))}) orElse(hands, h, "none");
  to.say("hands", hands);
  to.say("mirrored", said(mirrorFace(face)));
  for (int i = 0; i < 40; i++) {
    const FaceKey* k = faceAt(&face, (i / 39.0) * info.duration * face.rounds.value_or(1), i % 2 == 0);
    moments << (k ? int(k - face.keys.data()) : -1);
  }
  to.say("moments", moments);
}

// ---- clips made otherwise --------------------------------------------------------------------------------------------------
/** One of every kind: gaits, seats, tools, guns, what is thrown and what needs both hands. */
const List<Str> SOME{"Idle", "Walk", "Run", "Jump", "Sit", "Dance", "Wave", "Cheer", "Roll", "Stir", "Drink", "Juggle", "Dribble", "Drive", "Ride", "Write", "PocketTake", "DrawBack", "Salute", "SitGround", "Climb", "TPose", "Slice", "Hammer", "Spyglass", "Binoculars", "Sleep", "Hang", "Swim", "Punch", "AimRifle", "FirePistol", "Row", "Limp", "Crouch", "PourOut", "DriveCart", "HandsOnHips"};
void keys(Log& to, const AnimationClip& c) {
  to << c.name << c.duration;
  for (const KeyframeTrack& t : c.tracks) to << t.name << t.times.size() << t.times << t.values;
}
void baked(Notes& to, const Str& n) {
  const Rig &usual = rigOf("usual"), &child = rigOf("child");
  const auto put = [&](const char* key, const List<ClipPtr>& clips) {
    Log log;
    for (const ClipPtr& c : clips) keys(log, *c);
    to.say(key, log);
  };
  Workplace bench;
  bench.height = 0.7;
  const ClipPtr plain = bakeClip(n, usual);
  put("fit", {fitClip(plain, stanceOf(usual), stanceOf(child))});
  put("fitback", {fitClip(bakeClip(n, child, {.precision = 0}), stanceOf(child), stanceOf(usual))});
  put("calm", {bakeClip(n, usual, {.calm = 0.6})});
  put("calmest", {bakeClip(n, child, {.mirror = true, .calm = 1})});
  put("mirror", {bakeClip(n, usual, {.mirror = true, .swept = true})});
  put("eye", {bakeClip(n, usual, {.precision = 0, .beforeEye = {0.03, 0.05}})});
  put("cane", {bakeClip(n, usual, {.aid = aidOf(usual, {}, {})})});
  put("crutch", {bakeClip(n, child, {.mirror = true, .aid = aidOf(child, {}, {"crutch"}, true)})});
  put("staff", {bakeClip(n, usual, {.aid = aidOf(usual, {}, {"staff"})})});
  put("bench", {bakeClip(n, usual, {.work = bench})});
  put("upper", {upperBody(plain)});
  put("right", {upperBody(plain, "R")});
  put("lower", {lowerBody(plain)});
  put("halves", halvesOf(plain));
}
/** Where a clip touches what, what it throws and when: beside its turns, which are in the fingerprints. */
void touching(Notes& to, const Str& n) {
  const ClipPtr clip = bakeClip(n, rigOf("child"));
  const ClipData& u = *clip->userData;
  to.say("says", Said().say(".speed", u.speed).say(".contacts", u.contacts).say(".ways", u.ways).say(".marks", u.marks).all());
}
/** Gestures over a walk that begin, cross, wait and are let go. */
void gestures(Notes& to) {
  const auto root = std::make_shared<Group>();
  const auto part = [&](const Str& name) { const auto o = std::make_shared<Object3D>(); o->name = name; root->add(o); };
  for (const Bone b : BONES()) part(boneName(b));
  part(gripName(Hand::L)), part(gripName(Hand::R));
  AnimationMixer mixer(root.get());
  Gestures g(mixer);
  Named<ClipPtr> clip;
  for (const char* n : {"Walk", "Wave", "Salute", "Cheer", "Drink"}) clip[n] = bakeClip(n, rigOf("usual"));
  mixer.clipAction(clip["Walk"])->play();
  Log log;
  for (int i = 0; i < 260; i++) {
    if (i == 5) g.play(clip["Wave"], {.fade = 0.3});
    if (i == 30) g.play(clip["Salute"], {.part = "R", .hold = 0.8});
    if (i == 60) g.play(clip["Drink"], {.speed = 1.4, .part = "L"});
    if (i == 110) g.stop();
    if (i == 150) g.play(clip["Cheer"], {.fade = 0});
    if (i == 160) g.play(clip["Wave"], {.part = "head"});
    if (i == 200) g.stop(0.1, "head");
    if (i == 230) g.stop(0);
    g.update(1.0 / 45);
    mixer.update(1.0 / 45);
    const auto all = g.all();
    log << all.size();
    for (const auto& a : all) log << a.action->time << a.action->getEffectiveWeight();
    for (const auto& o : root->children) log << o->quaternion;
    if (i % 20 == 19) to.say(std::to_string(i + 1), log), log = {};
  }
}

// ---- weight and going ------------------------------------------------------------------------------------------------------
const Str WEIGHED[] = {"Walk", "Run", "Jump", "Idle", "Hit", "Sit", "Roundhouse", "Punch", "Climb", "Swim", "Cheer", "TPose"};
void weighed(Notes& to, const Str& who, const Str& n) {
  Flexoid f(configOf(who), {.faceResolution = 64});
  const ClipMotion m = clipMotion(f, n);
  const auto& w = m.worst;
  Log frames;
  frames << m.stands;
  for (const MotionFrame& x : m.frames) frames << x.t << x.com << x.v << x.a << x.down << x.off;
  to.say("frames", frames);
  to.say("worst", w.fall, w.push, w.side, w.air, w.airFall, w.off, w.offAt, w.turn, w.turnBone, w.turnAt);
  to.say("faults", weightFaults(f, n));
}
List<std::pair<Str, LocomotionOptions>> goings() {
  LocomotionOptions sprint, far, own;
  sprint.top = Top::sprint;
  far.blend = false, far.lean = 0;
  own.gaits = {"Sneak", "Limp", "Jog"}, own.idle = "Crouch", own.accel = INF;
  return {{"plain", {}}, {"sprint", sprint}, {"far", far}, {"own", own}};
}
/** And going any way, facing ahead. */
List<std::pair<Str, LocomotionOptions>> rounds() {
  LocomotionOptions round, far, own;
  round.top = Top::sprint, round.fit = true;
  far.blend = false;
  own.gaits = {"Sneak", "Limp", "Jog"};
  return {{"round", round}, {"roundFar", far}, {"roundOwn", own}};
}
void going(Notes& to, const Str& who, const LocomotionOptions& opts, bool round = false) {
  Flexoid f(configOf(who), {.faceResolution = 64});
  Locomotion go(f, opts);
  Log log;
  log << go.walk() << go.most();
  for (const Str& g : go.gaits()) log << g << go.speedOf(g);
  to.say("gaits", log), log = {};
  double want = 0;
  constexpr double WANTS[] = {1.2, 3, 0, 5, 9, 2, 0.7, 7, 0, 1.9, 4};
  for (int i = 0; i < 1500; i++) {
    if (i % 90 == 20) want = WANTS[(i / 90) % 11];
    if (round && i % 70 == 10) go.heading = std::array<double, 13>{0, 45, 80, -30, 100, 170, -100, -60, 135, 106, -180, 270, 97}[size_t(i / 70) % 13];
    if (i == 100 || i == 420) go.jump();
    if (i == 220) go.jump(1.1);
    if (i == 330) go.jump(0.05);
    if (i == 500 || i == 700) go.leap(6);
    if (i == 560 || i == 1200) go.roll();
    if (i == 640) go.stride = 0.7, go.trim = 0.9;
    if (i == 760) go.stride = 1, go.trim = 1;
    if (i == 900) go.jump(2.5);
    if (i == 1000) f.play("Wave"), go.reset();
    f.object->quaternion.setFromAxisAngle({0, 1, 0}, 0.4 * sin(i / 40.0));
    f.object->updateMatrixWorld(true);
    const auto at = go.leapIn();
    const double v = go.update(1.0 / 50, want, i > 1300);
    f.update(1.0 / 50);
    const auto& p = f.bearing().pull;
    if (round) log << go.way << f.bearing().steer;
    log << v << (go.clip.empty() ? Str("none") : go.clip) << go.airborne << go.flight << go.rise << go.busy() << p.ahead << p.aside;
    if (at) log << at->to << at->step << at->air << at->most;
    else log << "none";
    if (i % 5 == 0) {
      log << f.bones[Hips]->position;
      for (const Bone b : {Hips, LeftUpperLeg, RightLowerLeg, Chest, LeftUpperArm, RightHand, Head}) log << f.bones[b]->quaternion;
    }
    if (i % 50 == 49) to.say(std::to_string(i + 1), log), log = {};
  }
}

// ---- the face --------------------------------------------------------------------------------------------------------------
const List<Str> TEXTS{
  "Hello there, my old friend!", "(softly) I never said that. [pause] Well... did I?", "Ça va très bien, merci – à bientôt, señor Müller.", "\"Quick zebras, phantom judges & 42 boxes\" she sang; why?",
  "mmm… mama, papa — bubble", "", "...", "Straße, Øystein, Łódź, naïve façade, Žižek, ŒUVRE Æsir ß Þór đ", "The shepherd thought the ring was enough. Oh! Ooh, see the moon…", "AAAA eee iii ooo uuu yyy",
  "Привет, как дела? 你好 😀 hi", "that's it: well-known, week-end; no?\ttab and  double  spaces", "(unclosed bracket and [another one) here] too", "İstanbul IĞDIR ışık ÀÉÎÕÜ",
};
const Str LETTERS = "abcdefghijklmnopqrstuvwxyzaeiouaeioushchthphngooeeckwhqu      ,.;:!?-–—…0123456789'\"()[]éèêëàâäåãçñöøüûßæœłđþıİŞşČčžŽÁÓÚÝABCDEFGHIJKLMNOPQRSTUVWXYZЖя好😀\t";
void sounds(Log& to, const Str& text) {
  const Speech s = speechOf(text);
  to << s.length;
  for (const Sound& x : s.sounds) to << x.open << x.round << x.wide << x.len << x.shut;
}
void speech(Notes& to) {
  for (size_t i = 0; i < TEXTS.size(); i++) { Log log; sounds(log, TEXTS[i]), to.say("text" + std::to_string(i), log); }
  List<Str> letters;
  for (size_t i = 0; i < LETTERS.size();) {
    const auto c = static_cast<unsigned char>(LETTERS[i]);
    const size_t n = c < 0x80 ? 1 : c < 0xe0 ? 2 : c < 0xf0 ? 3 : 4;
    letters.push_back(LETTERS.substr(i, n)), i += n;
  }
  Rng r = rng(11);
  for (int i = 0; i < 40; i++) {
    Log log;
    for (int k = 0; k < 10; k++) {
      Str t;
      const int n = int(floor(r() * 40));
      for (int j = 0; j < n; j++) t += pick(r, letters);
      sounds(log, t);
    }
    to.say("letters" + std::to_string(i), log);
  }
}
/** A head with the shapes of a figure's, and nothing else. */
struct Skull {
  std::shared_ptr<Object3D> root = std::make_shared<Object3D>();
  std::shared_ptr<Joint> chest = std::make_shared<Joint>(), skull = std::make_shared<Joint>();
  std::shared_ptr<Mesh> face, eyes;
  Skull() {
    skull->name = "Head";
    root->add(chest), chest->add(skull);
    List<Str> of{"other"};
    of.insert(of.end(), EYE_SHAPES.begin(), EYE_SHAPES.end());
    face = mesh(List<Str>(HEAD_SHAPES.begin(), HEAD_SHAPES.end())), eyes = mesh(of);
  }
 private:
  std::shared_ptr<Mesh> mesh(const List<Str>& shapes) {
    const auto m = std::make_shared<Mesh>();
    for (size_t i = 0; i < shapes.size(); i++) m->morphTargetDictionary[shapes[i]] = int(i);
    m->morphTargetInfluences.assign(shapes.size(), 0);
    root->add(m);
    return m;
  }
};
void shown(Log& to, const Expression& e) { to << e.shown.mouth << e.shown.eyes << e.shown.look.x << e.shown.look.y; for (const double s : e.shown.shapes) to << s; }
using Each = Fn<void(Bearing& b, Expression& e, int i)>;
void carried(Notes& to, const Str& key, double seed, double wild, int steps, const Each& each);
void worn(Notes& to, const Str& n) {
  Log shapes;
  for (const double s : EXPRESSIONS().at(n)) shapes << s;
  to.say("shapes", shapes);
  for (const Side side : {Side::L, Side::R}) for (const double much : {1.0, 0.55}) {
    const Skull f;
    Expression e(f.root.get(), 5.0);
    Log log;
    e.side = side, e.face = n, e.amount = much, e.mood = much < 1 ? "smug" : "neutral";
    e.settle();
    shown(log, e), log << f.face->morphTargetInfluences << f.eyes->morphTargetInfluences;
    for (int i = 0; i < 40; i++) e.update(1.0 / 30), shown(log, e);
    to.say((side == Side::L ? "L" : "R") + text(much), log);
  }
  const auto& names = FACE_NAMES();
  const double seed = double(std::find(names.begin(), names.end(), n) - names.begin());
  for (const Side side : {Side::L, Side::R}) carried(to, side == Side::L ? "L" : "R", seed, side == Side::L ? 0.25 : 0.6, 90, [&](Bearing& b, Expression& e, int i) {
    if (i == 0) b.follow = true, e.side = side;
    if (i == 4) e.face = n;
    if (i == 75) e.face.reset();
    b.update(1.0 / 30, &e);
  });
}
constexpr double SEEDS[] = {0, 1, 2, 7, 42, 97.5, -3, 123456789, 2147483648, 4294967295, 1e12, 0.25};
void faced(Notes& to, int run) {
  Rng r = rng(400 + run);
  const Skull f;
  Expression e(f.root.get(), SEEDS[run % 12] + (run >= 12 ? run : 0));
  f.chest->position.set(0.1, 1.2, -0.05), f.chest->quaternion.setFromAxisAngle({0, 1, 0}, 0.4 * run), f.skull->position.set(0, 0.2, 0.02);
  if (run % 3 == 1) e.side = Side::R;
  // (each time a clip is begun it is another one)
  List<std::unique_ptr<int>> begun;
  ActedClip clip;
  double time = 0;
  bool loop = true;
  Log log;
  for (int i = 0; i < 600; i++) {
    const int what = int(floor(r() * 60));
    if (what == 0) e.face = pick(r, FACE_NAMES());
    else if (what == 1) e.face.reset();
    else if (what == 2) e.amount = r() * 1.3;
    else if (what == 3) e.mood = pick(r, FACE_NAMES());
    else if (what == 4) e.talking = !e.talking;
    else if (what == 5) { const Str& t = pick(r, TEXTS); if (comes(r, 0.5)) log << e.say(t, 2 * r() + 0.2); else log << e.say(t); }
    else if (what == 6) { const double x = 4 * r() - 2, y = 2 * r() + 0.2, z = 4 * r() - 1; const bool firm = comes(r, 0.5); e.lookAt(Vec3(x, y, z), firm); }
    else if (what == 7) e.lookAt({});
    else if (what == 8) e.blink();
    else if (what == 9) { const size_t s = size_t(floor(r() * FACE_SHAPE_COUNT)); e.shapes[s] = r(); }
    else if (what == 10) e.mouth = r();
    else if (what == 11) e.eyes = 0.5 * r();
    else if (what == 12) e.wandering = !e.wandering;
    else if (what == 13) e.glancing = !e.glancing;
    else if (what == 14) e.blinking = !e.blinking;
    else if (what == 15) e.look.x = 2 * r() - 1;
    else if (what == 16) e.side = e.side == Side::L ? Side::R : Side::L;
    else if (what == 17) e.acting = !e.acting;
    else if (what == 18) e.on = !e.on;
    else if (what == 19) e.settle();
    else if (what == 20) e.refresh();
    else if (what == 21) e.shapes[FaceShape::smile] = e.shapes[FaceShape::irisSmall] = 0;
    else if (what < 26) { const ClipInfo& info = CLIP_INFO().at(pick(r, CLIP_NAMES())); begun.push_back(std::make_unique<int>()), clip = {begun.back().get(), &*info.face, info.duration}, time = 0, loop = info.loop; }
    const double dt = what > 55 ? 0 : what > 53 ? 0.4 : 0.01 + 0.03 * r();
    if (clip.clip) {
      time += dt;
      if (time >= clip.duration) time = loop ? mod(time, clip.duration) : clip.duration;
      if (what == 30) e.act(clip, time, loop, 3.7);
      else e.act(clip, time, loop);
    } else if (what == 31) e.act({});
    e.update(dt);
    shown(log, e), log << e.speaking();
    if (i % 60 == 59) to.say(std::to_string(i + 1), log, f.face->morphTargetInfluences, f.eyes->morphTargetInfluences), log = {};
  }
}

// ---- the bearing -----------------------------------------------------------------------------------------------------------
constexpr std::pair<std::string_view, int> TREE[] = {{"Hips", -1}, {"Spine", 0}, {"Chest", 1}, {"Neck", 2}, {"Head", 3}, {"LeftShoulder", 2}, {"LeftUpperArm", 5}, {"LeftLowerArm", 6}, {"RightShoulder", 2}, {"RightUpperArm", 8}, {"RightLowerArm", 9}};
/** A bearing on bones that something else turns, step by step. A key for each 30 steps. */
void carried(Notes& to, const Str& key, double seed, double wild, int steps, const Each& each) {
  const auto root = std::make_shared<Object3D>();
  List<std::shared_ptr<Joint>> bones;
  root->position.set(0.3, 0.1, -2), root->quaternion.setFromAxisAngle(Vec3(0.1, 1, 0.05).normalize(), 0.7), root->scale.set(1.13, 1.13, 1.13);
  for (const auto& [name, of] : TREE) {
    const auto b = std::make_shared<Joint>();
    b->name = name, b->position.set(startsWith(name, "Left") ? 0.07 : startsWith(name, "Right") ? -0.07 : 0, 0.13, 0.01);
    (of < 0 ? *root : *bones[of]).add(b), bones.push_back(b);
  }
  Bearing b(root.get(), seed);
  Expression e(root.get(), 1.0);
  Log log;
  for (int i = 0; i < steps; i++) {
    const double t = 0.04 * i;
    if (i % 17 != 5) for (int k = 0; k < int(bones.size()); k++) bones[k]->quaternion.setFromAxisAngle(Vec3(sin(k + 1), cos(2 * k), sin(3 * k + 2)).normalize(), wild * sin(t * (0.7 + 0.1 * k) + k));
    root->updateMatrixWorld(true);
    each(b, e, i);
    log << b.shown.all();
    for (const auto& o : bones) log << o->quaternion << o->matrixWorld;
    if (i % 30 == 29) to.say(key + std::to_string(i + 1), log), log = {};
  }
}
void held(Notes& to, const Str& n) {
  to.say("posture", BEARINGS().at(n).all());
  carried(to, "", 3, 0.4, 30, [&](Bearing& b, Expression&, int i) {
    b.as = n, b.amount = 1.4;
    if (i == 10) b.side = Side::R;
    if (i) b.update(0.05);
    else b.settle();
  });
}
void borne(Notes& to, int run) {
  Rng r = rng(700 + run);
  limiting.on = run % 4 != 3;
  carried(to, "", run * 31.7 - 200, 0.1 + 0.03 * run, 300, [&](Bearing& b, Expression& e, int) {
    const int what = int(floor(r() * 40));
    if (what < 3) e.face = pick(r, FACE_NAMES());
    else if (what == 3) e.face.reset();
    else if (what == 4) e.amount = r() * 1.2;
    else if (what == 5) b.follow = !b.follow;
    else if (what == 6) b.as = pick(r, BEARING_NAMES());
    else if (what == 7) b.as.reset();
    else if (what == 8) b.amount = 2 * r();
    else if (what == 9) b.much = 1.5 * r();
    else if (what == 10) b.moving = !b.moving;
    else if (what == 11) b.on = !b.on;
    else if (what == 12) b.pull.ahead = 20 * r() - 8;
    else if (what == 13) b.pull.aside = 16 * r() - 8;
    else if (what == 14) b.pull.ahead = b.pull.aside = 0;
    else if (what == 15) e.side = e.side == Side::L ? Side::R : Side::L;
    else if (what == 16) b.refresh();
    else if (what == 17) b.settle(&e);
    if (what == 18) b.update(0.02);
    else b.update(what > 37 ? 0.5 : 0.01 + 0.03 * r(), &e);
  });
  limiting.on = true;
}

// ---- all of it -------------------------------------------------------------------------------------------------------------
template <class T> List<Str> namesOf(const Named<T>& all) { List<Str> names; for (const auto& [n, x] : all) names.push_back(n); return names; }
void tables(Notes& to) {
  to.say("clips", CLIP_NAMES()), to.say("armed", ARMED()), to.say("groups", CLIP_GROUPS()), to.say("heldup", HELD_UP());
  to.say("responses", namesOf(RESPONSES())), to.say("leads", LEADS()), to.say("faced", namesOf(FACES()));
  to.say("expressions", FACE_NAMES()), to.say("families", EXPRESSION_FAMILIES()), to.say("bearings", BEARING_NAMES());
  Log glances, body, onsets;
  for (const auto& [n, g] : GLANCES()) orElse(glances << n, g.look, "nowhere") << g.hold << g.dart << g.blinks;
  to.say("glances", glances);
  constexpr const char *MOTIONS[] = {"none", "tremble", "shiver", "chuckle", "laugh", "sob", "pant", "reel"}, *ONSETS[] = {"none", "sigh", "start", "nod", "huff"};
  for (const auto& [n, b] : BODY_LANGUAGE()) body << n << b.as << b.much << MOTIONS[int(b.move)] << ONSETS[int(b.onset)];
  to.say("body", body);
  for (int i = 1; i < 5; i++) onsets << ONSETS[i] << ONSET_LENGTH(Onset(i));
  to.say("onsets", onsets);
  to.say("rounds", refusal([] { ClipInfo i = CLIP_INFO().at("Walk"); i.loop = false, clipFace("Walk", i); }));
  to.say("mark", refusal([] { ClipInfo i = CLIP_INFO().at("Punch"); i.marks = {}, clipFace("Punch", i); }));
  const Skull f;
  const auto bare = std::make_shared<Object3D>();
  const auto other = std::make_shared<Mesh>();
  other->morphTargetDictionary["other"] = 0, other->morphTargetInfluences = {0}, bare->add(other);
  Log has;
  for (Object3D* o : {f.root.get(), static_cast<Object3D*>(f.chest.get()), static_cast<Object3D*>(f.eyes.get()), bare.get(), static_cast<Object3D*>(other.get())}) has << Expression::has(o);
  to.say("has", has);
  for (const Str& who : PEOPLE) {
    const Stance s = stanceOf(rigOf(who));
    to.say("stance-" + who, s.hips, s.leg, s.thigh, s.ankle, s.toes, s.hip, s.skeleton);
  }
}
}  // namespace

List<Job> area_motion() {
  List<Job> out;
  out.push_back(job("tables", tables));
  out.push_back(job("props", [](Notes& to) {
    for (const Str& p : props::PROP_IDS()) {
      Log log;
      for (const ClipHand& c : clipsOf(p)) log << c.clip << c.hand;
      to.say(p, log);
    }
  }));
  for (const Str& n : CLIP_NAMES()) out.push_back(job("clip " + n, [=](Notes& to) { told(to, n); }));
  for (const Str& n : SOME) out.push_back(job("baked " + n, [=](Notes& to) { baked(to, n); }));
  for (const auto& [n, info] : CLIP_INFO()) if (info.seat || !info.tossed.empty() || includes(SOME, n)) out.push_back(job("touching " + n, [name = n](Notes& to) { touching(to, name); }));
  out.push_back(job("gestures", gestures));
  for (const Str& who : PEOPLE) {
    for (const Str& n : WEIGHED) out.push_back(job("weight " + who + " " + n, [=](Notes& to) { weighed(to, who, n); }));
    for (const auto& way : goings()) out.push_back(job("going " + who + " " + way.first, [=](Notes& to) { going(to, who, way.second); }));
    for (const auto& way : rounds()) out.push_back(job("going " + who + " " + way.first, [=](Notes& to) { going(to, who, way.second, true); }));
  }
  out.push_back(job("speech", speech));
  for (const Str& n : FACE_NAMES()) out.push_back(job("expression " + n, [=](Notes& to) { worn(to, n); }));
  for (int run = 0; run < 36; run++) out.push_back(job("face " + std::to_string(run), [=](Notes& to) { faced(to, run); }));
  for (const Str& n : BEARING_NAMES()) out.push_back(job("held " + n, [=](Notes& to) { held(to, n); }));
  for (int run = 0; run < 24; run++) out.push_back(job("bearing " + std::to_string(run), [=](Notes& to) { borne(to, run); }));
  return out;
}

}  // namespace fx::test
