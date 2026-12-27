// The faceted look: native/test/facets.ts, line for line, which says what is in a line.
#include "../Flexoid.h"
#include "../export.h"
#include "../facet/net.h"
#include "../game/pack.h"
#include "../game/props.h"
#include "../parts/folds.h"
#include "../presets.h"
#include "../props/index.h"
#include "../style.h"
#include "notes.h"

#include <thread>

namespace fx::test {

namespace {
using game::GameArrays;
using game::GameData;
using game::GameOptions;

constexpr const char* WHO[] = {"Knight", "Goth", "Outlaw", "Fairy", "ClanMother", "Samurai", "Survivor"};
FlexoidConfig styled(const Str& who) {
  FlexoidConfig c = *PRESETS().find(who);
  c.style = Str("faceted");
  return c;
}

Log arrays(const GameArrays* a) {
  Log log;
  if (!a) return log << "none";
  log << a->position << a->normal << a->uv << a->inkId << a->color << a->skinIndex << a->skinWeight << a->index;
  for (const auto* by : {&a->shapes, &a->turns, &a->tints}) if (*by) for (const auto& [name, moved] : **by) log << name << moved;
  if (a->channels) for (const auto& [name, c] : *a->channels) log << name << c.at << c.color << c.grey << c.drawn;
  return log;
}
template <class T> const GameArrays* some(const Opt<T>& a) { return a ? &*a : nullptr; }
void tell(Notes& to, const char* name, const std::vector<uint8_t>& glb) {
  const size_t n = 20 + (glb[12] | glb[13] << 8 | glb[14] << 16 | size_t(glb[15]) << 24);
  Str json(glb.begin() + 20, glb.begin() + n);
  json.erase(json.find_last_not_of(' ') + 1);
  to.say(name, json.substr(json.find("\"bufferViews\"")), std::vector<uint8_t>(glb.begin() + n + 8, glb.end()));
}
void build(Notes& to, const GameData& d) {
  to.say("body", arrays(&d.opaque)), to.say("face", arrays(some(d.face))), to.say("glass", arrays(some(d.glass)));
  if (d.things) for (const game::GameThing& t : *d.things) to.say(t.id, arrays(&t.arrays));
  to.say("stats", d.stats.triangles, d.stats.from, d.stats.hidden, d.stats.worst, d.stats.tile, d.stats.things);
  to.say("packed", game::packGame(d));
}
std::shared_ptr<const GameData> made(const Str& who, const GameOptions& options) { return gameBuild(styled(who), options, true); }
void geometry(Log& log, const Geometry& g) {
  log << "position" << g.position << "normal" << g.normal;
  if (g.hasColor()) log << "color" << g.color8 << g.color;
  if (!g.uv.empty()) log << "uv" << g.uv;
  if (!g.skinIndex.empty()) log << "skinIndex" << g.skinIndex << "skinWeight" << g.skinWeight;
  log << g.index;
  for (const Morph& m : g.morphs) log << "position" << m.name << m.position;
  for (const Morph& m : g.morphs) if (!m.normal.empty()) log << "normal" << m.name << m.normal;
  for (const Morph& m : g.morphs) if (!m.color.empty()) log << "color" << m.name << m.color;
}
void meshes(Notes& to, Flexoid& f) {
  f.object->traverse([&](Object3D* o) {
    const auto* m = dynamic_cast<const Mesh*>(o);
    if (!m) return;
    Log log;
    geometry(log, *m->geometry), to.say(m->name, log);
  });
}
Str colour(int i) { return std::array{"#aa2211", "#2f6fb0", "#e8e0c0"}[size_t(i % 3)]; }
}  // namespace

List<Job> area_facets() {
  List<Job> out;
  // the one picture of the look, and the folds cloth hangs in
  out.push_back(job("net", [](Notes& to) { to.say("picture", facet::netPicture()); }));
  out.push_back(job("folds", [](Notes& to) {
    using namespace parts::folds;
    Log log;
    for (const auto& [n, round] : {std::pair{CLOSE, true}, std::pair{FULL, true}, std::pair{SLEEVE, true}, std::pair{7, false}}) for (int i = 0; i < 40; i++) for (int j = 0; j < 12; j++) log << foldAt(folds(n, round), (double(i) * n) / 40, j / 10.0);
    to.say("folds", log);
  }));
  for (int i = 0; i < 7; i++) for (int lod = 0; lod < 4; lod++)
    if (i < 2 || lod == i % 4) out.push_back(job(Str("game ") + WHO[i] + " " + std::to_string(lod), [=](Notes& to) { build(to, *made(WHO[i], {.lod = lod, .face = (lod + i) % 3 > 0})); }));
  out.push_back(job("game arms", [](Notes& to) { build(to, *made("Outlaw", {.only = "arms"})); }));
  out.push_back(job("game few", [](Notes& to) { build(to, *made("Knight", {.lod = 1, .triangles = 3000, .bones = "few", .face = true, .thing = 200})); }));
  // (lines drawn in a colour or by a name of their own are left out, the eyes of a mask are not)
  out.push_back(job("game lines", [](Notes& to) {
    FlexoidConfig c;
    c.style = Str("faceted"), c.parts = {{"top", "pleatedgown"}, {"bottom", "shellpants"}, {"mask", "jackalmask"}, {"hat", "woundcap"}};
    build(to, *gameBuild(c, {.lod = 0}, true));
  }));
  out.push_back(job("game coloured", [](Notes& to) {
    const auto d = made("Goth", {.lod = 2, .channels = true});
    build(to, *d);
    Named<Str> colors;
    int i = 0;
    if (d->opaque.channels) for (const auto& [k, c] : *d->opaque.channels) colors[k] = colour(i++);
    to.say("tinted", game::tintGame(d->opaque, colors));
  }));
  for (int i = 0; i < 24; i++) out.push_back(job("game anyone " + std::to_string(i), [=](Notes& to) {
    FlexoidConfig c = randomConfig(7000 + i);
    c.style = Str("faceted");
    build(to, *gameBuild(c, {.lod = i % 4, .face = i % 3 == 0}, true));
  }));
  // somebody who is changed, by one maker: colours, hair, a face, how worn a piece is, another piece
  for (const char* style : {"inked", "faceted"}) out.push_back(job(Str("changed ") + style, [=](Notes& to) {
    Flexoid::Maker maker({{.lod = 1, .face = true}, {.lod = 3}}, {}, Flexoid::ALL_OUT);
    FlexoidConfig c = *PRESETS().find("Outlaw");
    c.style = Str(style);
    const auto now = [&](const char* what) { to.say(what, game::packGame(maker.make(c))); };
    now("first"), c.colors["skin"] = "#5a7387", now("skin"), c.parts["hat"] = nullptr, c.parts["hair"] = "ponytail", now("hair");
    c.face = {.brows = "thick", .lines = "aged"}, now("face"), c.parts["top"] = PartSelection{.id = "shirt", .colors = {{"main", "#7a5a2c"}}, .condition = "torn"}, now("torn");
    c.colors["eyes"] = "#3f8f5a", now("eyes");
  }));
  for (int i = 1; i < 4; i++) out.push_back(job(Str("body ") + WHO[i], [=](Notes& to) {
    Flexoid f(styled(WHO[i]));
    meshes(to, f);
    f.expression().face = "grin", f.update(0.3);
    meshes(to, f);
    f.setColor("skin", Str("#566f83")), meshes(to, f);
  }));
  for (const char* who : {"Outlaw", "Samurai"}) for (const bool baked : {false, true}) out.push_back(job(Str("file ") + who + (baked ? " game" : ""), [=](Notes& to) {
    FlexoidOptions o;
    if (baked) o.game = {{.lod = 1, .face = true}};
    Flexoid f(styled(who), o);
    const auto sword = props::makeProp("sword", {.surface = STYLES.faceted});
    if (baked) f.hold(sword.get(), Hand::R);
    tell(to, "plain", exportGLTF(f, {.animations = List<Str>{}, .face = baked}));
    tell(to, "light", exportGLTF(f, {.animations = List<Str>{}, .face = baked, .bones = "used", .merge = true, .quantize = true}));
    f.release(Hand::R);
  }));
  const auto& ids = props::PROP_IDS();
  for (size_t i = 0; i < ids.size(); i++) if (i % 9 == 0 || ids[i] == "greatsword" || ids[i] == "sabre" || ids[i] == "khopesh" || ids[i] == "plough") out.push_back(job("thing " + ids[i], [id = ids[i]](Notes& to) {
    Log log;
    props::makeProp(id, {.surface = STYLES.faceted})->traverse([&](Object3D* o) {
      log << o->name << o->position;
      if (const auto* m = dynamic_cast<const Mesh*>(o)) geometry(log, *m->geometry);
    });
    to.say("made", log);
    for (const int lod : {1, 3}) {
      const game::PropPackData d = game::propPackData(game::asked({id}), {.lod = lod}, STYLES.faceted);
      build(to, d.game), to.say("pack " + std::to_string(lod), game::packProps(d));
    }
  }));
  return out;
}

}  // namespace fx::test
