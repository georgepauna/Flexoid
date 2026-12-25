#include "props.h"

#include "../anim/clips.h"
#include "../cord.h"
#include "../userdata.h"

namespace fx::game {

using props::cordParts;
using props::DEFS;
using props::PropDef;

List<PropAsk> asked(const List<PropId>& ids) {
  List<PropAsk> out;
  for (const PropId& id : ids) out.push_back({.id = id});
  return out;
}

namespace {
/**
 * The clips whose left hand is said before the right one in the TypeScript, of those with a prop in both: the order of a
 * pack is that order, and `HandUses` does not keep it. A clip that is not here has its right hand's prop first.
 */
constexpr std::string_view LEFT_FIRST[] = {"Grind", "Fiddle", "Eat", "Measure", "Curl", "TakeNotes", "ShieldGuard", "ShieldBlock", "ShieldBash", "Juggle", "Ski", "Knit", "HoldRegalia"};
}  // namespace

List<PropId> clipProps(const List<Str>& clips, bool also) {
  List<PropId> out;
  const auto add = [&](const PropId& id) { if (!includes(out, id)) out.push_back(id); };
  for (const Str& name : clips) {
    const anim::ClipInfo* info = anim::CLIP_INFO().find(name);
    if (!info) continue;
    const bool left = std::find(std::begin(LEFT_FIRST), std::end(LEFT_FIRST), name) != std::end(LEFT_FIRST);
    for (const Hand h : {left ? Hand::L : Hand::R, left ? Hand::R : Hand::L}) {
      const Opt<anim::HandUse>& use = info->hands[h];
      if (!use) continue;
      if (!use->prop.empty()) add(use->prop);
      if (also) for (const PropId& id : use->also) add(id);
    }
  }
  return out;
}

PropPackData propPackData(const List<PropAsk>& asks, const GameOptions& options) {
  PropPackData out;
  List<GamePiece> pieces;
  for (const PropAsk& a : asks) {
    const Str key = a.key.empty() ? a.id : a.key;
    if (std::any_of(out.props.begin(), out.props.end(), [&](const auto& p) { return p.key == key; })) throw Refused("Two props called \"" + key + "\" in one pack: give one of them a key");
    const PropDef* def = DEFS().get(a.id);
    const Named<Str> cords = cordParts(def);
    for (props::PropPiece& p : props::propPieces(a.id, {.hand = a.hand, .body = a.body, .colors = a.colors, .condition = a.condition, .plain = orElse(a.plain, a.whole)})) {
      const props::PropMove* move = p.part.empty() ? nullptr : def->moves.find(p.part);
      if (a.whole && move && move->loose) continue;
      pieces.push_back({.key = a.id + "_" + p.channel, .geometry = std::make_shared<Geometry>(std::move(p.geometry)), .material = p.material, .sink = p.sink, .thing = !p.part.empty() && (!a.whole || cords.has(p.part)) ? key + "/" + p.part : key});
    }
    out.props.push_back({key, a.id, orElse(a.hand, 1.0), orElse(a.body, orElse(a.hand, 1.0)), a.whole});
  }
  out.game = bakeGameData(pieces, 1, options);
  return out;
}

PropPack::PropPack(PropPackData given) : data(std::move(given)) {
  const std::shared_ptr<const GameBuild> built = gameMeshes(data.game);
  material = built->opaque.material;
  material->name = "flexoid_props";
  for (const auto& [id, mesh] : built->things)
    for (const auto& p : data.props) {
      if (p.key != id) continue;
      const PropDef* def = DEFS().get(p.id);
      Made m{.id = p.id, .hand = p.hand, .body = p.body, .geometry = mesh.geometry};
      if (!p.whole || (def && !def->cords.empty())) m.parts.emplace();
      made[id] = std::move(m);
      break;
    }
  // (a part that moves is a thing of its own in the bake: `gun/magazine`)
  for (const auto& [id, mesh] : built->things) {
    const size_t cut = id.rfind('/');
    if (cut == Str::npos || cut == 0 || made.has(id)) continue;
    Made* of = made.find(std::string_view(id).substr(0, cut));
    if (of && of->parts) (*of->parts)[id.substr(cut + 1)] = mesh.geometry;
  }
}

List<Str> PropPack::keys() const {
  List<Str> out;
  for (const auto& [key, m] : made) out.push_back(key);
  return out;
}

Opt<Str> PropPack::keyFor(const PropId& id, double hand, const Opt<Str>& key) const {
  if (key) if (const Made* m = made.find(*key); m && m->id == id) return key;
  Opt<Str> best;
  double off = INF;
  for (const auto& [k, p] : made) if (p.id == id && abs(p.hand - hand) < off) best = k, off = abs(p.hand - hand);
  return best;
}

std::shared_ptr<Group> PropPack::make(std::string_view name, const Way& way) const {
  const Made* p = made.find(name);
  if (!p) return nullptr;
  const Str key(name);
  const PropDef* def = DEFS().get(p->id);
  const auto shown = [&](const std::shared_ptr<Geometry>& geometry, const Str& called) {
    const auto mesh = std::make_shared<Mesh>(geometry, material);
    mesh->name = called;
    mesh->castShadow = mesh->receiveShadow = true;
    return mesh;
  };
  const auto g = std::make_shared<Group>();
  const auto mesh = shown(p->geometry, key);
  g->name = key;
  UserData& own = said(g.get());
  own.prop = p->id;
  own.packed = true;
  own.pinch = def && def->pinch;
  // (what the fist closes on, where the prop says it: else it is measured on the mesh when a hand takes it)
  if (def && def->thick) own.girth = girthOf(*def->thick).times(p->hand);
  // (the same mesh seen the other way round: a renderer turns the faces of what is scaled so)
  if (way.mirror) own.mirrored = true, mesh->scale.x = -1;
  g->add(mesh);
  // (a cord is bent by itself: each one made has a geometry of its own for it, and the pack's material)
  Named<List<Mesh*>> cords;
  for (const auto& [part, of] : cordParts(def)) {
    const std::shared_ptr<Geometry>* geometry = p->parts ? p->parts->find(part) : nullptr;
    if (!geometry) continue;
    const auto cord = shown(*geometry, key + "_" + part);
    g->add(cord);
    cords[part] = {cord.get()};
  }
  props::hangCords(p->id, g.get(), cords, way.mirror);
  if (p->parts && !p->parts->empty())
    for (const auto& [part, node] : props::partNodes(p->id, g.get(), way.mirror)) {
      const std::shared_ptr<Geometry>* geometry = p->parts->find(part);
      if (!geometry) continue;
      const auto moving = shown(*geometry, key + "_" + part);
      if (way.mirror) moving->scale.x = -1;
      node->add(moving);
      moving->position = node->position.clone().negate();
    }
  return g;
}

}  // namespace fx::game
