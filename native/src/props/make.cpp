#include "../cord.h"
#include "../facet/index.h"
#include "../userdata.h"
#include "index.h"

// A prop as an object of the scene: its meshes, its moving parts, its cords.

namespace fx::props {

namespace {

/** A geometry the other way round, left for right, its faces still outward. */
void flip(Geometry& g) {
  g.scale(-1, 1, 1);
  for (size_t k = 0; k + 2 < g.index.size(); k += 3) std::swap(g.index[k + 1], g.index[k + 2]);
}

}  // namespace

void drawn(Geometry& g, const Str& channel, const Fn<void(const Str&, const Vec3&, Vec3&)>& shift, bool mirror, const Str& name) {
  const Floats& pos = g.position;
  const double s = mirror ? -1 : 1;
  Morph shape{.name = name};
  shape.position.resize(pos.size());
  for (size_t i = 0; i < pos.size(); i += 3) {
    Vec3 out;
    shift(channel, Vec3(s * pos[i], pos[i + 1], pos[i + 2]), out);
    shape.position[i] = float(s * out.x);
    shape.position[i + 1] = float(out.y);
    shape.position[i + 2] = float(out.z);
  }
  g.morphs.push_back(std::move(shape));
}

Strung strungAs(const PropDraws& d, bool mirror) { return {.on = false, .reach = d.reach, .nock = {(mirror ? -1 : 1) * d.nock[0], d.nock[1], d.nock[2]}, .with = d.with}; }

std::shared_ptr<Group> makeProp(const PropId& id, const PropOptions& o) {
  const PropDef* def = DEFS().get(id);
  if (!def) throw Refused("no such prop: " + id);
  const auto g = std::make_shared<Group>();
  g->name = id;
  UserData& own = said(g.get());
  own.prop = id;
  own.pinch = def->pinch;
  own.mirrored = o.mirror;
  const Named<Object3D*> nodes = partNodes(id, g.get(), o.mirror, o.tall);
  Named<List<Mesh*>> cords;
  const Named<Str> corded = cordParts(def);
  for (const auto& [name, mv] : def->moves) if (mv.shift) own.bends.push_back(name);
  List<PropPiece> pieces = propPieces(id, o);
  if (surfaceKind(orElse(o.surface, STYLES.inked)) == SurfaceKind::faceted) {
    List<facet::ThingOf> whole;
    for (PropPiece& p : pieces) whole.push_back({p.channel, p.part, std::make_shared<Geometry>(std::move(p.geometry)), p.material, p.sink});
    List<PropPiece> cut;
    for (auto& [i, geometry] : facet::facetThing(whole)) {
      PropPiece& p = cut.emplace_back(pieces[i]);
      p.geometry = std::move(geometry), p.material->vertexColors = true;
      p.material->map = p.material->normalMap = p.material->roughnessMap = nullptr;
    }
    pieces = std::move(cut);
  }
  for (PropPiece& piece : pieces) {
    const auto& [channel, part, _g, material, _s] = piece;
    const auto geometry = std::make_shared<Geometry>(std::move(piece.geometry));
    geometry->skinIndex.clear();
    geometry->skinWeight.clear();
    if (o.mirror) flip(*geometry);
    geometry->computeBoundingSphere();
    if (def->draws) drawn(*geometry, channel, def->draws->shift, o.mirror);
    // (what bends it is a second shape of the thing itself, not of a part that moves on it)
    if (part.empty()) for (const auto& [name, mv] : def->moves) if (mv.shift) drawn(*geometry, channel, mv.shift, o.mirror, name);
    const auto mesh = std::make_shared<Mesh>(geometry, material);
    if (def->draws && includes(def->draws->with, channel)) mesh->visible = false;
    mesh->name = part.empty() ? id + "_" + channel : id + "_" + part + "_" + channel;
    said(mesh.get()).channel = channel;
    mesh->castShadow = mesh->receiveShadow = true;
    if (!def->channels.at(channel).ink) said(mesh.get()).noInk = "clear";
    if (!part.empty() && corded.has(part)) {
      cords[part].push_back(mesh.get());
      g->add(mesh);
    } else if (!part.empty()) {
      Object3D* node = nodes.at(part);
      mesh->translateX(-node->position.x).translateY(-node->position.y).translateZ(-node->position.z);
      node->add(mesh);
    } else g->add(mesh);
  }
  hangCords(id, g.get(), cords, o.mirror);
  // what the fist closes on: as the thing says, else as it is found to be where the hand takes it
  const double hand = orElse(o.hand, 1.0);
  if (def->grip == "handle") own.girth = def->thick ? Opt<FistGirth>(girthOf(*def->thick).times(hand)) : girthIn(g.get(), hand);
  if (def->draws) own.strung = strungAs(*def->draws, o.mirror);
  return g;
}

void hangCords(const PropId& id, Object3D* g, const Named<List<Mesh*>>& meshes, bool mirror) {
  const PropDef* def = DEFS().get(id);
  if (!def) return;
  static const List<Mesh*> none;
  const auto of = [&](const Str& name) -> const List<Mesh*>& { const List<Mesh*>* m = name.empty() ? nullptr : meshes.find(name); return m ? *m : none; };
  for (const auto& [name, cord] : def->cords) said(g).cords.push_back(std::make_shared<Cord>(g, name, cord, of(name), cord.opens ? of(cord.opens->part) : none, mirror));
}

Named<Object3D*> partNodes(const PropId& id, Object3D* g, bool mirror, Opt<double> tall) {
  Named<Object3D*> out;
  const PropDef* def = DEFS().get(id);
  if (!def) return out;
  // (a thing made higher than it is drawn is that much larger all over, and so is where its parts are)
  const double s = mirror ? -1 : 1, k = def->tall && tall ? clamp(*tall, 0.1, 1.5) / *def->tall : 1;
  for (const auto& [name, mv] : def->moves) {
    if (mv.shift) continue;
    const auto n = std::make_shared<Object3D>();
    PropMove way = mv;
    way.at = {s * k * mv.at[0], k * mv.at[1], k * mv.at[2]};
    if (mv.slide) way.slide = V3{s * (*mv.slide)[0], (*mv.slide)[1], (*mv.slide)[2]};
    if (mv.turn) way.turn = V3{(*mv.turn)[0], s * (*mv.turn)[1], s * (*mv.turn)[2]};
    n->name = name;
    n->position.set(way.at[0], way.at[1], way.at[2]);
    said(n.get()).moves = std::move(way);
    n->visible = !mv.loose;
    g->add(n);
    out[name] = n.get();
  }
  return out;
}

Object3D* propPart(Object3D* prop, std::string_view name, double k) {
  if (includes(saidBy(prop).bends, name)) {
    prop->traverse([&](Object3D* o) {
      Mesh* m = dynamic_cast<Mesh*>(o);
      const int* at = m ? m->morphTargetDictionary.find(name) : nullptr;
      if (at) m->morphTargetInfluences[*at] = k;
    });
    return prop;
  }
  for (const auto& n : prop->children) {
    if (n->name != name || !saidBy(n.get()).moves) continue;
    const PropMove& mv = *saidBy(n.get()).moves;
    const V3 slide = orElse(mv.slide, V3{0, 0, 0}), turn = orElse(mv.turn, V3{0, 0, 0});
    const double D = (PI / 180) * k;
    n->position.set(mv.at[0] + slide[0] * k, mv.at[1] + slide[1] * k, mv.at[2] + slide[2] * k);
    n->quaternion.setFromEuler(Euler(turn[0] * D, turn[1] * D, turn[2] * D));
    return n.get();
  }
  return nullptr;
}

Named<Object3D*> propParts(const Object3D* prop) {
  Named<Object3D*> out;
  for (const auto& c : prop->children) if (saidBy(c.get()).moves) out[c->name] = c.get();
  return out;
}

}  // namespace fx::props
