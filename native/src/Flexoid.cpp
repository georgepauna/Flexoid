// A character: from a configuration to its meshes. What it plays and has in its hands is in Flexoid_clips.cpp.
#include "Flexoid.h"

#include "anim/clips.h"
#include "anim/fit.h"
#include "body/shapes.h"
#include "body/whisker.h"
#include "core/face.h"
#include "core/occlusion.h"
#include "core/sky.h"
#include "core/weather.h"
#include "facet/game.h"
#include "flesh.h"
#include "game/bake.h"
#include "game/lend.h"
#include "game/pack.h"
#include "game/serve.h"
#include "parts/lie.h"
#include "parts/tuck.h"
#include "parts/util.h"
#include "userdata.h"

namespace fx {

using namespace parts;
using game::GameData;
using game::GamePiece;

namespace {
struct BodyChannel { std::string_view channel, kind, color; double shade = 0; };
constexpr BodyChannel BODY_CHANNELS[] = {
  {"skin", "skin", "@skin"},
  {"head", "skin", "#ffffff"},
  {"ear", "skin", "@skin"},
  {"earIn", "skin", "@skin", 0.6},
  {"eye", "eye", "#ffffff"},
  {"brow", "hair", "@brows"},
  {"lash", "hair", "@brows", 0.35},
  {"nail", "plastic", "@nails"},
};
const BodyChannel& bodyChannel(std::string_view channel) {
  for (const BodyChannel& b : BODY_CHANNELS) if (b.channel == channel) return b;
  throw Refused("The body has no channel \"" + Str(channel) + "\"");
}

int otherSide(int bone) { return mirrorBone(static_cast<Bone>(bone)); }

bool isLimb(std::string_view slot) { return includes(LIMB_SLOTS, slot); }

/** What a mesh is kept by: a part's own words for how it is asked for. */
Str said(const Opt<Missing>& m) {
  if (!m) return "null";
  return (m->leg ? Str(letter(*m->leg)) + m->legAt : Str("-")) + (m->hand ? Str(letter(*m->hand)) + m->handAt : Str("-"));
}

bool sameAid(const Opt<Aid>& a, const Opt<Aid>& b) {
  if (!a || !b) return !a && !b;
  return a->hand == b->hand && a->how == b->how && a->foot == b->foot && a->tip == b->tip && a->fwd == b->fwd;
}

Quat quatOf(const V4& q) { return Quat(q[0], q[1], q[2], q[3]); }
KeptData dataOf(const Kept& k, const Str& slot, bool filled) {
  return {.id = k.id, .bone = k.bone, .holds = k.holds, .pull = k.pull, .thing = k.thing, .inside = k.inside, .slot = slot, .filled = filled, .at = {k.at.x, k.at.y, k.at.z}, .q = {k.q.x, k.q.y, k.q.z, k.q.w}};
}

/** What of a colour is left in the shade: `new Color(…).multiplyScalar(k)`, written as a colour again. */
Str shaded(const Str& color, double k) { return "#" + Color(color).multiplyScalar(k).getHexString(); }

std::shared_ptr<const Trunk> shared(Trunk t) { return std::make_shared<const Trunk>(std::move(t)); }
}  // namespace

// ---- making one ----------------------------------------------------------------

Flexoid::Flexoid(const FlexoidConfig& config, const Options& options) : Flexoid(config, options, For::figure) {}

Flexoid::Flexoid(const FlexoidConfig& config, const Options& opts, For wanted, int begins) : Figure("Flexoid"), wanted(wanted) {
  sharing = opts.share && opts.data;
  if (opts.worker && opts.game.empty()) throw Refused("A worker makes game builds: pass `game` as well (the full build changes in place)");
  if (opts.data && opts.game.empty()) throw Refused("A build that is given is a game build: pass `game` as it was made with");
  // the kept things that are out from the first build on: what a worker is told of the character it builds for
  const auto takeOut = [&](const CarryId& id) { if (!includes(out, id)) out.push_back(id); };
  if (opts.out) for (const CarryId& id : *opts.out) takeOut(id);
  else if (opts.data && opts.data->things) for (const auto& t : *opts.data->things) takeOut(t.id);
  if (!opts.game.empty()) rungs(opts.game, opts.data, opts.faceResolution, begins);
  else if (opts.faceResolution && *opts.faceResolution) faceSize = *opts.faceResolution;
  worker = opts.worker;
  configure(config);
  build();
}

/** The levels it can be shown at, and the finished build of it that is to be shown first, if there is one. */
void Flexoid::rungs(const List<game::GameOptions>& list, const std::shared_ptr<const GameData>& data, Opt<int> faceResolution, int begins) {
  // (one that does not say what it was made from is taken as it is: whoever gives it says so with the configuration)
  List<const GameData*> builds;
  if (data) {
    builds.push_back(data.get());
    for (const GameData& d : data->further) builds.push_back(&d);
  }
  if (builds.size() > list.size()) throw Refused("`game` as a list names every level of the character: one set of options at least, and one for each build given");
  given = data;
  ladder.clear();
  for (size_t i = 0; i < list.size(); i++) {
    const GameData* build = i < builds.size() ? builds[i] : nullptr;
    // (a build that has the face shapes is not made again for them)
    game::GameOptions game = list[i];
    if (build && build->face) game.face = true;
    const game::GameSettings set = game::gameSettings(game);
    // the face is painted at the size of its square in the atlas, or at the size a build given was made with
    const int face = faceResolution ? *faceResolution : build && build->source ? build->source->face : set.sharp ? std::min(1024, set.atlas / 2) : game::faceSquare(set.atlas);
    ladder.push_back({std::move(game), face});
  }
  at = begins;
  faceSize = ladder[begins].face;
  parked.clear();
  for (size_t i = 1; i < builds.size(); i++) parked[int(i)] = {.data = std::shared_ptr<const GameData>(data, builds[i]), .meshes = {}, .baked = {}, .share = sharing};
}

void Flexoid::setGameData(const std::shared_ptr<const GameData>& data) {
  if (worker) throw Refused("The builds of a character with a worker are made there: setConfig asks for one");
  if (ladder.empty()) throw Refused("A build that is given is a game build: only a character made with `game` can be shown as one");
  const auto builds = game::levelsOf(*data);
  const game::GameSource& from = *builds[0]->source;
  // (one that this build keeps nothing for is put away by `refreshThings`)
  for (const CarryId& id : from.out) if (!includes(out, id)) out.push_back(id);
  List<game::GameOptions> list;
  for (const GameData* d : builds) list.push_back(d->source->game);
  forget();
  rungs(list, data);
  configure(from.config);
  build();
}

/** What a game build was made of, for the next: another level of the figure, or the figure in other colours. */
struct Flexoid::Drawn {
  bool face;
  int faceSize;
  std::unique_ptr<game::Bakes> bakes;
  std::unique_ptr<facet::FacetBuilds> facets;
  List<KeptData> carried;
  /** The things that are out as objects of their own, by their places: their pieces come after the figure's. */
  List<CarryId> away;
  V2 before;
  /** Whether it is of the figure as it is now. */
  bool now = true;
  List<GamePiece>& pieces() { return facets ? facets->pieces : bakes->pieces; }
  GameData at(const game::GameSettings& set) { return facets ? facets->at(set) : bakes->at(set); }
};

Flexoid::~Flexoid() = default;

void Flexoid::configure(const FlexoidConfig& config) {
  person = personOf(config.age, config.build, config.frame, config.features);
  caricature = config.caricature;
  restyle(config.style);
  body = resolveBody(config.body, personBody(person), caricature);
  palette = withColors(withColors(DEFAULT_PALETTE(), personColors(person)), config.colors);
  face = config.face.over(personFace(person).over(body::DEFAULT_FACE()));
  detail = orElse(config.detail, 1);
  condition = config.condition ? *config.condition : "pristine";
  leftHanded = config.leftHanded;
  missing = cleanMissing(config.missing);
  parts.clear();
  applyParts(config.parts);
}

Flexoid::Maker::Maker(List<game::GameOptions> game, Opt<int> faceResolution, Out out, List<ClipWish> clips) : game(game.empty() ? List<game::GameOptions>(1) : std::move(game)), face(faceResolution), out(std::move(out)), clips(std::move(clips)) {}
Flexoid::Maker::~Maker() = default;

GameData Flexoid::Maker::make(const FlexoidConfig& config, List<int> which) {
  if (which.empty()) for (size_t i = 0; i < game.size(); i++) which.push_back(int(i));
  // 'all': every thing the outfit keeps as an object of its own, as a game that has them drawn and put away wants them
  const For first = out.all ? For::kept : For::data;
  // (one that is refused half way is no beginning for the next)
  std::unique_ptr<Flexoid> f = std::move(last);
  if (!f) f.reset(new Flexoid(config, {.faceResolution = face, .game = game, .out = out.all ? List<CarryId>() : out.ids}, first, which[0]));
  else {
    if (out.all) f->out.clear();
    f->wanted = first, f->at = which[0], f->faceSize = f->ladder[which[0]].face;
    f->configure(config);
    f->rebuild();
  }
  if (out.all) {
    f->wanted = For::data;
    for (const auto& [id, at] : f->carry) if (at.thing) f->out.push_back(id);
    f->rebuild();
  }
  // (nobody else has seen what was built)
  const auto made = [&] { return std::move(*std::const_pointer_cast<GameData>(std::exchange(f->data, nullptr))); };
  GameData data = made();
  for (size_t i = 1; i < which.size(); i++) {
    f->setLevel(which[i]);
    data.further.push_back(made());
  }
  if (!clips.empty()) data.clips = f->clipData(clips);
  last = std::move(f);
  return data;
}
GameData Flexoid::gameData(const FlexoidConfig& config, const List<game::GameOptions>& game, Opt<int> faceResolution, const Out& out, const List<ClipWish>& clips) {
  return Maker(game, faceResolution, out, clips).make(config);
}
GameData Flexoid::gameData(const FlexoidConfig& config, const game::GameOptions& game, Opt<int> faceResolution, const Out& out, const List<ClipWish>& clips) {
  return gameData(config, List<game::GameOptions>{game}, faceResolution, out, clips);
}

std::unique_ptr<Flexoid> Flexoid::fromGameData(const std::shared_ptr<const GameData>& data, const ShownOptions& options) {
  Options o{.worker = options.worker, .data = data, .share = options.share};
  const auto builds = game::levelsOf(*data);
  for (const GameData* d : builds) o.game.push_back(d->source->game);
  o.out = builds[0]->source->out;
  return std::make_unique<Flexoid>(builds[0]->source->config, o);
}

void Flexoid::setLevel(int i) {
  if (i >= 0 && i < int(ladder.size())) faceSize = ladder[i].face;
  Figure::setLevel(i);
}

Later<bool> Flexoid::ready() {
  if (!sent) return atOnce(true);
  waiting.emplace_back();
  return waiting.back();
}

// ---- configuration ---------------------------------------------------------------

void Flexoid::setConfig(const FlexoidConfig& config) {
  configure(config);
  rebuild();
}

void Flexoid::setPerson(const Person& next) {
  const Person was = person;
  if (next.age) person.age = next.age;
  if (next.build) person.build = next.build;
  if (next.frame) person.frame = next.frame;
  if (next.features) person.features = next.features;
  const BodyParams base = personBody(person);
  const bool faceOnly = person.age == was.age && person.build == was.build && person.frame == was.frame;
  if (faceOnly) {
    for (const ParamSpec& p : BODY_PARAMS) if (p.group == "Face") body.*p.field = base.*p.field;
  } else body = base;
  if (person.frame != was.frame) {
    const auto of = personFace(person);
    face.lashes = of.lashes ? *of.lashes : body::DEFAULT_FACE().lashes;
  }
  if (person.age != was.age) {
    face.lines = body::DEFAULT_FACE().lines;
    face = personFace(person).over(face);
    const Str grey = personColors({.age = "elder"}).at("hair");
    if (person.age == Opt<Str>("elder")) palette.hair = grey;
    else if (palette.hair == grey) palette.hair = DEFAULT_PALETTE().hair;
  }
  rebuild();
}

void Flexoid::setBody(const SomeBody& params) {
  // (all of them go through the sliders' ranges again, which are narrower where a caricature has become a person)
  SomeBody all;
  for (const ParamSpec& p : BODY_PARAMS) all[p.key] = body.*p.field;
  for (const auto& [key, v] : params) all[key] = v;
  body = resolveBody(all, DEFAULT_BODY, caricature);
  rebuild();
}

void Flexoid::setCaricature(bool on) {
  caricature = on;
  setBody({});
}

void Flexoid::setStyle(const StyleOption& next) {
  if (const SomeStyle* some = std::get_if<SomeStyle>(&next.v)) {
    Style s = style;
    if (some->shape) s.shape = *some->shape;
    if (some->surface) s.surface = *some->surface;
    if (some->lines) s.lines = *some->lines;
    if (some->motion) s.motion = *some->motion;
    restyle(StyleOption(s));
  } else restyle(next);
  rebuild();
}
void Flexoid::restyle(const Opt<StyleOption>& next) {
  const Style was = style;
  const double calmed = calm();
  style = resolveStyle(next);
  calmMoved = calmMoved || calmed != calm();
  // what was drawn in another style is no use to this one
  if (!(style == was)) built.clear(), home.clear();
}
double Flexoid::calm() const { return round(calmOf(style.motion) * 100) / 100; }

void Flexoid::setPart(const Str& slot, const PartChoice& part) {
  applyParts({{slot, part}});
  rebuild();
}

void Flexoid::setPartColor(const Str& slot, const Str& channel, const Str& color) {
  PartSelection* sel = parts.find(slot);
  if (!sel) return;
  sel->colors[channel] = color;
  // in the game build colour lives in the vertex colours of the one mesh
  if (game()) return rebuild();
  // (a sewn seam takes its colour from the cloth)
  if (modelled(style)) for (const auto& [key, mesh] : meshes) if (startsWith(key, slot + "_")) recolor(key);
  if (Material* mat = findMaterial(slot + "_" + channel)) tint(*mat, color);
  tintThings();
}

void Flexoid::setColor(std::string_view key, const Opt<Str>& color) {
  if (color) palette = withColors(palette, {{Str(key), *color}});
  else if (key == "brows") palette.brows.reset();
  else if (key == "nails") palette.nails.reset();
  refreshColors();
}

void Flexoid::setFace(const body::SomeFace& some) {
  face = some.over(face);
  rebuild();
}

void Flexoid::setCondition(const Opt<Condition>& next, const Str& slot) {
  if (!slot.empty()) {
    PartSelection* sel = parts.find(slot);
    if (!sel) return;
    sel->condition = next;
  } else condition = next ? *next : "pristine";
  rebuild();
}
Condition Flexoid::getCondition(const Str& slot) const {
  const PartSelection* sel = slot.empty() ? nullptr : parts.find(slot);
  return sel && sel->condition ? *sel->condition : condition;
}

void Flexoid::setDetail(double d) {
  detail = d;
  rebuild();
}

void Flexoid::setMissing(const Opt<Missing>& next) {
  missing = cleanMissing(next);
  if (missing && missing->hand && !parts.has("falsehand")) release(*missing->hand);
  rebuild();
}

FlexoidConfig Flexoid::toJSON() const {
  FlexoidConfig c;
  c.age = person.age, c.build = person.build, c.frame = person.frame, c.features = person.features;
  c.body = body;
  c.colors = {{"skin", palette.skin}, {"hair", palette.hair}, {"eyes", palette.eyes}, {"mouth", palette.mouth}};
  if (palette.brows) c.colors["brows"] = *palette.brows;
  if (palette.nails) c.colors["nails"] = *palette.nails;
  c.face = {.mouth = face.mouth, .brows = face.brows, .eyes = face.eyes, .stubble = face.stubble, .lines = face.lines, .lashes = face.lashes};
  for (const auto slot : SLOTS) {
    const PartSelection* sel = parts.find(slot);
    if (!sel) c.parts[slot] = nullptr;
    else if (*sel == PartSelection{.id = sel->id}) c.parts[slot] = sel->id;
    else c.parts[slot] = *sel;
  }
  c.condition = condition;
  c.detail = detail;
  c.caricature = caricature;
  c.style = styleJSON(style);
  c.leftHanded = leftHanded;
  c.missing = missing;
  return c;
}

// ---- the things the outfit keeps ---------------------------------------------------

Object3D* Flexoid::thing(const CarryId& id) {
  const Carry* at = carry.find(id);
  if (!at || !at->thing) return nullptr;
  if (!includes(out, id)) {
    out.push_back(id);
    rebuild();
    // a worker's build comes later: the thing is here at once all the same
    if (!things.has(id)) refreshThings(nullptr);
  }
  return Figure::thing(id);
}

void Flexoid::giveBack(const CarryId& id) {
  if (!std::erase(out, id)) return;
  if (const auto* had = things.find(id)) {
    const std::shared_ptr<Group> g = *had;
    for (const Hand h : SIDES) if (holding(h) == g.get()) release(h);
    scrap(*g);
  }
  std::erase_if(things, [&](const auto& t) { return t.first == id; });
  rebuild();
}
void Flexoid::giveBack() {
  for (const CarryId& id : List<CarryId>(out)) giveBack(id);
}

List<Object3D*> Flexoid::thingsOut() {
  List<CarryId> ids, fresh;
  for (const auto& [id, at] : carry) if (at.thing) ids.push_back(id);
  for (const CarryId& id : ids) if (!includes(out, id)) fresh.push_back(id);
  out.insert(out.end(), fresh.begin(), fresh.end());
  if (!fresh.empty()) {
    rebuild();
    // a worker's build comes later: the things are here at once all the same
    if (std::any_of(fresh.begin(), fresh.end(), [&](const CarryId& id) { return !things.has(id); })) refreshThings(nullptr);
  }
  List<Object3D*> all;
  for (const CarryId& id : ids) if (const auto* g = things.find(id)) all.push_back(g->get());
  return all;
}

/**
 * The hand a walking aid is in closes on its handle, and the clips are baked for it (`aidLayer`): the aid is walked
 * in the gaits and stands on the floor where its arm is at rest, in an exported file as here.
 */
void Flexoid::takeAid() {
  const PartSelection* sel = parts.find("aid");
  const PartDef* def = sel ? fx::parts::getPart("aid", sel->id) : nullptr;
  const Opt<Aid> now = def ? Opt<Aid>(aidOf(rig, missing, def->tags, sel->mirror && *sel->mirror)) : std::nullopt;
  if (!sameAid(aid, now)) aidVersion++, aidMoved = true;
  aid = now;
  gripAid(aid ? Opt<Hand>(aid->hand) : std::nullopt);
}

// ---- building ------------------------------------------------------------------------

void Flexoid::applyParts(const Named<PartChoice>& asked) {
  for (const auto& [slot, v] : asked) {
    if (slotIndex(slot) < 0) continue;
    const PartDef* def = v && v->id != "none" ? fx::parts::getPart(slot, v->id) : nullptr;
    if (!def) {
      std::erase_if(parts, [&, &slot = slot](const auto& p) { return p.first == slot; });
      continue;
    }
    PartSelection sel = *v;
    if (sel.condition && conditionLevel(*sel.condition) < 0) sel.condition.reset();
    if (!def->variants.has(sel.variant)) sel.variant.clear();
    sel.shape = shapeOf(*def, sel.shape);
    parts[slot] = std::move(sel);
  }
}

Str Flexoid::resolveColor(std::string_view spec) const {
  if (!startsWith(spec, "@")) return Str(spec);
  const std::string_view k = spec.substr(1);
  // (unpainted nails are the skin's own tone, paler and pinker)
  return k == "skin" ? palette.skin : k == "hair" ? palette.hair : k == "eyes" ? palette.eyes : k == "mouth" ? palette.mouth
    : k == "brows" ? (palette.brows ? *palette.brows : palette.hair) : k == "nails" ? (palette.nails ? *palette.nails : bareNails(palette.skin)) : Str("#ff00ff");
}

/** The colour of a worn part's channel. A seam that is sewn, not drawn, is of the cloth it runs in, and lies in its own shade. */
Str Flexoid::channelColor(const PartDef& def, const PartSelection& sel, const Str& ch) const {
  const Str* own = sel.colors.find(ch);
  if (own && own->empty()) own = nullptr;
  const Opt<Str> cloth = !own && modelled(style) && def.channels.at(ch).color == INK.color ? clothUnder(def) : std::nullopt;
  if (!cloth) return resolveColor(own ? *own : def.channels.at(ch).color);
  return shaded(channelColor(def, sel, *cloth), 0.6);
}
Str Flexoid::channelKind(const PartDef& def, const Str& ch) const {
  const Opt<Str> cloth = modelled(style) && def.channels.at(ch).color == INK.color ? clothUnder(def) : std::nullopt;
  return def.channels.at(cloth ? *cloth : ch).kind;
}

Str Flexoid::bodyColor(std::string_view channel) const {
  const BodyChannel& cd = bodyChannel(channel);
  const Str col = resolveColor(cd.color);
  // (the bowl of an ear is drawn dark; in a real one it is the light that does not get in)
  return cd.shade && !(channel == "earIn" && !game() && photoOf(style.surface) > 0) ? shaded(col, cd.shade) : col;
}

void Flexoid::tint(Material& mat, const Str& color) const {
  mat.color = weathered(color, mat.kind, mat.wear);
  if (mat.kind == "glow") mat.emissive = mat.color;
}

/** The face and the eyes are painted: skin tone, lips, brows and iris live in their own textures. */
void Flexoid::paintFace(Material& m, bool eye) const {
  if (eye) {
    m.map = body::eyeTexture(resolveColor("@eyes"), headGrid ? headGrid->eye.iris : 1, photoOf(style.surface), toonPaint());
  } else if (headGrid) {
    // a face painted finer since (`refineFace`) is what this gives back, for as long as it is the same face;
    // not to a game build, which is laid out by the size of its face
    const body::FaceTextures tex = body::faceTextures(*headGrid, faceColors(), face, faceted() ? 256 : faceSize, !!game());
    m.map = tex.map;
    m.normalMap = tex.normalMap;
    m.normalScale.set(0.5, -0.5);
    // (one map for both, as glTF has them; its blue is black: no metal)
    m.roughnessMap = m.metalnessMap = tex.roughnessMap;
    if (tex.roughnessMap) m.roughness = 0.56;
  }
}

/** How far a face is painted as a cartoon's is. */
double Flexoid::toonPaint() const {
  const SurfaceKind kind = surfaceKind(style.surface);
  return kind == SurfaceKind::flat ? 1 : kind == SurfaceKind::painted ? 0.5 : 0;
}
body::FaceColors Flexoid::faceColors() const {
  return {.real = photoOf(style.surface), .hairs = headGrid && headGrid->hairs, .toon = toonPaint(), .flat = faceted(), .skin = resolveColor("@skin"), .brows = resolveColor("@brows"), .mouth = resolveColor("@mouth")};
}

void Flexoid::setFaceResolution(int px) {
  if (px == faceSize || game()) return;
  faceSize = px;
  if (Material* m = findMaterial("body_head"); m && !faceted()) paintFace(*m, false);
}

Later<bool> Flexoid::refineFace(int px, double budget) {
  if (!headGrid || game() || faceted()) return atOnce(false);
  struct Job { body::FaceJob job; body::FaceColors colors; Str key; int ticket; Later<bool> done; };
  const auto j = std::make_shared<Job>(Job{body::faceTexturesSliced(*headGrid, faceColors(), face, px), faceColors(), headGrid->key, ++faceTicket, {}});
  const auto same = [](const body::FaceColors& a, const body::FaceColors& b) { return a.real == b.real && a.hairs == b.hairs && a.toon == b.toon && a.flat == b.flat && a.skin == b.skin && a.brows == b.brows && a.mouth == b.mouth; };
  const auto say = [](Job& j, bool v) { j.done.state->value = v, j.done.state->done = true; };
  const auto tick = std::make_shared<std::function<void()>>();
  *tick = [=, this, here = std::weak_ptr(alive), again = std::weak_ptr(tick)] {
    if (here.expired() || j->ticket != faceTicket || !headGrid || headGrid->key != j->key || !same(j->colors, faceColors())) return say(*j, false);
    const Opt<body::FaceTextures> tex = j->job.step(budget);
    if (!tex) return nextTurn([next = again.lock()] { (*next)(); });
    if (Material* m = findMaterial("body_head"); m && m->map != tex->map) {
      m->map = tex->map;
      m->normalMap = tex->normalMap;
      m->roughnessMap = m->metalnessMap = tex->roughnessMap;
    }
    say(*j, true);
  };
  (*tick)();
  return j->done;
}

Material* Flexoid::findMaterial(std::string_view name) const {
  const auto* mesh = meshes.find(name);
  return mesh ? (*mesh)->material.get() : nullptr;
}

void Flexoid::refreshColors() {
  // (a faceted face is painted triangle by triangle, as it is cut)
  if (game() || faceted()) return rebuild();
  for (const auto& [key, mesh] : meshes) recolor(key);
}

/** Give the mesh `<owner>_<channel>` the colour the configuration has for it now. */
void Flexoid::recolor(const Str& key) {
  Material* m = findMaterial(key);
  if (!m) return;
  const size_t cut = key.find('_');
  const Str owner = key.substr(0, cut), channel = key.substr(cut + 1);
  if (owner == "body" && (channel == "head" || channel == "eye")) paintFace(*m, channel == "eye");
  else if (owner == "body") tint(*m, bodyColor(channel));
  else {
    const PartSelection& sel = parts.at(owner);
    tint(*m, channelColor(*fx::parts::getPart(owner, sel.id), sel, channel));
  }
}

/** The skeleton for a body (`fit`), and what goes by it here. */
bool Flexoid::refit(const BodyParams& body) {
  if (!fit(body)) return false;
  rigVersion++;
  built.clear(), home.clear();
  return true;
}

/** Have the worker build the current configuration; one build at a time, the newest configuration next. */
void Flexoid::ask() {
  if (sent) {
    stale = true;
    return;
  }
  stale = false;
  sent = std::make_shared<Sent>(Sent{figure(), rev, at});
  // sent when the caller is done, so several changes made in a row are one build
  soon([this, here = std::weak_ptr(alive), of = sent] {
    if (here.expired() || sent != of) return;
    stale = false;
    // (a level asked for and left again in the same breath needs no build)
    if (shown && shown->rev == rev && shown->at == at) {
      sent.reset();
      return arrived();
    }
    *of = {figure(), rev, at};
    // a thing that is out as an object is out there too: its part built without it, and the thing baked by itself
    worker->build({.config = toJSON(), .game = *game(), .face = faceSize, .out = out}, [this, here, of](const game::BuildReply& r) {
      if (!here.expired()) onBuilt(of, r.data, r.error);
    });
  });
}

/** Whoever waits for the build has it. */
void Flexoid::arrived() {
  for (const Later<bool>& w : std::exchange(waiting, {})) w.state->value = true, w.state->done = true;
}

void Flexoid::onBuilt(const std::shared_ptr<Sent>& of, const std::shared_ptr<const GameData>& made, const Str& error) {
  if (!sent || sent != of) return;
  sent.reset();
  if (made && of->at != at) {
    // of a level that is shown no more: at hand for when it is, if it is of the character as it is now
    if (of->rev == rev && !parked.count(of->at)) parked[of->at] = {.data = made};
  } else if (made) {
    // skeleton, meshes and clip change together, so the character is whole at every frame
    const bool newRig = refit(of->body);
    show({.data = made}, of->rev);
    refreshThings(nullptr);
    settle(newRig);
  }
  // (a level asked for and left again while another was on its way needs no build)
  if (stale && !(shown && shown->rev == rev && shown->at == at)) return ask();
  stale = false;
  if (made) return arrived();
  const Str what = "The build failed in the worker: " + error;
  const auto all = std::exchange(waiting, {});
  for (const Later<bool>& w : all) w.state->error = what, w.state->done = true;
  if (all.empty()) complain(what);
}

/** A context for building the parts of the current outfit: what is worn, and what a hat or a hood does to the hair. */
std::unique_ptr<Ctx> Flexoid::context(List<Worn>* worn) {
  auto made = std::make_unique<Ctx>(rig);
  Ctx& c = *made;
  const Opt<game::GameSettings> set = gameOptions();
  c.detail = set ? set->detail : detail;
  // a head that is thinned to a budget starts as the full build's: its face is painted along its own rows, and thinning takes the ones it can spare
  if (set && set->triangles > 0 && !faceted()) c.headDetail = max(c.detail, detail);
  for (const auto slot : SLOTS) {
    const PartSelection* sel = parts.find(slot);
    const PartDef* def = sel ? fx::parts::getPart(slot, sel->id) : nullptr;
    if (!def) continue;
    if (worn) worn->push_back({Str(slot), def, sel});
    // (as it is worn: in a variant that says tags of its own, the others ask about those)
    c.wear(slot, wornAs(def, madeAs(*def, sel->variant, wearLevel(slot, *sel)), sel->shape));
  }
  if (const PartDef* on = c.wears("hat"); on && on->hat) {
    const HatDef& hat = *on->hat;
    c.hideHair(hat.hair == "hide");
    c.hatLine(hat.hair == "tuck" ? Opt<double>(hat.line ? *hat.line : rig.tubes.head.m("hatLine")) : std::nullopt);
    c.hideEars(hat.hidesEars);
  }
  // a mask that covers the whole head (a balaclava) treats hair the way a hat does
  if (const PartDef* on = c.wears("mask"); on && on->hat) {
    const HatDef& hood = *on->hat;
    if (hood.hair == "hide") {
      c.hideHair(true);
      c.hatLine(std::nullopt);
    }
    if (!c.hideEars()) c.hideEars(hood.hidesEars);
  }
  // (a hood that is up, or a veil that falls behind: what is knotted or let down there has no room under it)
  if (c.has("cape", "hood-up") || c.has("hat", "hood-up")) {
    c.hoodUp(true);
    if (!c.hideHair() && !c.hatLine()) c.hatLine(rig.tubes.head.m("ears", -0.02));
  }
  c.modelled = modelled(style);
  c.natural = naturalOf(style.shape);
  c.toon = toonOf(style.shape);
  c.flat = surfaceKind(style.lines) == SurfaceKind::flat;
  c.combed = photoOf(style.surface) > 0 && !c.headDetail;
  c.facet = faceted();
  c.out = out;
  c.stumps = stumpsOf(rig, missing);
  return made;
}

int Flexoid::wearLevel(std::string_view slot, const PartSelection& sel) const {
  return slot == "hair" || slot == "beard" ? 0 : std::max(0, conditionLevel(sel.condition ? *sel.condition : condition));
}

void Flexoid::rebuild() {
  forget();
  if (drawn) drawn->now = false;
  build();
}

/** What a kept piece looks like now: its material, or another where its colour, or the face painted on it, is another. */
void Flexoid::repaint(GamePiece& p, const Str& slot) const {
  const Str ch = p.key.substr(p.key.rfind('_') + 1);
  auto m = std::make_shared<Material>(*p.material);
  if (slot != "body") tint(*m, channelColor(*fx::parts::getPart(slot, parts.at(slot).id), parts.at(slot), ch));
  else if (ch == "head" || ch == "eye") paintFace(*m, ch == "eye");
  else tint(*m, bodyColor(ch));
  if (m->color != p.material->color || m->map != p.material->map) p.material = std::move(m);
}

void Flexoid::build() {
  if (const auto kept = std::exchange(given, nullptr)) {
    // a finished build of this configuration: shown as it is
    const bool newRig = refit(figure());
    game::fits(*kept, stance().skeleton);
    takeAid();
    show({.data = kept, .meshes = {}, .baked = {}, .share = sharing});
    // the clips that came with it are baked for this skeleton and these carry points, and its own while it has them
    if (!kept->clips.empty()) {
      own = Own{rigVersion, keptVersion, aidVersion, eyes, {}};
      for (const game::ClipData& c : kept->clips) own->clips[ownKey(c.name, c.mirror, c.info && c.info->work ? &*c.info->work : nullptr)] = game::clipOf(c);
    }
    refreshThings(nullptr);
    return settle(newRig);
  }
  if (worker) {
    // the first skeleton at once, so clips can be played while the first meshes are on their way
    if (!rigKey) refit(figure());
    takeAid();
    return ask();
  }
  const bool newRig = refit(figure());
  takeAid();
  const double K = rig.K;

  const Opt<game::GameSettings> set = gameOptions();
  // a game build, with what is asked of a figure beside its meshes
  const auto whole = [&](GameData meshes, const List<KeptData>& carried, const V2& before) {
    const auto data = std::make_shared<GameData>(std::move(meshes));
    data->carry = carried;
    data->beforeEye = V2{round(before[0] * K * 1000) / 1000, round(before[1] * K * 1000) / 1000};
    if (headGrid) {
      const auto& eye = headGrid->eye;
      const Vec3& head = rig.joints[Head];
      data->eye = V3{0, (eye.centreL.y - head.y) * K, (eye.centreL.z + eye.radius - head.z) * K};
    }
    if (aid) data->aid = *letter(aid->hand);
    data->tone = Color(bodyColor("skin")).toArray();
    data->source = game::GameSource{toJSON(), *game(), faceSize, out, stance().skeleton};
    if (wanted != For::data) return show({.data = data});
    setCarry(*data->carry);
    setEyes(*data->beforeEye);
    this->data = data;
  };
  List<Worn> worn;
  const std::unique_ptr<Ctx> context = this->context(&worn);
  Ctx& c = *context;
  // a game build with a budget for things thins a thing at home by itself: it is drawn apart from its part
  const bool apart = set && set->thing > 0;
  // (a build that is handed over keeps what it drew, for the next level and for the figure with something changed)
  const bool keeps = wanted != For::figure;
  if (const Str way = !keeps ? Str() : text(c.detail) + " " + (c.headDetail ? text(*c.headDetail) : "") + (apart ? " apart" : ""); way != drawnWay) drawnWay = way, drawn = nullptr, built.clear(), home.clear();
  if (drawn && drawn->now && drawn->face == set->face) {
    if (faceSize != std::exchange(drawn->faceSize, faceSize)) for (GamePiece& p : drawn->pieces()) if (p.key == "body_head") repaint(p, "body");
    return whole(drawn->at(*set), drawn->carried, drawn->before);
  }
  List<GamePiece> made;
  // (a faceted figure is cut out of every piece together, as a game build is baked)
  const bool cut = faceted();
  List<GamePiece>* const pieces = set || cut ? &made : nullptr;
  List<Str> seen;
  List<Cover>& covers = c.covered;
  // A part is drawn again only when it changed or something it asked about the outfit did (`Ctx::reads`);
  // the game build is baked from every piece each time
  const bool keep = !pieces || keeps;
  if (!keep) built.clear();
  List<Str> stays{"body"};
  List<KeptData> carried;
  // what stands before each eye, hair apart: that gives way to what is brought there
  V2 before{0, 0};
  const auto stands = [&](const V2& eyes) { for (const int i : {0, 1}) before[i] = max(before[i], eyes[i]); };
  List<Str> fresh;
  // (what was kept is as it was painted: contact shadows and face shapes are laid over it anew)
  List<std::pair<Geometry*, const Floats*>> painted;
  const auto take = [&](const Built& kept, const Str& slot) {
    for (const Str& key : kept.keys) {
      seen.push_back(key);
      if (!pieces) recolor(key);
    }
    for (size_t i = 0; i < kept.pieces.size(); i++) {
      pieces->push_back(kept.pieces[i]);
      repaint(pieces->back(), slot);
      painted.emplace_back(kept.pieces[i].geometry.get(), &kept.shades[i]);
    }
  };
  const auto keptOf = [&](Built b, size_t from) {
    if (pieces) for (size_t i = from; i < pieces->size(); i++) b.pieces.push_back((*pieces)[i]), b.shades.push_back((*pieces)[i].geometry->color);
    return b;
  };
  Bust* const bust = rig.bust.get();
  for (const auto& [slot, part, sel] : worn) {
    const PartDef& def = *part;
    if (slot == "hair" && c.hideHair()) continue;
    const int level = wearLevel(slot, *sel);
    stays.push_back(slot);
    c.filled = sel->filled;
    c.variant = madeAs(def, sel->variant, level);
    // what keeps a thing is worn on the side of the hand that takes it
    const bool flip = flips(def, *sel);
    c.out = out;
    if (flip) for (CarryId& id : c.out) id = mirrorCarry(id);
    c.mirrored = sel->mirror && *sel->mirror;
    // a part that keeps things is drawn again when one of them comes or goes
    Str sig = c.variant + " " + std::to_string(level) + " " + text(c.detail);
    if (sel->shape) for (const auto& [name, v] : *sel->shape) sig += " " + name + "=" + text(v);
    if (!c.stumps.empty() || isLimb(slot)) sig += " " + said(missing) + (c.mirrored ? " m" : "");
    if (!def.keeps.empty()) {
      sig += Str(c.filled ? " f" : " e") + (flip ? "~" : "");
      for (const auto& [id, holds] : def.keeps) if (includes(c.out, id)) sig += " " + id;
    }
    const auto still = [&](const Built* b) { return b && b->def == part && b->sig == sig && c.same(b->reads) ? b : nullptr; };
    const Built* const now = still(built.find(slot));
    if (const Built* const kept = now ? now : still(home.find(slot))) {
      covers.insert(covers.end(), kept->covers.begin(), kept->covers.end());
      c.hung.insert(c.hung.end(), kept->skirts.begin(), kept->skirts.end());
      if (slot == "top") c.cloth(kept->cloth);
      carried.insert(carried.end(), kept->carry.begin(), kept->carry.end());
      stands(kept->eyes);
      take(*kept, slot);
      continue;
    }
    c.reads.clear();
    auto b = std::make_unique<MeshBuilder>();
    c.b = b.get();
    c.apart = apart ? Opt<Named<std::shared_ptr<MeshBuilder>>>(std::in_place) : std::nullopt;
    c.begin(part, level);
    const size_t hung = c.hung.size();
    // how a part lies over a bust is the top's doing, which only what is drawn on the bust has asked about
    Reads lying;
    if (bust) {
      std::swap(c.reads, lying);
      bust->span = bustSpan(c, slot);
      std::swap(c.reads, lying);
      bust->asked = false;
    }
    def.build(c);
    const auto redo = c.tears.layered();
    if (const bool conflict = c.tears.conflict(); conflict || redo) {
      // a skirt hangs from the hem that was torn: build again with that hem whole;
      // a shirt under a jacket has a hem of its own: build again with only the lowest one torn
      const auto old = std::exchange(b, std::make_unique<MeshBuilder>());
      c.b = b.get();
      if (c.apart) c.apart->clear();
      c.begin(part, level, conflict || (redo && redo->keep), redo ? redo->at : std::nullopt);
      def.build(c);
    }
    if (slot == "beard" && c.combed) body::beardHairs(c, c.m("main"));
    List<MeshBuilder*> all{b.get()};
    if (c.apart) for (const auto& [id, a] : *c.apart) all.push_back(a.get());
    c.tears.fray(*b);  // (first: the loose threads of a hem go into the boot with it)
    if (slot == "bottom") tuckLegs(c, *b), tuckWaist(c, *b);
    if (slot == "top") tuckCollar(c, *b);
    for (MeshBuilder* a : all) c.tears.clip(*a);
    if (!c.stumps.empty() && !isLimb(slot)) for (MeshBuilder* a : all) amputate(c.stumps, slot, *a, c.capped);
    if (flip) {
      for (MeshBuilder* a : all) a->mirror(otherSide);
      for (Kept& k : c.kept) k = mirrorKept(k);
      c.out = out;
    }
    std::shared_ptr<const Trunk> cloth;
    if (slot == "top") c.cloth(cloth = shared(clothOf(c, *b)));
    const List<Cover> own = def.covers ? uncover(def.covers(c), c.tears.exposed()) : List<Cover>();
    covers.insert(covers.end(), own.begin(), own.end());
    const MaterialOf material = [&, &slot = slot, &sel = sel](const Str& ch) {
      const ChannelDef* cd = def.channels.find(ch);
      if (!cd) throw Refused("Part " + def.id + " draws into unknown channel \"" + ch + "\"");
      // skin and hair a part draws (a bare arm in a torn sleeve, a fur-less scalp) stay as they are
      return makeMaterial(slot + "_" + ch, channelKind(def, ch), channelColor(def, *sel, ch), {.opacity = cd->opacity, .wear = startsWith(cd->color, "@") ? 0.0 : level, .surface = style.surface});
    };
    const double seed = slotIndex(slot) * 13 + 1;
    const size_t from = made.size();
    const List<Str> keys = commit(slot, *b, seen, material, level, seed, pieces, &def);
    if (c.apart) for (const auto& [id, a] : *c.apart) {
      // the thing's pieces, where the part has them: named for the thing, as they are when it is out
      List<GamePiece> mine;
      List<Str> none;
      commit(def.keeps.at(id), *a, none, material, level, seed, &mine, &def);
      for (GamePiece& p : mine) {
        p.thing = flip ? mirrorCarry(id) : id;
        p.home = true;
        p.kept = game::KeptIn{slot, Mat4()};
        pieces->push_back(std::move(p));
      }
    }
    c.apart.reset();
    if (bust && bust->asked) for (const auto& [k, v] : lying) c.reads[k] = v;
    List<KeptData> gives;
    for (const Kept& k : c.kept) gives.push_back(dataOf(k, slot, c.home(k.id)));
    carried.insert(carried.end(), gives.begin(), gives.end());
    const V2 eyes = slot == "hair" || slot == "beard" ? V2{0, 0} : body::beforeEyes(*b, rig);
    stands(eyes);
    fresh.push_back(slot);
    if (keep) (wanted == For::kept && !def.keeps.empty() ? home : built)[slot] = keptOf({.def = part, .sig = sig, .reads = c.reads, .covers = own, .keys = keys, .skirts = List<Hung>(c.hung.begin() + hung, c.hung.end()), .carry = std::move(gives), .eyes = eyes, .cloth = cloth}, from);
  }
  if (wanted == For::kept) {
    setCarry(carried);
    return;
  }
  for (auto* all : {&built, &home}) std::erase_if(*all, [&](const auto& kept) { return !includes(stays, kept.first); });
  // the body, less what the clothes cover and what is missing
  for (const Cover& cover : stumpCovers(c.stumps)) covers.push_back(cover);
  Str bodySig = face.mouth + " " + face.brows + " " + face.eyes + " " + face.stubble + " " + face.lines + " " + face.lashes + " " + text(c.detail) + (c.headDetail ? " " + text(*c.headDetail) : "");
  for (const Cover& cover : covers) bodySig += " " + cover.tube + " " + text(cover.from) + " " + text(cover.to);
  const Built* const keptBody = built.find("body");
  if (keptBody && keptBody->sig == bodySig && c.same(keptBody->reads)) {
    take(*keptBody, "body");
  } else {
    c.reads.clear();
    const size_t from = made.size();
    MeshBuilder b;
    c.b = &b;
    c.begin(nullptr, 0);
    headGrid = std::make_shared<const body::HeadGrid>(body::buildBody(c, face, covers));
    const List<Str> keys = commit("body", b, seen, [&](const Str& ch) {
      const BodyChannel& cd = bodyChannel(ch);
      if (ch != "head" && ch != "eye") return makeMaterial("body_" + ch, cd.kind, bodyColor(ch), {.surface = style.surface});
      auto m = makeMaterial("body_" + ch, cd.kind, "#ffffff", {.surface = style.surface, .textures = false});
      paintFace(*m, ch == "eye");
      // (wet: the light in it is the scene's own, not painted on)
      if (ch == "eye" && photoOf(style.surface) > 0) m->roughness = 0.06, m->envMapIntensity = 0.9, m->shading = Shading::eye, m->iris = body::irisRho(headGrid->eye.iris);
      return m;
    }, 0, 0, pieces);
    c.b = nullptr;
    if (keep) built["body"] = keptOf({.sig = bodySig, .reads = c.reads, .keys = keys}, from);
  }
  // from here on the torso's surface is that of what is worn on it
  if (bust) bust->span = c.wears("top") ? bustSpan(c, "top") : 0;
  // the face shapes laid over pieces that are to be cut or baked
  List<std::shared_ptr<Mesh>> faces;
  const FindMeshes among = [&](std::string_view prefix) {
    List<Mesh*> all;
    for (const GamePiece& p : *pieces) {
      if (!startsWith(p.key, prefix)) continue;
      faces.push_back(std::make_shared<Mesh>(p.geometry, std::const_pointer_cast<Material>(p.material)));
      all.push_back(faces.back().get());
    }
    return all;
  };
  const Opt<facet::FacetFace> who = cut && headGrid ? Opt<facet::FacetFace>({headGrid, resolveColor("@skin"), resolveColor("@eyes"), resolveColor("@mouth")}) : std::nullopt;
  if (pieces && !set) {
    List<Geometry*> geometries;
    List<const GamePiece*> all;
    for (const GamePiece& p : *pieces) geometries.push_back(p.geometry.get()), all.push_back(&p);
    shadeOcclusion(geometries, K);
    setCarry(carried);
    setEyes({before[0] * K, before[1] * K});
    if (live) layFace(among);
    List<Str> drawn;
    facet::Cuttings cuttings(all, K, who ? &*who : nullptr);
    cuttings.cut();
    for (const facet::Facets& f : cuttings.done()) {
      // (its picture is in the tones now)
      const auto m = std::const_pointer_cast<Material>(f.piece->material);
      m->map = m->normalMap = m->roughnessMap = m->metalnessMap = nullptr;
      m->vertexColors = true;
      m->glows = f.glow.has_value();
      place(f.piece->key, std::make_shared<Geometry>(facet::facetGeometry(f)), m);
      drawn.push_back(f.piece->key);
    }
    for (const Str& key : [&] { List<Str> all; for (const auto& [key, m] : meshes) all.push_back(key); return all; }()) if (!includes(drawn, key)) drop(key);
    if (live) live->refresh();
  } else if (pieces) {
    // the same painted pieces as ever, then hidden parts out, thinned, and welded into one mesh
    List<const KeptData*> away;
    for (const KeptData& k : carried) if (k.thing && includes(out, k.id) && std::none_of(away.begin(), away.end(), [&](const KeptData* a) { return a->id == k.id; })) away.push_back(&k);
    // (where every one of them is what it was, only their colours are others)
    if (drawn && fresh.empty() && drawn->face == set->face) {
      List<GamePiece>& were = drawn->pieces();
      const size_t n = made.size();
      bool same = were.size() >= n && drawn->away.size() == away.size();
      for (size_t i = 0; i < n && same; i++) same = were[i].geometry == made[i].geometry;
      for (size_t i = 0; i < away.size() && same; i++) same = drawn->away[i] == away[i]->id;
      if (same) {
        for (size_t i = 0; i < were.size(); i++) if (i < n) were[i].material = made[i].material; else repaint(were[i], were[i].kept->slot);
        if (drawn->facets) drawn->facets->paint(who ? &*who : nullptr); else drawn->bakes->paint();
        drawn->carried = std::move(carried), drawn->before = before, drawn->faceSize = faceSize, drawn->now = true;
        return whole(drawn->at(*set), drawn->carried, before);
      }
    }
    drawn = nullptr;
    List<Geometry*> geometries;
    for (const auto& [g, shade] : painted) g->color = *shade, g->morphs.clear();
    for (const GamePiece& p : *pieces) geometries.push_back(p.geometry.get());
    shadeOcclusion(geometries, K);
    // a kept thing that is out is baked beside the figure: its own pieces, in its own frame
    for (const KeptData* const a : away) {
      const KeptData& k = *a;
      const Mat4 at = Mat4().compose(Vec3(k.at).multiplyScalar(K), quatOf(k.q), Vec3(1, 1, 1));
      for (ThingPiece& t : thingPieces(k.id, k.slot)) pieces->push_back({.key = k.holds + "_" + t.channel, .geometry = std::move(t.geometry), .material = std::move(t.material), .sink = std::move(t.sink), .ink = t.ink, .thing = k.id, .kept = game::KeptIn{k.slot, at}});
    }
    // the face shapes are laid over the pieces, and the bake carries them along
    if (set->face) layFace(among);
    Doubles joints;
    for (const Vec3& j : rig.joints) for (const double x : {j.x, j.y, j.z}) joints.push_back(x * K);
    auto now = std::make_unique<Drawn>();
    now->face = set->face, now->faceSize = faceSize, now->carried = std::move(carried), now->before = before;
    if (keeps) for (const KeptData* a : away) now->away.push_back(a->id);
    if (cut) now->facets = std::make_unique<facet::FacetBuilds>(std::move(made), K, who ? &*who : nullptr, std::move(joints));
    else now->bakes = std::make_unique<game::Bakes>(std::move(made), K, std::move(joints));
    whole(now->at(*set), now->carried, before);
    if (keeps) drawn = std::move(now);
    if (wanted == For::data) return;
  } else {
    setCarry(carried);
    setEyes({before[0] * K, before[1] * K});
    for (const Str& key : [&] { List<Str> all; for (const auto& [key, m] : meshes) all.push_back(key); return all; }()) if (!includes(seen, key)) drop(key);
    std::erase_if(base, [&](const auto& kept) { return std::none_of(meshes.begin(), meshes.end(), [&](const auto& m) { return m.second->geometry.get() == kept.first; }); });
    // contact shadows between the pieces, over the shading each was painted with
    // (a real head and its hair have these from `skyOver`, and with both a chin over a beard is black)
    const bool real = photoOf(style.surface) > 0;
    List<const Geometry*> own;
    List<Geometry*> all;
    for (const auto& [key, m] : meshes) {
      all.push_back(m->geometry.get());
      if (real && (key == "body_head" || key == "body_brow" || m->material->kind == "hair")) own.push_back(m->geometry.get());
    }
    Fn<double(const Geometry&)> less;
    if (real) less = [&](const Geometry& g) { return includes(own, &g) ? 0.35 : 1; };
    else if (surfaceKind(style.surface) == SurfaceKind::flat) less = [](const Geometry&) { return 0.3; };
    shadeFrom(all, [&](const Geometry& g) -> const Floats* { const auto kept = base.find(&g); return kept == base.end() ? nullptr : &kept->second; }, K, 1, less);
    if (real) skyOver();
    // (a lamp's shadow of a beard is that of a solid, and lies on the chin and the lip as a black patch)
    for (const auto& [key, m] : meshes) if (startsWith(key, "beard_")) m->castShadow = !real;
    if (live) {
      layFace();
      live->refresh();
    }
  }
  refreshThings(&fresh);
  settle(newRig);
}

void Flexoid::settle(bool newRig) {
  const bool moved = aidMoved || (keptMoved && playsOne(false)) || (eyesMoved && playsOne(true)) || calmMoved;
  calmMoved = keptMoved = aidMoved = eyesMoved = false;
  if ((newRig || moved) && (current || layer)) rebake();
}

bool Flexoid::setEyes(const V2& before) {
  const bool moved = Figure::setEyes(before);
  eyesMoved = eyesMoved || moved;
  return moved;
}

List<KeptData> Flexoid::setCarry(const List<KeptData>& list) {
  const List<KeptData> used = Figure::setCarry(list);
  kept.clear();
  for (const KeptData& k : used) kept.push_back({.id = k.id, .bone = k.bone, .at = Vec3(k.at), .q = quatOf(k.q), .holds = k.holds, .pull = k.pull, .thing = k.thing, .inside = k.inside});
  // a clip that goes under the front of a coat holds it aside, if this coat's front can be
  const PartSelection* top = parts.find("top");
  const PartDef* def = top ? fx::parts::getPart("top", top->id) : nullptr;
  swept = def && def->tagged("swept");
  Str key = swept ? "swept" : "";
  for (const KeptData& k : used) {
    key += " " + k.id + " " + std::to_string(int(k.bone)) + " " + k.holds;
    for (const double x : k.at) key += " " + text(x);
    for (const double x : k.q) key += " " + text(x);
  }
  if (key != keptKey) {
    keptKey = key;
    keptVersion++;
    keptMoved = true;
  }
  return used;
}

/** A part that keeps a weapon or a tool is worn the other way round by a left-hander, or where it says so itself; one that only has pockets is not. */
bool Flexoid::flips(const PartDef& def, const PartSelection& sel) const {
  if (def.keeps.empty()) return false;
  if (sel.mirror) return *sel.mirror;
  // a weapon goes to the side its hand draws it from; a slate to the side of the hand that does not write
  return leftHanded && std::any_of(def.keeps.begin(), def.keeps.end(), [](const auto& k) { return !nearHand(k.second) || includes(SLEEVED, k.second); });
}

bool Flexoid::makeThing(const CarryId& id, Group& g) {
  if (Figure::makeThing(id, g)) return true;
  const Carry& at = carry.at(id);
  for (ThingPiece& t : thingPieces(id, at.slot)) {
    t.geometry->skinIndex.clear();
    t.geometry->skinWeight.clear();
    t.geometry->computeBoundingSphere();
    auto mesh = std::make_shared<Mesh>(t.geometry, t.material);
    mesh->name = at.holds + "_" + t.channel;
    fx::said(mesh.get()).channel = t.channel;
    mesh->castShadow = mesh->receiveShadow = true;
    g.add(mesh);
  }
  return true;
}

/** Draw the thing a part keeps at a carry point by itself: the part once more, with only that thing drawn, moved into the thing's own frame. A geometry and a material a colour channel. */
List<Flexoid::ThingPiece> Flexoid::thingPieces(const CarryId& id, const Str& slot) {
  const PartSelection* sel = parts.find(slot);
  const PartDef* def = sel ? fx::parts::getPart(slot, sel->id) : nullptr;
  if (!def) return {};
  const std::unique_ptr<Ctx> context = this->context();
  Ctx& c = *context;
  const int level = wearLevel(slot, *sel);
  // the thing itself is the same whichever side it is worn on: built as the part has it, unmirrored (`otherWay` apart)
  const CarryId from = flips(*def, *sel) ? mirrorCarry(id) : id;
  MeshBuilder rest, solo;
  c.b = &rest;
  c.solo = &solo;
  c.alone = from;
  c.begin(def, level);
  def->build(c);
  const auto k = std::find_if(c.kept.begin(), c.kept.end(), [&](const Kept& k) { return k.id == from; });
  if (k == c.kept.end()) return {};
  // into the thing's frame before it is painted, so its shading is that of the thing held upright
  const Mat4 inv = Mat4().compose(k->at, k->q, Vec3(1, 1, 1)).invert();
  for (const auto& [ch, s] : solo.sinks) {
    for (size_t i = 0; i < s->pos.size(); i += 3) {
      Vec3().fromArray(s->pos, int(i)).applyMatrix4(inv).toArray(s->pos, int(i));
      Vec3().fromArray(s->nor, int(i)).transformDirection(inv).toArray(s->nor, int(i));
    }
  }
  if (otherWay(id, slot)) solo.mirror([](int i) { return i; });
  Named<std::shared_ptr<Material>> mats;
  const auto mat = [&](const Str& ch) -> std::shared_ptr<Material>& {
    std::shared_ptr<Material>& m = mats[ch];
    const ChannelDef& cd = def->channels.at(ch);
    if (!m) m = makeMaterial(k->holds + "_" + ch, channelKind(*def, ch), channelColor(*def, *sel, ch), {.opacity = cd.opacity, .wear = startsWith(cd.color, "@") ? 0.0 : level, .surface = style.surface});
    return m;
  };
  List<ThingPiece> all;
  for (fx::Built& b : solo.build(rig.K, [&](const Str& ch) { return mat(ch)->uvRepeat; }, [&](const Str& ch) { return mat(ch)->paint; }))
    all.push_back({b.channel, std::make_shared<Geometry>(std::move(b.geometry)), mat(b.channel), solo.sinks.at(b.channel), def->channels.at(b.channel) == INK});
  return all;
}

void Flexoid::tintThings() {
  for (const auto& [id, g] : things) {
    const Carry* at = carry.find(id);
    const PartSelection* sel = at ? parts.find(at->slot) : nullptr;
    const PartDef* def = sel ? fx::parts::getPart(at->slot, sel->id) : nullptr;
    if (!def) continue;
    for (const auto& o : g->children) {
      Mesh* m = dynamic_cast<Mesh*>(o.get());
      const Str& ch = saidBy(o.get()).channel;
      if (m && def->channels.has(ch)) tint(*m->material, channelColor(*def, *sel, ch));
    }
  }
}

/** One skinned mesh per material channel, named like its material: "hat_main", "body_skin". */
List<Str> Flexoid::commit(const Str& owner, MeshBuilder& b, List<Str>& seen, const MaterialOf& material, int wear, double seed, List<GamePiece>* pieces, const PartDef* def) {
  List<Str> keys;
  Named<std::shared_ptr<Material>> mats;
  const auto mat = [&](const Str& channel) -> std::shared_ptr<Material> {
    if (const auto* m = mats.find(channel)) return *m;
    return mats[channel] = material(channel);
  };
  for (fx::Built& of : b.build(rig.K, [&](const Str& ch) { return mat(ch)->uvRepeat; }, [&](const Str& ch) { return mat(ch)->paint; })) {
    const Str key = owner + "_" + of.channel;
    const auto geometry = std::make_shared<Geometry>(std::move(of.geometry));
    const std::shared_ptr<Material> m = mat(of.channel);
    seen.push_back(key);
    keys.push_back(key);
    if (wear && m->wear) grime(*geometry, rig.K, wear, seed);
    if (pieces) pieces->push_back({.key = key, .geometry = geometry, .material = m, .sink = b.sinks.at(of.channel), .ink = def && def->channels.at(of.channel) == INK, .drawn = def && parts::drawnLine(of.channel, def->channels.at(of.channel).label)});
    else {
      // the painted shading is kept as it is; the mesh carries it with the shadows laid over, as bytes
      if (!geometry->color.empty()) {
        geometry->color8.assign(geometry->color.size(), 0);
        base[geometry.get()] = std::exchange(geometry->color, {});
      }
      if (m->flows) geometry->flow = flowing(*geometry);
      place(key, geometry, m);
    }
  }
  return keys;
}

/** What of the light from all round does not get to the skin and the hair of the head (`skyShade`). */
void Flexoid::skyOver() {
  const Dims& d = rig.dims;
  const double K = rig.K;
  List<Geometry*> all, lit, sheer;
  for (const auto& [key, m] : meshes) {
    const Material& mat = *m->material;
    if (mat.transparent || key == "body_lash" || key == "body_brow") continue;
    Geometry* g = m->geometry.get();
    all.push_back(g);
    if (mat.kind == "skin" || mat.kind == "hair") lit.push_back(g);
    if (mat.kind == "hair") sheer.push_back(g);
  }
  const double r = 0.2 * d.hs * K, z = d.headZ * K;
  skyShade(all, lit, {-r, d.shoulderY * K, z - r}, {r, d.crownY * K + 0.09, z + r}, K, sheer);
  // (inside a mouth it is dark when it is shut, which is when this is worked out; open, light gets in)
  const auto* head = meshes.find("body_head");
  if (!headGrid || !head || (*head)->geometry->shade.empty()) return;
  const body::HeadGrid& g = *headGrid;
  std::vector<uint8_t>& s = (*head)->geometry->shade;
  const int vc = int(s.size()) / g.rows, from = g.row.lineL, to = g.row.lineU;
  for (int i = from; i <= to; i++) for (int j = 0; j < vc; j++) {
    // (past the corners these rows are slivers of cheek, with no say of their own)
    const int at = i * vc + j;
    const double f = double(i - from + 1) / (to - from + 2);
    s[at] = abs(g.X[i * g.cols + j % g.cols]) < 0.98 * g.mouth.w ? std::min<uint8_t>(s[at], 120) : uint8_t(toInt(round(s[(from - 1) * vc + j] * (1 - f) + s[(to + 1) * vc + j] * f)));
  }
}

/** The first use lays the shapes over the head and the eyes; a game build has them from its bake: it is made again with them, unless it was made so. */
void Flexoid::giveFace() {
  // (faceted, the shapes are laid over the pieces it is cut from)
  if (!game() && faceted()) rebuild();
  else if (!game()) layFace();
  else if (!game()->face || !*game()->face) {
    for (Rung& l : ladder) l.game.face = true;
    rebuild();
  } else Figure::giveFace();
}

/** Lay the face shapes over the meshes that carry them: the built ones, or the pieces of a game build before they are baked. */
void Flexoid::layFace(const FindMeshes& pieces) {
  const FindMeshes of = pieces ? pieces : [&](std::string_view prefix) {
    List<Mesh*> all;
    for (const auto& [key, mesh] : meshes) if (startsWith(key, prefix)) all.push_back(mesh.get());
    return all;
  };
  const auto first = [&](std::string_view name) -> Mesh* { const auto all = of(name); return all.empty() ? nullptr : all[0]; };
  Mesh* head = first("body_head");
  if (!headGrid || !head) return;
  List<Mesh*> worn = of("hat_");
  for (Mesh* m : of("mask_")) worn.push_back(m);
  body::shapeFace(*headGrid, rig.K, {.head = head, .eye = first("body_eye"), .hairs = {first("body_brow"), first("body_lash")}, .beard = of("beard_"), .worn = worn});
  // where the eyes are, for a look at something: between the two, as the head bone has them
  const Vec3 &e = headGrid->eye.centreL, &at = rig.joints[Head];
  if (live) live->eyeAt.set(0, (e.y - at.y) * rig.K, (e.z + headGrid->eye.radius - at.z) * rig.K);
}

}  // namespace fx
