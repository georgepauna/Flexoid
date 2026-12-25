// What the export writes, whole files: native/test/export.ts, line for line, which says what is in a line.
#include "../Flexoid.h"
#include "../animals/Animal.h"
#include "../animals/export.h"
#include "../export.h"
#include "../game/props.h"
#include "../hologram.h"
#include "../presets.h"
#include "../props/index.h"
#include "../userdata.h"
#include "areas.h"

namespace fx::test {

namespace {

using Bytes = std::vector<uint8_t>;
using Said = List<std::pair<Str, Str>>;

// ---- what a file comes to ----------------------------------------------------------------------------------------------------
Said read(const Bytes& file, bool binary = true) {
  if (!binary) {
    // (without its pictures: export.ts says why)
    Str text(file.begin(), file.end());
    const Str from = ",\"uri\":\"data:image/png;base64,";
    for (size_t at; (at = text.find(from)) != text.npos;) text.erase(at, text.find('"', at + from.size()) + 1 - at);
    return {{"json", hash({text})}};
  }
  const auto word = [&](size_t at) { return size_t(file[at]) | size_t(file[at + 1]) << 8 | size_t(file[at + 2]) << 16 | size_t(file[at + 3]) << 24; };
  const size_t length = word(12);
  const Str text(file.begin() + 20, file.begin() + 20 + std::ptrdiff_t(length));
  const JsonValue json = readJson(text);
  const uint8_t* bin = file.data() + std::min(file.size(), 28 + length);
  const auto of = [](const JsonValue& v, const char* name) { return int(v.find(name)->number); };
  const JsonValue none, *views = json.find("bufferViews");
  const auto all = [&](const char* name) -> const List<JsonValue>& { const JsonValue* v = json.find(name); return (v ? *v : none).list; };
  Said out{{"json", hash({text})}};
  Pieces numbers, pictures;
  int parts = 0;
  const auto part = [&] { out.push_back({"numbers" + (parts ? std::to_string(parts) : Str()), numbers.hash()}), numbers = {}, parts++; };
  const auto array = [&](const Str& name, int view, int kind) {
    const JsonValue& v = views->list[view];
    const size_t size = kind < 5122 ? 1 : kind < 5124 ? 2 : 4, bytes = size_t(of(v, "byteLength"));
    const uint8_t* at = bin + of(v, "byteOffset");
    // (a file of clips has more arrays than a call takes in JavaScript)
    if (numbers.all.size() == 20000) part();
    numbers.keep(name), numbers.add({at, bytes - bytes % size, "BBBHIIf"[kind - 5120]});
  };
  int i = 0;
  for (const JsonValue& a : all("accessors")) {
    const Str nth = std::to_string(i++);
    if (const JsonValue* s = a.find("sparse")) {
      const JsonValue& at = *s->find("indices");
      array(nth + " at", of(at, "bufferView"), of(at, "componentType")), array(nth + " by", of(*s->find("values"), "bufferView"), 5126);
    } else array(nth + " " + a.find("type")->string, of(a, "bufferView"), of(a, "componentType"));
  }
  for (const JsonValue& m : all("images")) {
    const JsonValue& v = views->list[of(m, "bufferView")];
    pictures.add({bin + of(v, "byteOffset"), size_t(of(v, "byteLength")), 'B'});
  }
  if (!numbers.all.empty() || !parts) part();
  out.push_back({"pictures", pictures.hash()}), out.push_back({"file", hash({file})});
  return out;
}
/** Everything about an object that an export moves for a while. */
Str state(const Object3D& root) {
  Pieces all;
  all.keep(root.parent ? root.parent->name : Str("nowhere"));
  const auto see = [&](auto& self, const Object3D& o) -> void {
    all.add(o.name);
    Doubles n{o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z, double(o.visible)};
    n.insert(n.end(), o.matrixWorld.elements.begin(), o.matrixWorld.elements.end());
    if (const Mesh* m = dynamic_cast<const Mesh*>(&o)) n.insert(n.end(), m->morphTargetInfluences.begin(), m->morphTargetInfluences.end());
    all.keep(std::move(n));
    for (const auto& c : o.children) self(self, *c);
  };
  see(see, root);
  return all.hash();
}

// ---- what is exported --------------------------------------------------------------------------------------------------------
using Made = std::unique_ptr<Flexoid>;
struct As { Str what; ExportOptions options; Fn<void(Flexoid&)> first = {}; };
struct Look { Str who; Fn<Made()> make; List<As> as; };

Made person(const char* preset, const Fn<void(FlexoidConfig&)>& more = {}, FlexoidOptions options = {}) {
  FlexoidConfig c = *PRESETS().find(preset);
  if (more) more(c);
  if (!options.faceResolution) options.faceResolution = 64;
  return std::make_unique<Flexoid>(c, options);
}
Fn<void(FlexoidConfig&)> styled(const char* style) { return [=](FlexoidConfig& c) { c.style = Str(style); }; }
/** In the middle of something, somewhere: none of it goes into the file. */
Made busy(Made f) {
  static const auto room = std::make_shared<Group>();
  room->name = "room";
  room->add(f->object);
  f->object->position.set(1, 0.5, -2), f->object->quaternion = Quat(0, 0.6, 0, 0.8), f->object->scale.set(1.5, 1.5, 1.5);
  f->play("Run", {{.fade = 0}}), f->update(0.3);
  return f;
}
ClipPtr own() {
  return std::make_shared<AnimationClip>("Own", 1.25, List<KeyframeTrack>{{"Head.quaternion", {0, 0.5, 1.25}, {0, 0, 0, 1, 0, 0.6f, 0, 0.8f, 0, 0, 0, 1}}, {"Hips.position", {0, 1.25}, {0, 1, 0, 0, 0.9f, 0.1f}}});
}
/** Each as tall as no other: how a fist closes is kept for a body, by the thing's size to the millimetre, so that what was held before would count. */
Fn<Made()> holder(int nth) {
  return [=] {
    FlexoidConfig c;
    c.body["height"] = 1.7 + nth / 100.0;
    return std::make_unique<Flexoid>(c, FlexoidOptions{.faceResolution = 32, .game = {{.lod = 3, .atlas = 128}}});
  };
}
void take(Flexoid& f, const std::shared_ptr<Object3D>& thing, Hand hand = Hand::R, const HoldOptions& how = {}) {
  // (what a hand let go of is nobody's any more)
  static std::map<const Flexoid*, std::shared_ptr<Object3D>> had;
  f.release(Hand::L), f.release(Hand::R);
  f.hold(thing.get(), hand, how);
  had[&f] = thing;
}
/** Things that say how they are taken: what the library knows of its own, each kind of `handledAs`, and what a game lays over it. */
List<std::pair<Str, Fn<std::shared_ptr<Object3D>()>>> handledThings() {
  using Thing = std::shared_ptr<Object3D>;
  List<std::pair<Str, Fn<Thing()>>> out;
  for (const char* id : {"cup", "sack", "basketball"}) out.push_back({id, [=]() -> Thing { const auto g = props::makeProp(id); return handled(g.get(), *props::propHandling(id)), g; }});
  const auto as = [&](const Str& what, HandledKind kind, const Opt<KindBox>& box = {}, const Handling& more = {}) {
    out.push_back({what, [=]() -> Thing { const auto g = props::makeProp("book"); return handledAs(g.get(), kind, box, more), g; }});
  };
  for (size_t i = 0; i < std::size(HANDLED_KINDS); i++) as("as a " + Str(HANDLED_KINDS[i]), HandledKind(i));
  as("as a square box", HandledKind::box, KindBox{{0, 0.1, 0}, {0.08, 0.2, 0.08}});
  as("as a long box", HandledKind::box, KindBox{{}, {0.2, 0.1, 0.06}});
  Handling more;
  more.mass = 4.5;
  more.lies = Named<Handling::Lie>{{"flat", {{0, 0.1, 0}, {0, 0, 1}}}};
  more.spots = Named<P3>{{"clasp", {0, 0.2, 0.1}}};
  more.seats = List<Handling::Seat>{{.at = {0, 0.45, 0}}, {.at = {0.5, 0.45, 0}, .turn = 90, .tuck = 0.2}};
  as("as a seat", HandledKind::box, {}, more);
  return out;
}
const game::PropPack& pack() {
  static const game::PropPack all(game::propPackData({{.id = "lantern"}, {.id = "knife"}, {.id = "carbine"}, {.id = "whip"}, {.id = "book"}, {.id = "book", .key = "red", .colors = {{"main", "#aa2211"}}}}, {.lod = 2, .atlas = 256}));
  return all;
}
const ExportOptions LIGHT{.animations = List<Str>{}, .bones = "used", .merge = true, .quantize = true}, PLAIN{.animations = List<Str>{}};
template <class F> ExportOptions with(ExportOptions o, F change) { change(o); return o; }
#define WITH(of, ...) with(of, [](ExportOptions& o) { __VA_ARGS__; })
List<Str> clips(std::initializer_list<const char*> all) { return List<Str>(all.begin(), all.end()); }

List<Look> looks() {
  List<Look> out;
  out.push_back({"Outlaw", [] { return busy(person("Outlaw")); }, {
    {"with clips", {.animations = clips({"Idle", "Walk", "DrawPistol"})}},
    {"plain", PLAIN},
    {"own clip", {.animations = clips({"Nod"}), .extraClips = {own()}}},
    {"as text", {.animations = clips({"Nod"}), .binary = false}},
    {"no tangents", WITH(PLAIN, o.tangents = false)},
    {"used bones", {.animations = clips({"Idle", "DrawPistol"}), .bones = "used"}},
    {"no relief", WITH(PLAIN, o.faceNormalMap = false)},
    {"small face", WITH(PLAIN, o.faceResolution = 16)},
    {"merged", WITH(PLAIN, o.merge = true)},
    {"merged bare", WITH(PLAIN, o.merge = true, o.inkIds = false)},
    {"quantized", WITH(PLAIN, o.quantize = true)},
    {"light", LIGHT},
    {"no body", {.animations = clips({"Idle", "DrawPistol"}), .bones = "used", .skeletonOnly = true}},
    {"face", WITH(PLAIN, o.face = true)},
    {"face again", PLAIN, [](Flexoid& f) { f.expression().face = "grin"; f.update(0.4); }},
    {"face dense", WITH(PLAIN, o.sparse = false)},
    {"face light", LIGHT},
    {"face quantized", WITH(PLAIN, o.quantize = true, o.sparse = false)},
    {"things out", PLAIN, [](Flexoid& f) { f.thingsOut(); }},
    {"things light", WITH(LIGHT, o.animations = clips({"HolsterPistol"}))},
  }});
  // what people wear: capes, robes, sheaths, quivers, wings, a bag, a mail coat; each as it is and as light as it goes
  for (const char* who : {"Nomad", "Knight", "Goth", "Sergeant", "Bowman", "Fairy", "Legionary", "Templechild", "ClanMother", "Samurai", "Teamaster", "Trainguard", "Beekeeper", "Survivor"})
    out.push_back({who, [=] { return person(who); }, {{"plain", {.animations = clips({"Walk"})}}, {"light", WITH(LIGHT, o.animations = clips({"Walk"}))}}});
  for (const char* style : {"realistic", "semirealistic", "inked"})
    for (const char* who : {"Outlaw", "Goth", "Fairy"})
      out.push_back({Str(style) + " " + who, [=] { return person(who, styled(style)); }, {{"plain", PLAIN}, {"light", WITH(LIGHT, o.face = true)}, {"small face", WITH(PLAIN, o.faceResolution = 32)}}});
  out.push_back({"torn Knight", [] { return person("Knight", [](FlexoidConfig& c) { c.condition = "torn"; }); }, {{"plain", PLAIN}, {"light", LIGHT}}});
  out.push_back({"bare", [] { return std::make_unique<Flexoid>(FlexoidConfig{}, FlexoidOptions{.faceResolution = 128}); }, {{"plain", PLAIN}, {"light", LIGHT}, {"small face", WITH(PLAIN, o.faceResolution = 48)}, {"cut out", PLAIN, [](Flexoid& f) {
    f.object->traverse([](Object3D* o) { if (const Mesh* m = dynamic_cast<const Mesh*>(o); m && m->name == "body_nail") m->material->alphaTest = 0.4; });
  }}}});
  // game builds
  int i = 0;
  for (const char* who : {"Outlaw", "Knight", "Goth", "Sergeant", "Survivor"}) {
    for (int lod = 0; lod < 4; lod++)
      out.push_back({"game " + Str(who) + " " + std::to_string(lod), [=] { return person(who, {}, {.game = {{.lod = lod, .face = (lod + i) % 2 == 0}}}); }, {
        {"plain", {.animations = clips({"Walk"})}}, {"quantized", WITH(PLAIN, o.quantize = true, o.inkIds = false)}, {"face", WITH(PLAIN, o.face = true)},
        {"things out", WITH(PLAIN, o.sparse = false), [](Flexoid& f) { f.thingsOut(); }}, {"light", LIGHT}}});
    i++;
  }
  out.push_back({"game realistic Outlaw", [] { Made f = person("Outlaw", styled("realistic"), {.game = {{.lod = 1, .face = true}}}); f->thingsOut(); return f; }, {{"plain", PLAIN}, {"no tangents", WITH(PLAIN, o.tangents = false)}, {"light", LIGHT}}});
  out.push_back({"game few", [] { return person("Knight", {}, {.game = {{.lod = 2, .atlas = 256, .bones = "few", .lines = game::Lines::Ink, .sharp = true}}}); }, {{"plain", {.animations = clips({"Walk"})}}, {"all bones", WITH(PLAIN, o.bones = "all")}}});
  out.push_back({"game glowing", [] { return person("Operator", {}, {.game = {{.lod = 1, .sharp = true}}}); }, {{"plain", PLAIN}, {"quantized", WITH(PLAIN, o.quantize = true)}}});
  out.push_back({"game arms", [] { return person("Outlaw", {}, {.game = {{.only = "arms"}}}); }, {{"plain", {.animations = clips({"ViewIdle"})}}}});
  out.push_back({"game levels", [] { Made f = person("Goth", {}, {.game = {{.lod = 1, .face = true}, {.lod = 3}}}); f->setLevel(1); return f; }, {{"plain", PLAIN}, {"first", PLAIN, [](Flexoid& f) { f.setLevel(0); }}}});
  out.push_back({"game kept", [] { return Flexoid::fromGameData(std::make_shared<const game::GameData>(Flexoid::gameData(*PRESETS().find("Sergeant"), game::GameOptions{.lod = 2, .face = true}, {}, Flexoid::ALL_OUT))); }, {{"plain", {.animations = clips({"DrawSword"})}}}});
  // things in the hands: every prop of the library once, some the other way round, some out of a pack
  for (int of = 0; of < 8; of++) {
    Look all{"hand", holder(of), {}};
    const auto& ids = props::PROP_IDS();
    for (size_t k = size_t(of); k < ids.size(); k += 8) all.as.push_back({ids[k], PLAIN, [id = ids[k]](Flexoid& f) { take(f, f.prop(id)); }});
    out.push_back(std::move(all));
  }
  Look left{"left hand", holder(8), {}};
  for (const char* id : {"lantern", "pistol", "bow", "book", "whip", "umbrella", "carbine"}) left.as.push_back({id, PLAIN, [=](Flexoid& f) { take(f, f.prop(id, {.mirror = true}), Hand::L); }});
  out.push_back(std::move(left));
  out.push_back({"made alone", holder(9), {{"hammer", PLAIN, [](Flexoid& f) { take(f, props::makeProp("hammer"), Hand::R, {.fingers = Fingers::pinch}); }}, {"book", PLAIN, [](Flexoid& f) { take(f, props::makeProp("book", {.hand = 0.8, .colors = {{"main", "#335577"}}}), Hand::L); }}}});
  // (a thing says how it is taken, and the file says it after it)
  Look taken{"handled", holder(11), {}};
  for (const auto& [what, make] : handledThings()) taken.as.push_back({what, PLAIN, [make = make](Flexoid& f) { take(f, make()); }});
  out.push_back(std::move(taken));
  Look packs{"packed", holder(10), {}};
  bool odd = false;
  for (const char* key : {"lantern", "knife", "carbine", "whip", "book", "red"}) {
    packs.as.push_back({key, PLAIN, [=](Flexoid& f) { take(f, pack().make(key, {.mirror = odd}), odd ? Hand::L : Hand::R); }});
    odd = !odd;
  }
  out.push_back(std::move(packs));
  return out;
}

Bytes told() {
  Flexoid f({.age = "child"}, {.faceResolution = 32});
  f.workAt("Stir", {{.height = 0.4}}), f.workAt("Slice", {{.height = 0.7, .ahead = 0.05}}), f.armed("pumpgun");
  return exportClips(f, {.animations = clips({"Stir", "Slice", "ViewReload", "ViewAim", "Sit", "Drive", "Juggle"}), .extraClips = {own()}, .bones = "used"});
}
Bytes lefty() {
  FlexoidConfig c;
  c.leftHanded = true, c.body["height"] = 1.95;
  Flexoid f(c, {.faceResolution = 32});
  return exportClips(f, {.bones = "used"});
}

/** A character made of light (`Hologram`): what it is drawn by, what is held, and that all is as before when it is let go of. */
List<Str> hologram() {
  const Made f = person("Outlaw");
  Hologram holo({.color = "#ff8855", .own = 0.3, .lines = 0, .time = 7300.5});
  List<Str> out;
  const auto say = [&](const char* what) {
    Pieces marks;
    f->object->traverse([&](Object3D* o) {
      const Str& no = saidBy(o).noInk;
      marks.keep(o->name), marks.keep(no == "all" ? Str("true") : no), marks.keep(Doubles{double(o->castShadow)});
    });
    const HologramLight l = holo.light();
    Said of = read(exportGLTF(*f, PLAIN));
    of.push_back({"light", hash({Doubles{l.color.r, l.color.g, l.color.b, l.sheer, l.own, l.glow, l.lines, l.drift, l.flicker, l.time}, Doubles{double(holo.materials().size())}})});
    of.push_back({"marks", marks.hash()});
    out.push_back(line(Str("hologram ") + what, of));
  };
  const auto lantern = f->prop("lantern");
  f->hold(lantern.get());
  holo.add(f->object.get()).add(f->object.get());
  say("held");
  f->setPart("hat", "cowboy"), holo.add(f->object.get());
  say("changed");
  holo.remove(f->bones[RightHand]), holo.time = 12;
  say("in part");
  holo.remove();
  say("gone");
  return out;
}

}  // namespace

List<Job> area_export() {
  List<Job> out;
  for (Look& l : looks()) {
    List<Str> names;
    for (const As& a : l.as) names.push_back(l.who + " " + a.what);
    out.push_back({names, [l = std::move(l)] {
      List<Str> lines;
      const Made f = l.make();
      for (const As& a : l.as) {
        if (a.first) a.first(*f);
        ExportOptions o = a.options;
        if (l.who == "packed") o.lent.push_back(&pack().data.game);
        Said of = read(exportGLTF(*f, o), o.binary);
        of.push_back({"after", state(*f->object)});
        lines.push_back(line(l.who + " " + a.what, of));
      }
      return lines;
    }});
  }
  out.push_back({{"hologram held", "hologram changed", "hologram in part", "hologram gone"}, hologram});
  const auto file = [&](const char* name, Fn<Bytes()> make) { out.push_back({{name}, [name = Str(name), make] { return List<Str>{line(name, read(make()))}; }}); };
  file("clips usual", [] { Flexoid f({}, {.faceResolution = 32}); return exportClips(f); });
  file("clips left-handed", lefty);
  file("clips told", told);
  file("clips one", [] { const Made f = person("Sergeant"); return exportClips(*f, {.animations = clips({"DrawSword"})}); });
  const auto animal = [&](const char* name, animals::AnimalConfig config, animals::AnimalExportOptions options = {}) {
    out.push_back({{name}, [name = Str(name), config = std::move(config), options = std::move(options)] {
      animals::Animal a(config);
      a.object->position.set(1, 2, 3), a.play(a.clipNames()[1]), a.update(0.3);
      Said of = read(animals::exportAnimal(a, options));
      of.push_back({"after", state(*a.object)});
      return List<Str>{line(name, of)};
    }});
  };
  animal("dog", {.species = "dog", .detail = 0.4});
  animal("dog pug dressed", {.species = "dog", .breed = "pug", .wear = {{"neck", "collar"}}, .detail = 0.4}, {.animations = List<Str>{}});
  animal("dog in glasses", {.species = "dog", .wear = {{"face", "roundglasses"}}, .detail = 0.4}, {.animations = List<Str>{}});
  for (const char* species : {"cat", "horse", "duck", "octopus", "bee"}) animal(species, {.species = species, .detail = 0.4});
  animal("dog realistic", {.species = "dog", .breed = "poodle", .style = Str("realistic"), .detail = 0.4}, {.animations = clips({"Walk"})});
  return out;
}

}  // namespace fx::test
