#include "props.h"

#include "../anim/clips.h"
#include "../cord.h"
#include "../facet/game.h"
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

List<PropId> clipProps(const List<Str>& clips, bool also) {
  List<PropId> out;
  const auto add = [&](const PropId& id) { if (!includes(out, id)) out.push_back(id); };
  for (const Str& name : clips) {
    const anim::ClipInfo* info = anim::CLIP_INFO().find(name);
    if (!info) continue;
    const bool left = info->hands.leftFirst;
    for (const Hand h : {left ? Hand::L : Hand::R, left ? Hand::R : Hand::L}) {
      const Opt<anim::HandUse>& use = info->hands[h];
      if (!use) continue;
      if (!use->prop.empty()) add(use->prop);
      if (also) for (const PropId& id : use->also) add(id);
    }
  }
  return out;
}

Opt<Hand> propHand(const PropId& id) {
  const auto hands = [&](const auto& has) {
    std::array<bool, 2> of{};
    for (const auto& [name, info] : anim::CLIP_INFO()) for (const Hand h : {Hand::L, Hand::R}) if (info.hands[h] && has(*info.hands[h])) of[h == Hand::R] = true;
    return of;
  };
  std::array<bool, 2> of = hands([&](const anim::HandUse& use) { return use.prop == id; });
  if (!of[0] && !of[1]) of = hands([&](const anim::HandUse& use) { return includes(use.also, id); });
  return of[0] == of[1] ? std::nullopt : Opt<Hand>(of[0] ? Hand::L : Hand::R);
}
/** How high a thing that is made to measure stands in the clip that is done at it (`ClipPlace.made`), for a body of this size. */
static Opt<double> tallFor(const PropId& id, double body) {
  const PropDef* def = DEFS().get(id);
  if (!def || !def->tall) return {};
  for (const Str& name : anim::CLIP_NAMES()) for (const anim::ClipPlace& w : anim::placesOf(name)) if (w.prop == id && w.made && w.made->tall) return *w.made->tall * (w.body ? body : 1);
  return {};
}

PropPackData propPackData(const List<PropAsk>& asks, const GameOptions& options, Opt<double> surface) {
  PropPackData out;
  List<GamePiece> pieces;
  for (PropAsk a : asks) {
    if (!a.tall) a.tall = tallFor(a.id, orElse(a.body, orElse(a.hand, 1.0)));
    const Str key = a.key.empty() ? a.id : a.key;
    if (std::any_of(out.props.begin(), out.props.end(), [&](const auto& p) { return p.key == key; })) throw Refused("Two props called \"" + key + "\" in one pack: give one of them a key");
    const PropDef* def = DEFS().get(a.id);
    const Named<Str> cords = cordParts(def);
    for (props::PropPiece& p : props::propPieces(a.id, {.hand = a.hand, .body = a.body, .surface = surface, .colors = a.colors, .condition = a.condition, .plain = orElse(a.plain, a.whole), .tall = a.tall, .across = a.across})) {
      // (what is on the string of a bow is there while it is drawn alone: a part that is shown or not)
      const bool nocked = p.part.empty() && def->draws && includes(def->draws->with, p.channel);
      const Str part = nocked ? p.channel : p.part;
      const props::PropMove* move = p.part.empty() ? nullptr : def->moves.find(p.part);
      if (a.whole && (nocked || (move && move->loose))) continue;
      const auto geometry = std::make_shared<Geometry>(std::move(p.geometry));
      // (what bends it is a second shape of the thing itself, not of a part that moves on it)
      if (p.part.empty() && !a.whole) {
        if (def->draws) props::drawn(*geometry, p.channel, def->draws->shift, false, DRAW);
        for (const auto& [name, mv] : def->moves) if (mv.shift) props::drawn(*geometry, p.channel, mv.shift, false, name);
      }
      pieces.push_back({.key = a.id + "_" + p.channel, .geometry = geometry, .material = p.material, .sink = p.sink, .thing = !part.empty() && (!a.whole || cords.has(part)) ? key + "/" + part : key});
    }
    // (what the fist closes on, measured where the prop does not say it: on all of it, before anything of it is thinned)
    Opt<std::array<double, 4>> girth;
    if (def && def->grip == "handle")
      if (const Opt<FistGirth> g = saidBy(props::makeProp(a.id, {.hand = a.hand, .body = a.body, .tall = a.tall, .across = a.across}).get()).girth) girth = {g->x0, g->x1, g->z0, g->z1};
    out.props.push_back({key, a.id, orElse(a.hand, 1.0), orElse(a.body, orElse(a.hand, 1.0)), a.whole, girth});
  }
  out.game = surface && surfaceKind(*surface) == SurfaceKind::faceted ? facet::bakeFacets(std::move(pieces), 1, nullptr, gameSettings(options, 1, true)) : bakeGameData(pieces, 1, options);
  return out;
}

PropPack::PropPack(PropPackData given) : data(std::move(given)) {
  const std::shared_ptr<const GameBuild> built = gameMeshes(data.game);
  material = built->opaque.material;
  material->name = "flexoid_props";
  const auto enter = [&](const Str& key, const std::shared_ptr<Geometry>& geometry) {
    for (const auto& p : data.props) {
      if (p.key != key) continue;
      const PropDef* def = DEFS().get(p.id);
      Made m{.id = p.id, .hand = p.hand, .body = p.body, .girth = p.girth, .geometry = geometry};
      if (!p.whole || (def && !def->cords.empty())) m.parts.emplace();
      made[key] = std::move(m);
      break;
    }
  };
  for (const auto& [id, mesh] : built->things) enter(id, mesh.geometry);
  // (a part that moves is a thing of its own in the bake, `gun/magazine`; and a bola is nothing but its cords)
  for (const auto& [id, mesh] : built->things) {
    const size_t cut = id.rfind('/');
    if (cut == Str::npos || cut == 0 || made.has(id)) continue;
    const Str key = id.substr(0, cut);
    if (!made.has(key)) enter(key, nullptr);
    Made* of = made.find(key);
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
  const auto mesh = p->geometry ? shown(p->geometry, key) : nullptr;
  g->name = key;
  UserData& own = said(g.get());
  own.prop = p->id;
  own.packed = true;
  own.pinch = def && def->pinch;
  // (a pack of an earlier version does not say it: then it is measured on the mesh when a hand takes it)
  if (p->girth) {
    const auto [x0, x1, z0, z1] = *p->girth;
    own.girth = way.mirror ? FistGirth(-x1, -x0, z0, z1) : FistGirth(x0, x1, z0, z1);
  }
  if (mesh && mesh->morphTargetDictionary.has(DRAW) && def && def->draws) own.strung = props::strungAs(*def->draws, way.mirror);
  else if (mesh) for (const auto& [name, at] : mesh->morphTargetDictionary) own.bends.push_back(name);
  // (the same mesh seen the other way round: a renderer turns the faces of what is scaled so)
  own.mirrored = way.mirror;
  if (mesh) {
    if (way.mirror) mesh->scale.x = -1;
    g->add(mesh);
  }
  // (what is on the string of a bow is seen while it is drawn)
  if (def && def->draws && p->parts)
    for (const Str& channel : def->draws->with) {
      const std::shared_ptr<Geometry>* geometry = p->parts->find(channel);
      if (!geometry) continue;
      const auto nocked = shown(*geometry, key + "_" + channel);
      said(nocked.get()).channel = channel;
      nocked->visible = false;
      if (way.mirror) nocked->scale.x = -1;
      g->add(nocked);
    }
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
