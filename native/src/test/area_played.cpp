// Somebody who is alive in a game: shown out of a build that was kept, near and far, changed while they walk, with things the
// clips ask for, with a build that somebody else makes, seen through their own eyes. Node's half, line for line the same and
// with the reasons, is native/test/played.ts; its head also says how each side's packs are given to the other.
//   python native/port.py check played --match '^levels ' --as NAME --jobs 2
#include <filesystem>
#include <fstream>
#include <thread>

#include "../Flexoid.h"
#include "../anim/clips.h"
#include "../anim/limits.h"
#include "../cord.h"
#include "../game/pack.h"
#include "../game/props.h"
#include "../game/serve.h"
#include "../handling.h"
#include "../host.h"
#include "../materials.h"
#include "../play.h"
#include "../props/index.h"
#include "../userdata.h"
#include "../works.h"
#include "../world/aim.h"
#include "../world/firstperson.h"
#include "../world/legs.h"
#include "notes.h"

namespace fx::test {

namespace {
using game::GameData;
using game::GameOptions;
using Kept = std::shared_ptr<const GameData>;
using Bytes = std::vector<uint8_t>;

/** Turned about its up. */
void face(Object3D& o, double by) { o.quaternion.set(0, sin(by / 2), 0, cos(by / 2)); }

// ---- who it is ------------------------------------------------------------------------------------------------------
const std::pair<const char*, const char*> PEOPLE[] = {
  {"guard", R"({"style":"realistic","detail":0.3,"parts":{"hair":"short","top":"gambeson","bottom":"hose","boots":"tall","glasses":"monocle","hip":"scabbard","hat":null}})"},
  {"sailor", R"({"detail":0.3,"missing":{"leg":"L","hand":"R"},"parts":{"hair":"ponytail","top":"tee","bottom":"shorts","boots":"sneakers","falseleg":"pegleg","falsehand":"hook","aid":"crutch","hip":"flashlight"}})"},
  {"lady", R"({"frame":"feminine","style":"semirealistic","detail":0.3,"parts":{"hair":"ponytail","top":"tee","bottom":"longskirt","boots":"tall","cape":"classic","neck":"amulet","glasses":"round","hip":"dagger"}})"},
  {"pupil", R"({"age":"child","leftHanded":true,"style":"cartoon","detail":0.3,"parts":{"hair":"pigtails","top":"hoodie","bottom":"shorts","boots":"sneakers","back":"backpack","belt":"gunbelt","glasses":"goggles"}})"},
};
const Str WHO[] = {"guard", "sailor", "lady", "pupil"};
FlexoidConfig config(const Str& who) {
  for (const auto& [name, json] : PEOPLE) if (who == name) return configOf(json);
  throw Refused("nobody of that name");
}
/** The same with lips of a colour nobody else has: a full build shows a face that was painted finer before where there is one, whoever it was painted for. */
FlexoidConfig lips(const Str& who, int nth) { FlexoidConfig c = config(who); c.colors = {{"mouth", "#a0404" + std::to_string(nth)}}; return c; }
/** The clips that take what they keep, and put it back. */
struct Draws { Str take, put; };
Draws drawsOf(const Str& who) {
  if (who == "guard") return {"DrawSword", "SheatheSword"};
  if (who == "sailor") return {"BeltTake", "BeltPut"};
  if (who == "lady") return {"DrawDagger", "SheatheDagger"};
  return {"DrawPistol", "HolsterPistol"};
}
GameOptions FAR(int lod = 3, int atlas = 256) { return {.lod = lod, .atlas = atlas, .detail = 0.3}; }
GameOptions armsOf(GameOptions g) { g.only = "arms"; return g; }
List<GameOptions> near_(const Str& who) { return {{.lod = 2, .atlas = who == "guard" ? 512 : 256, .detail = 0.3, .face = true}, FAR()}; }
GameData keptBuild(const Str& who) { return Flexoid::gameData(config(who), near_(who), {}, Flexoid::ALL_OUT, {"Walk", "Jump", drawsOf(who).take, drawsOf(who).put}); }
Kept keep(GameData d) { return std::make_shared<const GameData>(std::move(d)); }

// ---- how it is written down -----------------------------------------------------------------------------------------
const Str NOTHING[] = {"null", "false", "0", "\"\"", "[]", "{}"};
bool saysNothing(const Str& said) { return std::find(std::begin(NOTHING), std::end(NOTHING), said) != std::end(NOTHING); }
/** A pack as words: its fields in the order of the alphabet, and for an array what it is of, how long, and its hash. What says nothing is left out. */
struct Words {
  const Bytes& bytes;
  JsonValue head;
  size_t body;
  explicit Words(const Bytes& bytes) : bytes(bytes) {
    uint32_t length;
    std::memcpy(&length, bytes.data() + 8, 4);
    head = readJson(std::string_view(reinterpret_cast<const char*>(bytes.data()) + 12, length)), body = (size_t(12) + length + 3) & ~size_t(3);
  }
  Str of(const JsonValue& v, const Str& name = "") const {
    using Kind = JsonValue::Kind;
    if (v.kind == Kind::list) { List<Str> all; for (const JsonValue& x : v.list) all.push_back(of(x)); return "[" + join(all) + "]"; }
    if (v.kind != Kind::object) return inOrder(v);
    if (const JsonValue* of = v.find("$"); of && of->kind == Kind::string) {
      if (of->string == "n") return v.find("v")->string;
      const auto at = size_t(v.find("at")->number), n = size_t(v.find("n")->number);
      const size_t size = of->string == "u8" ? 1 : of->string == "u16" ? 2 : 4;
      return of->string + " " + stringify(v.find("n")->number) + " " + test::hash({Data(bytes.data() + body + at, n * size, 'B')});
    }
    List<std::pair<Str, Str>> all;
    for (const auto& [k, x] : v.fields) if (const Str said = of(x, k); !saysNothing(said)) all.push_back({k, said});
    // (the parts lie over each other as they stand)
    if (name != "parts") std::sort(all.begin(), all.end());
    List<Str> words;
    for (const auto& [k, x] : all) words.push_back(k + ":" + x);
    return "{" + join(words) + "}";
  }
};
/** Each field of a pack for itself, all arrays and all fields of a build that way. */
void sayPack(Notes& to, const Str& at, const Bytes& bytes) {
  const Words words(bytes);
  List<Str> keys;
  for (const auto& of : words.head.fields) keys.push_back(of.first);
  std::sort(keys.begin(), keys.end());
  for (const Str& k : keys) if (const Str said = words.of(*words.head.find(k), k); !saysNothing(said)) to.say(at + "." + k, said);
}
void sayBuild(Notes& to, const Str& at, const Figure& f) {
  if (f.gameBuild()) sayPack(to, at, game::packGame(*f.gameBuild()));
  else to.say(at, "no build");
}
/** A clip as a pack has it, with all it says of itself. */
Str clipWords(Flexoid& f, const Str& name) {
  GameData g;
  g.clips = f.clipData({name});
  const Bytes bytes = game::packGame(g);
  const Words words(bytes);
  return words.of(*words.head.find("clips"));
}

/** Everything under it as it stands: where each is, whether it is seen, and how far a face is in its shapes. */
Log stands(Object3D* o) {
  Log log;
  o->updateMatrixWorld(true);
  o->traverse([&](Object3D* x) { log << x->name << x->visible << x->matrixWorld; if (const auto* m = dynamic_cast<Mesh*>(x)) log << m->morphTargetInfluences; });
  return log;
}
Log stands(const std::shared_ptr<Object3D>& o) { return stands(o.get()); }
/** The places the outfit gives, what is kept there, and what the hands have. */
Log keeps(Figure& f) {
  Log log;
  for (const auto& of : f.carry) { const Carry& c = of.second; log << c.id << c.slot << c.holds << c.bone << c.pull << c.thing << c.filled << c.inside << c.node->matrixWorld; }
  // (`Flexoid::thing` would take it out)
  for (const auto& of : f.carry) {
    if (const Object3D* o = f.Figure::thing(of.first)) log << o->name << o->visible << (o->parent ? o->parent->name : "nowhere") << o->matrixWorld;
    else log << "not out";
  }
  for (const Hand h : SIDES) log << (f.holding(h) ? f.holding(h)->name : "nothing") << f.canHold(h) << (f.fromOf(h) ? f.fromOf(h)->name : "nowhere");
  return log;
}
/** What a mesh is made of. */
Log stuff(const Material& m, bool pictures) {
  Log log;
  log << m.name << m.color << m.roughness << m.metalness << m.emissive << m.emissiveIntensity << m.envMapIntensity << m.opacity << m.transparent << m.depthWrite << m.forceSinglePass << m.alphaTest << m.alphaToCoverage << m.vertexColors << m.doubleSide;
  if (!pictures) return log;
  for (const Texture& t : {m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap}) log << (t ? t->name : "no picture") << (t && t->width <= 128 ? test::hash({t->data}) : "");
  return log << m.normalScale;
}
List<Mesh*> meshesOf(Object3D* o) {
  List<Mesh*> all;
  o->traverse([&](Object3D* x) { if (auto* m = dynamic_cast<Mesh*>(x)) all.push_back(m); });
  return all;
}
/** All attributes of a geometry by their names, its index and its shapes. */
Str geometryOf(const Geometry& g) {
  Pieces p;
  geometry(p, g);
  for (const Morph& m : g.morphs) p.add(m.name).add(m.position);
  return p.hash();
}
/** What is worn, mesh by mesh, of a full build. */
Log worn(Flexoid& f) {
  Log log;
  for (const Mesh* m : meshesOf(f.object.get())) log << m->name << m->castShadow << m->receiveShadow << geometryOf(*m->geometry) << stuff(*m->material, true);
  return log;
}
/** The meshes of a game build as they were made of its arrays. */
Log drawn(Figure& f) {
  Log log;
  for (const Mesh* m : meshesOf(f.object.get())) {
    const Geometry& g = *m->geometry;
    log << m->name << m->castShadow << m->receiveShadow << g.position << g.normal << g.index;
    for (const Morph& s : g.morphs) log << s.name << s.position;
    if (g.boundingSphere) log << *g.boundingSphere;
    else log << "no sphere";
    log << stuff(*m->material, false);
  }
  return log;
}
Log statsOf(const Figure& f) {
  const Figure::Stats s = f.stats();
  Log log;
  log << s.triangles << s.vertices << s.meshes;
  if (s.game) log << s.game->triangles << s.game->from << s.game->hidden << s.game->worst << s.game->tile << s.game->things.value_or(0);
  else log << "no build";
  return log;
}
/** Goes on for so many frames, and says every fourth how it all stands. */
template <class F> void step(Notes& to, F& f, int n, const Str& what, const Fn<void(int)>& each = {}) {
  Log log;
  for (int i = 1; i <= n; i++) {
    f.update(1.0 / 30);
    if (each) each(i);
    if (i % 4 == 0 || i == n) log << stands(f.object) << keeps(f) << f.playing().value_or("nothing") << f.clipTime();
  }
  to.say(what, log);
}
/** The first place that keeps something, by its name (empty: none). */
CarryId keptAt(const Figure& f) {
  for (const auto& of : f.carry) if (of.second.thing) return of.first;
  return "";
}
PlayOptions atOnce_() { PlayOptions o; o.fade = 0; return o; }

// ---- 1. a build that was kept is shown again -------------------------------------------------------------------------------
/** A life in short: walks, leaps before the step is done, makes a face and speaks, waves, draws what is kept and puts it back, and is given it by hand. */
template <class F> void life(Notes& to, F& f, const Str& who, const Str& at) {
  constexpr bool whole = std::is_same_v<F, Flexoid>;
  using Options = std::conditional_t<whole, PlayOptions, PlayClipOptions>;
  Log marks;
  const auto go = [&](const Str& n, Opt<double> fade = {}, Opt<double> speed = {}, double from = 0) { Options o; o.fade = fade, o.speed = speed, o.at = from; f.play(n, o); };
  f.seed = 5, f.onMark = [&](const anim::ClipMark& m, const Str& clip) { marks << m.kind << m.bone << clip; };
  const auto say = [&](const Str& key, const auto&... what) { to.say(at + "-" + key, what...); };
  const auto on = [&](int n, const Str& key) { step(to, f, n, at + "-" + key); };
  Log levels;
  for (const game::GameSettings& l : f.levels()) levels << l.lod << l.atlas << l.face << l.triangles;
  { const Log first = stands(f.object), kept = keeps(f); const Vec3 eye = f.eyePoint(false); say("first", first, kept, eye, f.beforeEye(), f.mouthAt, f.level(), levels); }
  say("drawn", drawn(f), statsOf(f));
  go("Walk", 0), on(16, "walk");
  go("Jump", 0.25, 1.3), on(5, "cross");
  go("Walk", 0.2, {}, 0.3), on(5, "back");
  f.expression().face = "grin", f.expression().amount = 0.8, f.expression().say("Good morning to you all"), f.expression().lookAt(Vec3(0.6, 1.4, 2));
  on(12, "face");
  f.express("angry", {.amount = 0.7, .body = 1});
  GestureOptions quick;
  quick.fade = 0.1;
  if constexpr (whole) f.gesture("Wave", quick);
  on(16, "angry");
  f.express(std::nullopt), f.expression().lookAt(std::nullopt);
  if constexpr (whole) f.letGo(quick);
  go(drawsOf(who).take), on(44, "draw");
  f.setLevel(1), on(4, "far");
  go(drawsOf(who).put), on(52, "put");
  // and by hand, from the place it is kept at into either hand, and back
  const CarryId id = keptAt(f);
  if (Object3D* thing = id.empty() ? nullptr : f.thing(id)) for (const Hand h : SIDES) {
    f.hold(thing, h, {.ease = 0.15}), on(6, Str("hold") + letter(h));
    // (from now on it is a bar, and taken as one)
    f.regrip(h, std::make_shared<const Grip>(gripOn(f.rig, h, thing, graspsFor(handledAs(thing, HandledKind::bar), h).back())));
    Log grip;
    if (const auto g = f.gripOf(h)) grip << g->position << g->quaternion;
    else grip << "no grip" << "";
    { const Log now = stands(f.object); say(Str("regrip") + letter(h), now, keeps(f), grip); }
    if (h == Hand::L) f.stow(h, id);
    else { const auto let = f.release(h, 0.2); say("let-go", let ? let->name : "nothing"); }
    on(4, Str("after") + letter(h));
  }
  const auto cup = props::makeProp("cup");
  handledAs(cup.get(), HandledKind::cup);
  f.shape(Hand::L, gripOn(f.rig, Hand::L, cup.get(), graspsFor(cup.get(), Hand::L)[0]).open, 0.6), on(3, "shaped");
  f.setLevel(0), f.stop(), on(2, "stopped");
  f.resetPose(), say("rest", stands(f.object), marks);
  f.onMark = {};
}
/** One who can be anybody and one who is only shown, of the same build. (Of those who share it one is changed.) */
void twoOf(Notes& to, const Kept& data, const Str& who, bool share, const Str& at) {
  const auto one = Flexoid::fromGameData(data, {.share = share});
  const auto other = PlayFigure::fromGameData(data, share);
  // (who shares a build shows the same meshes of it, and who does not has his own)
  const auto of = [](Figure& f) { List<const Geometry*> all; for (const Mesh* m : meshesOf(f.object.get())) if (startsWith(m->name, "game_")) all.push_back(m->geometry.get()); return all; };
  const auto same = [&](Figure& a, Figure& b) { const auto x = of(a), y = of(b); Log log; for (size_t i = 0; i < x.size(); i++) log << (i < y.size() && x[i] == y[i]); return log; };
  to.say(at + "shares", same(*one, *other));
  Log clips;
  for (const Str& n : other->clipNames()) clips << (other->getClip(n, false) != nullptr) << (other->getClip(n, true) != nullptr);
  PlayClipOptions round;
  round.mirror = !other->getClip("Walk", true);
  const Str none = refusal([&] { other->play("Run"); }), way = refusal([&] { other->play("Walk", round); });
  to.say(at + "clips", other->clipNames(), clips, none, way);
  to.say(at + "kept", one->getClip("Walk")->tracks.size(), one->playing().value_or("nothing"), ordered(jsonOf(one->toJSON())), one->isLeftHanded(), one->getMissing() && one->getMissing()->hand ? letter(*one->getMissing()->hand) : "both", one->aid ? letter(one->aid->hand) : "no aid");
  life(to, *one, who, at + "whole"), life(to, *other, who, at + "light");
  if (!share) return;
  const auto third = PlayFigure::fromGameData(data, share);
  const Log before = drawn(*other);
  one->setPart("hat", "cowboy");
  to.say("changed", drawn(*one)), sayBuild(to, "other", *one);
  to.say("stays", before, drawn(*other), same(*third, *other));
}
void shown(Notes& to, const Str& who) {
  const Kept data = keep(game::unpackGame(game::packGame(keptBuild(who))));
  sayPack(to, "data", game::packGame(*data));
  for (const bool share : {false, true}) twoOf(to, data, who, share, share ? "shared-" : "");
}

// ---- 2. a pack of the other side's -----------------------------------------------------------------------------------------
const Str PACKS = "native/build-port/tmp/played";
void exchanged(Notes& to, const Str& who) {
  const bool things = who == "things";
  Bytes mine;
  if (things) {
    game::PropAsk cup, carbine;
    cup.id = "cup", cup.key = "redcup", cup.colors = {{"main", "#aa2211"}}, cup.hand = 0.8, cup.condition = "torn";
    carbine.id = "carbine", carbine.whole = true;
    List<game::PropAsk> asks = game::asked({"cup", "signshield", "saw"});
    asks.push_back(cup), asks.push_back(carbine), asks.push_back(game::asked({"lasso"})[0]);
    mine = game::packProps(game::propPackData(asks, {.atlas = 256}));
  } else mine = game::packGame(keptBuild(who));
  std::filesystem::create_directories(PACKS);
  std::ofstream(PACKS + "/" + who + ".cpp.pack", std::ios::binary).write(reinterpret_cast<const char*>(mine.data()), std::streamsize(mine.size()));
  Bytes theirs;
  if (std::ifstream in(PACKS + "/" + who + ".node.pack", std::ios::binary); in) theirs.assign(std::istreambuf_iterator<char>(in), {});
  const auto again = [&](const Bytes& b) { return things ? game::packProps(game::unpackProps(b)) : game::packGame(game::unpackGame(b)); };
  // (the bytes of both, so that a pack of another day is seen)
  to.say("node", theirs.empty() ? "the C++ has found no pack of Node" : test::hash({theirs})), to.say("cpp", test::hash({mine}));
  to.say("again", again(mine) == mine);
  sayPack(to, "mine", again(mine));
  if (theirs.empty()) return;
  sayPack(to, "theirs", again(theirs));
  if (things) {
    const game::PropPack pack(game::unpackProps(theirs));
    for (const Str& key : pack.keys()) {
      const auto g = pack.make(key);
      Log log = stands(g);
      for (const Mesh* m : meshesOf(g.get())) log << m->geometry->position << m->geometry->index;
      to.say(key, log);
    }
    return;
  }
  const auto live = [&](auto& f, const Str& at) {
    { const Log now = stands(f.object); to.say(at, now, keeps(f), drawn(f)); }
    { std::conditional_t<std::is_same_v<std::remove_cvref_t<decltype(f)>, Flexoid>, PlayOptions, PlayClipOptions> o; o.fade = 0; f.play("Walk", o); }
    step(to, f, 12, at + "-walk");
    f.play(drawsOf(who).take), step(to, f, 24, at + "-draw");
  };
  live(*Flexoid::fromGameData(keep(game::unpackGame(theirs))), "whole");
  live(*PlayFigure::fromGameData(keep(game::unpackGame(theirs))), "light");
}

// ---- 3. near and far, and changed ------------------------------------------------------------------------------------------
/** Levels that are built when they are first asked for (`made`), or were kept with the build. */
void levels(Notes& to, const Str& who, bool made) {
  const auto it = made ? std::make_unique<Flexoid>(config(who), FlexoidOptions{.game = near_(who)}) : Flexoid::fromGameData(keep(game::unpackGame(game::packGame(keptBuild(who)))), {.share = true});
  Flexoid& f = *it;
  const auto say = [&](const Str& key) { { const Log now = stands(f.object); to.say(key, now, keeps(f), f.level(), statsOf(f)); } sayBuild(to, key, f); };
  f.seed = 3;
  f.play(drawsOf(who).take, atOnce_()), f.expression().face = "grin";
  step(to, f, 20, "near");
  // with the thing in the hand to the other level, where it is made anew, and back
  f.setLevel(1), say("far"), step(to, f, 6, "far-on");
  f.setLevel(1), to.say("same", f.level());
  f.setLevel(0), say("near-again"), step(to, f, 6, "near-on");
  { const Str none = refusal([&] { f.setLevel(2); }); to.say("none", none, f.level()); }
  // changed near: far off is as he is now too
  f.setPart("hat", "cowboy"), f.setColor("hair", "#c23a2a");
  say("hat"), f.setLevel(1), say("hat-far"), step(to, f, 5, "hat-on");
  // the things given back to the costume, far off, and one taken out again near
  f.giveBack(), say("given-back");
  f.setLevel(0), say("given-back-near");
  if (const CarryId id = keptAt(f); !id.empty()) f.hold(f.thing(id), Hand::L), say("taken"), f.setLevel(1), step(to, f, 3, "taken-far"), f.giveBack(id), step(to, f, 3, "taken-back");
  f.setBody({{"height", f.getBody().height * 0.9}}), say("smaller");
}
/** Whatever changes one who is alive, in turns that go together. */
struct Change { const char* key; void (*make)(Flexoid& f); };
struct Changes { Str how; List<Change> of; Str build; List<Str> full; };
const List<Changes>& CHANGES() {
  static const List<Changes> all = {
    {"parts", {
      {"hat", [](Flexoid& f) { f.setPart("hat", "cowboy"); }}, {"off", [](Flexoid& f) { f.setPart("glasses", nullptr); }}, {"other", [](Flexoid& f) { f.setPart("top", PartSelection{.id = "shirt", .variant = "rolled", .colors = {{"main", "#336655"}}, .condition = "worn"}); }},
      {"emptied", [](Flexoid& f) { if (const PartSelection* had = f.getPart("hip")) { PartSelection p = *had; p.filled = false, f.setPart("hip", p); } else f.setPart("hip", "canteen"); }}, {"skirt", [](Flexoid& f) { f.setPart("bottom", "longskirt"); }}, {"no-such", [](Flexoid& f) { f.setPart("boots", "nothing of ours"); }},
    }, "sailor", {"pupil", "lady"}},
    {"colours", {
      {"part", [](Flexoid& f) { f.setPartColor("top", "main", "#7a2f2f"); }}, {"bare-slot", [](Flexoid& f) { f.setPartColor("arms", "main", "#7a2f2f"); }}, {"skin", [](Flexoid& f) { f.setColor("skin", "#8a5a3a"); }}, {"hair", [](Flexoid& f) { f.setColor("hair", "#c23a2a"); }}, {"brows", [](Flexoid& f) { f.setColor("brows", "#101010"); }},
      {"brows-back", [](Flexoid& f) { f.setColor("brows", std::nullopt); }}, {"nails", [](Flexoid& f) { f.setColor("nails", "#aa1133"); }}, {"nails-back", [](Flexoid& f) { f.setColor("nails", std::nullopt); }}, {"eyes", [](Flexoid& f) { f.setColor("eyes", "#2a7a3a"), f.setColor("mouth", "#aa3344"); }}, {"kept", [](Flexoid& f) { for (const char* s : {"hip", "belt"}) f.setPartColor(s, "main", "#205080"), f.setPartColor(s, "metal", "#c0a040"); }},
    }, "lady", {"guard", "pupil"}},
    {"wear", {
      {"torn", [](Flexoid& f) { f.setCondition("torn"); }}, {"one", [](Flexoid& f) { f.setCondition("pristine", "top"); }}, {"one-back", [](Flexoid& f) { f.setCondition(std::nullopt, "top"); }}, {"none", [](Flexoid& f) { f.setCondition("worn", "arms"); }}, {"whole", [](Flexoid& f) { f.setCondition(std::nullopt); }}, {"finer", [](Flexoid& f) { f.setDetail(0.8); }},
    }, "pupil", {"sailor"}},
    {"body", {
      {"taller", [](Flexoid& f) { f.setBody({{"height", 1.9}, {"belly", 0.6}}); }}, {"elder", [](Flexoid& f) { f.setPerson({.age = "elder", .build = "slight"}); }}, {"wide", [](Flexoid& f) { f.setCaricature(true), f.setBody({{"noseSize", 2.4}}); }}, {"usual", [](Flexoid& f) { f.setCaricature(false); }}, {"face", [](Flexoid& f) { f.setFace({.stubble = "heavy", .lines = "aged"}); }},
    }, "sailor", {"lady"}},
    {"style", {
      {"cartoon", [](Flexoid& f) { f.setStyle("cartoon"); }}, {"between", [](Flexoid& f) { f.setStyle(SomeStyle{.shape = 0.2, .surface = 0.35, .lines = 0.1, .motion = 0}); }}, {"real", [](Flexoid& f) { f.setStyle("realistic"); }}, {"inked", [](Flexoid& f) { f.setStyle("inked"); }},
    }, "lady", {"pupil"}},
    {"sides", {
      {"left", [](Flexoid& f) { f.setLeftHanded(!f.isLeftHanded()); }}, {"no-hand", [](Flexoid& f) { f.setPart("falsehand", nullptr), f.setMissing(Missing{.hand = Hand::L}); }}, {"no-leg", [](Flexoid& f) { f.setMissing(Missing{.leg = Hand::R, .legAt = "thigh"}); }}, {"pegleg", [](Flexoid& f) { f.setPart("falseleg", "pegleg"), f.setPart("aid", PartSelection{.id = "cane", .mirror = true}); }}, {"whole", [](Flexoid& f) { f.setPart("aid", nullptr), f.setMissing(std::nullopt); }}, {"all-new", [](Flexoid& f) { f.setConfig(lips("pupil", f.gameBuild() ? 0 : 7)); }},
    }, "pupil", {"sailor", "lady"}},
  };
  return all;
}
void changed(Notes& to, const Str& who, const Changes& how, bool full) {
  Flexoid f(full ? lips(who, 1 + int(&how - CHANGES().data())) : config(who), full ? FlexoidOptions{.faceResolution = 64} : FlexoidOptions{.game = {FAR(), armsOf(FAR())}});
  f.seed = 7;
  GestureOptions once;
  once.fade = 0;
  const ActionPtr walk = f.play("Walk", atOnce_()), wave = f.gesture("Wave", once);
  const CarryId id = keptAt(f);
  f.expression().face = "grin";
  if (!id.empty()) f.hold(f.thing(id), Hand::L);
  step(to, f, 8, "before");
  for (const auto& [name, change] : how.of) {
    const Str key = name;
    change(f);
    Log now = stands(f.object);
    now << keeps(f) << statsOf(f) << f.beforeEye() << ordered(jsonOf(f.toJSON()));
    for (const char* k : {"skin", "hair", "eyes", "brows", "mouth", "nails"}) now << f.getColor(k);
    to.say(key, now);
    if (full) to.say(key + "-worn", worn(f));
    else sayBuild(to, key, f);
    step(to, f, 3, key + "-on");
    const ActionPtr a = f.renewed(walk), b = f.renewed(wave);
    to.say(key + "-goes-on", a->time, a->getClip()->duration, a->isRunning(), b->time, b->getClip()->duration, b->isRunning(), f.gestures());
  }
  // (from far off, or from within, he is as he is by now)
  if (!full) f.setLevel(1), sayBuild(to, "arms", f), step(to, f, 3, "arms-on");
}
/** What changes the clips of one who is alive: the place the work is done at, the gun, somebody else's clips, several at once. */
void clipsChanged(Notes& to, const Str& who) {
  FlexoidConfig elder;
  elder.age = "elder", elder.detail = 0.3, elder.body = {{"height", 1.7}};
  Flexoid of(elder, {.faceResolution = 32}), f(config(who), {.faceResolution = 32});
  const auto clip = [&](const Str& n) { const ClipPtr c = f.getClip(n); Log log; log << c->duration; for (const KeyframeTrack& t : c->tracks) log << t.name << t.times << t.values; return log; };
  f.seed = 7;
  f.play("Stir", atOnce_()), step(to, f, 6, "stir");
  f.workAt("Stir", anim::Workplace{.height = 0.4, .ahead = 0.5}), to.say("low", f.workOf("Stir")->height, clip("Stir")), step(to, f, 6, "low-on");
  f.workAt("Stir", anim::Workplace{.height = 0.4, .ahead = 0.5}), f.workAt("Stir", std::nullopt), to.say("usual", f.workOf("Stir").has_value(), clip("Stir")), step(to, f, 3, "usual-on");
  f.play("AimGun", atOnce_()), f.armed("sidearm"), to.say("sidearm", f.workOf("AimGun")->gun, clip("AimGun")), step(to, f, 3, "sidearm-on");
  f.armed(""), to.say("unarmed", f.workOf("AimGun").has_value(), clip("AimGun"));
  GestureOptions once;
  once.fade = 0;
  f.play("Walk", atOnce_()), f.gesture("Nod", once), step(to, f, 7, "walk");
  f.clipsFrom(of.asSource()), to.say("lent", clip("Walk"), clip("Wave"), clip("Run")), step(to, f, 5, "lent-on");
  f.clipsFrom(nullptr), to.say("own", clip("Walk")), step(to, f, 3, "own-on");
  step(to, f, 12, "mixed", [&](int i) { f.mix({{.name = "Walk", .weight = 12.0 - i, .time = i / 30.0}, {.name = "Run", .weight = double(i), .time = i / 40.0}, {.name = "Sneak", .weight = 2, .time = i / 30.0}}, 0.1); });
  f.setBody({{"height", 1.5}}), step(to, f, 4, "mixed-smaller");
  f.play("Idle"), step(to, f, 8, "unmixed");
  const auto sits = f.contacts("Sit");
  to.say("sits", sits->seat, f.contacts("Walk").has_value());
}
/** Goes on until it is there. */
template <class T> const Later<T>& waited(const Later<T>& l) { while (!l.done()) turn(), std::this_thread::yield(); return l; }
/** A face that is painted finer while somebody waits, or is another by then. */
void refined(Notes& to) {
  Flexoid f(lips("lady", 9), {.faceResolution = 64});
  const Later<bool> finer = f.refineFace(96, INF);
  { const Opt<bool> there = waited(finer).value(); to.say("finer", there, worn(f)); }
  const Later<bool> never = f.refineFace(128, 0), again = f.refineFace(112, 0);
  f.setColor("skin", "#8a5a3a");
  { const Opt<bool> one = waited(never).value(), other = waited(again).value(); to.say("dropped", one, other, worn(f)); }
  f.setFaceResolution(32), to.say("coarse", worn(f));
  Flexoid small(config("lady"), {.game = {FAR()}});
  to.say("build", waited(small.refineFace(96)).value());
}

// ---- 4. the things a clip asks for ------------------------------------------------------------------------------------------
/** Clips whose things are held, borne, stood, tossed, worked, drawn, tied and thrown, and what else each takes (`also`). */
const std::pair<const char*, const char*> ASKING[] = {
  {"Attack", "katana"}, {"Drink", "tankard"}, {"Juggle", "apple"}, {"Dribble", "basketball"}, {"Stir", ""}, {"TakeUpPail", "milkpail"}, {"CarryArms", "firewood"}, {"CarryCrook", ""}, {"Cradle", ""}, {"PaintPicture", ""}, {"Lasso", ""}, {"Fish", ""}, {"Weave", ""}, {"Span", ""},
  {"Ramrod", ""}, {"CastLots", "dice"}, {"Give", "key"}, {"Winnow", ""}, {"PlantFlag", ""}, {"SetBeacon", "probe"}, {"TugSack", ""}, {"Couch", ""}, {"SipTea", ""}, {"Plough", "plough"}, {"TakeNotes", "slate"}, {"Lead", ""}, {"SkipRope", ""}, {"Fiddle", ""}, {"ThrowSpear", "harpoon"}, {"Falcon", ""}, {"Read", "scroll"},
};
/** What a clip's thing says of itself, in numbers and words. */
Log asked(const ClipProp& p) {
  const Fingers how = p.hold.fingers.value_or(Fingers::closed);
  Log log;
  log << p.id << p.hand << (how == Fingers::closed ? "closed" : how == Fingers::pinch ? "pinch" : "open") << p.hold.hangs.value_or(false) << p.from << p.to << p.strung << p.goes << p.world << p.works.size();
  if (p.stands) log << p.stands->position << p.stands->quaternion;
  else log << "does not stand";
  for (const ClipProp::End& c : p.cords) log << c.name << c.at << c.from << c.time << c.holds << c.lets << c.again;
  if (p.whirl) log << p.whirl->cord << p.whirl->mirrored;
  else log << "no whirl";
  if (p.tossed) { log << p.tossed->hand << p.tossed->middle << p.tossed->r << p.tossed->duration << p.tossed->loop; for (const TossWay& w : p.tossed->ways) log << w.from << w.to << w.into << w.a << w.b; }
  else log << "not tossed";
  if (p.borne) log << p.borne->bone << p.borne->position << p.borne->quaternion << p.borne->hangs;
  else log << "not borne";
  return log;
}
/** The thing itself: what it is, its meshes and the colours of its materials. */
Log itself(Object3D* o) {
  const UserData& u = saidBy(o);
  Log log;
  log << o->name << u.prop << u.packed << u.mirrored << u.pinch;
  for (const Mesh* m : meshesOf(o)) log << m->name << m->geometry->position << m->geometry->index << m->material->name << m->material->color << m->material->roughness;
  return log;
}
void asking(Notes& to, const Str& name, const Str& other) {
  const double duration = anim::CLIP_INFO().at(name).duration;
  FlexoidConfig bare = config(duration > 2 ? "lady" : "pupil");
  bare.parts = {};
  Flexoid f(bare, {.faceResolution = 32});
  const auto scene = std::make_shared<Group>();
  const Str id = other.empty() ? game::clipProps({name})[0] : other;
  scene->name = "scene", scene->position.set(2, 0.5, -1), face(*scene, 0.4), f.object->position.set(0.3, 0, 0.2), face(*f.object, -1.1), scene->add(f.object);
  f.seed = 2;
  // (the same thing twice in the pack, one of them for a small hand and red)
  List<Str> ids = game::clipProps({name});
  if (!includes(ids, id)) ids.push_back(id);
  List<game::PropAsk> asks = game::asked(ids);
  const auto usual = props::makeProp(id);
  const Named<Str> colors = {{saidBy(meshesOf(usual.get())[0]).channel, "#b03020"}};
  game::PropAsk red;
  red.id = id, red.key = "red", red.colors = colors, red.hand = 0.75, asks.push_back(red);
  game::PropPack pack(game::unpackProps(game::packProps(game::propPackData(asks, FAR()))));
  const std::pair<Str, PropsFor> ways[] = {
    {"usual", {}}, {"prefer", {.colors = {{id, colors}}, .condition = "torn", .prefer = {id, "cup"}}}, {"mirror", {.mirror = !f.isLeftHanded(), .prefer = {id}}}, {"pack", {.prefer = {id}, .pack = &pack}}, {"red", {.mirror = true, .prefer = {id}, .pack = &pack, .keys = {{id, "red"}}}},
  };
  for (const auto& [key, how] : ways) {
    const List<ClipProp> all = f.propsFor(name, how);
    Log made, log;
    for (const ClipProp& p : all) made << asked(p) << itself(p.object.get()) << stands(p.object);
    to.say(key, made);
    PlayOptions o = atOnce_();
    o.mirror = how.mirror, f.play(name, o);
    const auto tell = [&] {
      scene->updateMatrixWorld(true);
      log << f.clipTime() << stands(scene);
      for (const ClipProp& p : all) {
        log << (p.object->parent ? p.object->parent->name : "nowhere") << p.object->matrixWorld;
        for (const Cord* c : cordsOf(p.object.get())) log << c->tied() << c->flying() << c->length << c->points;
      }
      for (const Hand h : SIDES) log << (f.holding(h) ? f.holding(h)->name : "nothing");
    };
    // (once through it, and a step into the next round)
    for (int i = 0; i <= 9; i++) {
      f.update(i ? duration / 9 : 0.02);
      for (const ClipProp& p : all) f.propAt(p, f.clipTime());
      if (i % 3 == 0) tell();
    }
    // each by itself, where it stands and where it is borne, and all of it gone
    for (const Hand h : SIDES) f.release(h);
    for (const ClipProp& p : all) p.object->removeFromParent(), f.standProp(p), tell(), f.bearProp(p), tell();
    f.object->position.x += 0.5, f.update(1.0 / 30), tell();
    for (const ClipProp& p : all) p.object->removeFromParent();
    f.update(1.0 / 30), tell();
    to.say(key + "-at", log);
    f.stop();
  }
}
/** The thing of a clip where the character itself was told where: what stands there is made for the place, or is the game's own. */
void placed(Notes& to) {
  FlexoidConfig c;
  c.detail = 0.3, c.body = {{"height", 1.6}};
  Flexoid f(c, {.faceResolution = 32});
  const auto scene = std::make_shared<Group>();
  scene->add(f.object), f.object->position.set(1, 0.2, 0);
  const std::tuple<Str, Str, anim::Workplace> cases[] = {
    {"low", "Stir", {.height = 0.4}}, {"fire", "Stir", {.height = 0.5, .ahead = 0.45, .fire = 0.2}}, {"own", "Stir", {.height = 0.8, .deep = 0.2, .across = 0.3}}, {"bench", "TakeUpPail", {.height = 0.6}}, {"gun", "ViewIdle", {.gun = "sidearm"}},
  };
  for (const auto& [key, clip, at] : cases) {
    f.workAt(clip, at);
    const List<ClipProp> all = f.propsFor(clip);
    f.play(clip, atOnce_()), f.update(0.4);
    for (const ClipProp& p : all) f.propAt(p, f.clipTime());
    Log log;
    for (const ClipProp& p : all) log << asked(p) << itself(p.object.get());
    to.say(key, log, stands(scene));
    for (const ClipProp& p : all) p.object->removeFromParent();
  }
}

// ---- 5. builds made elsewhere ------------------------------------------------------------------------------------------------
/** The same person built here, by whoever builds on this thread later, and by a thread. */
void elsewhere(Notes& to, const Str& who) {
  GameOptions game = FAR();
  game.face = true, game.channels = true;
  for (const Str& way : {Str("here"), Str("local"), Str("thread")}) {
    FlexoidOptions o{.game = {game}};
    if (way != "here") o.worker = way == "local" ? game::localWorker() : game::threadWorker(), o.out = List<CarryId>{};
    Flexoid f(config(who), o);
    f.seed = 4, f.play("Walk", atOnce_());
    waited(f.ready());
    sayBuild(to, way, f), step(to, f, 6, way + "-walk");
    // (what is taken out is in the hand at once, whoever builds)
    if (const CarryId id = keptAt(f); !id.empty()) f.hold(f.thing(id), Hand::L);
    to.say(way + "-held", keeps(f));
    f.setPart("hat", "cowboy"), f.setBody({{"height", 1.5}});
    waited(f.ready());
    { const Log now = stands(f.object); to.say(way + "-then", now, keeps(f)); }
    sayBuild(to, way + "-then", f), step(to, f, 4, way + "-on");
    to.say(way + "-tinted", game::tintGame(f.gameBuild()->opaque, {{"top_main", "#4080c0"}, {"body_skin", "#604020"}}));
  }
}
/** A worker that answers when it is told to. */
struct Patient : game::BuildWorker {
  struct Order { game::BuildRequest wanted; std::function<void(const game::BuildReply&)> done; };
  List<Order> orders;
  void build(game::BuildRequest wanted, std::function<void(const game::BuildReply&)> done) override { orders.push_back({std::move(wanted), std::move(done)}); }
  /** What was asked for as the nth is answered: with the build, or with why there is none. */
  void answer(size_t n, const Str& error = "") {
    // (what comes of it may be another order)
    const Order m = orders.at(n);
    m.done(error.empty() ? game::answer(m.wanted) : game::BuildReply{.data = nullptr, .error = error});
  }
};
void orders(Notes& to, const Str& who) {
  const auto worker = std::make_shared<Patient>();
  auto it = std::make_unique<Flexoid>(config(who), FlexoidOptions{.game = {FAR(), FAR(3, 128)}, .worker = worker});
  Flexoid& f = *it;
  complaints();
  List<Str> wrong;
  const auto later = [&] { turn(); for (const Str& s : complaints()) wrong.push_back(s); };
  Named<Later<bool>> waits;
  const auto wait = [&](const Str& key) { waits[key] = f.ready(); };
  /** How it stands: what was asked for so far, what is shown, who has been told. */
  const auto say = [&](const Str& key) {
    later();
    f.update(1.0 / 30);
    Log log;
    log << worker->orders.size();
    if (worker->orders.empty()) log << "nothing asked";
    else { const game::BuildRequest& last = worker->orders.back().wanted; log << ordered(jsonOf(last.config)) << last.game.lod << last.game.atlas << last.face << last.out; }
    log << stands(f.object) << keeps(f) << f.level() << statsOf(f);
    for (const auto& [k, v] : waits) log << k << (!v.done() ? "waits" : v.error() ? *v.error() : "there");
    to.say(key, log << wrong);
    sayBuild(to, key, f);
  };
  f.seed = 6, f.play("Walk", atOnce_()), wait("first");
  to.say("at-once", worker->orders.size());
  say("asked");
  worker->answer(0), say("there");
  // several changes in a row are one order, and one that comes while it is on its way another, for how it is by then
  f.setPart("hat", "cowboy"), f.setColor("skin", "#8a5a3a"), f.setBody({{"height", 1.6}}), wait("second"), say("changed");
  f.setPart("hat", nullptr), say("changed-again"), f.setBody({{"height", 1.7}}), say("and-again");
  worker->answer(1), say("overtaken"), worker->answer(1), say("answered-twice");
  worker->answer(2), say("caught-up");
  // to the other level and back before anybody has built it; then for good; and back while that is on its way
  f.setLevel(1), f.setLevel(0), wait("third"), say("to-and-fro");
  f.setLevel(1), wait("fourth"), say("far-asked"), f.setLevel(0), say("left-again");
  worker->answer(3), say("put-by"), f.setLevel(1), say("at-hand");
  // changed there, left for the other, and what comes is of neither any more
  f.setPart("hat", "cowboy"), say("hat"), f.setLevel(0), f.setColor("hair", "#c23a2a"), say("hat-left");
  for (size_t n = 4; n < 8 && n < worker->orders.size(); n++) worker->answer(n), say("answer-" + stringify(int(n)));
  // a thing taken out is there at once, its costume without it when the build is
  const CarryId id = keptAt(f);
  const size_t sofar = worker->orders.size();
  if (!id.empty()) f.hold(f.thing(id), Hand::L), say("taken"), worker->answer(sofar), say("taken-there"), f.giveBack(id), say("given-back"), worker->answer(sofar + 1), say("given-back-there");
  // one that fails, with somebody waiting and with nobody
  const auto last = [&](const Str& error = "") { worker->answer(worker->orders.size() - 1, error); };
  f.setPart("hat", "crown"), wait("fifth"), say("will-fail"), last("no reason"), say("failed");
  f.setPart("hat", "cap"), say("will-fail-again"), last("no reason either"), say("failed-again");
  f.setPart("hat", nullptr), wait("last"), say("mended"), last(), say("mended-there");
  // and one that comes when he is gone
  f.setPart("hat", "cap"), later(), it.reset(), last(), later();
  to.say("gone", worker->orders.size(), wrong);
}
/** Several who share one who builds: each is given his own, in the order they asked. */
void crowd(Notes& to) {
  for (const Str& way : {Str("local"), Str("thread")}) {
    const auto worker = way == "local" ? game::localWorker() : game::threadWorker();
    List<std::unique_ptr<Flexoid>> all;
    for (const Str& who : WHO) all.push_back(std::make_unique<Flexoid>(config(who), FlexoidOptions{.game = {FAR()}, .worker = worker}));
    all[1]->setPart("hat", "cap");
    List<Later<bool>> waits;
    for (const auto& f : all) waits.push_back(f->ready());
    List<Str> told;
    while (told.size() < all.size()) {
      turn(), std::this_thread::yield();
      for (size_t i = 0; i < all.size(); i++) if (waits[i].done() && !includes(told, WHO[i])) told.push_back(WHO[i]);
    }
    to.say(way + "-order", told);
    for (size_t i = 0; i < all.size(); i++) sayBuild(to, way + "-" + WHO[i], *all[i]);
  }
}
/** What cannot be. */
void refused(Notes& to) {
  FlexoidConfig child, low;
  child.age = "child", low.body = {{"height", 1.4}};
  const FlexoidConfig sailor = config("sailor");
  FlexoidConfig red = sailor;
  red.colors = {{"hair", "#c23a2a"}};
  const GameData data = Flexoid::gameData(sailor, FAR()), small = Flexoid::gameData(child, FAR());
  const Bytes bytes = game::packGame(data);
  GameData unsaid = data, twice = data, mixed = data, dyed = data;
  unsaid.source.reset(), twice.further = {data}, mixed.further = {small}, dyed.further = {Flexoid::gameData(red, FAR())};
  const auto made = [](const FlexoidConfig& c, const FlexoidOptions& o) { return refusal([&] { Flexoid f(c, o); }); };
  { const Str a = made({}, {.worker = game::localWorker()}), b = made({}, {.data = keep(data)}), c = made(sailor, {.game = {{.lod = 3}}, .data = keep(twice)}); to.say("options", a, b, c); }
  { const Str a = made(low, {.game = {{.lod = 3}}, .data = keep(data)}), b = made(sailor, {.game = {{.lod = 3}, {.lod = 3}}, .data = keep(mixed)}); to.say("another", a, b); }
  { const Str a = refusal([&] { Flexoid::fromGameData(keep(mixed)); }), b = refusal([&] { Flexoid::fromGameData(keep(dyed)); }), c = refusal([&] { Flexoid::fromGameData(keep(unsaid)); }); to.say("whole", a, b, c); }
  { const Str a = refusal([&] { PlayFigure::fromGameData(keep(mixed)); }), b = refusal([&] { PlayFigure::fromGameData(keep(dyed)); }), c = refusal([&] { PlayFigure::fromGameData(keep(unsaid)); }); to.say("light", a, b, c); }
  // (a build that does not say what it was made from is taken at its word by who says it)
  Flexoid old(sailor, {.game = {FAR()}, .data = keep(unsaid)});
  to.say("unsaid", drawn(old), keeps(old));
  Bytes other = bytes, later = bytes;
  other[0] = 0, later[4] = 9;
  List<Str> packs;
  for (const Bytes& b : {Bytes(), Bytes(bytes.begin(), bytes.begin() + 11), other, later}) packs.push_back(refusal([&] { game::unpackGame(b); }));
  to.say("packs", packs);
  const auto it = Flexoid::fromGameData(keep(data));
  Flexoid& f = *it;
  { const Str a = refusal([&] { f.stow(Hand::L, "chest"); }), b = refusal([&] { game::tintGame(data.opaque, {{"top_main", "#ffffff"}}); }); const auto let = f.release(Hand::L); to.say("figure", a, b, let ? let->name : "nothing", f.thing("backR") ? "there" : "nothing", f.carried(Hand::L) ? "there" : "nothing"); }
  waited(f.ready());
}

// ---- 6. the world on other builds ---------------------------------------------------------------------------------------------
/** Before the camera of who plays: the arms alone, near and far, and somebody whole. */
struct Eyes { Str how, who; GameOptions game; };
List<Eyes> EYES() { return {{"arms", "pupil", {.detail = 0.3, .only = "arms"}}, {"arms small", "guard", armsOf(FAR(1, 512))}, {"level 1", "lady", FAR(1, 512)}, {"level 2", "sailor", FAR(2)}}; }
void eyes(Notes& to, const Eyes& how) {
  Flexoid f(config(how.who), {.game = {how.game}});
  const auto camera = std::make_shared<Object3D>();
  world::FirstPerson view(f);
  const bool mirror = f.isLeftHanded();
  const auto gun = props::makeProp("carbine", {.mirror = mirror}), side = props::makeProp("sidearm", {.mirror = mirror});
  camera->position.set(1, 1.6, -2), face(*camera, 0.7), camera->add(view.object);
  sayBuild(to, "build", f), to.say("first", stands(camera), statsOf(f));
  const auto on = [&](const Str& clip, const Str& key, const std::shared_ptr<Object3D>& thing = {}) {
    Log log;
    const int n = 16;
    view.play(clip, atOnce_(), thing);
    for (int i = 0; i <= n; i++) { view.update(i ? anim::CLIP_INFO().at(clip).duration / n : 0); if (i % 2 == 0) log << view.time() << stands(camera); }
    to.say(key, log);
  };
  view.onLeave = [&](const std::shared_ptr<Object3D>& o, const Mat4& m, const Str& clip) { to.say("left-" + clip, o->name, m); };
  f.seed = 1;
  { const auto had = view.take(gun); to.say("had", had ? had->name : "nothing"); }
  for (const char* clip : {"ViewRaise", "ViewAim", "ViewFireAim", "ViewReload"}) on(clip, clip);
  on("ViewThrow", "ViewThrow", props::makeProp("fraggrenade", {.mirror = mirror}));
  view.empty = true, on("ViewReloadEmpty", "ViewReloadEmpty");
  { const auto took = view.take(side); to.say("took", took ? took->name : "nothing"); }
  on("ViewFire", "sidearm");
  // changed with the gun in the hand
  f.setPart("gloves", "work"), f.setColor("skin", "#8a5a3a"), sayBuild(to, "gloves", f), on("ViewIdle", "gloved");
  view.dispose(), to.say("over", stands(f.object), f.object->parent ? 1 : 0);
}
/** A gun kept on its target by one who is a build, by one who was only kept, and without limits. */
void aims(Notes& to, const Str& who) {
  const Hand hand = config(who).leftHanded ? Hand::L : Hand::R;
  const auto aimed = [&](auto& f, const Str& key) {
    using F = std::remove_cvref_t<decltype(f)>;
    world::Aimer aim(f, hand);
    f.seed = 1, face(*f.object, 0.8);
    if constexpr (std::is_same_v<F, Flexoid>) f.armed("carbine");
    const auto gun = props::makeProp("carbine", {.mirror = hand == Hand::L});
    f.hold(gun.get(), hand, {.fingers = Fingers::open});
    std::conditional_t<std::is_same_v<F, Flexoid>, PlayOptions, PlayClipOptions> o;
    o.fade = 0, f.play("AimGun", o);
    for (const bool on : {true, false}) {
      Log log;
      anim::limiting.on = on;
      for (const auto& [yaw, pitch, lean, weight] : {std::array{0.0, 0.0, 0.0, 1.0}, {0, -40, 0, 1}, {45, 0, 0, 1}, {-30, 10, -20, 0.6}, {80, 70, 0, 1}, {0, 0, 0, 0}}) for (int i = 0; i < 2; i++) {
        f.update(1.0 / 15), aim.yaw = yaw, aim.pitch = pitch, aim.lean = lean, aim.weight = weight, aim.update();
        log << aim.shortBy << stands(f.object);
      }
      aim.release(), anim::limiting.on = true;
      to.say(on ? key : key + "-unlimited", log, stands(f.object));
    }
  };
  { Flexoid f(config(who), {.game = {FAR(1, 512)}}); aimed(f, "one"); }
  { Flexoid f(config(who), {.game = {FAR(2)}}); aimed(f, "two"); }
  aimed(*PlayFigure::fromGameData(keep(Flexoid::gameData(config(who), FAR(), {}, {}, {"AimGun", "FireGun"}))), "light");
}
/** What bends a body otherwise, where no joint is held to what it does: clips as they are baked, a bearing, a reach, a step. */
void unlimited(Notes& to, const Str& who) {
  using namespace world;
  for (const bool on : {true, false}) {
    Flexoid f(config(who), {.faceResolution = 32});
    const auto at = [&](const Str& key) { return on ? key : key + "-unlimited"; };
    anim::limiting.on = on;
    for (const Str& name : {Str("Kick"), Str("Sit"), Str("Stretch"), Str("Climb"), Str("Bow"), Str("Throw"), drawsOf(who).take, Str("Sneak")}) to.say(at(name), clipWords(f, name));
    f.seed = 9, f.object->position.set(0.5, 0, 1), face(*f.object, 0.6);
    f.play("Walk", atOnce_()), f.express("ashamed", {.body = 1.5}), step(to, f, 20, at("bearing"));
    f.bearing().on = false;
    Log log;
    const auto tell = [&](const auto&... more) { (void)(log << ... << more), log << stands(f.object); };
    const auto v = [&](double x, double y, double z) { return f.object->localToWorld(Vec3(x, y, z)); };
    for (int i = 0; i < 12; i++) {
      f.update(1.0 / 15), f.object->updateMatrixWorld(true);
      leanTrunk(f, f.object, 60 - i * 12, i * 5, 20), tell();
      turnChest(f, f.object, i * 9, 10), turnHead(f, f.object, 100 - i * 15, i * 6), tell();
      for (const Hand h : SIDES) {
        const Vec3 target = v((h == Hand::L ? 1 : -1) * (0.7 - i * 0.12), 0.6 + i * 0.12, 0.35 - i * 0.05);
        const double by = handTo(f, h, target, i % 3 ? 1 : 0.5, {.turn = Quat(0.1 * i, 0.3, -0.2, 0.7).normalize(), .firm = i % 2 == 0});
        tell(by), armWithin(f, h), tell();
      }
      for (const Side s : SIDES) {
        const Vec3 ankle = v((s == Side::L ? 0.1 : -0.1) + i * 0.02, 0.1 + i * 0.04, 0.3 - i * 0.06);
        const double by = stepTo(f, s, ankle, Quat(0, i * 0.1, 0, 1).normalize());
        tell(by), legWithin(f, s), tell();
      }
      if (i % 4 == 3) { for (const Hand h : SIDES) handEnd(f, h), stepEnd(f, h); tell(); }
    }
    to.say(at("legs"), log);
    anim::limiting.on = true;
  }
}
}  // namespace

// ---- all of it -----------------------------------------------------------------------------------------------------------------
List<Job> area_played() {
  List<Job> out;
  const auto put = [&](const Str& name, Fn<void(Notes&)> make) { out.push_back(job(name, std::move(make))); };
  for (const Str& who : WHO) put("shown " + who, [who](Notes& to) { shown(to, who); });
  for (const Str& who : WHO) put("pack " + who, [who](Notes& to) { exchanged(to, who); });
  put("pack things", [](Notes& to) { exchanged(to, "things"); });
  put("levels sailor", [](Notes& to) { levels(to, "sailor", true); });
  put("levels lady kept", [](Notes& to) { levels(to, "lady", false); });
  for (const Changes& how : CHANGES()) {
    put("changed " + how.how + " build", [&how](Notes& to) { changed(to, how.build, how, false); });
    for (const Str& who : how.full) put("changed " + how.how + " " + who, [&how, who](Notes& to) { changed(to, who, how, true); });
  }
  for (const char* who : {"lady", "pupil"}) put(Str("changed clips ") + who, [who](Notes& to) { clipsChanged(to, who); });
  put("changed face", refined);
  for (const auto& [name, other] : ASKING) put(Str("things ") + name, [name = Str(name), other = Str(other)](Notes& to) { asking(to, name, other); });
  put("things placed", placed);
  for (const char* who : {"sailor", "lady"}) put(Str("elsewhere ") + who, [who](Notes& to) { elsewhere(to, who); });
  put("orders", [](Notes& to) { orders(to, "pupil"); });
  put("crowd", crowd);
  put("refused", refused);
  for (const Eyes& how : EYES()) put("eyes " + how.how, [how](Notes& to) { eyes(to, how); });
  for (const char* who : {"sailor", "pupil"}) put(Str("aims ") + who, [who](Notes& to) { aims(to, who); });
  for (const char* who : {"lady", "pupil"}) put(Str("unlimited ") + who, [who](Notes& to) { unlimited(to, who); });
  return out;
}

}  // namespace fx::test
