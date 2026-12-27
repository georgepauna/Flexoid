#include "Animal.h"

#include "../core/occlusion.h"
#include "../reach.h"
#include "../userdata.h"
#include "clips/index.h"
#include "thin.h"

namespace fx::animals {

Style coatStyle(const StyleOption& s) {
  Style own = resolveStyle(s);
  if (surfaceKind(own.surface) == SurfaceKind::faceted) own.surface = STYLES.semirealistic;
  return own;
}

namespace {

/** Colours of what is dug out of a body, where the species has none of that name. */
const Named<RGB>& CUTS() {
  static const Named<RGB> all = {{"mouth", rgb("#5e2529")}, {"nostril", rgb("#1c1413")}, {"ear", rgb("#6b4038")}, {"socket", rgb("#2a1c18")}};
  return all;
}

/** The skin that was made last, whosever it is, and what it was made of. */
struct Drawn {
  const SpeciesDef* def = nullptr;
  Traits traits;
  double detail = 0;
  std::shared_ptr<const FleshMesh> skin;
};
Drawn& drawn() { static thread_local PerThread<Drawn> last; return last(); }

bool same(const Traits& a, const Traits& b) { return a.body == b.body && a.options == b.options && a.pattern == b.pattern && a.seed == b.seed && a.toon == b.toon; }

/** The mesh of one channel, in the animal's own units. */
std::shared_ptr<Geometry> geometryOf(const Sink& s, double repeat, double shade) {
  if (s.idx.empty()) return nullptr;
  auto g = std::make_shared<Geometry>();
  const int nv = s.count();
  g->position.assign(s.pos.begin(), s.pos.end());
  g->normal.assign(s.nor.begin(), s.nor.end());
  g->uv.reserve(s.uv.size());
  for (double v : s.uv) g->uv.push_back(float(v * repeat));
  if (shade > 0) g->color = paintShading(s.pos.data(), s.nor.data(), s.idx, nv, shade);
  g->skinIndex.assign(s.si.begin(), s.si.end());
  g->skinWeight.assign(s.sw.begin(), s.sw.end());
  g->index.assign(s.idx.begin(), s.idx.end());
  g->wide = nv > 65535;
  return g;
}

/** Points of the trunk, the neck and the head, for a body that lies down. */
Probes probesOf(const FleshMesh& m, const Flesh& flesh, const Skel& skel) {
  std::vector<bool> off(skel.names.size());
  const auto leave = [&](const Str& name) { const int i = skel.index[name]; if (i >= 0) off[i] = true; };
  for (const Str& t : skel.roles.tail) leave(t);
  for (const LegDef& l : skel.legs) {
    for (const Str& b : l.bones) leave(b);
    leave(l.toe);
  }
  List<int> own;
  for (int v = 0; v < int(m.form.size()); v++) if (!flesh.forms[m.form[v]]->group && !off[m.si[v * 4]]) own.push_back(v);
  const int step = std::max(1, int(own.size()) / 420);
  Probes out;
  for (size_t i = 0; i < own.size(); i += step) {
    const int v = own[i];
    for (int c = 0; c < 3; c++) out.at.push_back(m.pos[v * 3 + c]);
    for (int c = 0; c < 4; c++) out.si.push_back(m.si[v * 4 + c]), out.sw.push_back(m.sw[v * 4 + c]);
  }
  return out;
}

double lin(double v) { return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4); }

}  // namespace

// ---- made ------------------------------------------------------------------------------------------------------------------------------------
Animal::Animal(const AnimalConfig& config) {
  mixer.addEventListener(MixerEventType::finished, [this](const MixerEvent& e) {
    const Str into = goOn && e.action == action.get() && !current.empty() ? info(current).into : Str();
    if (!into.empty()) play(into, {.fade = 0.08});
  });
  build(config);
}
Animal::~Animal() { clear(); }

Animal& Animal::set(const AnimalConfig& next) {
  const AnimalConfig& c = built->config;
  // (a body, or something on it, may go by the pattern or the seed as well)
  const auto formed = [&](const List<Str>& by) { return (next.pattern != c.pattern && includes(by, "pattern")) || (next.seed != c.seed && includes(by, "seed")); };
  bool other = formed(built->def->shapedBy);
  for (const auto& [slot, w] : built->wear()) other = other || (!w.id.empty() && formed(getWear(w.id).shapedBy));
  const bool shape = !other && next.species == c.species && next.breed == c.breed && next.size == c.size && next.body == c.body && next.options == c.options && next.style == c.style && next.detail == c.detail && next.wear == c.wear && next.worn == c.worn && next.stripped == c.stripped;
  if (!shape) {
    const Str was = current;
    const double time = action ? action->time : 0;
    build(AnimalConfig(next));
    if (!was.empty() && table().has(was)) play(was, {.fade = 0}).time = time, update(0);
  } else {
    Read t = read(next);
    if (built->bare != Bare::no) underneath(*built->def, t.traits);
    built->config = next;
    // (the body is the same one, and what it told of itself still holds)
    t.traits.told = std::move(built->traits.told);
    built->traits = std::move(t.traits);
    built->colors = std::move(t.colors);
    paint();
    for (Piece& p : meshes) {
      if (!p.look || p.worn) continue;
      const Str* own = built->colors.find(p.mesh->name);
      if (!own) own = built->colors.find(p.look->color);
      p.mesh->material->color.set(own ? *own : p.look->color);
    }
  }
  return *this;
}

Animal::Read Animal::read(const AnimalConfig& c) {
  const SpeciesDef& def = getSpecies(c.species);
  const Str id = c.breed.empty() ? def.breeds.front().first : c.breed;
  const BreedDef* breed = def.breeds.find(id);
  if (!breed) throw Refused("no such " + c.species + ": " + id + " (there are " + join(mapped(def.breeds, [](const auto& b) { return b.first; }), ", ") + ")");
  Read r{&def, breed, {}, {}};
  for (const auto& [k, s] : def.sliders) {
    const double *own = c.body.find(k), *bred = breed->body.find(k);
    r.traits.body[k] = clamp(own ? *own : bred ? *bred : s.def, min(s.min, bred ? *bred : s.min), max(s.max, bred ? *bred : s.max));
  }
  for (const auto& [k, o] : def.options) {
    const Str *own = c.options.find(k), *bred = breed->options.find(k), &v = own ? *own : bred ? *bred : o.values[0];
    r.traits.options[k] = includes(o.values, v) ? v : o.values[0];
  }
  r.traits.pattern = c.pattern ? *c.pattern : breed->pattern ? *breed->pattern : def.patterns.empty() ? Str() : def.patterns[0];
  r.traits.seed = c.seed;
  r.traits.toon = toonOf(coatStyle(c.style).shape);
  r.colors = def.colors;
  r.colors.take(breed->colors).take(c.colors);
  return r;
}

AnimalConfig Animal::whole(const AnimalConfig& c) {
  Read r = read(c);
  AnimalConfig out = c;
  if (out.breed.empty()) out.breed = r.def->breeds.front().first;
  out.body = std::move(r.traits.body), out.options = std::move(r.traits.options), out.colors = std::move(r.colors);
  out.pattern.reset();
  if (!r.traits.pattern.empty()) out.pattern = r.traits.pattern;
  out.wear = r.breed->wear;
  out.wear.take(c.wear);
  return out;
}

Animal::Built::Built(const AnimalConfig& config, Read r, double detail)
    : config(config), def(r.def), breed(r.breed), traits(std::move(r.traits)), colors(std::move(r.colors)), detail(detail), skel(def->skeleton(traits)), flesh(skel), kit(skel, flesh, traits, detail), K(def->scale * breed->size * config.size), manner(def->manner.with(breed->manner)) {
  // (every gait there is, then those only this one has; what is not said of one is as in a walk)
  List<Str> names;
  const auto put = [&](const Named<Gait>& all) { for (const auto& e : all) if (!includes(names, e.first)) names.push_back(e.first); };
  put(GAITS()), put(def->gaits), put(breed->gaits);
  for (const Str& k : names) {
    Gait g = GAITS()["walk"];
    for (const Named<Gait>* all : {static_cast<const Named<Gait>*>(&GAITS()), &def->gaits, &breed->gaits}) if (const Gait* o = all->find(k)) g.take(*o);
    gaits.emplace_back(k, std::move(g));
  }
}

void Animal::build(const AnimalConfig& config) {
  Read r = read(config);
  const Bare bare = config.stripped ? strippedAs(*r.def) : Bare::no;
  if (bare != Bare::no) underneath(*r.def, r.traits);
  const double detail = clamp(config.detail, 0.2, 2);
  const Style style = coatStyle(config.style);
  clear();
  auto next = std::make_unique<Built>(config, std::move(r), detail);
  Built& b = *next;
  b.bare = bare;
  const SpeciesDef& def = *b.def;
  Skel& skel = b.skel;
  Flesh& flesh = b.flesh;
  Kit& kit = b.kit;
  const double K = b.K;
  def.flesh(kit);
  // (the skin goes by the traits alone: an animal that changes its clothes, or is made again in others, has it already)
  std::shared_ptr<const FleshMesh> made;
  if (built && built->def == &def && built->detail == detail && same(built->traits, b.traits)) made = built->skin;
  else if (const Drawn& d = drawn(); d.skin && d.def == &def && d.detail == detail && same(d.traits, b.traits)) made = d.skin;
  b.skin = flesh.mesh(detail, made);
  drawn() = {&def, b.traits, detail, b.skin};
  kit.skinMesh = b.skin;
  int size = 1024;
  for (int s : {256, 512, 1024, 2048}) if (s >= 1024 * min(1.0, detail)) { size = s; break; }
  b.atlas = def.fine ? layOut(*b.skin, size, [&](double x, double y, double z) { return def.fine(x, y, z, kit); }) : layOut(*b.skin, size);
  const Atlas& atlas = b.atlas;
  def.parts(kit);
  kit.usual();
  if (bare != Bare::no) strip(kit, bare);

  // what it wears, each thing in meshes of its own
  struct Dress { WearSlot slot; const WearDef* def; MeshBuilder mesh; Rec<Str> colors; };
  List<Dress> dress;
  MeshBuilder own = std::move(kit.mesh);
  kit.fur = &own;
  const Rec<WearPick> wear = b.wear();
  for (const WearSlot& slot : WEAR_SLOTS()) {
    const WearPick* w = wear.find(slot);
    if (!w || w->id.empty()) continue;
    const WearDef& d = getWear(w->id);
    kit.mesh = MeshBuilder();
    d.build(kit);
    dress.push_back({slot, &d, std::move(kit.mesh), w->colors});
  }

  // the bones
  List<std::shared_ptr<Joint>> joints;
  List<Joint*> list;
  List<Mat4> inverses;
  for (size_t i = 0; i < skel.names.size(); i++) {
    auto j = std::make_shared<Joint>();
    j->name = skel.names[i];
    const int up = skel.parent[i];
    j->position = skel.at[i];
    if (up >= 0) j->position.sub(skel.at[up]);
    j->position.multiplyScalar(K);
    joints.push_back(j);
    list.push_back(j.get());
    const Vec3& p = skel.at[i];
    inverses.push_back(Mat4().makeTranslation(-p.x * K, -p.y * K, -p.z * K));
    bones.emplace_back(skel.names[i], j.get());
  }
  for (size_t i = 0; i < joints.size(); i++) {
    if (skel.parent[i] < 0) object->add(joints[i]);
    else joints[skel.parent[i]]->add(joints[i]);
  }
  object->updateMatrixWorld(true);
  skeleton = std::make_shared<Skeleton>(list, inverses);

  // the pieces, shaded together, then brought to size
  const SurfaceKind kind = surfaceKind(style.surface);
  const double shadeBy = kind == SurfaceKind::flat ? 0.3 : kind == SurfaceKind::real ? 0.6 : 0.9;
  struct Made { std::shared_ptr<Geometry> geometry; Str name; std::shared_ptr<Material> material; Str ink; Opt<ChannelLook> look; List<Kit::Tag> tags; bool worn = false; Opt<Piece::Drawn> drawn; };
  List<Made> pieces;
  auto body = std::make_shared<Geometry>();
  body->position = atlas.pos;
  body->normal = atlas.nor;
  body->uv = atlas.uv;
  body->color = paintShading(Doubles(atlas.pos.begin(), atlas.pos.end()).data(), Doubles(atlas.nor.begin(), atlas.nor.end()).data(), List<int>(atlas.idx.begin(), atlas.idx.end()), int(atlas.pos.size() / 3), shadeBy);
  body->skinIndex = atlas.si;
  body->skinWeight = atlas.sw;
  body->index = atlas.idx;
  body->wide = atlas.pos.size() / 3 > 65535;
  auto hide = makeMaterial("coat", "fur", "#ffffff", {.surface = style.surface, .textures = false});
  hide->doubleSide = false;
  hide->vertexColors = true;
  pieces.push_back({body, "body", hide, "coat", {}, {}});
  const auto make = [&](const MeshBuilder& mesh, const Rec<ChannelLook>& looks, const Rec<Str>& names, const Str& prefix, double worn) {
    for (const auto& [channel, sink] : mesh.sinks) {
      bool isCoat = false;
      if (prefix.empty()) for (const Kit::Tag& t : kit.tags) if (t.sink == channel) { isCoat = true; break; }
      const ChannelLook* look = looks.find(channel);
      if (!look) look = CHANNELS().find(channel);
      if (!isCoat && !look) throw Refused(def.id + ": nothing says how the channel \"" + channel + "\"" + (prefix.empty() ? Str() : " of " + prefix) + " looks");
      std::shared_ptr<Material> m;
      if (isCoat) m = makeMaterial(channel, "hair", "#ffffff", {.surface = style.surface});
      else {
        const Str* color = names.find(channel);
        if (!color) color = names.find(look->color);
        m = makeMaterial(prefix + channel, look->kind, color ? *color : look->color, {.opacity = orElse(look->opacity, 1.0), .wear = worn, .surface = style.surface});
      }
      auto g = geometryOf(*sink, uvRepeat(isCoat ? Str("hair") : look->kind), m->vertexColors ? shadeBy * (isCoat ? 0.8 : 1) : 0);
      if (!g) continue;
      Made piece{g, prefix + channel, m, isCoat ? Str("coat") : prefix + channel, {}, {}, !prefix.empty()};
      if (isCoat) { for (const Kit::Tag& t : kit.tags) if (t.sink == channel) piece.tags.push_back(t); }
      else piece.look = *look;
      piece.drawn = {sink->grids, sink->frame, sink->pockets};
      pieces.push_back(std::move(piece));
    }
  };
  make(own, def.channels, b.colors, "", 0);
  for (const Dress& d : dress) make(d.mesh, d.def->channels, d.colors, d.slot + "_", config.worn);
  shadeOcclusion(mapped(pieces, [](const Made& p) { return p.geometry.get(); }), 1, kind == SurfaceKind::flat ? 0.35 : 0.9);
  for (Made& p : pieces) {
    Piece piece;
    piece.mesh = std::make_shared<SkinnedMesh>(p.geometry, p.material);
    piece.ink = p.ink, piece.look = p.look, piece.worn = p.worn, piece.tags = std::move(p.tags), piece.drawn = std::move(p.drawn);
    Floats& pos = p.geometry->position;
    if (!piece.tags.empty()) piece.pos = pos, piece.shade = p.geometry->color;
    for (float& v : pos) v = float(v * K);
    p.geometry->boundingSphere = Sphere{Vec3(0, 0.5 * K, 0), 2.5 * K};
    SkinnedMesh& mesh = *piece.mesh;
    mesh.name = p.name;
    mesh.castShadow = mesh.receiveShadow = true;
    if (p.look && !p.look->ink) said(&mesh).noInk = "clear", piece.ink.clear();
    // (locks lie on each other everywhere: the hollows between them are all of the coat, and drawn they are dirt)
    if (!piece.tags.empty()) said(&mesh).inkValleys = 0;
    mesh.bind(skeleton, Mat4());
    object->add(piece.mesh);
    meshes.push_back(std::move(piece));
  }
  for (const auto& [name, a] : kit.anchors) {
    auto o = std::make_shared<Object3D>();
    o->name = "at_" + name;
    o->position = a.at;
    o->position.sub(skel.at[skel.index[a.bone]]).multiplyScalar(K);
    o->quaternion.setFromRotationMatrix(Mat4().makeBasis(Vec3().crossVectors(a.up, a.ahead), a.up, a.ahead));
    bones[a.bone]->add(o);
    anchors.emplace_back(name, o.get());
  }

  b.probes = probesOf(*b.skin, flesh, skel);
  Solver& solver = b.solver.emplace(skel, def.jawOpen, def.lidShut, &b.probes);
  // (how thick the tail is at each joint; at its root that would be the rump, so no joint counts for much more than the next)
  solver.tailThick = mapped(skel.roles.tail, [&](const Str& bone) {
    const V3 at = skel.j(bone);
    const auto side = flesh.hit(at, {1, 0, 0}, 0.5);
    return side ? max(0.004, side->x - at[0]) : 0.02;
  });
  for (int i = int(solver.tailThick.size()) - 2; i >= 0; i--) solver.tailThick[i] = min(solver.tailThick[i], 1.7 * solver.tailThick[i + 1] + 0.004);
  if (const Anchor* n = kit.anchors.find("nose")) {
    const int bone = skel.index[n->bone];
    solver.nose = Solver::Nose{bone, n->at.clone().sub(skel.at[bone])};
  }
  // (as it was before it was dressed)
  kit.mesh = std::move(own);
  kit.fur = nullptr;
  built = std::move(next);
  paint();
  flesh.forget();
}

Animal::Coarser Animal::coarser(double triangles, int size) const {
  Built& b = *built;
  const SpeciesDef& def = *b.def;
  const FleshMesh &skin = *b.skin, thin = thinSkin(skin, triangles);
  Coarser out;
  out.atlas = def.fine ? layOut(thin, size, [&](double x, double y, double z) { return def.fine(x, y, z, b.kit); }) : layOut(thin, size);
  const Floats& shade = meshes[0].mesh->geometry->color;
  Floats by(skin.pos.size());
  for (size_t i = 0; i < b.atlas.of.size(); i++) for (int e = 0; e < 3; e++) by[b.atlas.of[i] * 3 + e] = shade[i * 3 + e];
  out.color.resize(out.atlas.pos.size());
  for (size_t i = 0; i < out.atlas.of.size(); i++) {
    const uint32_t v = out.atlas.of[i], o = thin.from.empty() ? v : thin.from[v];
    for (int e = 0; e < 3; e++) out.color[i * 3 + e] = by[o * 3 + e];
  }
  out.coat = paintCoat(b.flesh, thin, out.atlas, painter());
  b.flesh.forget();
  for (float& v : out.atlas.pos) v = float(v * b.K);
  return out;
}

/** The pen: strokes that lie along the fur, dark ones and a few light ones; a photograph has finer ones and no black. */
static void pen(Spot& p, const FurLook& f, SurfaceKind kind) {
  const bool real = kind == SurfaceKind::real;
  const double soft = kind == SurfaceKind::painted ? 0.45 : real ? 0.5 : 1, small = real ? 0.4 : 1;
  const double dark = strokes(p, f.len * small, f.gap * small, real ? 0.8 : f.much, 1), light = strokes(p, f.len * 0.8 * small, f.gap * 1.3 * small, real ? 0.6 : f.much * 0.6, 7);
  // (over 0, and not only other than it: where a coat has no way of its own (`along` NaN) there is no stroke either)
  if (light > 0) p.mix({1, 0.97, 0.9}, light * f.light * soft);
  if (dark > 0) p.tone(1 - dark * f.dark * soft);
}

/** What the coat is painted with: for as long as the animal is as it is. */
Paint Animal::painter() const {
  const Built& b = *built;
  const SpeciesDef& def = *b.def;
  const SurfaceKind kind = surfaceKind(coatStyle(b.config.style).surface);
  Rec<RGB> c;
  for (const auto& [k, v] : b.colors) c.emplace_back(k, rgb(v));
  const RGB* own = c.find("rim");
  const RGB rim = own ? *own : RGB{0.1, 0.07, 0.06};
  const Bare bare = b.bare;
  const BareColors under = bare == Bare::no ? BareColors() : bareColors(c);
  return [&b, &def, c, rim, kind, bare, under](Spot& p) {
    // (asked first: a coat's paint may lay the place's own measures anew, for its strokes)
    const double w = bare == Bare::no ? 0 : bareAt(p, b.kit, bare);
    p.set({0.6, 0.6, 0.6});
    if (w < 1) def.paint(p, c, b.traits);
    if (!p.cut.empty()) {
      const RGB* inside = c.find(p.cut);
      if (!inside) inside = CUTS().find(p.cut);
      if (inside) return void(p.set(*inside));
    }
    for (const Kit::Rim& r : b.kit.rims) {
      const double d = hypot(p.x - r.at[0], p.y - r.at[1], p.z - r.at[2]) - r.r;
      if (d < r.wide * 1.6) p.mix(rim, 1 - edge(d, r.wide, r.wide * 0.7));
    }
    if (w < 1 && def.fur && p.on.empty() && kind != SurfaceKind::flat) pen(p, *def.fur, kind);
    if (w > 0) barePaint(p, bare, w, under);
  };
}

/** The coat painted, on the skin and on what has its colours. */
void Animal::paint() {
  const Built& b = *built;
  const Paint one = painter();
  if (!coat) {
    coat = std::make_shared<DataTexture>();
    coat->width = coat->height = b.atlas.size;
    coat->srgb = true;
    coat->repeatS = coat->repeatT = false;
    coat->anisotropy = 4;
    coat->name = "coat";
  }
  coat->data = paintCoat(b.flesh, *b.skin, b.atlas, one);
  meshes[0].mesh->material->map = coat;
  Spot p;
  Vec3 n;
  for (Piece& piece : meshes) {
    if (piece.tags.empty()) continue;
    const Floats &nor = piece.mesh->geometry->normal, &pos = piece.pos, &shade = piece.shade;
    Floats& out = piece.mesh->geometry->color;
    const auto ask = [&](double x, double y, double z, std::string_view on) {
      p.x = x, p.y = y, p.z = z, p.nx = n.x, p.ny = n.y, p.nz = n.z, p.on = on, p.cut = {};
      b.flesh.placed(x, y, z, p);
      one(p);
    };
    for (const Kit::Tag& t : piece.tags) {
      double far = 1e-6;
      if (t.at) {
        n.set(0, 1, 0);
        b.flesh.normal(t.at.x, t.at.y, t.at.z, n);
        ask(t.at.x, t.at.y, t.at.z, t.on);
        for (int i = t.from; i < t.to; i++) far = max(far, hypot(pos[i * 3] - t.at.x, pos[i * 3 + 1] - t.at.y, pos[i * 3 + 2] - t.at.z));
      }
      const RGB root = p.c;
      for (int i = t.from; i < t.to; i++) {
        double k = 1;
        if (t.at) k = lerp(1, t.tip, hypot(pos[i * 3] - t.at.x, pos[i * 3 + 1] - t.at.y, pos[i * 3 + 2] - t.at.z) / far), p.c = root;
        else n.set(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]), ask(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], t.on);
        for (int e = 0; e < 3; e++) out[i * 3 + e] = float(lin(clamp(p.c[e] * k, 0, 1)) * shade[i * 3 + e]);
      }
    }
  }
}

// ---- clips -----------------------------------------------------------------------------------------------------------------------------------
Named<std::shared_ptr<const AnimalClip>> clipTable(const SpeciesDef& def, const BreedDef* breed) {
  Named<const AnimalClip*> all;
  const Clips* plan = CLIP_PLANS().find(def.plan);
  if (!plan) throw Refused(def.id + ": no clips for the plan " + def.plan + " (bring_animals_clips_" + def.plan + "() in its file)");
  for (const auto& [k, clip] : *plan) all[k] = &clip;
  for (const OwnClips* own : {&def.clips, breed ? &breed->clips : nullptr}) if (own) for (const auto& [k, clip] : *own) all[k] = clip ? &*clip : nullptr;
  std::erase_if(all, [](const auto& e) { return !e.second; });
  Named<std::shared_ptr<const AnimalClip>> has;
  for (const auto& [k, clip] : all) {
    const AnimalClip* const* own = clip->like.empty() ? nullptr : all.find(clip->like);
    if (!own) { has.emplace_back(k, std::shared_ptr<const AnimalClip>(std::shared_ptr<void>(), clip)); continue; }
    // (what is laid over a clip of its own goes round as that does)
    AnimalClip as = *clip;
    const auto times = [](int n) { return n ? n : 1; };
    as.length = (*own)->length, as.tempo = (*own)->tempo, as.strides = as.length.isGait() ? times((*own)->strides) * times(clip->strides) : 0;
    has.emplace_back(k, std::make_shared<const AnimalClip>(std::move(as)));
  }
  return has;
}
const Named<std::shared_ptr<const AnimalClip>>& Animal::table() const {
  Named<std::shared_ptr<const AnimalClip>>& all = built->table;
  if (all.empty()) all = clipTable(*built->def, built->breed);
  return all;
}
List<Str> Animal::clipNames() const { return mapped(table(), [](const auto& e) { return e.first; }); }

const AnimalClip& Animal::clipDef(std::string_view name) const {
  const auto* d = table().find(name);
  if (!d) throw Refused("the " + built->def->id + " has no clip " + Str(name));
  return **d;
}

const AnimalClipInfo& Animal::info(std::string_view name) const {
  const Str key(name);
  if (const auto was = infos.find(key); was != infos.end()) return was->second;
  const AnimalClip& d = clipDef(name);
  const double leg = this->leg();
  const Gait* g = d.length.isGait() ? built->gaits.find(d.length.gait) : nullptr;
  if (d.length.isGait() && !g) throw Refused(key + ": no gait " + d.length.gait);
  const double own = g ? 1 : d.length.seconds;
  AnimalClipInfo i;
  i.name = key, i.label = d.label, i.kind = d.kind, i.loop = d.loop, i.into = d.into;
  i.duration = g ? gaitTime(*g, leg) * (d.strides ? d.strides : 1) : !d.tempo ? own : (own * clamp(pow(leg / 0.5, 0.25), 0.55, 1.5)) / orElse(built->manner.tempo, 1.0);
  const double k = i.duration / own, travels = orElse(d.travels, 0.0);
  i.speed = g ? gaitSpeed(*g, leg) * orElse(d.speed, startsWith(name, "Turn") ? 0.0 : 1.0) : !d.speedOf.empty() ? info(d.speedOf).speed : (orElse(d.speed, 0.0) * leg) / (travels ? k : 1);
  i.heading = orElse(d.heading, 0.0), i.travels = travels * k, i.from = d.from;
  if (d.blow) i.blow = d.blow, i.blow->at *= k, i.blow->free *= k, i.blow->reach *= leg;
  for (const auto& [k, t] : d.marks) i.marks.emplace_back(k, (t / own) * i.duration);
  return infos.emplace(key, std::move(i)).first->second;
}

ClipContext Animal::context(const AnimalClip& d) const {
  return {.leg = leg(), .L = built->solver->L, .manner = built->manner, .gaits = built->gaits, .length = d.length.isGait() ? 1 : d.length.seconds, .body = built->traits.body, .options = built->traits.options,
    .own = [this](std::string_view name, APose& p, double u) {
      const AnimalClip& c = clipDef(name);
      const double v = mod(mod(u, 1) + 1, 1);
      const ClipContext b = context(c);
      (c.raw ? c.raw : c.fn)(p, v * b.length, c.length.isGait() && c.strides ? mod(v * c.strides, 1) : v, b);
    },
    .lasts = [this](std::string_view name) { return info(name).duration; }};
}

AFrame Animal::frame(std::string_view name, double u) const {
  const AnimalClip& d = clipDef(name);
  const ClipContext a = context(d);
  APose p(built->skel);
  d.fn(p, u * a.length, d.length.isGait() && d.strides ? mod(u * d.strides, 1) : u, a);
  return built->solver->solve(p);
}

std::shared_ptr<AnimationClip> Animal::getClip(std::string_view name) {
  if (const auto* was = clips.find(name)) return *was;
  const AnimalClipInfo& i = info(name);
  const Skel& skel = built->skel;
  const double K = built->K;
  const int count = i.name == "Stand" ? 1 : int(max(i.loop ? 24.0 : 12.0, round(i.duration * 30)));
  Floats times;
  for (int k = 0; k <= count; k++) times.push_back(float((double(k) / count) * i.duration));
  List<AFrame> frames;
  for (int k = 0; k <= count; k++) {
    if (k == count && i.loop) frames.push_back(AFrame(frames[0]));
    else frames.push_back(frame(name, double(k) / count));
  }
  List<KeyframeTrack> tracks;
  Floats root;
  for (const AFrame& f : frames) for (double v : {f.root.x, f.root.y, f.root.z}) root.push_back(float(v * K));
  tracks.push_back(VectorKeyframeTrack(skel.names[0] + ".position", times, root));
  for (size_t j = 0; j < skel.names.size(); j++) {
    const Str& b = skel.names[j];
    Floats v, s;
    Quat last;
    bool moves = false, turned = false, scaled = false;
    double big = 1;
    for (size_t k = 0; k < frames.size(); k++) {
      const AFrame& f = frames[k];
      Quat q = f.q[j].clone().normalize();
      if (k && q.dot(last) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      if (abs(q.w) < 0.9999995) turned = true;
      if (k && abs(q.dot(frames[0].q[j])) < 0.9999995) moves = true;
      last = q;
      for (double e : {q.x, q.y, q.z, q.w}) v.push_back(float(e));
      const Opt<V3>& x = f.scale[j];
      if (x) scaled = true, big = max(big, (*x)[0], (*x)[1], (*x)[2]);
      for (int e = 0; e < 3; e++) s.push_back(x ? float((*x)[e]) : 1);
    }
    if (big > 1.3) stretched(int(j), big);
    if (scaled) tracks.push_back(VectorKeyframeTrack(b + ".scale", times, std::move(s)));
    if (!turned) continue;
    if (moves) tracks.push_back(QuaternionKeyframeTrack(b + ".quaternion", times, std::move(v)));
    else tracks.push_back(QuaternionKeyframeTrack(b + ".quaternion", {0}, Floats(v.begin(), v.begin() + 4)));
  }
  auto clip = std::make_shared<AnimationClip>(Str(name), i.duration, std::move(tracks));
  clips.emplace_back(Str(name), clip);
  return clip;
}

/** A clip makes a bone, with all that hangs on it, up to `big` times as long: what is drawn on it is not to be left out as if it were small. */
void Animal::stretched(int bone, double big) {
  const Skel& skel = built->skel;
  const double K = built->K;
  std::vector<bool> under;
  for (int i = 0; i < int(skel.names.size()); i++) {
    int b = i;
    while (b >= 0 && b != bone) b = skel.parent[b];
    under.push_back(b >= 0);
  }
  const Vec3& at = skel.at[bone];
  for (Piece& piece : meshes) {
    const Geometry& g = *piece.mesh->geometry;
    const Floats& p = g.position;
    double far = 0;
    for (size_t i = 0; i < p.size() / 3; i++)
      for (int k = 0; k < 4; k++)
        if (g.skinWeight[i * 4 + k] > 0 && under[g.skinIndex[i * 4 + k]]) {
          far = max(far, hypot(p[i * 3] - at.x * K, p[i * 3 + 1] - at.y * K, p[i * 3 + 2] - at.z * K));
          break;
        }
    piece.more = max(piece.more, far * (big - 1));
  }
}

AnimationAction& Animal::play(const Str& name, const AnimalPlay& o) {
  const auto next = mixer.clipAction(getClip(name)), was = action;
  goOn = o.goOn;
  next->reset();
  next->setLoop(info(name).loop ? LoopRepeat : LoopOnce, INF);
  next->clampWhenFinished = true;
  next->timeScale = o.speed;
  next->enabled = true;
  next->setEffectiveWeight(1);
  next->play();
  if (was && was != next) {
    if (o.fade > 0) was->crossFadeTo(*next, o.fade, false);
    else was->stop();
  }
  action = next;
  current = Str(name);
  return *next;
}

Sphere Animal::room(const Piece& p) const {
  // (the reach is worked out when it is first asked for: a figure made and never drawn does without)
  const Joint* root = skeleton->bones[0];
  if (p.reach < 0) p.reach = reachOf(*p.mesh, root);
  return Sphere{Vec3().setFromMatrixPosition(root->matrixWorld).applyMatrix4(p.mesh->matrixWorld.clone().invert()), p.reach + p.more};
}

/** Empty of meshes and bones, for what comes next. */
void Animal::clear() {
  mixer.stopAllAction();
  for (const auto& c : clips) mixer.uncacheClip(c.second);
  clips.clear();
  infos.clear();
  action = nullptr;
  meshes.clear();
  coat = nullptr;
  anchors.clear();
  bones.clear();
  object->clear();
  skeleton = std::make_shared<Skeleton>();
}
void Animal::dispose() {
  clear();
  object->removeFromParent();
}

}  // namespace fx::animals
