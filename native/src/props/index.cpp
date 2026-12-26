#include "index.h"

#include "../config.h"
#include "../handling.h"

namespace fx::props {

const List<PropId>& PROP_IDS() {
  static const List<PropId> ids = [] { List<PropId> out; for (const PropDef& d : DEFS().all) out.push_back(d.id); return out; }();
  return ids;
}

namespace {

const PropDef& known(const PropId& id) {
  const PropDef* def = DEFS().get(id);
  if (!def) throw Refused("no such prop: " + id);
  return *def;
}

}  // namespace

List<PropAbout> describeProps() {
  List<PropAbout> out;
  for (const PropDef* p : listProps()) {
    PropAbout a{.id = p->id, .label = p->label, .about = p->about, .kind = p->kind, .ages = p->ages, .cultures = parts::culturesIn(p->filed), .genres = parts::genresIn(p->filed), .grip = p->grip, .fingers = propFingers(*p), .hangs = p->hangs};
    if (p->ages) a.eras = parts::erasIn(p->filed);
    for (const auto& [k, c] : p->channels) a.channels[k] = {c.label, c.color, c.kind};
    out.push_back(std::move(a));
  }
  return out;
}

void drawProp(const PropId& id, const Mat4& at, const Skin& sk, const ToSink& to, const KeptProp& o) {
  const PropDef& def = known(id);
  Named<std::shared_ptr<Sink>> own;
  // (what is kept on a body is one piece with its moving parts, and has no cord hanging from it)
  Sink none;
  const ToSink m = [&](const Str& ch) -> Sink& {
    std::shared_ptr<Sink>& s = own[ch];
    if (!s) s = std::make_shared<Sink>();
    return *s;
  };
  const Named<Str> cords = cordParts(&def);
  const double hand = orElse(o.hand, 1.0);
  def.build({
    .m = m,
    .part = [&](const Str& name) -> ToSink { return cords.has(name) || (!o.without.empty() && name == o.without) ? ToSink([&](const Str&) -> Sink& { return none; }) : m; },
    .sk = sk, .hand = clamp(hand, 0.8, 1.2), .body = clamp(hand, 0.7, 1.25), .worn = orElse(o.worn, 1), .tall = orElse(def.tall, 0.4), .across = 0.26,
  });
  const Mat3 turn = Mat3().getNormalMatrix(at);
  for (const auto& [ch, sp] : own) {
    const Sink& s = *sp;
    Sink& t = to(ch);
    const int first = t.count();
    Vec3 v;
    for (size_t i = 0; i < s.pos.size(); i += 3) {
      v.set(s.pos[i], s.pos[i + 1], s.pos[i + 2]).applyMatrix4(at);
      t.pos.insert(t.pos.end(), {v.x, v.y, v.z});
      v.set(s.nor[i], s.nor[i + 1], s.nor[i + 2]).applyMatrix3(turn).normalize();
      t.nor.insert(t.nor.end(), {v.x, v.y, v.z});
    }
    t.uv.insert(t.uv.end(), s.uv.begin(), s.uv.end());
    t.si.insert(t.si.end(), s.si.begin(), s.si.end());
    t.sw.insert(t.sw.end(), s.sw.begin(), s.sw.end());
    for (const int i : s.idx) t.idx.push_back(i + first);
    for (size_t i = 0; i < s.grids.size(); i += 3) t.grids.insert(t.grids.end(), {s.grids[i] + first, s.grids[i + 1], s.grids[i + 2]});
  }
}

List<PropPiece> propPieces(const PropId& id, const PropOptions& o) {
  const PropDef& def = known(id);
  MeshBuilder b;
  const int worn = std::max(0, conditionLevel(orElse(o.condition, Condition("worn"))));
  const Named<Str> cords = cordParts(&def);
  const bool facet = surfaceKind(orElse(o.surface, STYLES.inked)) == SurfaceKind::faceted;
  const ToSink to = [&](const Str& key) -> Sink& {
    Sink& s = b.sink(key);
    const ChannelDef* const cd = def.channels.find(key.substr(key.find('/') + 1));
    s.flat = facet && cd && cd->kind == "metal";
    return s;
  };
  // (a part that moves has pieces of its own: `part/channel`)
  def.build({
    .m = to,
    .part = [&](const Str& name) -> ToSink {
      const PropMove* mv = def.moves.find(name);
      if ((mv && !mv->shift) || cords.has(name)) return [&to, name](const Str& ch) -> Sink& { return to(name + "/" + ch); };
      return to;
    },
    .sk = rigid(Bone::RightHand), .plain = o.plain, .hand = clamp(orElse(o.hand, 1.0), 0.8, 1.2), .body = clamp(orElse(o.body, orElse(o.hand, 1.0)), 0.7, 1.25), .worn = worn,
    .tall = clamp(orElse(o.tall, orElse(def.tall, 0.4)), 0.1, 1.5), .across = clamp(orElse(o.across, 0.26), 0.16, 0.5),
  });
  Named<std::shared_ptr<Material>> mats;
  const auto mat = [&](const Str& key) {
    const Str ch = key.substr(key.find('/') + 1);  // (npos + 1 is 0: the whole of it)
    std::shared_ptr<Material>& mm = mats[ch];
    if (!mm) {
      const ChannelDef* cd = def.channels.find(ch);
      if (!cd) throw Refused(id + " has no channel " + ch);
      const Str* own = o.colors.find(ch);
      mm = makeMaterial(id + "_" + ch, cd->kind, own ? *own : cd->color, {.opacity = cd->opacity, .wear = double(worn), .surface = orElse(o.surface, STYLES.inked)});
    }
    return mm;
  };
  List<PropPiece> out;
  for (Built& p : b.build(1, [&](const Str& ch) { return mat(ch)->uvRepeat; }, [&](const Str& ch) { return mat(ch)->paint; })) {
    const size_t cut = p.channel.find('/');
    out.push_back({.channel = p.channel.substr(cut + 1), .part = cut == Str::npos ? Str() : p.channel.substr(0, cut), .geometry = std::move(p.geometry), .material = mat(p.channel), .sink = b.sinks[p.channel]});
  }
  return out;
}

Opt<Spots> propSpots(const PropId& id, const PropOptions& o) {
  const double s = o.mirror ? -1 : 1;
  const PropDef* def = DEFS().get(id);
  if (!def || !def->spots) return std::nullopt;
  Spots out = def->spots({.hand = clamp(orElse(o.hand, 1.0), 0.8, 1.2), .body = clamp(orElse(o.body, orElse(o.hand, 1.0)), 0.7, 1.25)});
  for (auto& [k, v] : out) v = {s * v[0], v[1], v[2]};
  return out;
}

Opt<Handling> propHandling(const PropId& id, const PropOptions& o) {
  const Opt<Spots> p = propSpots(id, o);
  if (!p) return std::nullopt;
  Handling h;
  const V3* foot = p->find("foot");
  const V3* up = p->find("up");
  const V3* middle = p->find("middle");
  if (foot) h.base = *foot;
  if (up) h.up = *up;
  if (middle) h.weight = *middle;
  Named<V3> spots;
  if (foot) spots["foot"] = *foot;
  spots["grip"] = {0, 0, 0};
  for (const auto& [k, v] : *p) if (k != "up" && k != "foot") spots[k] = v;
  h.spots = std::move(spots);
  return h;
}

}  // namespace fx::props
