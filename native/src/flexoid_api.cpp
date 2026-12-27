// What stands behind include/flexoid.h (native/flexoid.ts). It holds no rules of its own: what a figure is and how it moves,
// the library decides.
#include "../include/flexoid.h"

#include "Flexoid.h"
#include "anim/clips.h"
#include "anim/facing.h"
#include "anim/respond.h"
#include "animals/figure.h"
#include "animals/game.h"
#include "animals/places.h"
#include "cord.h"
#include "expression.h"
#include "facet/net.h"
#include "game/pack.h"
#include "game/props.h"
#include "json.h"
#include "locomotion.h"
#include "patch.h"
#include "presets.h"
#include "props/wind.h"
#include "random.h"
#include "reach.h"
#include "style.h"
#include "tight.h"
#include "userdata.h"
#include "world/aim.h"
#include "world/balance.h"
#include "world/borne.h"
#include "world/legs.h"
#include "world/load.h"
#include "world/look.h"
#include "world/plant.h"
#include "world/room.h"
#include "world/touch.h"

#include <mutex>
#include <set>

namespace fx {
/** Has every leaf bring its things, in the order of leaves.txt: written as the library is built (CMakeLists.txt, port.py). */
void bringAll();
}  // namespace fx

namespace flexoid {

using fx::Refused;
using fx::Str;
using fx::game::GameArrays;
using fx::game::GameData;
using fx::game::GameOptions;
using fx::game::PropPackData;

namespace {

/** Everything that registers itself, once for all threads: from then on it is only read. */
void bring() {
  static const bool there = (fx::bringAll(), true);
  (void)there;
}
/** Runs something in the library, and says why where it was refused. */
template <class Do> auto asked(Do run) {
  using R = std::invoke_result_t<Do>;
  Answer<std::conditional_t<std::is_void_v<R>, bool, R>> out;
  try {
    bring();
    if constexpr (std::is_void_v<R>) run(), out.value = true;
    else out.value = run();
  } catch (const std::exception& e) {
    out.value.reset(), out.why = e.what();
    if (out.why.empty()) out.why = "refused";
  }
  return out;
}

template <class Words> std::vector<std::string> listed(const Words& all) { return {std::begin(all), std::end(all)}; }

// ---- a person --------------------------------------------------------------------

fx::List<GameOptions> optionsOf(const Making& how) {
  // (the white patch and the squares of face and eye have no room in less)
  if (how.atlas && *how.atlas < 32) throw Refused("an atlas is 32 pixels a side at the least, not " + fx::text(*how.atlas));
  fx::List<GameOptions> all;
  for (const double l : how.levels.empty() ? std::vector<double>{1, 2, 3} : how.levels) {
    const int lod = l <= 0 ? 0 : l >= 3 ? 3 : fx::toInt(fx::round(l)), own = std::array{2048, 1024, 512, 256}[lod];
    GameOptions& o = all.emplace_back();
    o.lod = lod, o.face = how.face.value_or(true);
    if (how.atlas && *how.atlas < own) o.atlas = fx::toInt(*how.atlas);
  }
  return all;
}
/** What a thing that the outfit keeps is drawn as: its arrays as they are, and nothing bends it. */
Piece stiff(const Str&, const GameArrays& a) { return fx::tight(a, "thing", {}); }
/** Hoods with a cape that lies on the shoulders: what of the clothes is under it is not there (`hidden.h`), and without it one would see into them. */
constexpr std::string_view CAPED[] = {"coif", "cornerhood", "liripipe", "executionerhood", "cleanhood", "lambhood", "jestercap"};
/** Which vertices go with a head wherever they hang down to, by the slot each mesh of the figure is of: a plait on the chest does, and a veil; not the cape of a hood. */
std::vector<uint32_t> crownOf(const GameArrays& a, bool caped) {
  std::vector<std::pair<int, int>> runs;
  if (a.channels) for (const auto& [name, ch] : *a.channels) {
    const std::string_view slot = std::string_view(name).substr(0, name.find('_'));
    if (!fx::includes(std::array<std::string_view, 6>{"hair", "beard", "hat", "glasses", "mask", "ears"}, slot) || (caped && slot == "hat")) continue;
    for (size_t k = 0; k < ch.at.size(); k += 2) if (ch.at[k + 1]) runs.push_back({ch.at[k], ch.at[k + 1]});
  }
  std::sort(runs.begin(), runs.end());
  std::vector<uint32_t> out;
  for (const auto& [first, many] : runs) {
    if (!out.empty() && out[out.size() - 2] + out.back() == uint32_t(first)) out.back() += uint32_t(many);
    else out.push_back(uint32_t(first)), out.push_back(uint32_t(many));
  }
  return out;
}
/** (the pictures are taken out of the build and not copied: they are most of it) */
template <class Drawn> Level levelOf(GameData& d, int lod, const Drawn& thing, bool caped = false) {
  const auto piece = [&](const GameArrays& a, const char* kind) { Piece p = fx::tight(a, kind, fx::FACE_SHAPES); p.crown = crownOf(a, caped); return p; };
  const auto picture = [](fx::Opt<std::vector<uint8_t>>& p) { return p ? std::move(*p) : std::vector<uint8_t>(); };
  Level out;
  out.level = lod, out.triangles = d.stats.triangles + d.stats.things.value_or(0);
  if (d.opaque.vertices()) out.pieces.push_back(piece(d.opaque, "body"));
  if (d.face) out.pieces.push_back(piece(*d.face, "face"));
  if (d.glass) out.pieces.push_back(piece(*d.glass, "glass"));
  if (d.things) for (const auto& t : *d.things) out.things.push_back({t.id, thing(t.id, t.arrays)});
  out.atlas = std::move(d.atlas), out.side = d.side, out.blocks = d.sharp;
  out.made = picture(d.made), out.glow = picture(d.glow), out.small = d.small;
  out.relief = picture(d.relief), out.stuff = picture(d.stuff), out.faceted = d.faceted, out.white = d.white;
  if (d.faceted) out.skin = 1;
  else if (d.skin) out.skin = *d.skin;
  return out;
}

template <class T> std::vector<T> first(const std::vector<T>& a, size_t n) { return {a.begin(), a.begin() + std::min(n, a.size())}; }
/** A mesh of one triangle, with everything on it that the whole one has. */
GameArrays few(const GameArrays& a) {
  GameArrays out;
  out.position = first(a.position, 9), out.normal = first(a.normal, 9);
  if (a.uv) out.uv = first(*a.uv, 6);
  if (a.inkId) out.inkId = first(*a.inkId, 3);
  if (const int n = a.vertices()) out.color = first(a.color, a.color.size() / n * 3);
  out.skinIndex = first(a.skinIndex, 12), out.skinWeight = first(a.skinWeight, 12);
  if (a.vertices()) out.index = {0, 1, 2};
  if (a.shapes) {
    out.shapes.emplace();
    for (const auto& [name, offsets] : *a.shapes) out.shapes->emplace_back(name, fx::Floats(9));
  }
  return out;
}
/** A build without its pictures, and with one triangle in place of each mesh: what moves a figure asks for no more of it. */
GameData light(const GameData& d) {
  GameData out;
  out.K = d.K, out.faceted = d.faceted, out.opaque = few(d.opaque), out.side = d.side, out.sharp = d.sharp, out.small = d.small, out.stats = d.stats;
  if (d.face) out.face = few(*d.face);
  out.carry = d.carry, out.eye = d.eye, out.beforeEye = d.beforeEye, out.aid = d.aid, out.source = d.source, out.clips = d.clips;
  if (d.things) {
    out.things.emplace();
    for (const auto& t : *d.things) out.things->push_back({t.id, few(t.arrays)});
  }
  return out;
}

void known(const std::string& clip) {
  if (!fx::anim::CLIP_INFO().has(clip)) throw Refused("there is no clip \"" + clip + "\"");
}

/** What a clip is told of its place; refuses what it cannot be told. */
fx::Opt<fx::anim::Workplace> placeOf(const std::string& clip, const Workplace& place) {
  known(clip);
  const auto& takes = fx::anim::CLIP_INFO().at(clip).takes;
  if (!place.height && !place.ahead) return std::nullopt;
  if (!takes) throw Refused("the clip \"" + clip + "\" is not done at a height that can be told");
  if (place.ahead && !takes->ahead) throw Refused("the clip \"" + clip + "\" cannot be told how far ahead");
  for (const auto& v : {place.height, place.ahead}) if (v && !std::isfinite(*v)) throw Refused("a place is so many metres high and so many ahead");
  return fx::anim::Workplace{.height = place.height, .ahead = place.ahead};
}
/** The clips that are to be baked with a person: each the way round they play it, or both. */
fx::List<fx::ClipWish> wishesOf(const Making& how) {
  fx::List<fx::ClipWish> all;
  for (const std::string& clip : how.clips) if (known(clip); !fx::includes(how.bothWays, clip)) all.push_back(clip);
  for (const std::string& clip : how.bothWays) known(clip), all.push_back({clip, false}), all.push_back({clip, true});
  for (const WorkedAt& w : how.worked) all.push_back({w.clip, w.mirror, placeOf(w.clip, w.place)});
  return all;
}

/** The levels of a person, each told which of its vertices are of which slot (`crownOf`): nothing else of a build is changed by that. */
fx::List<GameOptions> levelsOf(const Making& how) {
  fx::List<GameOptions> all = optionsOf(how);
  for (GameOptions& o : all) o.channels = true;
  return all;
}
fx::Flexoid::Out outOf(const Making& how) { return how.things.value_or(true) ? fx::Flexoid::ALL_OUT : fx::Flexoid::Out{}; }
/** All of a person out of their game build. `wanted`: what each of its levels was made with. */
Person personOf(GameData made, const fx::List<GameOptions>& wanted) {
  // (what is kept of somebody does not say it: no mesh is in there)
  made.source->game.channels.reset();
  const auto data = std::make_shared<GameData>(std::move(made));
  const fx::FlexoidConfig& whole = data->source->config;
  constexpr const char* SURFACES[] = {"real", "painted", "inked", "flat", "faceted"};
  Person out;
  out.config = fx::jsonOf(whole);
  const double* height = whole.body.find("height");
  out.height = height ? *height : 1.75;
  out.surface = SURFACES[static_cast<int>(fx::surfaceKind(fx::resolveStyle(whole.style).surface))];
  {
    // (measured on the first level that was asked for)
    const auto shown = fx::Flexoid::fromGameData(data);
    out.hand = fx::handSize(shown->rig), out.body = shown->rig.K / 0.9632;
    for (const fx::Vec3& j : shown->rig.joints) for (const double x : {j.x, j.y, j.z}) out.joints.push_back(x * shown->rig.K);
    for (int b = 0; b < fx::BONE_COUNT; b++) for (fx::Bone up = fx::Bone(b); up != fx::NO_BONE; up = fx::parentOf(up)) if (up == fx::Head) { out.head.push_back(b); break; }
    out.tone = data->tone;
    shown->object->traverse([&](fx::Object3D* o) {
      if (const auto* m = dynamic_cast<const fx::SkinnedMesh*>(o)) out.reach = fx::max(out.reach, fx::reachOf(*m, shown->bones[fx::Hips]));
    });
  }
  out.kept = fx::game::packGame(light(*data));
  // (from here on the build is nobody's but ours)
  const auto* hat = whole.parts.find("hat");
  const bool caped = hat && *hat && fx::includes(CAPED, std::string_view((*hat)->id));
  out.levels.push_back(levelOf(*data, *wanted[0].lod, stiff, caped));
  for (size_t i = 0; i < data->further.size(); i++) out.levels.push_back(levelOf(data->further[i], *wanted[i + 1].lod, stiff, caped));
  return out;
}

Person madeOf(const std::string& config, const Making& how) {
  const auto clips = wishesOf(how);
  const fx::List<GameOptions> wanted = levelsOf(how);
  return personOf(fx::Flexoid::gameData(fx::configOf(config), wanted, {}, outOf(how), clips), wanted);
}

// ---- wounds and bandages ---------------------------------------------------------

fx::List<fx::Patch> patchesOf(const std::vector<Patch>& all) {
  fx::List<fx::Patch> out;
  for (const Patch& p : all) {
    if (!fx::includes(fx::PATCH_KINDS, p.what)) throw Refused("there is no wound \"" + p.what + "\"");
    if (!fx::includes(fx::PATCH_SITES, p.where)) throw Refused("there is no place \"" + p.where + "\" for a wound");
    if (p.side != "L" && p.side != "R") throw Refused("a side is \"L\" or \"R\"");
    for (const double x : {p.size, p.along, p.round, p.turn.value_or(0), p.seed}) if (!std::isfinite(x)) throw Refused("a wound is so large and lies so far from its place");
    out.push_back({p.what, p.where, p.side[0], p.bleeds, fx::max(0.4, fx::min(2, p.size)), fx::max(-0.3, fx::min(0.3, p.along)), p.round, p.turn, p.seed});
  }
  return out;
}
Patched patchedOf(const Person& person, double level, const std::vector<Patch>& patches) {
  const auto on = std::find_if(person.levels.begin(), person.levels.end(), [&](const Level& l) { return l.level == level; });
  if (person.places.empty() && person.joints.size() != fx::BONE_COUNT * 3) throw Refused("there is no place for a wound on this one");
  if (on == person.levels.end()) throw Refused("this person was not made at level " + fx::text(level));
  const fx::List<fx::Patch> all = patchesOf(patches);
  fx::List<GameArrays> own;
  const bool animal = !person.places.empty();
  fx::Ground ground{.K = animal ? person.wound : person.body * 0.9632, .faceted = on->faceted, .white = on->white, .tone = person.tone, .meshes = {}, .bare = {}, .joints = person.joints, .lod = int(level)};
  if (animal) {
    ground.places.emplace();
    for (const WoundPlace& p : person.places) ground.places->push_back({p.where, p.side == "R" ? 'R' : 'L', p.mid, p.down, p.out, p.round, fx::List<int>(p.bones.begin(), p.bones.end()), p.reach});
  }
  std::vector<std::string> kinds;
  for (const Piece& p : on->pieces) if (p.kind != "glass") {
    if (p.at.empty()) throw Refused("the pieces of this level are gone");
    own.push_back(fx::loosen(p, fx::FACE_SHAPES)), kinds.push_back(p.kind);
  }
  fx::Opt<int> skin;
  if (on->skin) skin = int(*on->skin);
  for (const GameArrays& a : own) ground.meshes.push_back(&a), ground.bare.push_back(fx::bareOf(a, skin));
  const fx::Patched laid = fx::layPatches(ground, all);
  Patched out;
  for (size_t i = 0; i < own.size(); i++) if (laid.meshes[i]) out.pieces.push_back(fx::tight(*laid.meshes[i], kinds[i], fx::FACE_SHAPES)), out.triangles += double(laid.meshes[i]->index.size() / 3);
  out.missed.assign(laid.missed.begin(), laid.missed.end());
  return out;
}

// ---- props -----------------------------------------------------------------------

/** The first three rows of a matrix, one after another, at a place in a list. */
void rows(const fx::Mat4& m, float* out) {
  for (int r = 0; r < 3; r++) for (int c = 0; c < 4; c++) out[r * 4 + c] = float(m.elements[c * 4 + r]);
}
bool isPlace(const Str& name) {
  return std::any_of(std::begin(fx::CARRY_NAMES), std::end(fx::CARRY_NAMES), [&](const auto& c) { return c.first == name; });
}

/** Every prop a clip is drawn with: in a hand, borne, let go of and had again, or stood beside the figure. */
std::vector<std::string> propsOf(const Str& name, const fx::anim::ClipInfo& c) {
  std::vector<std::string> all;
  const auto add = [&](const Str& id) { if (!id.empty() && !fx::includes(all, id)) all.push_back(id); };
  for (const fx::Hand h : {fx::Hand::L, fx::Hand::R}) if (c.hands[h]) add(c.hands[h]->prop);
  if (c.borne) add(c.borne->prop);
  for (const auto& t : c.tossed) add(t.prop);
  for (const auto& w : fx::anim::placesOf(name)) add(w.prop);
  return all;
}

/** The rope a part of a prop is the mesh of, if it is one, and whether it is the open shape that comes in the place of the other. */
struct Rope { Str name; const fx::props::PropCord* def = nullptr; bool spread = false; };
Rope ropeOf(const Str& id, const Str& part) {
  const fx::props::PropDef* def = fx::props::getProp(id);
  const fx::Named<Str> cords = fx::props::cordParts(def);
  const Str* name = cords.find(part);
  return name ? Rope{*name, def->cords.find(*name), *name != part} : Rope{};
}
using Entry = PropPackData::Entry;
/** The shapes that bend a prop's mesh, or that of a part of it, in the order they are numbered by. */
std::vector<std::string_view> shapesOf(const Entry& p, const Str& part) {
  const fx::props::PropDef* def = fx::props::getProp(p.id);
  std::vector<std::string_view> names;
  if (const Rope rope = ropeOf(p.id, part); rope.def) {
    if (rope.def->opens && rope.def->opens->to && !rope.spread) names.push_back(fx::OPEN);
    return names;
  }
  if (p.whole || (!part.empty() && !(def->draws && fx::includes(def->draws->with, part)))) return names;
  if (def->draws) names.push_back(fx::game::DRAW);
  for (const auto& [name, mv] : def->moves) if (mv.shift) names.push_back(name);
  return names;
}
/** Which prop of a pack a mesh is of, and which part of it. */
std::pair<const Entry&, Str> whichOf(const PropPackData& d, const Str& id) {
  const size_t cut = id.find('/');
  const Str key = id.substr(0, cut);
  return {*std::find_if(d.props.begin(), d.props.end(), [&](const Entry& p) { return p.key == key; }), cut == Str::npos ? Str() : id.substr(cut + 1)};
}
/** The meshes of a prop out of a pack as they are now, in the space of whatever it is in: its own, those of its parts, its ropes. */
void placed(fx::Object3D* object, const PropPackData& d, std::vector<Placed>& out) {
  const Str key = object->name;
  const Entry& p = whichOf(d, key).first;
  object->traverse([&](fx::Object3D* o) {
    const auto* m = dynamic_cast<const fx::Mesh*>(o);
    if (!m) return;
    const Str part = m->name.size() > key.size() ? m->name.substr(key.size() + 1) : Str();
    const Rope rope = ropeOf(p.id, part);
    const fx::Cord* cord = rope.def ? fx::cordOf(object, rope.name) : nullptr;
    const auto names = shapesOf(p, part);
    Placed& is = out.emplace_back();
    is.id = part.empty() ? key : key + "/" + part, is.shown = true, is.cloth = fx::includes(names, fx::props::CLOTH[0]);
    for (const fx::Object3D* x = o; x; x = x->parent) is.shown = is.shown && x->visible;
    if (!cord) {
      is.at.resize(12), rows(m->matrixWorld, is.at.data());
      for (const std::string_view name : names) {
        const int* k = m->morphTargetDictionary.find(name);
        is.shapes.push_back(k ? float(m->morphTargetInfluences[*k]) : 0);
      }
      return;
    }
    const fx::Doubles R = cord->rows(rope.spread);
    const auto& M = object->matrixWorld.elements;
    is.at.resize(R.size());
    for (size_t i = 0; i < R.size(); i += 12) for (int r = 0; r < 3; r++) for (int c = 0; c < 4; c++) is.at[i + r * 4 + c] = float(M[r] * R[i + c] + M[4 + r] * R[i + 4 + c] + M[8 + r] * R[i + 8 + c] + (c == 3 ? M[12 + r] : 0));
    is.shapes.assign(names.size(), float(cord->open));
  });
}
/** How a prop is turned to stand on its foot, and where that is on it; one with nothing to stand on as it is. */
std::pair<fx::Quat, fx::Vec3> uprightOf(const Entry& p) {
  const auto spots = fx::props::propSpots(p.id, {.hand = p.hand, .body = p.body});
  const fx::V3 *foot = spots ? spots->find("foot") : nullptr, *up = spots ? spots->find("up") : nullptr;
  std::pair<fx::Quat, fx::Vec3> out;
  if (foot && up) out.first.setFromUnitVectors(fx::Vec3((*up)[0], (*up)[1], (*up)[2]), {0, 1, 0}), out.second = fx::Vec3((*foot)[0], (*foot)[1], (*foot)[2]);
  return out;
}
/** A rope without its mesh has one vertex a bone: where its rings are is what `Cord::rows` tells. */
GameArrays laid(const GameArrays& a, const fx::props::PropCord& def) {
  const fx::Doubles at = fx::cordBones(def);
  const size_t n = at.size(), per = a.vertices() ? a.color.size() / a.vertices() : 3;
  GameArrays out;
  for (const double z : at) out.position.insert(out.position.end(), {0, 0, float(z)}), out.normal.insert(out.normal.end(), {0, 1, 0});
  if (a.uv) out.uv = fx::Floats(n * 2);
  if (a.inkId) out.inkId = fx::List<uint8_t>(n);
  out.color.resize(n * per), out.index = {0, 1, 2};
  return out;
}

Props propsMade(const std::vector<Prop>& of, const Making& how) {
  if (of.empty()) throw Refused("no props are asked for");
  const auto called = [](const Prop& o) -> const std::string& { return o.key.empty() ? o.id : o.key; };
  fx::List<fx::game::PropAsk> asks;
  for (const Prop& o : of) {
    const fx::props::PropDef* def = fx::props::getProp(o.id);
    const Str& key = called(o);
    if (!def) throw Refused("there is no prop \"" + o.id + "\"");
    if (isPlace(key) || key.find('/') != Str::npos) throw Refused("a prop cannot go by \"" + key + "\"");
    if (std::count_if(of.begin(), of.end(), [&](const Prop& x) { return called(x) == key; }) > 1) throw Refused("two props go by \"" + key + "\": give one of them another key");
    fx::game::PropAsk& a = asks.emplace_back();
    a.id = o.id, a.key = key, a.hand = o.hand, a.body = o.body, a.whole = o.whole;
    for (const Coloured& c : o.colors) {
      if (!def->channels.has(c.channel)) throw Refused("the prop \"" + o.id + "\" has no colour \"" + c.channel + "\"");
      a.colors[c.channel] = c.color;
    }
    if (!o.condition.empty()) {
      if (fx::conditionLevel(o.condition) < 0) throw Refused("a prop is \"pristine\", \"worn\", \"ragged\" or \"torn\", not \"" + o.condition + "\"");
      a.condition = o.condition;
    }
    for (const auto& k : {o.hand, o.body}) if (k && !(*k > 0)) throw Refused("a prop is made for a hand and a body that have a size");
  }
  const fx::List<GameOptions> wanted = optionsOf(how);
  Props out;
  std::vector<PropPackData> all;
  fx::Opt<double> surface;
  if (how.style) {
    if (!fx::includes(fx::STYLE_NAMES, *how.style)) throw Refused("there is no style \"" + *how.style + "\"");
    surface = fx::resolveStyle(*how.style).surface;
  }
  for (const GameOptions& o : wanted) all.push_back(fx::game::propPackData(asks, o, surface));
  {
    const PropPackData& first = all[0];
    PropPackData kept{light(first.game), first.props};
    if (first.game.things) for (size_t i = 0; i < first.game.things->size(); i++) {
      const auto& t = (*first.game.things)[i];
      const auto [p, part] = whichOf(first, t.id);
      if (const Rope rope = ropeOf(p.id, part); rope.def) (*kept.game.things)[i].arrays = laid(t.arrays, *rope.def);
    }
    out.kept = fx::game::packProps(kept);
    const fx::game::PropPack pack(fx::game::unpackProps(out.kept));
    for (const Entry& p : first.props) {
      const auto o = pack.make(p.key);
      o->updateMatrixWorld(true);
      placed(o.get(), first, out.lying);
      const auto [turn, foot] = uprightOf(p);
      o->quaternion = turn, o->position = fx::Vec3(-foot.x, -foot.y, -foot.z).applyQuaternion(turn);
      o->updateMatrixWorld(true);
      placed(o.get(), first, out.standing);
    }
  }
  for (size_t i = 0; i < all.size(); i++)
    out.levels.push_back(levelOf(all[i].game, *wanted[i].lod, [&](const Str& id, const GameArrays& a) {
      const auto [p, part] = whichOf(all[i], id);
      const Rope rope = ropeOf(p.id, part);
      return fx::tight(rope.def ? fx::roped(a, *rope.def, rope.spread) : a, "thing", shapesOf(p, part));
    }));
  return out;
}

// ---- a figure --------------------------------------------------------------------

fx::Hand handOf(const std::string& hand) {
  if (hand != "L" && hand != "R") throw Refused("a hand is \"L\" or \"R\", not \"" + hand + "\"");
  return hand == "L" ? fx::Hand::L : fx::Hand::R;
}
/** The clip somebody who goes about stands in, and what their fastest is. */
Str idleOf(const Going& how) {
  const Str idle = how.idle.value_or("Idle");
  known(idle);
  return idle;
}
fx::Top topOf(const Going& how) { return how.leaps.value_or(false) ? fx::Top::leaps : fx::Top::sprint; }
/** Refuses what is no part of the body for a gesture. */
void partly(const std::string& part) {
  if (!fx::includes(std::array<std::string_view, 5>{"L", "R", "both", "head", "upper"}, part)) throw Refused("a gesture takes \"L\", \"R\", \"both\", \"head\" or \"upper\" of the body, not \"" + part + "\"");
}

}  // namespace

Answer<Person> make(const std::string& config, const Making& how) {
  return asked([&] { return madeOf(config, how); });
}
/** (its list of clips and levels is read with the first person, so that what is wrong in it is said there) */
struct Maker::Inside {
  Making how;
  fx::List<GameOptions> wanted;
  std::unique_ptr<fx::Flexoid::Maker> who;
};
Maker::Maker(const Making& how) : in(std::make_shared<Inside>(Inside{how, {}, nullptr})) {}
Answer<Person> Maker::make(const std::string& config, const std::vector<double>& levels) const {
  return asked([&] {
    Inside& m = *in;
    if (!m.who) {
      const auto clips = wishesOf(m.how);
      m.wanted = levelsOf(m.how), m.who = std::make_unique<fx::Flexoid::Maker>(m.wanted, std::nullopt, outOf(m.how), clips);
    }
    fx::List<int> which;
    fx::List<GameOptions> of;
    for (const double l : levels) {
      const auto at = std::find_if(m.wanted.begin(), m.wanted.end(), [&](const GameOptions& o) { return *o.lod == l; });
      if (at == m.wanted.end()) throw Refused("this maker was not given level " + fx::text(l));
      if (const int i = int(at - m.wanted.begin()); !fx::includes(which, i)) which.push_back(i), of.push_back(*at);
    }
    return personOf(m.who->make(fx::configOf(config), which), which.empty() ? m.wanted : of);
  });
}
Answer<Patched> patched(const Person& person, double level, const std::vector<Patch>& patches) {
  return asked([&] { return patchedOf(person, level, patches); });
}
Answer<std::vector<Patch>> wounds(const std::string& how, bool bleeds, double seed) {
  return asked([&] {
    std::vector<Patch> all;
    for (const fx::Patch& p : fx::woundsOf(how, bleeds, seed)) all.push_back({p.what, p.where, Str(1, p.side), p.bleeds, p.size, p.along, p.round, p.turn, p.seed});
    return all;
  });
}
Answer<std::string> anyone(double seed, const Chance& of) {
  return asked([&] {
    fx::RandomOptions o;
    o.world = of.world, o.theme = of.theme;
    return fx::jsonOf(fx::randomConfig(seed, o));
  });
}
Answer<std::vector<std::string>> presets() {
  return asked([] {
    std::vector<std::string> names;
    for (const auto& [name, config] : fx::PRESETS()) names.push_back(name);
    return names;
  });
}
Answer<std::string> preset(const std::string& name) {
  return asked([&] {
    const fx::FlexoidConfig* config = fx::PRESETS().find(name);
    if (!config) throw Refused("there is no preset \"" + name + "\"");
    return fx::jsonOf(*config);
  });
}
Answer<std::vector<std::string>> worlds() { return asked([] { return listed(fx::parts::WORLD_IDS()); }); }
Answer<std::vector<std::string>> themes() { return asked([] { return listed(fx::parts::THEMES); }); }

namespace {
/** What of the body a clip is aimed with, in a word. */
const char* aimsOf(const Str& clip) {
  const auto way = fx::world::aimWay(clip);
  if (!way) return "";
  switch (*way) {
    case fx::world::AimWay::barrel: return "barrel";
    case fx::world::AimWay::trunk: return "trunk";
    case fx::world::AimWay::L: return "L";
    case fx::world::AimWay::R: return "R";
    case fx::world::AimWay::both: return "both";
  }
  return "";
}
}  // namespace
Answer<std::vector<CarryOf>> carries() {
  return asked([] {
    std::vector<CarryOf> all;
    for (const auto& [how, w] : fx::world::BORNE_WAYS()) {
      CarryOf c{.how = how, .clip = w.clip, .by = w.by};
      if (!w.also.empty()) {
        const fx::anim::ClipOther& o = fx::anim::CLIP_INFO().at(w.by).with[0];
        c.also = o.clip, c.ahead = o.ahead;
      }
      all.push_back(c);
    }
    return all;
  });
}
Answer<std::vector<ClipOf>> clips() {
  return asked([] {
    std::vector<ClipOf> all;
    for (const Str& name : fx::Flexoid::animations()) {
      const fx::anim::ClipInfo& c = fx::anim::CLIP_INFO().at(name);
      ClipOf& o = all.emplace_back(ClipOf{.name = name, .group = c.group, .label = c.label, .seconds = c.duration, .loop = c.loop, .speed = c.speed.value_or(0), .heading = c.heading.value_or(0), .travels = c.speed.value_or(0) != 0 ? c.travels.value_or(c.duration) : 0, .turn = c.turn.value_or(0)});
      for (const fx::anim::ClipMark& m : c.marks) o.marks.push_back({m.kind, fx::boneName(m.bone), m.t});
      o.from = c.from, o.into = c.into, o.holds = c.holds, o.gesture = c.gesture, o.aims = aimsOf(name), o.props = propsOf(name, c);
      o.ends = c.ends.value_or(fx::V3{});
      if (c.loops) o.loopFrom = (*c.loops)[0], o.loopTo = (*c.loops)[1];
      if (c.takes) o.heights = c.takes->height, o.aheads = c.takes->ahead.value_or(fx::V2{});
      if (c.blow) {
        const auto lands = std::find_if(c.marks.begin(), c.marks.end(), [](const auto& m) { return m.kind == "strike" || m.kind == "launch"; });
        o.blow = {.by = c.blow->by, .bone = lands == c.marks.end() ? std::string() : std::string(fx::boneName(lands->bone)), .at = lands == c.marks.end() ? 0 : lands->t, .free = c.blow->free, .reach = c.blow->reach, .arc = c.blow->arc};
      }
      for (const fx::anim::Partner& w : fx::anim::partners(name)) o.with.push_back({w.clip, w.left, w.ahead, w.yaw, w.after});
      for (const fx::anim::Response& r : fx::anim::RESPONSES().at(name)) if (r.as != "join") o.answers.push_back({.clip = r.clip, .as = r.as, .at = r.at ? std::string(fx::boneName(*r.at)) : std::string(), .ahead = r.apart, .comes = r.comes.value_or(r.apart), .after = r.after, .touch = r.touch});
      for (const fx::Hand h : {fx::Hand::L, fx::Hand::R}) if (const auto& use = c.hands[h]) o.hands.push_back({h == fx::Hand::L ? "L" : "R", use->prop, use->also});
    }
    return all;
  });
}
Answer<Struck> struckFrom(double from, const std::string& how) {
  return asked([&] { const auto a = fx::anim::struckFrom(from, how); return Struck{.clip = a.clip, .mirror = a.mirror, .over = a.over, .side = a.side}; });
}
Answer<std::vector<std::string>> expressions() { return asked([] { return listed(fx::FACE_NAMES()); }); }
Answer<std::vector<std::string>> faceShapes() { return asked([] { return listed(fx::FACE_SHAPES); }); }
Answer<std::vector<uint8_t>> facetPicture() { return asked([]() -> std::vector<uint8_t> { const auto& p = fx::facet::netPicture(); return {p.begin(), p.end()}; }); }
Answer<std::vector<std::string>> bones() {
  return asked([] {
    std::vector<std::string> names;
    for (const fx::Bone b : fx::BONES()) names.push_back(fx::boneName(b));
    return names;
  });
}

Answer<std::vector<PropOf>> props() {
  return asked([] {
    std::vector<PropOf> all;
    for (const fx::props::PropDef* p : fx::props::listProps()) {
      PropOf& o = all.emplace_back(PropOf{.id = p->id, .label = p->label, .about = p->about, .kind = p->kind});
      for (const auto& [name, channel] : p->channels) o.channels.push_back(name);
      for (const auto& [name, move] : p->moves) o.parts.push_back(name);
    }
    return all;
  });
}
fx::props::Wind windOf(const Wind& w) {
  if (!(w.speed >= 0 && std::isfinite(w.speed) && std::isfinite(w.heading))) throw Refused("a wind has a speed of 0 or more, and a way it blows to");
  return {.speed = w.speed, .heading = w.heading};
}
Answer<Pose> alone(const std::vector<Placed>& all, const std::string& key, const Wind& wind, double time) {
  return asked([&] {
    const fx::props::Wind w = windOf(wind);
    if (!std::isfinite(time)) throw Refused("a time is a number of seconds");
    Pose out;
    for (const Placed& p : all) if (p.id == key || (p.id.size() > key.size() && p.id[key.size()] == '/' && p.id.starts_with(key))) out.props.push_back(p);
    if (out.props.empty()) throw Refused("there is no prop \"" + key + "\" among them");
    for (Placed& p : out.props) if (p.cloth) {
      const fx::V3 much = fx::props::flownAt({p.at[2], p.at[6], p.at[10]}, w, time);
      for (size_t i = 0; i < 3; i++) p.shapes[p.shapes.size() - 3 + i] = float(much[i]);
    }
    return out;
  });
}
Answer<Props> makeProps(const std::vector<Prop>& of, const Making& how) {
  return asked([&] { return propsMade(of, how); });
}

Answer<std::vector<std::string>> gaits(const Going& how) {
  return asked([&] {
    std::vector<std::string> all{idleOf(how)};
    for (const Str& name : fx::Locomotion::ladder(topOf(how))) all.push_back(name);
    for (const auto& names : fx::anim::FACING_WAYS()) all.insert(all.end(), names.begin(), names.end());
    return all;
  });
}

struct Figure::Inside {
  std::unique_ptr<fx::Flexoid> who;
  /** Its legs, from the first time it goes about; whether it does so now, and what was asked of it. */
  std::unique_ptr<fx::Locomotion> legs;
  bool goes = false, now = false;
  double want = 0;
  /** What is laid over the clips, each from the first time it is asked for: its feet on the ground, what it aims at, what it watches, and where its hands are sent. */
  std::unique_ptr<fx::world::Planter> feet;
  std::unique_ptr<fx::world::Pointer> aim;
  std::unique_ptr<fx::world::Watcher> eye;
  struct Sent { fx::Vec3 at; double weight; };
  fx::anim::PerHand<std::optional<Sent>> sent;
  /** How it leans over whatever plays, degrees, from the first time that is said. */
  struct Bent { double back, aside, turn, lean; };
  std::optional<Bent> bent;
  /** Its hands on others: whom it is with in a clip for two, and everybody those hands go by. They may be gone before it is. */
  std::unique_ptr<fx::world::Toucher> hands;
  std::weak_ptr<Inside> beside;
  struct Known { std::weak_ptr<Inside> in; const fx::Flexoid* who; };
  std::vector<Known> known;
  /** Who carries it, one or two of them, on what way; and where that has it, once an `update` has found out. */
  std::unique_ptr<fx::world::Borne> borne;
  std::vector<Known> bearers;
  bool walks = false;
  std::optional<Stood> lies;
  /** Where it is in the game's world, and turned how far; and whether its eyes were sent somewhere of their own. */
  fx::Vec3 at;
  double yaw = 0;
  bool looks = false;
  /** The wind where it is, and how long that has blown: another moment of it for every figure. */
  fx::props::Wind wind;
  double aired = 0;
  /** The mesh its face is moved by, where it moves. */
  std::shared_ptr<fx::Mesh> head;
  /** What was passed since the last `update`. */
  std::vector<Mark> passed;
  void findHead() {
    head = nullptr;
    who->object->traverse([this](fx::Object3D* o) {
      if (auto* m = dynamic_cast<fx::Mesh*>(o); m && !m->morphTargetInfluences.empty() && !head) head = std::static_pointer_cast<fx::Mesh>(m->shared_from_this());
    });
  }
  /** What stands for the game's own in a hand that is closed on it. */
  fx::anim::PerHand<std::shared_ptr<fx::Object3D>> theirs{std::make_shared<fx::Object3D>(), std::make_shared<fx::Object3D>()};

  using Thing = std::shared_ptr<fx::Object3D>;
  using Pack = std::shared_ptr<const fx::game::PropPack>;
  /** What it is in: a prop of a clip that is the world's stands there. */
  std::shared_ptr<fx::Object3D> round = std::make_shared<fx::Object3D>();
  /** What props it was brought. */
  Pack pack;
  /** A prop it has, with the pack it is of; and whether it was told to take it: then it keeps it when a clip is over. */
  struct Has { Thing object; Pack of; bool own = false; };
  /** In the order it got them. */
  std::vector<Has> has;
  /** The props a clip or a gesture was asked for with: those of the clip that plays have no action here. */
  struct Act { fx::ActionPtr by; fx::List<fx::ClipProp> props; };
  std::vector<Act> acts;
  /** The props a clip is to have rather than its own, and which of the pack's each is. */
  struct Wants { fx::List<Str> prefer; fx::Named<Str> keys; };

  /** Which prop of the library's one of its own is, by its key. */
  const Str* idOf(const Str& key) const {
    if (pack) for (const Entry& p : pack->data.props) if (p.key == key) return &p.id;
    return nullptr;
  }
  /** Which props are to be had with a clip: none, or those it was drawn with, but for the ones that are named. */
  template <class How> std::optional<Wants> wanted(const How& how) const {
    Wants w;
    for (const std::string& key : how.prefer) {
      const Str* id = idOf(key);
      if (!id) throw Refused("there is no prop \"" + key + "\" here: bring it first");
      w.prefer.push_back(*id);
      if (!w.keys.has(*id)) w.keys[*id] = key;
    }
    return pack && how.props.value_or(!w.prefer.empty()) ? std::optional(std::move(w)) : std::nullopt;
  }
  bool isHad(const fx::Object3D* o) const { return std::any_of(has.begin(), has.end(), [&](const Has& h) { return h.object.get() == o; }); }

  /** What a clip has with it from now on, or a gesture; the props of the clip before are gone, but for those this one has as well. */
  void act(const fx::ActionPtr& by, const Str& clip, const std::optional<Wants>& wants, const std::optional<bool>& mirror) {
    Act now{by, {}};
    if (wants) {
      fx::PropsFor o;
      o.mirror = mirror, o.prefer = wants->prefer, o.pack = pack.get(), o.keys = wants->keys, o.only = true;
      now.props = who->propsFor(clip, o);
    }
    // (one that was sent away by this, and what another has in a hand that is this one's now)
    const auto on = who->gestureActions();
    const auto inHand = [](const fx::ClipProp& p) { return !p.world && !p.borne; };
    std::vector<Act> ended;
    std::vector<Thing> old, used;
    for (Act& a : acts) {
      const bool gone = a.by == by || (a.by && !fx::includes(on, who->renewed(a.by)));
      const auto ends = [&](const fx::ClipProp& p) { return gone || (inHand(p) && std::any_of(now.props.begin(), now.props.end(), [&](const fx::ClipProp& q) { return inHand(q) && q.hand == p.hand; })); };
      Act& e = ended.emplace_back(Act{a.by, {}});
      for (const fx::ClipProp& p : a.props) if (ends(p)) e.props.push_back(p), old.push_back(p.object);
      std::erase_if(a.props, ends);
    }
    for (fx::ClipProp& p : now.props) {
      // (the very thing the hand has already, or the clip before had, goes on being that)
      const auto same = [&](const Thing& o) { return o && !fx::includes(used, o) && isHad(o.get()) && o->name == p.object->name && fx::saidBy(o.get()).mirrored == fx::saidBy(p.object.get()).mirrored; };
      if (const fx::Object3D* in = who->holding(p.hand); in && isHad(in)) {
        const Thing o = std::find_if(has.begin(), has.end(), [&](const Has& h) { return h.object.get() == in; })->object;
        if (same(o)) { used.push_back(p.object = o); continue; }
      }
      if (const auto o = std::find_if(old.begin(), old.end(), same); o != old.end()) p.object = *o;
      used.push_back(p.object);
    }
    over(ended, used);
    std::erase_if(acts, [](const Act& a) { return a.props.empty(); });
    for (const Thing& o : used) if (!isHad(o.get())) has.push_back({o, pack});
    if (!now.props.empty()) acts.push_back(now);
    const double t = by ? by->time : who->clipTime();
    for (const fx::ClipProp& p : now.props) who->propAt(p, t);
    tidy();
  }
  /** These are over: what they had is gone, but for what it was told to take and has in a hand still. */
  void over(const std::vector<Act>& these, const std::vector<Thing>& but = {}) {
    for (const Act& a : these)
      for (const fx::ClipProp& p : a.props) {
        const Thing o = p.object;
        std::optional<fx::Hand> hand;
        for (const fx::Hand h : {fx::Hand::R, fx::Hand::L}) if (who->holding(h) == o.get()) hand = h;
        if (fx::includes(but, o) || (hand && std::any_of(has.begin(), has.end(), [&](const Has& h) { return h.object == o && h.own; }))) continue;
        if (hand) who->release(*hand);
        o->removeFromParent();
      }
    tidy();
  }
  /** A hand is the game's own from now on: what a clip had in it is no longer the clip's to put there. */
  void free(fx::Hand hand) {
    if (const fx::Object3D* had = who->holding(hand)) for (Act& a : acts) std::erase_if(a.props, [&](const fx::ClipProp& p) { return p.object.get() == had; });
  }
  /** What is nowhere any more is not had, nor what stands about and is no clip's. */
  void tidy() {
    for (const Has& h : has)
      if (h.object->parent == round.get() && std::none_of(acts.begin(), acts.end(), [&](const Act& a) { return std::any_of(a.props.begin(), a.props.end(), [&](const fx::ClipProp& p) { return p.object == h.object; }); })) h.object->removeFromParent();
    std::erase_if(has, [&](const Has& h) {
      const fx::Object3D* o = h.object.get();
      while (o && o != round.get()) o = o->parent;
      return !o;
    });
  }
  /** The legs on the ground, the arms and the trunk on their aim, the head to what it watches, and the hands last, from where all that has the shoulders. */
  void lay(double dt) {
    if (feet && (!borne || walks)) {
      // (the feet stay where they are in the world, and the bones are the figure's: it is there only for as long as this takes)
      out(true);
      feet->update(dt);
      out(false);
    }
    // (the trunk leans under all that the arms and the head do; the shoulders on top of what an aim or a head that turns has made of them)
    if (bent) fx::world::leanTrunk(*who, who->object, bent->back, bent->aside);
    if (aim) aim->update(dt);
    const bool aims = aim && aim->aimer.weight > 0;
    if (eye) eye->over = aims, eye->update(dt);
    if (bent) fx::world::turnChest(*who, who->object, bent->turn, bent->lean, aims || (eye && eye->chestYaw != 0));
    if (hands) touch();
    if (borne) lie();
    bool any = false;
    for (const fx::Hand h : {fx::Hand::L, fx::Hand::R}) if (sent[h]) fx::anim::reachTo(*who, h, sent[h]->at, sent[h]->weight, {.wrist = true}), any = true;
    if (any) who->turnShoulders();
  }
  /** Of somebody who is no more nothing is touched again, and whoever the hands no longer go by is forgotten. */
  void gone() {
    std::erase_if(known, [&](const Known& k) {
      if (k.in.expired()) return hands->gone(k.who), true;
      return !hands->minds(k.who) && k.in.lock() != beside.lock();
    });
  }
  /** Its hands go by somebody from now on. */
  void knows(const std::shared_ptr<Inside>& them) {
    if (!hands) hands = std::make_unique<fx::world::Toucher>(*who);
    gone();
    if (std::none_of(known.begin(), known.end(), [&](const Known& k) { return k.who == them->who.get(); })) known.push_back({them, them->who.get()});
  }
  /** The hands on whoever they are on, each body where it stands in the world for as long as this takes. */
  void touch() {
    gone();
    const std::shared_ptr<Inside> with = beside.lock();
    std::vector<std::shared_ptr<Inside>> all;
    for (const Known& k : known) all.push_back(k.in.lock());
    hands->other = with ? with->who.get() : nullptr;
    hands->back = bent ? bent->back : 0, hands->aside = bent ? bent->aside : 0;
    for (const bool there : {true, false}) {
      out(there);
      for (const auto& f : all) f->out(there);
      if (there) hands->update();
    }
  }
  /** Its body out in the game's world, where it stands or is carried, and home again: for whoever has to know two of them beside each other. */
  void out(bool there) const {
    fx::Object3D& root = *who->object;
    const fx::Vec3 to = lies ? fx::Vec3(lies->at) : at;
    root.position = there ? to : fx::Vec3();
    if (there) root.quaternion.setFromAxisAngle({0, 1, 0}, (lies ? lies->yaw : yaw) * fx::PI / 180);
    else root.quaternion.identity();
  }
  /** It is where whoever carries it has it. Without them it is where it was put. */
  void lie() {
    std::vector<std::shared_ptr<Inside>> all;
    for (const Known& k : bearers) if (const auto f = k.in.lock()) all.push_back(f); else borne->gone(k.who);
    std::erase_if(bearers, [](const Known& k) { return k.in.expired(); });
    lies = {};
    if (!*borne) return;
    out(true);
    for (const auto& f : all) f->out(true);
    borne->update();
    lies = Stood{borne->at.toArray(), borne->yaw};
    out(false);
    for (const auto& f : all) f->out(false);
  }
  /** Nobody carries it any more. */
  void down() {
    if (!borne) return;
    for (const Known& k : bearers) if (k.in.expired()) borne->gone(k.who);
    borne->off(), borne.reset(), bearers.clear(), lies = {};
  }
  /** Nothing is laid over the clips any more but the ground, which stays where it is. */
  void bare() {
    if (feet) feet->reset();
    if (aim) aim->release();
    if (eye) eye->release();
    if (std::exchange(bent, {})) fx::world::leanTrunk(*who, who->object, 0), fx::world::turnChest(*who, who->object, 0);
    down();
    if (hands) gone(), hands->back = hands->aside = 0, hands->release(), hands.reset(), beside.reset(), known.clear();
    for (const fx::Hand h : {fx::Hand::L, fx::Hand::R}) if (std::exchange(sent[h], {})) fx::anim::reachEnd(*who, h);
    who->turnShoulders();
  }
  /** It goes about no longer: a clip is played. */
  void stand() {
    if (std::exchange(goes, false)) legs->reset();
  }
  fx::world::Pointer& aims() {
    if (!aim) aim = std::make_unique<fx::world::Pointer>(*who);
    return *aim;
  }
  /** What the clip and the gestures take up or leave is in the hand or stands, as they have it now. */
  void go() {
    if (acts.empty()) return;
    const auto on = who->gestureActions();
    std::vector<Act> ended;
    for (Act& a : acts) if (a.by) a.by = who->renewed(a.by);
    std::erase_if(acts, [&](const Act& a) { return a.by && !fx::includes(on, a.by) && (ended.push_back(a), true); });
    over(ended);
    for (const Act& a : acts) for (const fx::ClipProp& p : a.props) who->propAt(p, a.by ? a.by->time : who->clipTime());
    tidy();
  }
};
namespace {
fx::Vec3 pointOf(const std::array<double, 3>& at) {
  for (const double v : at) if (!std::isfinite(v)) throw Refused("a point is three numbers, in metres");
  return fx::Vec3(at);
}
}  // namespace
Figure::Inside& Figure::inside() const {
  if (!in) throw Refused("there is no figure here: Figure::make gives one");
  return *in;
}

namespace {
/** Somebody, or an animal, as they were read from what was kept of them, and the bytes that was read from. */
template <class Data> struct Read {
  std::vector<uint8_t> from;
  Data data;
};
/**
 * The person of these bytes: read once, for as long as a figure of theirs is there. The next figure is made of the same, and
 * the clips kept with them are there once for all of them (`fx::game::clipOf`). The bytes are compared, all of them: that is
 * a twentieth of a millisecond, and nobody is taken for somebody else.
 */
template <class Data, class Unpack> std::shared_ptr<const Data> readOnce(const std::vector<uint8_t>& kept, Unpack unpack) {
  static std::mutex lock;
  static std::vector<std::weak_ptr<const Read<Data>>> there;
  const auto same = [&]() -> std::shared_ptr<const Read<Data>> {
    for (const auto& weak : there) if (auto one = weak.lock(); one && one->from == kept) return one;
    return nullptr;
  };
  {
    const std::lock_guard held(lock);
    std::erase_if(there, [](const auto& weak) { return weak.expired(); });
    if (const auto one = same()) return {one, &one->data};
  }
  const auto mine = std::make_shared<const Read<Data>>(Read<Data>{kept, unpack(kept)});
  const std::lock_guard held(lock);
  // (another thread may have read them meanwhile)
  if (const auto one = same()) return {one, &one->data};
  there.push_back(mine);
  return {mine, &mine->data};
}
}  // namespace

Answer<Figure> Figure::make(const std::vector<uint8_t>& kept, double seed) {
  return asked([&] {
    Figure out;
    out.in = std::make_shared<Inside>();
    Inside& in = *out.in;
    in.who = fx::Flexoid::fromGameData(readOnce<GameData>(kept, [](const auto& bytes) { return fx::game::unpackGame(bytes); }));
    in.who->seed = seed;
    in.round->add(in.who->object);
    in.who->onMark = [&in](const fx::anim::ClipMark& m, const Str& clip) { in.passed.push_back({m.kind, fx::boneName(m.bone), clip, m.t}); };
    in.findHead();
    return out;
  });
}
Answer<bool> Figure::change(const std::vector<uint8_t>& kept) const {
  return asked([&] {
    Inside& in = inside();
    in.who->setGameData(readOnce<GameData>(kept, [](const auto& bytes) { return fx::game::unpackGame(bytes); }));
    in.findHead(), in.tidy();
    // (another skeleton stands as it was made until a clip is laid on it: the pose it had, and nothing is passed on the way)
    if (const auto laid = update(0); !laid) throw Refused(laid.why);
  });
}

Answer<double> Figure::play(const std::string& clip, const Playing& how) const {
  return asked([&] {
    Inside& in = inside();
    known(clip);
    const auto wants = in.wanted(how);
    fx::PlayOptions o;
    o.fade = how.fade, o.loop = how.loop, o.speed = how.speed, o.at = how.at.value_or(0), o.mirror = how.mirror;
    in.stand();
    const double duration = in.who->play(clip, o)->getClip()->duration;
    in.act(nullptr, clip, wants, how.mirror);
    return duration;
  });
}
Answer<bool> Figure::gesture(const std::string& clip, const Gesturing& how) const {
  return asked([&] {
    Inside& in = inside();
    known(clip);
    if (how.part) partly(*how.part);
    const auto wants = in.wanted(how);
    fx::GestureOptions o;
    o.fade = how.fade, o.loop = how.loop, o.speed = how.speed, o.part = how.part.value_or(""), o.hold = how.hold, o.mirror = how.mirror;
    in.act(in.who->gesture(clip, o), clip, wants, how.mirror);
  });
}
Answer<bool> Figure::go(double speed, double heading, const Going& how) const {
  return asked([&] {
    Inside& in = inside();
    if (!(speed >= 0 && std::isfinite(speed) && std::isfinite(heading))) throw Refused("it goes at a speed of 0 or more, one way or another");
    const Str idle = idleOf(how);
    if (!in.legs || in.legs->idle != idle) {
      in.stand();
      fx::LocomotionOptions o;
      o.idle = idle, o.fit = true;
      in.legs = std::make_unique<fx::Locomotion>(*in.who, o);
    }
    in.legs->top = topOf(how), in.legs->heading = heading, in.want = speed, in.now = how.now.value_or(false);
    if (std::exchange(in.goes, true)) return;
    in.legs->reset();
    in.act(nullptr, idle, {}, {});
  });
}
Answer<Gone> Figure::going() const {
  return asked([&] {
    const Inside& in = inside();
    return in.goes ? Gone{in.legs->speed, in.legs->way} : Gone{};
  });
}
Answer<std::vector<WorkSpot>> Figure::workAt(const std::string& clip, const Workplace& place) const {
  return asked([&] {
    fx::Flexoid& who = *inside().who;
    who.workAt(clip, placeOf(clip, place));
    std::vector<WorkSpot> all;
    if (const auto& says = who.getClip(clip)->userData) for (const fx::anim::ClipPlace& w : says->world) all.push_back({w.thing, w.at});
    return all;
  });
}
Answer<bool> Figure::letGo(const std::string& part) const {
  return asked([&] {
    if (!part.empty()) partly(part);
    fx::GestureOptions o;
    o.part = part;
    inside().who->letGo(o);
  });
}
Answer<bool> Figure::jolt(double from, double much) const {
  return asked([&] { inside().who->bearing().jolt(from, much); });
}
Answer<bool> Figure::stop() const {
  return asked([&] {
    Inside& in = inside();
    in.stand();
    in.bare();
    in.who->stop();
    in.over(std::exchange(in.acts, {}));
  });
}
Answer<double> Figure::time() const {
  return asked([&] { return inside().who->clipTime(); });
}
Answer<bool> Figure::pace(double speed) const {
  return asked([&] { return inside().who->pace(speed); });
}
Answer<bool> Figure::paceGesture(double speed, const std::string& part) const {
  return asked([&] {
    if (!part.empty()) partly(part);
    return inside().who->paceGesture(speed, part);
  });
}
Answer<bool> Figure::pause(const std::optional<double>& at) const {
  return asked([&] { return inside().who->pause(at); });
}
Answer<bool> Figure::resume() const {
  return asked([&] { return inside().who->resume(); });
}

Answer<bool> Figure::express(const std::string& face, double amount, bool body) const {
  return asked([&] {
    fx::Flexoid& who = *inside().who;
    if (!fx::includes(fx::FACE_NAMES(), face)) throw Refused("there is no expression \"" + face + "\"");
    who.express(face, {.amount = amount, .body = body ? 1 : 0});
  });
}
Answer<bool> Figure::wear(const std::vector<Worn>& faces, double seconds) const {
  return asked([&] {
    fx::List<fx::Expression::Worn> all;
    if (!(seconds >= 0)) throw Refused("a face takes 0 seconds or more to come");
    for (const Worn& w : faces) {
      if (!fx::includes(fx::FACE_NAMES(), w.face)) throw Refused("there is no expression \"" + w.face + "\"");
      if (!(w.amount >= 0 && w.amount <= 1)) throw Refused("a face is worn from 0 to 1");
      all.push_back({w.face, w.amount});
    }
    inside().who->expression().wear(all, seconds);
  });
}
Answer<bool> Figure::atEase(double seconds) const {
  return asked([&] {
    if (!(seconds >= 0)) throw Refused("a face takes 0 seconds or more to come");
    inside().who->express({}, {.body = 0, .over = seconds});
  });
}
Answer<double> Figure::say(const std::string& text, const std::optional<double>& seconds) const {
  return asked([&] { return inside().who->expression().say(text, seconds); });
}
Answer<bool> Figure::talk(bool on) const {
  return asked([&] { inside().who->expression().talking = on; });
}
Answer<bool> Figure::lookAt(const std::array<double, 3>& at) const {
  return asked([&] {
    Inside& in = inside();
    in.looks = true;
    in.who->expression().lookAt(fx::Vec3(at));
  });
}
Answer<bool> Figure::lookAway() const {
  return asked([&] {
    Inside& in = inside();
    in.looks = false;
    in.who->expression().lookAt(in.eye ? in.eye->on : fx::Opt<fx::Vec3>());
  });
}

Answer<bool> Figure::watch(const std::array<double, 3>& at, double chest, double seconds) const {
  return asked([&] {
    Inside& in = inside();
    if (!(chest >= 0 && chest <= 1)) throw Refused("the chest helps from 0 to 1");
    if (!(seconds >= 0)) throw Refused("a look takes 0 seconds or more");
    const fx::Vec3 to = pointOf(at);
    if (!in.eye) in.eye = std::make_unique<fx::world::Watcher>(*in.who);
    in.eye->turn(to, seconds), in.eye->chest = chest;
    if (!in.looks) in.who->expression().lookAt(to, false, seconds > 0);
  });
}
Answer<bool> Figure::watchOff(double seconds) const {
  return asked([&] {
    Inside& in = inside();
    if (!(seconds >= 0)) throw Refused("a look takes 0 seconds or more");
    if (!in.eye) return;
    in.eye->turn({}, seconds);
    if (!in.looks) in.who->expression().lookAt({});
  });
}
Answer<bool> Figure::aim(double yaw, double pitch) const {
  return asked([&] {
    if (!(std::isfinite(yaw) && std::isfinite(pitch))) throw Refused("an aim is so many degrees to the left, and so many up");
    fx::world::Pointer& aim = inside().aims();
    aim.at.reset();
    aim.on = true, aim.yaw = yaw, aim.pitch = pitch;
  });
}
Answer<bool> Figure::aimAt(const std::array<double, 3>& at) const {
  return asked([&] { inside().aims().at = pointOf(at); });
}
Answer<bool> Figure::aimOff() const {
  return asked([&] {
    Inside& in = inside();
    if (in.aim) in.aim->on = false, in.aim->at.reset();
  });
}
Answer<double> Figure::aimShort() const {
  return asked([&] {
    const Inside& in = inside();
    return in.aim ? in.aim->shortBy() : 0;
  });
}
Answer<bool> Figure::reach(const std::string& hand, const std::array<double, 3>& at, double weight) const {
  return asked([&] {
    Inside& in = inside();
    if (!(weight >= 0 && weight <= 1)) throw Refused("a hand goes from 0 to 1 of the way");
    in.sent[handOf(hand)] = Inside::Sent{pointOf(at), weight};
  });
}
Answer<bool> Figure::reachOff(const std::string& hand) const {
  return asked([&] {
    Inside& in = inside();
    const fx::Hand h = handOf(hand);
    if (std::exchange(in.sent[h], {})) fx::anim::reachEnd(*in.who, h);
  });
}
Answer<bool> Figure::bend(double back, double aside, double turn, double lean) const {
  return asked([&] {
    for (const double v : {back, aside, turn, lean}) if (!std::isfinite(v)) throw Refused("a body leans so many degrees");
    inside().bent = Inside::Bent{back, aside, turn, lean};
  });
}
Answer<bool> Figure::with(const Figure& other) const {
  return asked([&] {
    Inside& me = inside();
    if (&other.inside() == &me) throw Refused("a figure is with somebody else, not with itself");
    me.knows(other.in);
    me.beside = other.in;
  });
}
Answer<bool> Figure::withOff() const {
  return asked([&] { inside().beside.reset(); });
}
Answer<bool> Figure::touch(const std::string& hand, const Figure& other, const std::string& where, const std::string& side, double weight, double meet) const {
  return asked([&] {
    Inside& me = inside();
    Inside& them = other.inside();
    if (&them == &me) throw Refused("a figure is with somebody else, not with itself");
    if (!(weight >= 0 && weight <= 1)) throw Refused("a hand goes from 0 to 1 of the way");
    if (!(meet >= 0)) throw Refused("a hand comes 0 metres or more to meet another");
    const fx::Hand h = handOf(hand);
    const fx::world::BodySpot spot = fx::world::spotOf(where, handOf(side), them.who->rig);
    me.knows(other.in);
    me.hands->hold(h, spot, weight, them.who.get(), meet);
  });
}
Answer<bool> Figure::touchOff(const std::string& hand) const {
  return asked([&] {
    Inside& me = inside();
    const fx::Hand h = handOf(hand);
    // (the one it was on is kept: a hand that came to meet this one goes back at the next `update`)
    if (me.hands) me.gone(), me.hands->letGo(h);
  });
}
Answer<double> Figure::touchShort(const std::string& hand) const {
  return asked([&] {
    const Inside& me = inside();
    const fx::Hand h = handOf(hand);
    return me.hands ? me.hands->shortBy[h] : 0;
  });
}
Answer<bool> Figure::carriedBy(const Figure& by, const std::string& how, double weight, const Figure* also) const {
  return asked([&] {
    Inside& me = inside();
    Inside& them = by.inside();
    Inside* const second = also ? &also->inside() : nullptr;
    if (&them == &me || second == &me || second == &them) throw Refused("a figure is carried by somebody else, not by itself");
    if (!(weight >= 0 && weight <= 1)) throw Refused("somebody is carried from 0 to 1");
    if (!fx::world::BORNE_WAYS().find(how)) throw Refused("nobody is carried \"" + how + "\"");
    if (!me.borne) me.borne = std::make_unique<fx::world::Borne>(*me.who);
    for (const Inside::Known& k : me.bearers) if (k.in.expired()) me.borne->gone(k.who);
    me.borne->on(*them.who, how, weight, second ? second->who.get() : nullptr);
    me.walks = how == "beside";
    me.bearers = {{by.in, them.who.get()}};
    if (second) me.bearers.push_back({also->in, second->who.get()});
  });
}
Answer<bool> Figure::carriedOff() const {
  return asked([&] { inside().down(); });
}
Answer<Stood> Figure::carriedAt() const {
  return asked([&] {
    const Inside& in = inside();
    return in.lies.value_or(Stood{in.at.toArray(), in.yaw});
  });
}
Answer<std::array<double, 4>> Figure::carriedShort() const {
  return asked([&] {
    const Inside& in = inside();
    return in.lies ? in.borne->shortBy() : std::array<double, 4>{};
  });
}
Answer<bool> Figure::ground(const std::function<double(double, double, double)>& height) const {
  return asked([&] {
    Inside& in = inside();
    if (!height) throw Refused("the ground is a function that says how high it is: groundOff leaves it");
    if (!in.feet) in.feet = std::make_unique<fx::world::Planter>(*in.who);
    in.feet->terrain = {.ground = height};
    in.feet->on = true;
  });
}
Answer<bool> Figure::place(const std::array<double, 3>& at, double yaw) const {
  return asked([&] {
    Inside& in = inside();
    const fx::Vec3 to = pointOf(at);
    if (!std::isfinite(yaw)) throw Refused("it is turned so many degrees to its left");
    // (put somewhere else, and not gone there: it stands there as its clip has it)
    if (in.feet && to.distanceTo(in.at) > 1.5) in.feet->reset();
    in.at = to, in.yaw = yaw;
  });
}
Answer<bool> Figure::groundOff() const {
  return asked([&] {
    Inside& in = inside();
    if (in.feet) in.feet->on = false;
  });
}

Answer<bool> Figure::bring(const std::vector<uint8_t>& kept) const {
  return asked([&] { inside().pack = std::make_shared<const fx::game::PropPack>(fx::game::unpackProps(kept)); });
}
Answer<bool> Figure::take(const std::string& thing, const std::string& hand) const {
  return asked([&] {
    Inside& in = inside();
    const fx::Hand h = handOf(hand);
    if (fx::Object3D* kept = in.who->thing(thing)) return in.free(h), in.who->hold(kept, h);
    const Str* id = in.idOf(thing);
    if (!id) throw Refused(isPlace(thing) ? "the outfit keeps nothing at \"" + thing + "\"" : "there is no prop \"" + thing + "\" here: bring it first");
    // (the other way round in the hand it was not made for)
    const auto own = fx::game::propHand(*id);
    const auto o = in.pack->make(thing, {.mirror = own && *own != h});
    in.free(h);
    in.has.push_back({o, in.pack, true});
    in.who->hold(o.get(), h);
    in.tidy();
  });
}
Answer<bool> Figure::putBack(const std::string& hand, const std::string& thing) const {
  return asked([&] {
    Inside& in = inside();
    const fx::Hand h = handOf(hand);
    in.free(h);
    in.who->stow(h, thing);
  });
}
Answer<bool> Figure::grasp(const std::string& hand, const std::array<double, 2>& thick) const {
  return asked([&] {
    Inside& in = inside();
    const fx::Hand h = handOf(hand);
    if (!(thick[0] > 0 && thick[1] > 0)) throw Refused("a handle is thicker than nothing, across and deep");
    in.free(h);
    in.who->hold(in.theirs[h].get(), h, {.thick = fx::FistGirth(thick[0], thick[1])});
    in.tidy();
  });
}
Answer<bool> Figure::open(const std::string& hand) const {
  return asked([&] {
    Inside& in = inside();
    const fx::Hand h = handOf(hand);
    in.free(h);
    in.who->putAway(h);
    in.tidy();
  });
}
Answer<bool> Figure::work(const std::string& prop, const std::string& part, double much) const {
  return asked([&] {
    Inside& in = inside();
    in.tidy();
    bool any = false, had = false;
    for (const Inside::Has& h : in.has) if (h.object->name == prop) any = true, had = (fx::props::propPart(h.object.get(), part, much) != nullptr) || had;
    if (!any) throw Refused("it has no prop \"" + prop + "\"");
    return had;
  });
}

Answer<Stood> Figure::standsAt(const std::string& prop) const {
  return asked([&] {
    Inside& in = inside();
    in.tidy();
    for (const Inside::Has& h : in.has) if (h.object->name == prop) {
      const auto [turn, foot] = uprightOf(whichOf(h.of->data, prop).first);
      in.round->updateMatrixWorld(true);
      const fx::Quat faces = fx::Quat().setFromAxisAngle({0, 1, 0}, in.yaw * fx::PI / 180);
      const fx::Vec3 ahead = fx::Vec3(0, 0, 1).applyQuaternion(fx::Quat(turn).invert()).transformDirection(h.object->matrixWorld);
      const fx::Vec3 at = fx::Vec3(foot).applyMatrix4(h.object->matrixWorld).applyQuaternion(faces).add(in.at);
      return Stood{at.toArray(), fx::atan2(ahead.x, ahead.z) * 180 / fx::PI + in.yaw};
    }
    throw Refused("it has no prop \"" + prop + "\"");
  });
}
Answer<bool> Figure::wind(const Wind& wind) const {
  return asked([&] { inside().wind = windOf(wind); });
}

Answer<std::vector<Mark>> Figure::update(double dt) const {
  return asked([&] {
    Inside& in = inside();
    in.passed.clear();
    if (in.goes) in.legs->update(dt, in.want, in.now);
    // (on a clip that stands still the arms are still where they were sent)
    for (const fx::Hand h : {fx::Hand::L, fx::Hand::R}) if (in.sent[h]) fx::anim::reachClear(*in.who, h);
    in.who->update(dt);
    in.aired += dt;
    in.go();
    in.lay(dt);
    return std::exchange(in.passed, {});
  });
}
Answer<Pose> Figure::pose() const {
  return asked([&] {
    Inside& in = inside();
    fx::Flexoid& who = *in.who;
    const fx::Skeleton& skeleton = *who.skeleton;
    Pose out;
    out.bones.resize(skeleton.bones.size() * 12);
    in.round->updateMatrixWorld(true);
    for (size_t i = 0; i < skeleton.bones.size(); i++) rows(skeleton.bones[i]->matrixWorld * skeleton.boneInverses[i], &out.bones[i * 12]);
    if (in.head) {
      out.face.resize(fx::FACE_SHAPE_COUNT);
      for (int i = 0; i < fx::FACE_SHAPE_COUNT; i++) if (const int* k = in.head->morphTargetDictionary.find(fx::FACE_SHAPES[i])) out.face[i] = float(in.head->morphTargetInfluences[*k]);
    }
    for (const auto& [id, c] : who.carry) {
      const fx::Object3D* o = c.thing ? who.thing(id) : nullptr;
      if (!o) continue;
      Placed& p = out.things.emplace_back();
      p.id = id, p.shown = o->visible, p.at.resize(12);
      rows(o->matrixWorld, p.at.data());
    }
    in.tidy();
    for (const Inside::Has& h : in.has) fx::props::blow(h.object.get(), {.speed = in.wind.speed, .heading = in.wind.heading - in.yaw}, in.aired + 1.7 * who.seed.value_or(0)), placed(h.object.get(), h.of->data, out.props);
    out.grips.resize(24);
    for (const fx::Hand h : {fx::Hand::L, fx::Hand::R}) {
      const fx::Object3D* has = who.holding(h);
      rows((has ? has : who.grips[h])->matrixWorld, &out.grips[h == fx::Hand::L ? 0 : 12]);
    }
    out.eye = who.eyePoint(false).toArray();
    out.hips = fx::Vec3().setFromMatrixPosition(who.bones[fx::Hips]->matrixWorld).toArray();
    if (in.feet) for (const auto& c : in.feet->contacts) out.stands[c.bone == fx::LeftFoot ? 0 : 1] = true;
    return out;
  });
}

// ---- bodies among each other -----------------------------------------------------

namespace {
double finite(double v, const char* what) {
  if (!std::isfinite(v)) throw Refused(std::string(what) + " is a number");
  return v;
}
fx::world::Room roomOf(const Body& b) {
  if (!(b.radius > 0 && b.height > 0 && b.mass > 0)) throw Refused("a body has a radius, a height and a mass");
  return {.at = pointOf(b.at), .radius = b.radius, .height = b.height, .going = pointOf(b.going), .mass = b.mass};
}
std::array<double, 3> three(const fx::Vec3& v) { return {v.x, v.y, v.z}; }
constexpr double TO_RAD = fx::PI / 180;
}  // namespace
struct Crowd::Inside {
  struct One {
    fx::world::Room room;
    std::shared_ptr<fx::world::Met> met;
    bool here = false;
  };
  fx::world::Rooms rooms;
  std::map<int, std::unique_ptr<One>> all;
};
Crowd::Crowd() : in(std::make_shared<Inside>()) {}
Answer<std::vector<Pushed>> Crowd::update(double dt, const std::vector<Body>& bodies) const {
  return asked([&] {
    if (!(dt >= 0 && std::isfinite(dt))) throw Refused("a frame takes 0 seconds or more");
    // (all of them read before any is put anywhere: a refusal leaves the crowd as it was)
    std::vector<fx::world::Room> now;
    std::set<int> seen;
    for (const Body& b : bodies) {
      now.push_back(roomOf(b));
      if (b.yaw) finite(*b.yaw, "the way a body faces");
      if (!seen.insert(b.who).second) throw Refused("body " + std::to_string(b.who) + " is there twice");
    }
    std::erase_if(in->all, [&](const auto& one) { return !seen.count(one.first) && (in->rooms.remove(one.second->met.get()), true); });
    for (size_t i = 0; i < bodies.size(); i++) {
      const Body& b = bodies[i];
      auto& one = in->all[b.who];
      if (!one) one = std::make_unique<Inside::One>(), one->met = in->rooms.add(one->room);
      one->room = now[i];
      fx::world::Met& m = *one->met;
      m.planted = b.planted, m.away = b.away, m.yaw = {};
      if (b.yaw) m.yaw = *b.yaw * TO_RAD;
    }
    in->rooms.update(dt);
    const auto whoIs = [&](const fx::world::Met* m) {
      for (const auto& [who, one] : in->all) if (one->met.get() == m) return who;
      return -1;
    };
    std::vector<Pushed> out;
    for (const Body& b : bodies) {
      const fx::world::Met& m = *in->all.at(b.who)->met;
      Pushed& p = out.emplace_back(Pushed{.who = b.who, .push = three(m.push), .shove = three(m.shove), .slow = m.slow, .pivot = m.pivot / TO_RAD, .turn = m.turn, .lean = m.lean});
      for (const fx::world::MeetEvent& e : m.events) {
        Met met{.with = whoIs(e.with), .kind = e.kind == fx::world::Meeting::brush ? "brush" : e.kind == fx::world::Meeting::slide ? "slide" : "bump", .speed = e.speed, .at = three(e.at), .normal = three(e.normal)};
        met.impact.bone = fx::boneName(e.contact.bone);
        if (e.contact.blow) met.impact.dir = three(e.contact.blow->dir), met.impact.speed = e.contact.blow->speed, met.impact.mass = e.contact.blow->mass;
        p.met.push_back(met);
      }
    }
    return out;
  });
}
Answer<std::array<double, 3>> steer(const Body& me, const std::vector<Body>& others, const std::array<double, 3>& want, double care, double ahead) {
  return asked([&] {
    if (!(care >= 0 && care <= 1)) throw Refused("one cares from 0 to 1");
    finite(ahead, "how far ahead one looks");
    std::vector<fx::world::Room> rooms;
    for (const Body& b : others) if (!b.away) rooms.push_back(roomOf(b));
    fx::List<const fx::world::Room*> all;
    for (const auto& r : rooms) all.push_back(&r);
    return three(fx::world::steer(roomOf(me), all, pointOf(want), care, ahead));
  });
}

struct Load::Inside {
  fx::world::Load load;
  std::vector<Handle> handles;
  /** Whoever has a handle, by its number. They may be gone before it is. */
  struct Has { std::weak_ptr<Figure::Inside> in; const fx::Flexoid* who; };
  std::map<int, Has> has;
  explicit Inside(const fx::world::LoadOf& of) : load(of) {
    for (const fx::world::Handle& h : of.handles) handles.push_back({h.at.toArray(), h.along.toArray()});
  }
  void tidy() {
    std::erase_if(has, [&](const auto& h) { return h.second.in.expired() && (load.gone(h.second.who), true); });
  }
  int known(int handle) const {
    if (handle < 0 || handle >= int(handles.size())) throw Refused("it has no such handle: they are numbered from 0");
    return handle;
  }
};
Answer<Load> Load::make(const std::string& prop) {
  return asked([&] {
    Load out;
    out.in = std::make_shared<Inside>(fx::world::loadOf(prop));
    return out;
  });
}
Answer<Load> Load::make(const std::vector<Handle>& handles, const std::array<double, 3>& up, bool hangs) {
  return asked([&] {
    if (handles.empty()) throw Refused("a thing is carried by its handles: it has none");
    fx::world::LoadOf of{.up = pointOf(up), .hangs = hangs};
    if (of.up.lengthSq() < 1e-12) throw Refused("up is some way");
    for (const Handle& h : handles) {
      of.handles.push_back({pointOf(h.at), pointOf(h.along).normalize()});
      if (of.handles.back().along.lengthSq() < 0.5) throw Refused("a handle runs some way");
    }
    Load out;
    out.in = std::make_shared<Inside>(of);
    return out;
  });
}
std::vector<Handle> Load::handles() const {
  return in ? in->handles : std::vector<Handle>{};
}
Answer<bool> Load::by(int handle, const Figure& who, const std::string& hand, const std::string& how, double weight) const {
  return asked([&] {
    if (!in) throw Refused("there is no load here: Load::make gives one");
    const auto& them = who.inside();
    if (how != "hand" && how != "shoulder") throw Refused("a handle is had in the \"hand\" or on the \"shoulder\"");
    if (!(weight >= 0 && weight <= 1)) throw Refused("a handle is somebody's from 0 to 1");
    in->known(handle), in->tidy();
    in->load.by(handle, *them.who, handOf(hand), how == "shoulder", weight);
    in->has[handle] = {who.in, them.who.get()};
  });
}
Answer<bool> Load::leave(int handle) const {
  return asked([&] {
    if (!in) throw Refused("there is no load here: Load::make gives one");
    in->known(handle), in->tidy();
    in->load.leave(handle), in->has.erase(handle);
  });
}
Answer<std::array<float, 12>> Load::update() const {
  return asked([&] {
    if (!in) throw Refused("there is no load here: Load::make gives one");
    in->tidy();
    for (const auto& [i, h] : in->has) h.in.lock()->out(true);
    in->load.update();
    for (const auto& [i, h] : in->has) h.in.lock()->out(false);
    std::array<float, 12> at{};
    rows(in->load.matrix, at.data());
    return at;
  });
}
Answer<double> Load::shortBy(int handle) const {
  return asked([&] {
    if (!in) throw Refused("there is no load here: Load::make gives one");
    const auto s = in->load.shortBy.find(in->known(handle));
    return s == in->load.shortBy.end() ? 0 : s->second;
  });
}

struct Footing::Inside {
  fx::world::Balancer body;
  explicit Inside(const fx::world::BalancerOptions& o) : body(o) {}
};
Footing::Footing(double height, std::optional<double> mass) {
  // (a constructor has no answer to refuse with: what is no height is that of a grown-up)
  fx::world::BalancerOptions o;
  if (height > 0 && std::isfinite(height)) o.height = height;
  if (mass && *mass > 0) o.mass = *mass;
  in = std::make_shared<Inside>(o);
}
Answer<Upset> Footing::hit(const Impact& by, double braced, std::optional<double> yaw) const {
  return asked([&] {
    if (!(by.speed >= 0 && by.mass >= 0)) throw Refused("a blow has a speed and a mass");
    if (!(braced >= 0 && braced <= 1)) throw Refused("a body is braced from 0 to 1");
    fx::world::Contact c;
    c.bone = fx::boneOf(by.bone), c.blow = fx::world::Contact::Blow{pointOf(by.dir), by.speed, by.mass};
    fx::Opt<double> facing;
    if (yaw) facing = finite(*yaw, "the way a body faces") * TO_RAD;
    const auto u = in->body.hit(c, braced, facing);
    if (!u) return Upset{.kind = "none"};
    using Kind = fx::world::Upset::Kind;
    return Upset{.kind = u->kind == Kind::lean ? "lean" : u->kind == Kind::step ? "step" : "fall", .clip = u->clip, .mirror = u->mirror.value_or(false), .velocity = three(u->velocity), .out = u->out};
  });
}
Answer<bool> Footing::shove(const std::array<double, 3>& accel, double dt) const {
  return asked([&] { in->body.shove(pointOf(accel), finite(dt, "a time")); });
}
Answer<std::string> Footing::land(double drop, double speed) const {
  return asked([&]() -> std::string {
    using Landing = fx::world::Landing;
    const Landing l = in->body.land(finite(drop, "a drop"), finite(speed, "a speed"));
    return l == Landing::none ? "none" : l == Landing::knees ? "knees" : l == Landing::roll ? "roll" : "down";
  });
}
Answer<Carried> Footing::update(double dt) const {
  return asked([&] {
    const auto m = in->body.update(finite(dt, "a time"));
    return Carried{three(m.carry), m.stepped};
  });
}
Answer<Tilt> Footing::tilt(double yaw) const {
  return asked([&] {
    const auto t = in->body.tilt(finite(yaw, "the way a body faces") * TO_RAD);
    return Tilt{t.back, t.aside};
  });
}
std::string Footing::state() const {
  static const char* const names[] = {"steady", "stepping", "falling", "limp", "rising"};
  return names[static_cast<int>(in->body.state)];
}
void Footing::down() const { in->body.down(); }
bool Footing::canRise() const { return in->body.canRise(); }
void Footing::rise() const { in->body.rise(); }
void Footing::up() const { in->body.up(); }

// ---- animals ---------------------------------------------------------------------

namespace {
Person animalMade(const std::string& config, const Making& how) {
  const fx::animals::AnimalConfig c = fx::animals::animalConfigOf(fx::readJson(config));
  if (how.atlas && *how.atlas < 256) throw Refused("the picture of an animal is 256 pixels a side at the least, not " + fx::text(*how.atlas));
  fx::List<int> lods;
  for (const GameOptions& o : optionsOf(how)) lods.push_back(*o.lod);
  fx::animals::AnimalLevels made = fx::animals::animalLevels(c, lods, fx::toInt(how.atlas.value_or(0)));
  const fx::animals::AnimalData data = fx::animals::animalData(*made.animal, how.clips, &c);
  constexpr const char* SURFACES[] = {"real", "painted", "inked", "flat"};
  Person out;
  out.config = fx::stringify(data.config);
  out.height = data.height, out.reach = data.reach;
  out.surface = SURFACES[static_cast<int>(fx::surfaceKind(fx::animals::coatStyle(data.config.style).surface))];
  for (fx::animals::AnimalLevel& l : made.levels) {
    Level& to = out.levels.emplace_back();
    to.level = l.lod, to.triangles = l.triangles;
    to.pieces.push_back(fx::tight(l.opaque, "body", {}));
    if (l.glass) to.pieces.push_back(fx::tight(*l.glass, "glass", {}));
    to.atlas = std::move(l.atlas), to.side = l.side, to.blocks = true;
    if (l.made) to.made = std::move(*l.made);
    if (l.glow) to.glow = std::move(*l.glow);
    to.small = l.small;
    to.white = l.white, to.skin = l.coat;
  }
  const auto& at = data.at;
  out.joints.assign(at.begin(), at.end());
  for (int b = 0; b < int(data.names.size()); b++) for (int up = b; up >= 0; up = data.parents[size_t(up)]) if (data.names[size_t(up)] == "Head") { out.head.push_back(b); break; }
  for (const fx::PatchPlace& p : fx::animals::animalPlaces(*made.animal, data.body.shapes)) out.places.push_back({p.where, std::string(1, p.side), p.mid, p.down, p.out, p.round, std::vector<double>(p.on.begin(), p.on.end()), p.reach});
  out.wound = fx::animals::woundSize(data.body.shapes);
  out.kept = fx::animals::packAnimal(data);
  return out;
}
}  // namespace
Answer<Person> makeAnimal(const std::string& config, const Making& how) {
  return asked([&] { return animalMade(config, how); });
}
Answer<std::vector<AnimalOf>> animals() {
  return asked([] {
    std::vector<AnimalOf> all;
    for (const fx::animals::SpeciesDef* s : fx::animals::listSpecies()) {
      AnimalOf& o = all.emplace_back(AnimalOf{.species = s->id, .label = s->label, .about = s->about, .group = s->group});
      for (const auto& [name, breed] : s->breeds) o.breeds.push_back(name);
      for (const auto& [name, x] : s->sliders) o.sliders.push_back({name, x.label, x.min, x.max, x.def});
      for (const auto& [name, x] : s->options) o.options.push_back({name, x.label, x.values});
      o.patterns = s->patterns;
      for (const auto& [name, color] : s->colors) o.colors.push_back(name);
      for (const auto& [name, clip] : fx::animals::clipTable(*s)) o.clips.push_back(name);
      const fx::animals::Bare bare = fx::animals::strippedAs(*s);
      o.stripped = bare == fx::animals::Bare::skinned ? "skinned" : bare == fx::animals::Bare::plucked ? "plucked" : "";
    }
    return all;
  });
}

struct Animal::Inside {
  fx::animals::AnimalFigure who;
  explicit Inside(std::shared_ptr<const fx::animals::AnimalData> data) : who(std::move(data)) {}
};
Animal::Inside& Animal::inside() const {
  if (!in) throw Refused("there is no animal here: Animal::make gives one");
  return *in;
}
Answer<Animal> Animal::make(const std::vector<uint8_t>& kept) {
  return asked([&] {
    Animal out;
    out.in = std::make_shared<Inside>(readOnce<fx::animals::AnimalData>(kept, fx::animals::unpackAnimal));
    return out;
  });
}
Answer<std::vector<ClipOf>> Animal::clips() const {
  return asked([&] {
    std::vector<ClipOf> all;
    for (const fx::animals::AnimalKeptClip& c : inside().who.data->clips) {
      ClipOf& o = all.emplace_back(ClipOf{.name = c.name, .group = c.kind, .label = c.label, .seconds = c.duration, .loop = c.loop, .speed = fx::abs(c.speed), .heading = c.speed < 0 ? 180.0 : c.heading, .travels = c.speed != 0 ? (c.travels ? c.travels : c.duration) : 0});
      for (const auto& [kind, at] : c.marks) o.marks.push_back({kind, "", at});
      std::stable_sort(o.marks.begin(), o.marks.end(), [](const Moment& a, const Moment& b) { return a.at < b.at; });
      o.from = c.from, o.into = c.into;
      if (c.blow) o.blow = {.by = c.blow->by, .bone = c.blow->bone, .weight = c.blow->weight, .at = c.blow->at, .free = c.blow->free, .reach = c.blow->reach, .arc = c.blow->arc, .to = c.blow->to.value_or(0)};
    }
    return all;
  });
}
Answer<std::vector<std::string>> Animal::bones() const {
  return asked([&] { return listed(inside().who.data->names); });
}
Answer<AnimalBody> Animal::body() const {
  return asked([&] {
    const fx::animals::AnimalData& d = *inside().who.data;
    AnimalBody out{.height = d.height, .length = d.body.length, .width = d.body.width, .bar = d.body.bar};
    for (const auto& g : d.body.gaits) out.gaits.push_back({g.clip, g.speed, g.circle});
    for (const auto& s : d.body.shapes) out.shapes.push_back({s.name, d.names[s.bone], s.bone, s.from, s.to, s.r});
    return out;
  });
}
Answer<bool> Animal::condition(const std::string& how) const {
  return asked([&] {
    constexpr std::string_view WAYS[] = {"whole", "hurt", "badly"};
    for (int i = 0; i < 3; i++) if (how == WAYS[i]) return inside().who.condition(static_cast<fx::animals::AnimalCondition>(i));
    throw Refused("an animal is \"whole\", \"hurt\" or \"badly\" hurt, not \"" + how + "\"");
  });
}
Answer<bool> Animal::flinch(double from, double much) const {
  return asked([&] { inside().who.flinch(finite(from, "the way a blow comes from"), finite(much, "how hard a blow is")); });
}
Answer<double> Animal::play(const std::string& clip, const AnimalPlaying& how) const {
  return asked([&] {
    fx::animals::AnimalFigurePlay o;
    o.fade = how.fade.value_or(0.25), o.speed = how.speed.value_or(1), o.at = how.at.value_or(0), o.loop = how.loop, o.goOn = how.goOn.value_or(true);
    return inside().who.play(clip, o).getClip()->duration;
  });
}
Answer<std::string> Animal::playing() const {
  return asked([&] { return std::string(inside().who.current); });
}
Answer<double> Animal::time() const {
  return asked([&] { return inside().who.time(); });
}
Answer<bool> Animal::pace(double speed) const {
  return asked([&] {
    if (!(speed >= 0 && std::isfinite(speed))) throw Refused("a clip goes on at a speed of 0 or more");
    return inside().who.pace(speed);
  });
}
Answer<bool> Animal::stop() const {
  return asked([&] { inside().who.stop(); });
}
Answer<bool> Animal::watch(const std::array<double, 3>& at) const {
  return asked([&] { inside().who.watched = pointOf(at); });
}
Answer<bool> Animal::watchOff() const {
  return asked([&] { inside().who.watched.reset(); });
}
Answer<std::vector<Mark>> Animal::update(double dt) const {
  return asked([&] {
    std::vector<Mark> passed;
    for (const fx::animals::AnimalMark& m : inside().who.update(dt)) passed.push_back({m.kind, "", m.clip, m.at});
    return passed;
  });
}
Answer<Pose> Animal::pose() const {
  return asked([&] {
    fx::animals::AnimalFigure& who = inside().who;
    const fx::Skeleton& skeleton = *who.skeleton;
    Pose out;
    out.bones.resize(skeleton.bones.size() * 12);
    who.object->updateMatrixWorld(true);
    for (size_t i = 0; i < skeleton.bones.size(); i++) rows(skeleton.bones[i]->matrixWorld * skeleton.boneInverses[i], &out.bones[i * 12]);
    out.eye = who.eye().toArray();
    out.hips = fx::Vec3().setFromMatrixPosition(skeleton.bones[0]->matrixWorld).toArray();
    for (size_t i = 0; i < who.places.size(); i++) {
      Placed& p = out.places.emplace_back();
      p.id = who.data->places[i].name, p.shown = true, p.at.resize(12);
      rows(who.places[i]->matrixWorld, p.at.data());
    }
    return out;
  });
}

// ---- as JSON ---------------------------------------------------------------------

namespace {
/** A field of a struct by the name it has in JSON. */
template <class T, class M> struct Field {
  std::string_view name;
  M T::*at;
  /** Left out where there is nothing in it. */
  bool loose;
};
template <class T, class M> constexpr Field<T, M> field(std::string_view name, M T::*at, bool loose = false) { return {name, at, loose}; }

/** The fields of a struct in their order. */
template <class T> constexpr auto FIELDS = nullptr;
template <> constexpr auto FIELDS<Workplace> = std::tuple(field("height", &Workplace::height), field("ahead", &Workplace::ahead));
template <> constexpr auto FIELDS<WorkedAt> = std::tuple(field("clip", &WorkedAt::clip), field("place", &WorkedAt::place), field("mirror", &WorkedAt::mirror));
template <> constexpr auto FIELDS<WorkSpot> = std::tuple(field("what", &WorkSpot::what), field("at", &WorkSpot::at));
template <> constexpr auto FIELDS<Making> = std::tuple(field("levels", &Making::levels, true), field("face", &Making::face), field("things", &Making::things), field("clips", &Making::clips, true), field("bothWays", &Making::bothWays, true), field("worked", &Making::worked, true), field("atlas", &Making::atlas));
template <> constexpr auto FIELDS<Shapes> = std::tuple(field("of", &Shapes::of), field("at", &Shapes::at), field("step", &Shapes::step), field("turns", &Shapes::turns), field("turn", &Shapes::turn), field("turnStep", &Shapes::turnStep), field("tints", &Shapes::tints), field("tint", &Shapes::tint), field("tintStep", &Shapes::tintStep));
template <> constexpr auto FIELDS<Piece> = std::tuple(field("kind", &Piece::kind), field("vertices", &Piece::vertices), field("min", &Piece::min), field("step", &Piece::step), field("max", &Piece::max), field("at", &Piece::at), field("look", &Piece::look), field("atlasMin", &Piece::atlasMin), field("atlasStep", &Piece::atlasStep), field("index", &Piece::index), field("crown", &Piece::crown, true), field("shapes", &Piece::shapes));
template <> constexpr auto FIELDS<Thing> = std::tuple(field("id", &Thing::id), field("piece", &Thing::piece));
template <> constexpr auto FIELDS<Level> = std::tuple(field("level", &Level::level), field("triangles", &Level::triangles), field("pieces", &Level::pieces), field("things", &Level::things), field("atlas", &Level::atlas), field("side", &Level::side), field("blocks", &Level::blocks), field("made", &Level::made, true), field("glow", &Level::glow, true), field("small", &Level::small), field("relief", &Level::relief, true), field("stuff", &Level::stuff, true), field("faceted", &Level::faceted), field("white", &Level::white), field("skin", &Level::skin));
template <> constexpr auto FIELDS<WoundPlace> = std::tuple(field("where", &WoundPlace::where), field("side", &WoundPlace::side), field("mid", &WoundPlace::mid), field("down", &WoundPlace::down), field("out", &WoundPlace::out), field("round", &WoundPlace::round), field("bones", &WoundPlace::bones), field("reach", &WoundPlace::reach));
template <> constexpr auto FIELDS<Person> = std::tuple(field("config", &Person::config), field("height", &Person::height), field("reach", &Person::reach), field("hand", &Person::hand), field("body", &Person::body), field("surface", &Person::surface), field("joints", &Person::joints, true), field("head", &Person::head, true), field("tone", &Person::tone), field("places", &Person::places, true), field("wound", &Person::wound), field("levels", &Person::levels), field("kept", &Person::kept));
template <> constexpr auto FIELDS<Patch> = std::tuple(field("what", &Patch::what), field("where", &Patch::where), field("side", &Patch::side), field("bleeds", &Patch::bleeds), field("size", &Patch::size), field("along", &Patch::along), field("round", &Patch::round), field("turn", &Patch::turn), field("seed", &Patch::seed));
template <> constexpr auto FIELDS<Patched> = std::tuple(field("pieces", &Patched::pieces), field("triangles", &Patched::triangles), field("missed", &Patched::missed));
template <> constexpr auto FIELDS<Chance> = std::tuple(field("world", &Chance::world), field("theme", &Chance::theme));
template <> constexpr auto FIELDS<Moment> = std::tuple(field("kind", &Moment::kind), field("bone", &Moment::bone), field("at", &Moment::at));
template <> constexpr auto FIELDS<ClipHand> = std::tuple(field("hand", &ClipHand::hand), field("prop", &ClipHand::prop), field("also", &ClipHand::also));
template <> constexpr auto FIELDS<PropOf> = std::tuple(field("id", &PropOf::id), field("label", &PropOf::label), field("about", &PropOf::about), field("kind", &PropOf::kind), field("channels", &PropOf::channels), field("parts", &PropOf::parts));
template <> constexpr auto FIELDS<Coloured> = std::tuple(field("channel", &Coloured::channel), field("color", &Coloured::color));
template <> constexpr auto FIELDS<Prop> = std::tuple(field("id", &Prop::id), field("key", &Prop::key, true), field("colors", &Prop::colors, true), field("condition", &Prop::condition, true), field("hand", &Prop::hand), field("body", &Prop::body), field("whole", &Prop::whole));
template <> constexpr auto FIELDS<Blow> = std::tuple(field("by", &Blow::by), field("bone", &Blow::bone), field("weight", &Blow::weight), field("at", &Blow::at), field("free", &Blow::free), field("reach", &Blow::reach), field("arc", &Blow::arc), field("to", &Blow::to));
template <> constexpr auto FIELDS<ClipOther> = std::tuple(field("clip", &ClipOther::clip), field("left", &ClipOther::left), field("ahead", &ClipOther::ahead), field("yaw", &ClipOther::yaw), field("after", &ClipOther::after));
template <> constexpr auto FIELDS<ClipAnswer> = std::tuple(field("clip", &ClipAnswer::clip), field("as", &ClipAnswer::as), field("at", &ClipAnswer::at), field("ahead", &ClipAnswer::ahead), field("comes", &ClipAnswer::comes), field("after", &ClipAnswer::after), field("touch", &ClipAnswer::touch));
template <> constexpr auto FIELDS<ClipOf> = std::tuple(field("name", &ClipOf::name), field("group", &ClipOf::group), field("label", &ClipOf::label), field("seconds", &ClipOf::seconds), field("loop", &ClipOf::loop), field("speed", &ClipOf::speed), field("heading", &ClipOf::heading), field("travels", &ClipOf::travels), field("turn", &ClipOf::turn), field("marks", &ClipOf::marks), field("from", &ClipOf::from), field("into", &ClipOf::into), field("holds", &ClipOf::holds), field("ends", &ClipOf::ends), field("loopFrom", &ClipOf::loopFrom), field("loopTo", &ClipOf::loopTo), field("heights", &ClipOf::heights), field("aheads", &ClipOf::aheads), field("blow", &ClipOf::blow), field("with", &ClipOf::with), field("answers", &ClipOf::answers), field("gesture", &ClipOf::gesture), field("aims", &ClipOf::aims), field("hands", &ClipOf::hands), field("props", &ClipOf::props));
template <> constexpr auto FIELDS<Struck> = std::tuple(field("clip", &Struck::clip), field("mirror", &Struck::mirror), field("over", &Struck::over), field("side", &Struck::side));
template <> constexpr auto FIELDS<Impact> = std::tuple(field("bone", &Impact::bone), field("dir", &Impact::dir), field("speed", &Impact::speed), field("mass", &Impact::mass));
template <> constexpr auto FIELDS<Body> = std::tuple(field("who", &Body::who), field("at", &Body::at), field("going", &Body::going), field("yaw", &Body::yaw), field("radius", &Body::radius), field("height", &Body::height), field("mass", &Body::mass), field("planted", &Body::planted), field("away", &Body::away));
template <> constexpr auto FIELDS<Met> = std::tuple(field("with", &Met::with), field("kind", &Met::kind), field("speed", &Met::speed), field("at", &Met::at), field("normal", &Met::normal), field("impact", &Met::impact));
template <> constexpr auto FIELDS<Pushed> = std::tuple(field("who", &Pushed::who), field("push", &Pushed::push), field("shove", &Pushed::shove), field("slow", &Pushed::slow), field("pivot", &Pushed::pivot), field("turn", &Pushed::turn), field("lean", &Pushed::lean), field("met", &Pushed::met));
template <> constexpr auto FIELDS<Upset> = std::tuple(field("kind", &Upset::kind), field("clip", &Upset::clip), field("mirror", &Upset::mirror), field("velocity", &Upset::velocity), field("out", &Upset::out));
template <> constexpr auto FIELDS<Carried> = std::tuple(field("carry", &Carried::carry), field("stepped", &Carried::stepped));
template <> constexpr auto FIELDS<Tilt> = std::tuple(field("back", &Tilt::back), field("aside", &Tilt::aside));
template <> constexpr auto FIELDS<Playing> = std::tuple(field("fade", &Playing::fade), field("loop", &Playing::loop), field("speed", &Playing::speed), field("at", &Playing::at), field("mirror", &Playing::mirror), field("props", &Playing::props), field("prefer", &Playing::prefer, true));
template <> constexpr auto FIELDS<Gesturing> = std::tuple(field("fade", &Gesturing::fade), field("loop", &Gesturing::loop), field("speed", &Gesturing::speed), field("part", &Gesturing::part), field("hold", &Gesturing::hold), field("mirror", &Gesturing::mirror), field("props", &Gesturing::props), field("prefer", &Gesturing::prefer, true));
template <> constexpr auto FIELDS<Going> = std::tuple(field("idle", &Going::idle), field("leaps", &Going::leaps), field("now", &Going::now));
template <> constexpr auto FIELDS<Gone> = std::tuple(field("speed", &Gone::speed), field("heading", &Gone::heading));
template <> constexpr auto FIELDS<Mark> = std::tuple(field("kind", &Mark::kind), field("bone", &Mark::bone), field("clip", &Mark::clip), field("at", &Mark::at));
template <> constexpr auto FIELDS<Placed> = std::tuple(field("id", &Placed::id), field("shown", &Placed::shown), field("at", &Placed::at), field("shapes", &Placed::shapes, true), field("cloth", &Placed::cloth));
template <> constexpr auto FIELDS<CarryOf> = std::tuple(field("how", &CarryOf::how), field("clip", &CarryOf::clip), field("by", &CarryOf::by), field("also", &CarryOf::also), field("ahead", &CarryOf::ahead));
template <> constexpr auto FIELDS<Handle> = std::tuple(field("at", &Handle::at), field("along", &Handle::along));
template <> constexpr auto FIELDS<Stood> = std::tuple(field("at", &Stood::at), field("yaw", &Stood::yaw));
template <> constexpr auto FIELDS<Wind> = std::tuple(field("speed", &Wind::speed), field("heading", &Wind::heading));
template <> constexpr auto FIELDS<Props> = std::tuple(field("levels", &Props::levels), field("lying", &Props::lying), field("standing", &Props::standing), field("kept", &Props::kept));
template <> constexpr auto FIELDS<Pose> = std::tuple(field("bones", &Pose::bones), field("face", &Pose::face), field("things", &Pose::things), field("props", &Pose::props), field("places", &Pose::places, true), field("grips", &Pose::grips), field("eye", &Pose::eye), field("hips", &Pose::hips), field("stands", &Pose::stands));
template <> constexpr auto FIELDS<SliderOf> = std::tuple(field("name", &SliderOf::name), field("label", &SliderOf::label), field("min", &SliderOf::min), field("max", &SliderOf::max), field("usual", &SliderOf::usual));
template <> constexpr auto FIELDS<ChoiceOf> = std::tuple(field("name", &ChoiceOf::name), field("label", &ChoiceOf::label), field("values", &ChoiceOf::values));
template <> constexpr auto FIELDS<AnimalOf> = std::tuple(field("species", &AnimalOf::species), field("label", &AnimalOf::label), field("about", &AnimalOf::about), field("group", &AnimalOf::group), field("breeds", &AnimalOf::breeds), field("sliders", &AnimalOf::sliders), field("options", &AnimalOf::options), field("patterns", &AnimalOf::patterns), field("colors", &AnimalOf::colors), field("clips", &AnimalOf::clips), field("stripped", &AnimalOf::stripped));
template <> constexpr auto FIELDS<HitShape> = std::tuple(field("name", &HitShape::name), field("bone", &HitShape::bone), field("index", &HitShape::index), field("from", &HitShape::from), field("to", &HitShape::to), field("radius", &HitShape::radius));
template <> constexpr auto FIELDS<GaitOf> = std::tuple(field("clip", &GaitOf::clip), field("speed", &GaitOf::speed), field("circle", &GaitOf::circle));
template <> constexpr auto FIELDS<AnimalBody> = std::tuple(field("height", &AnimalBody::height), field("length", &AnimalBody::length), field("width", &AnimalBody::width), field("bar", &AnimalBody::bar), field("gaits", &AnimalBody::gaits), field("shapes", &AnimalBody::shapes));
template <> constexpr auto FIELDS<AnimalPlaying> = std::tuple(field("fade", &AnimalPlaying::fade), field("loop", &AnimalPlaying::loop), field("speed", &AnimalPlaying::speed), field("at", &AnimalPlaying::at), field("goOn", &AnimalPlaying::goOn));
template <class T> concept Told = !std::is_null_pointer_v<std::remove_const_t<decltype(FIELDS<T>)>>;
}  // namespace

/** (found by `fx::Json` for every struct above, so not in the unnamed namespace) */
template <Told T> static void writeJson(fx::Json& j, const T& o) {
  const auto write = [&](const auto& f) {
    const auto& v = o.*f.at;
    if constexpr (requires { v.empty(); }) if (f.loose && v.empty()) return;
    j.field(f.name, v);
  };
  j.open();
  std::apply([&](const auto&... f) { (write(f), ...); }, FIELDS<T>);
  j.close();
}

namespace {
/** Reads what is there into what is there for it, and says whether it was of the right kind. One that is not is passed over. */
struct Reader {
  using Value = fx::JsonValue;
  template <class T> static bool set(T& o, std::optional<T> x) { return x ? (o = *x, true) : false; }
  static bool read(const Value& v, double& o) { return set(o, v.asNumber()); }
  static bool read(const Value& v, bool& o) { return set(o, v.asBool()); }
  static bool read(const Value& v, std::string& o) { return v.kind == Value::Kind::string ? (o = v.string, true) : false; }
  template <class T> requires(std::is_arithmetic_v<T>) static bool read(const Value& v, T& o) {
    double x = 0;
    if (!read(v, x)) return false;
    if constexpr (std::is_integral_v<T>) o = static_cast<T>(fx::toUint(x));
    else o = static_cast<T>(x);
    return true;
  }
  template <class T> static bool read(const Value& v, std::optional<T>& o) {
    T x{};
    if (v.isNull() || !read(v, x)) return false;
    o = std::move(x);
    return true;
  }
  template <class T, size_t N> static bool read(const Value& v, std::array<T, N>& o) {
    for (size_t i = 0; i < std::min(N, v.list.size()); i++) read(v.list[i], o[i]);
    return v.kind == Value::Kind::list;
  }
  template <class T> static bool read(const Value& v, std::vector<T>& o) {
    o.resize(v.list.size());
    for (size_t i = 0; i < o.size(); i++) read(v.list[i], o[i]);
    return v.kind == Value::Kind::list;
  }
  template <Told T> static bool read(const Value& v, T& o) {
    std::apply([&](const auto&... f) { ([&] { if (const Value* one = v.find(f.name)) read(*one, o.*f.at); }(), ...); }, FIELDS<T>);
    return v.isObject();
  }
};
template <class T> bool readAs(const std::string& text, T& o) {
  try {
    const fx::JsonValue v = fx::readJson(text);
    if (!v.isObject()) return false;
    T x;
    Reader::read(v, x);
    o = std::move(x);
    return true;
  } catch (const std::exception&) {
    return false;
  }
}
}  // namespace

std::string json(const Workplace& o) { return fx::stringify(o); }
std::string json(const WorkedAt& o) { return fx::stringify(o); }
std::string json(const WorkSpot& o) { return fx::stringify(o); }
std::string json(const Making& o) { return fx::stringify(o); }
std::string json(const Shapes& o) { return fx::stringify(o); }
std::string json(const Piece& o) { return fx::stringify(o); }
std::string json(const Thing& o) { return fx::stringify(o); }
std::string json(const Level& o) { return fx::stringify(o); }
std::string json(const Person& o) { return fx::stringify(o); }
std::string json(const Patch& o) { return fx::stringify(o); }
std::string json(const Patched& o) { return fx::stringify(o); }
std::string json(const Stood& o) { return fx::stringify(o); }
std::string json(const CarryOf& o) { return fx::stringify(o); }
std::string json(const Handle& o) { return fx::stringify(o); }
std::string json(const Chance& o) { return fx::stringify(o); }
std::string json(const Moment& o) { return fx::stringify(o); }
std::string json(const ClipHand& o) { return fx::stringify(o); }
std::string json(const ClipOther& o) { return fx::stringify(o); }
std::string json(const ClipAnswer& o) { return fx::stringify(o); }
std::string json(const Blow& o) { return fx::stringify(o); }
std::string json(const ClipOf& o) { return fx::stringify(o); }
std::string json(const Struck& o) { return fx::stringify(o); }
std::string json(const Impact& o) { return fx::stringify(o); }
std::string json(const Body& o) { return fx::stringify(o); }
std::string json(const Met& o) { return fx::stringify(o); }
std::string json(const Pushed& o) { return fx::stringify(o); }
std::string json(const Upset& o) { return fx::stringify(o); }
std::string json(const Carried& o) { return fx::stringify(o); }
std::string json(const Tilt& o) { return fx::stringify(o); }
std::string json(const PropOf& o) { return fx::stringify(o); }
std::string json(const Coloured& o) { return fx::stringify(o); }
std::string json(const Prop& o) { return fx::stringify(o); }
std::string json(const Props& o) { return fx::stringify(o); }
std::string json(const Playing& o) { return fx::stringify(o); }
std::string json(const Gesturing& o) { return fx::stringify(o); }
std::string json(const Going& o) { return fx::stringify(o); }
std::string json(const Gone& o) { return fx::stringify(o); }
std::string json(const Mark& o) { return fx::stringify(o); }
std::string json(const Placed& o) { return fx::stringify(o); }
std::string json(const Pose& o) { return fx::stringify(o); }
std::string json(const SliderOf& o) { return fx::stringify(o); }
std::string json(const ChoiceOf& o) { return fx::stringify(o); }
std::string json(const AnimalOf& o) { return fx::stringify(o); }
std::string json(const AnimalPlaying& o) { return fx::stringify(o); }
std::string json(const WoundPlace& o) { return fx::stringify(o); }
std::string json(const HitShape& o) { return fx::stringify(o); }
std::string json(const GaitOf& o) { return fx::stringify(o); }
std::string json(const AnimalBody& o) { return fx::stringify(o); }
bool read(const std::string& text, Workplace& o) { return readAs(text, o); }
bool read(const std::string& text, WorkedAt& o) { return readAs(text, o); }
bool read(const std::string& text, WorkSpot& o) { return readAs(text, o); }
bool read(const std::string& text, Making& o) { return readAs(text, o); }
bool read(const std::string& text, Shapes& o) { return readAs(text, o); }
bool read(const std::string& text, Piece& o) { return readAs(text, o); }
bool read(const std::string& text, Thing& o) { return readAs(text, o); }
bool read(const std::string& text, Level& o) { return readAs(text, o); }
bool read(const std::string& text, Person& o) { return readAs(text, o); }
bool read(const std::string& text, Patch& o) { return readAs(text, o); }
bool read(const std::string& text, Patched& o) { return readAs(text, o); }
bool read(const std::string& text, Chance& o) { return readAs(text, o); }
bool read(const std::string& text, Moment& o) { return readAs(text, o); }
bool read(const std::string& text, ClipHand& o) { return readAs(text, o); }
bool read(const std::string& text, ClipOther& o) { return readAs(text, o); }
bool read(const std::string& text, ClipAnswer& o) { return readAs(text, o); }
bool read(const std::string& text, Blow& o) { return readAs(text, o); }
bool read(const std::string& text, ClipOf& o) { return readAs(text, o); }
bool read(const std::string& text, Struck& o) { return readAs(text, o); }
bool read(const std::string& text, Impact& o) { return readAs(text, o); }
bool read(const std::string& text, Body& o) { return readAs(text, o); }
bool read(const std::string& text, Met& o) { return readAs(text, o); }
bool read(const std::string& text, Pushed& o) { return readAs(text, o); }
bool read(const std::string& text, Upset& o) { return readAs(text, o); }
bool read(const std::string& text, Carried& o) { return readAs(text, o); }
bool read(const std::string& text, Tilt& o) { return readAs(text, o); }
bool read(const std::string& text, PropOf& o) { return readAs(text, o); }
bool read(const std::string& text, Coloured& o) { return readAs(text, o); }
bool read(const std::string& text, Prop& o) { return readAs(text, o); }
bool read(const std::string& text, Props& o) { return readAs(text, o); }
bool read(const std::string& text, Playing& o) { return readAs(text, o); }
bool read(const std::string& text, Gesturing& o) { return readAs(text, o); }
bool read(const std::string& text, Mark& o) { return readAs(text, o); }
bool read(const std::string& text, Placed& o) { return readAs(text, o); }
bool read(const std::string& text, Pose& o) { return readAs(text, o); }
bool read(const std::string& text, SliderOf& o) { return readAs(text, o); }
bool read(const std::string& text, ChoiceOf& o) { return readAs(text, o); }
bool read(const std::string& text, AnimalOf& o) { return readAs(text, o); }
bool read(const std::string& text, AnimalPlaying& o) { return readAs(text, o); }
bool read(const std::string& text, WoundPlace& o) { return readAs(text, o); }
bool read(const std::string& text, HitShape& o) { return readAs(text, o); }
bool read(const std::string& text, GaitOf& o) { return readAs(text, o); }
bool read(const std::string& text, AnimalBody& o) { return readAs(text, o); }

// ---- the library itself ----------------------------------------------------------

void start() { asked([] {}); }
void leave() {}

}  // namespace flexoid
