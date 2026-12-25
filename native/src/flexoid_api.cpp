// What stands behind include/flexoid.h (native/flexoid.ts). It holds no rules of its own: what a figure is and how it moves,
// the library decides.
#include "../include/flexoid.h"

#include "Flexoid.h"
#include "anim/clips.h"
#include "expression.h"
#include "game/pack.h"
#include "json.h"
#include "presets.h"
#include "random.h"
#include "reach.h"
#include "style.h"
#include "tight.h"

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
/** (the pictures are taken out of the build and not copied: they are most of it) */
Level levelOf(GameData& d, int lod) {
  const auto piece = [](const GameArrays& a, const char* kind) { return fx::tight(a, kind, fx::FACE_SHAPES); };
  const auto picture = [](fx::Opt<std::vector<uint8_t>>& p) { return p ? std::move(*p) : std::vector<uint8_t>(); };
  Level out;
  out.level = lod, out.triangles = d.stats.triangles + d.stats.things.value_or(0);
  out.pieces.push_back(piece(d.opaque, "body"));
  if (d.face) out.pieces.push_back(piece(*d.face, "face"));
  if (d.glass) out.pieces.push_back(piece(*d.glass, "glass"));
  if (d.things) for (const auto& t : *d.things) out.things.push_back({t.id, piece(t.arrays, "thing")});
  out.atlas = std::move(d.atlas), out.side = d.side, out.blocks = d.sharp;
  out.made = picture(d.made), out.glow = picture(d.glow), out.small = d.small;
  out.relief = picture(d.relief), out.stuff = picture(d.stuff);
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
  out.skinIndex = first(a.skinIndex, 12), out.skinWeight = first(a.skinWeight, 12), out.index = {0, 1, 2};
  if (a.shapes) {
    out.shapes.emplace();
    for (const auto& [name, offsets] : *a.shapes) out.shapes->emplace_back(name, fx::Floats(9));
  }
  return out;
}
/** A build without its pictures, and with one triangle in place of each mesh: what moves a figure asks for no more of it. */
GameData light(const GameData& d) {
  GameData out;
  out.K = d.K, out.opaque = few(d.opaque), out.side = d.side, out.sharp = d.sharp, out.small = d.small, out.stats = d.stats;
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

Person madeOf(const std::string& config, const Making& how) {
  for (const std::string& clip : how.clips) known(clip);
  const fx::List<GameOptions> wanted = optionsOf(how);
  const auto data = std::make_shared<GameData>(fx::Flexoid::gameData(fx::configOf(config), wanted, {}, how.things.value_or(true) ? fx::Flexoid::ALL_OUT : fx::Flexoid::Out{}, how.clips));
  const fx::FlexoidConfig& whole = data->source->config;
  constexpr const char* SURFACES[] = {"real", "painted", "inked", "flat"};
  Person out;
  out.config = fx::jsonOf(whole);
  const double* height = whole.body.find("height");
  out.height = height ? *height : 1.75;
  out.surface = SURFACES[static_cast<int>(fx::surfaceKind(fx::resolveStyle(whole.style).surface))];
  {
    // (measured on the first level that was asked for)
    const auto shown = fx::Flexoid::fromGameData(data);
    shown->object->traverse([&](fx::Object3D* o) {
      if (const auto* m = dynamic_cast<const fx::SkinnedMesh*>(o)) out.reach = fx::max(out.reach, fx::reachOf(*m, shown->bones[fx::Hips]));
    });
  }
  out.kept = fx::game::packGame(light(*data));
  // (from here on the build is nobody's but ours)
  out.levels.push_back(levelOf(*data, *wanted[0].lod));
  for (size_t i = 0; i < data->further.size(); i++) out.levels.push_back(levelOf(data->further[i], *wanted[i + 1].lod));
  return out;
}

// ---- a figure --------------------------------------------------------------------

fx::Hand handOf(const std::string& hand) {
  if (hand != "L" && hand != "R") throw Refused("a hand is \"L\" or \"R\", not \"" + hand + "\"");
  return hand == "L" ? fx::Hand::L : fx::Hand::R;
}
/** Refuses what is no part of the body for a gesture. */
void partly(const std::string& part) {
  if (!fx::includes(std::array<std::string_view, 5>{"L", "R", "both", "head", "upper"}, part)) throw Refused("a gesture takes \"L\", \"R\", \"both\", \"head\" or \"upper\" of the body, not \"" + part + "\"");
}
/** The first three rows of a matrix, one after another, at a place in a list. */
void rows(const fx::Mat4& m, float* out) {
  for (int r = 0; r < 3; r++) for (int c = 0; c < 4; c++) out[r * 4 + c] = float(m.elements[c * 4 + r]);
}

}  // namespace

Answer<Person> make(const std::string& config, const Making& how) {
  return asked([&] { return madeOf(config, how); });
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

Answer<std::vector<ClipOf>> clips() {
  return asked([] {
    std::vector<ClipOf> all;
    for (const Str& name : fx::Flexoid::animations()) {
      const fx::anim::ClipInfo& c = fx::anim::CLIP_INFO().at(name);
      ClipOf& o = all.emplace_back(ClipOf{.name = name, .group = c.group, .label = c.label, .seconds = c.duration, .loop = c.loop, .speed = c.speed.value_or(0), .heading = c.heading.value_or(0), .turn = c.turn.value_or(0)});
      for (const fx::anim::ClipMark& m : c.marks) o.marks.push_back({m.kind, fx::boneName(m.bone), m.t});
      o.from = c.from, o.into = c.into, o.holds = c.holds, o.gesture = c.gesture;
    }
    return all;
  });
}
Answer<std::vector<std::string>> expressions() { return asked([] { return listed(fx::FACE_NAMES()); }); }
Answer<std::vector<std::string>> faceShapes() { return asked([] { return listed(fx::FACE_SHAPES); }); }
Answer<std::vector<std::string>> bones() {
  return asked([] {
    std::vector<std::string> names;
    for (const fx::Bone b : fx::BONES()) names.push_back(fx::boneName(b));
    return names;
  });
}

struct Figure::Inside {
  std::unique_ptr<fx::Flexoid> who;
  /** The mesh its face is moved by, where it moves. */
  std::shared_ptr<fx::Mesh> head;
  /** What was passed since the last `update`. */
  std::vector<Mark> passed;
  /** What stands for the game's own in a hand that is closed on it. */
  fx::anim::PerHand<std::shared_ptr<fx::Object3D>> theirs{std::make_shared<fx::Object3D>(), std::make_shared<fx::Object3D>()};
};
Figure::Inside& Figure::inside() const {
  if (!in) throw Refused("there is no figure here: Figure::make gives one");
  return *in;
}

Answer<Figure> Figure::make(const std::vector<uint8_t>& kept, double seed) {
  return asked([&] {
    Figure out;
    out.in = std::make_shared<Inside>();
    Inside& in = *out.in;
    in.who = fx::Flexoid::fromGameData(std::make_shared<const GameData>(fx::game::unpackGame(kept)));
    in.who->seed = seed;
    in.who->onMark = [&in](const fx::anim::ClipMark& m, const Str& clip) { in.passed.push_back({m.kind, fx::boneName(m.bone), clip, m.t}); };
    in.who->object->traverse([&in](fx::Object3D* o) {
      if (auto* m = dynamic_cast<fx::Mesh*>(o); m && !m->morphTargetInfluences.empty() && !in.head) in.head = std::static_pointer_cast<fx::Mesh>(m->shared_from_this());
    });
    return out;
  });
}

Answer<double> Figure::play(const std::string& clip, const Playing& how) const {
  return asked([&] {
    fx::Flexoid& who = *inside().who;
    known(clip);
    fx::PlayOptions o;
    o.fade = how.fade, o.loop = how.loop, o.speed = how.speed, o.at = how.at.value_or(0), o.mirror = how.mirror;
    return who.play(clip, o)->getClip()->duration;
  });
}
Answer<bool> Figure::gesture(const std::string& clip, const Gesturing& how) const {
  return asked([&] {
    fx::Flexoid& who = *inside().who;
    known(clip);
    if (how.part) partly(*how.part);
    fx::GestureOptions o;
    o.fade = how.fade, o.loop = how.loop, o.speed = how.speed, o.part = how.part.value_or(""), o.hold = how.hold, o.mirror = how.mirror;
    who.gesture(clip, o);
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
Answer<bool> Figure::stop() const {
  return asked([&] { inside().who->stop(); });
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
Answer<bool> Figure::atEase() const {
  return asked([&] { inside().who->express({}, {.body = 0}); });
}
Answer<double> Figure::say(const std::string& text, const std::optional<double>& seconds) const {
  return asked([&] { return inside().who->expression().say(text, seconds); });
}
Answer<bool> Figure::talk(bool on) const {
  return asked([&] { inside().who->expression().talking = on; });
}
Answer<bool> Figure::lookAt(const std::array<double, 3>& at) const {
  return asked([&] { inside().who->expression().lookAt(fx::Vec3(at)); });
}
Answer<bool> Figure::lookAway() const {
  return asked([&] { inside().who->expression().lookAt({}); });
}

Answer<bool> Figure::take(const std::string& thing, const std::string& hand) const {
  return asked([&] {
    fx::Flexoid& who = *inside().who;
    fx::Object3D* o = who.thing(thing);
    if (!o) throw Refused("the outfit keeps nothing at \"" + thing + "\"");
    who.hold(o, handOf(hand));
  });
}
Answer<bool> Figure::putBack(const std::string& hand, const std::string& thing) const {
  return asked([&] { inside().who->stow(handOf(hand), thing); });
}
Answer<bool> Figure::grasp(const std::string& hand, const std::array<double, 2>& thick) const {
  return asked([&] {
    const Inside& in = inside();
    const fx::Hand h = handOf(hand);
    if (!(thick[0] > 0 && thick[1] > 0)) throw Refused("a handle is thicker than nothing, across and deep");
    in.who->hold(in.theirs[h].get(), h, {.thick = fx::FistGirth(thick[0], thick[1])});
  });
}
Answer<bool> Figure::open(const std::string& hand) const {
  return asked([&] { inside().who->putAway(handOf(hand)); });
}

Answer<std::vector<Mark>> Figure::update(double dt) const {
  return asked([&] {
    Inside& in = inside();
    in.passed.clear();
    in.who->update(dt);
    return std::exchange(in.passed, {});
  });
}
Answer<Pose> Figure::pose() const {
  return asked([&] {
    const Inside& in = inside();
    fx::Flexoid& who = *in.who;
    const fx::Skeleton& skeleton = *who.skeleton;
    Pose out;
    out.bones.resize(skeleton.bones.size() * 12);
    who.object->updateMatrixWorld(true);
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
    out.grips.resize(24);
    for (const fx::Hand h : {fx::Hand::L, fx::Hand::R}) {
      const fx::Object3D* has = who.holding(h);
      rows((has ? has : who.grips[h])->matrixWorld, &out.grips[h == fx::Hand::L ? 0 : 12]);
    }
    out.eye = who.eyePoint(false).toArray();
    out.hips = fx::Vec3().setFromMatrixPosition(who.bones[fx::Hips]->matrixWorld).toArray();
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
template <> constexpr auto FIELDS<Making> = std::tuple(field("levels", &Making::levels, true), field("face", &Making::face), field("things", &Making::things), field("clips", &Making::clips, true), field("atlas", &Making::atlas));
template <> constexpr auto FIELDS<Shapes> = std::tuple(field("of", &Shapes::of), field("at", &Shapes::at), field("step", &Shapes::step), field("turns", &Shapes::turns), field("turn", &Shapes::turn), field("turnStep", &Shapes::turnStep), field("tints", &Shapes::tints), field("tint", &Shapes::tint), field("tintStep", &Shapes::tintStep));
template <> constexpr auto FIELDS<Piece> = std::tuple(field("kind", &Piece::kind), field("vertices", &Piece::vertices), field("min", &Piece::min), field("step", &Piece::step), field("max", &Piece::max), field("at", &Piece::at), field("look", &Piece::look), field("atlasMin", &Piece::atlasMin), field("atlasStep", &Piece::atlasStep), field("index", &Piece::index), field("shapes", &Piece::shapes));
template <> constexpr auto FIELDS<Thing> = std::tuple(field("id", &Thing::id), field("piece", &Thing::piece));
template <> constexpr auto FIELDS<Level> = std::tuple(field("level", &Level::level), field("triangles", &Level::triangles), field("pieces", &Level::pieces), field("things", &Level::things), field("atlas", &Level::atlas), field("side", &Level::side), field("blocks", &Level::blocks), field("made", &Level::made, true), field("glow", &Level::glow, true), field("small", &Level::small), field("relief", &Level::relief, true), field("stuff", &Level::stuff, true));
template <> constexpr auto FIELDS<Person> = std::tuple(field("config", &Person::config), field("height", &Person::height), field("reach", &Person::reach), field("surface", &Person::surface), field("levels", &Person::levels), field("kept", &Person::kept));
template <> constexpr auto FIELDS<Chance> = std::tuple(field("world", &Chance::world), field("theme", &Chance::theme));
template <> constexpr auto FIELDS<Moment> = std::tuple(field("kind", &Moment::kind), field("bone", &Moment::bone), field("at", &Moment::at));
template <> constexpr auto FIELDS<ClipOf> = std::tuple(field("name", &ClipOf::name), field("group", &ClipOf::group), field("label", &ClipOf::label), field("seconds", &ClipOf::seconds), field("loop", &ClipOf::loop), field("speed", &ClipOf::speed), field("heading", &ClipOf::heading), field("turn", &ClipOf::turn), field("marks", &ClipOf::marks), field("from", &ClipOf::from), field("into", &ClipOf::into), field("holds", &ClipOf::holds), field("gesture", &ClipOf::gesture));
template <> constexpr auto FIELDS<Playing> = std::tuple(field("fade", &Playing::fade), field("loop", &Playing::loop), field("speed", &Playing::speed), field("at", &Playing::at), field("mirror", &Playing::mirror));
template <> constexpr auto FIELDS<Gesturing> = std::tuple(field("fade", &Gesturing::fade), field("loop", &Gesturing::loop), field("speed", &Gesturing::speed), field("part", &Gesturing::part), field("hold", &Gesturing::hold), field("mirror", &Gesturing::mirror));
template <> constexpr auto FIELDS<Mark> = std::tuple(field("kind", &Mark::kind), field("bone", &Mark::bone), field("clip", &Mark::clip), field("at", &Mark::at));
template <> constexpr auto FIELDS<Placed> = std::tuple(field("id", &Placed::id), field("shown", &Placed::shown), field("at", &Placed::at));
template <> constexpr auto FIELDS<Pose> = std::tuple(field("bones", &Pose::bones), field("face", &Pose::face), field("things", &Pose::things), field("grips", &Pose::grips), field("eye", &Pose::eye), field("hips", &Pose::hips));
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

std::string json(const Making& o) { return fx::stringify(o); }
std::string json(const Shapes& o) { return fx::stringify(o); }
std::string json(const Piece& o) { return fx::stringify(o); }
std::string json(const Thing& o) { return fx::stringify(o); }
std::string json(const Level& o) { return fx::stringify(o); }
std::string json(const Person& o) { return fx::stringify(o); }
std::string json(const Chance& o) { return fx::stringify(o); }
std::string json(const Moment& o) { return fx::stringify(o); }
std::string json(const ClipOf& o) { return fx::stringify(o); }
std::string json(const Playing& o) { return fx::stringify(o); }
std::string json(const Gesturing& o) { return fx::stringify(o); }
std::string json(const Mark& o) { return fx::stringify(o); }
std::string json(const Placed& o) { return fx::stringify(o); }
std::string json(const Pose& o) { return fx::stringify(o); }
bool read(const std::string& text, Making& o) { return readAs(text, o); }
bool read(const std::string& text, Shapes& o) { return readAs(text, o); }
bool read(const std::string& text, Piece& o) { return readAs(text, o); }
bool read(const std::string& text, Thing& o) { return readAs(text, o); }
bool read(const std::string& text, Level& o) { return readAs(text, o); }
bool read(const std::string& text, Person& o) { return readAs(text, o); }
bool read(const std::string& text, Chance& o) { return readAs(text, o); }
bool read(const std::string& text, Moment& o) { return readAs(text, o); }
bool read(const std::string& text, ClipOf& o) { return readAs(text, o); }
bool read(const std::string& text, Playing& o) { return readAs(text, o); }
bool read(const std::string& text, Gesturing& o) { return readAs(text, o); }
bool read(const std::string& text, Mark& o) { return readAs(text, o); }
bool read(const std::string& text, Placed& o) { return readAs(text, o); }
bool read(const std::string& text, Pose& o) { return readAs(text, o); }

// ---- the library itself ----------------------------------------------------------

void start() { asked([] {}); }
void leave() {}

}  // namespace flexoid
