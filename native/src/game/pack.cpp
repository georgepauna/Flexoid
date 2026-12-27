#include "pack.h"

#include <mutex>

#include "../anim/clips.h"
#include "../animals/figure.h"
#include "../json.h"
#include "props.h"

namespace fx::game {

ClipData clipData(const AnimationClip& clip, Opt<bool> mirror) {
  ClipData d{.name = clip.name, .mirror = mirror ? *mirror : clip.userData && clip.userData->mirrored, .duration = clip.duration, .info = clip.userData};
  for (const KeyframeTrack& t : clip.tracks) {
    d.tracks.push_back(t.name);
    d.keys.push_back(int(t.times.size()));
    d.times.insert(d.times.end(), t.times.begin(), t.times.end());
    d.values.insert(d.values.end(), t.values.begin(), t.values.end());
  }
  return d;
}

std::shared_ptr<AnimationClip> clipOf(const ClipData& d) {
  static std::mutex lock;
  const std::lock_guard held(lock);
  if (d.made.clip) return d.made.clip;
  List<KeyframeTrack> tracks;
  auto times = d.times.begin(), values = d.values.begin();
  for (size_t i = 0; i < d.tracks.size(); i++) {
    const Str& name = d.tracks[i];
    const int n = d.keys[i], numbers = n * (endsWith(name, ".quaternion") ? 4 : 3);
    if (d.times.end() - times < n || d.values.end() - values < numbers) throw Refused("A clip of a pack has fewer keys than it says: " + d.name);
    tracks.emplace_back(name, Floats(times, times + n), Floats(values, values + numbers));
    times += n, values += numbers;
  }
  auto clip = std::make_shared<AnimationClip>(d.name, d.duration, std::move(tracks));
  clip->userData = d.info;
  return d.made.clip = clip;
}

namespace {

constexpr uint32_t MAGIC = 0x47584c46;  // 'FLXG'
constexpr uint32_t VERSION = 1;
constexpr size_t pad4(size_t n) { return (n + 3) & ~size_t(3); }
/** A number of 32 bits in four bytes, the least of them first. */
void put32(uint8_t* b, uint32_t n) { for (int i = 0; i < 4; i++) b[i] = uint8_t(n >> (8 * i)); }
uint32_t get32(const uint8_t* b) { return uint32_t(b[0]) | uint32_t(b[1]) << 8 | uint32_t(b[2]) << 16 | uint32_t(b[3]) << 24; }

// What is written and what is read is said once, for both ways: `fields(a, thing)` names a struct's fields to a `Laid`,
// which writes them, or to a `Raised`, which reads them. `must`: always there. `may`: left out where it says nothing
// (an empty text or list, a no, a nought), as the TypeScript has it `undefined`. `null`: a null where there is none.

template <class T> constexpr bool numbers = std::is_same_v<T, Floats> || std::is_same_v<T, std::vector<uint8_t>> || std::is_same_v<T, std::vector<uint16_t>> || std::is_same_v<T, std::vector<uint32_t>>;
template <class T> constexpr const char* kindOf = std::is_same_v<T, float> ? "f32" : std::is_same_v<T, uint8_t> ? "u8" : std::is_same_v<T, uint16_t> ? "u16" : "u32";
template <class T> constexpr bool isOpt = false;
template <class T> constexpr bool isOpt<std::optional<T>> = true;
template <class T> constexpr bool isList = false;
template <class T> constexpr bool isList<std::vector<T>> = true;
template <class T> constexpr bool isRow = false;
template <class T, size_t N> constexpr bool isRow<std::array<T, N>> = true;
template <class T> constexpr bool isNamed = false;
template <class T> constexpr bool isNamed<Named<T>> = true;

template <class T> bool said(const T& v) {
  if constexpr (std::is_arithmetic_v<T>) return v != 0;
  else if constexpr (requires { v.empty(); }) return !v.empty();
  else return bool(v);
}

/** A build on its way into a block: its JSON, with a place and a length where each array was, and the arrays one behind the other. */
class Laid {
 public:
  static constexpr bool reads = false;
  Json j;
  std::vector<uint8_t> blocks;

  template <class T> void must(const char* name, const T& v) { j.key(name); put(v); }
  template <class T> void may(const char* name, const T& v) { if (said(v)) must(name, v); }
  template <class T> void null(const char* name, const Opt<T>& v) { j.key(name); if (v) put(*v); else j.null(); }
  /** An index, of 16 bits where that is enough. */
  void index(const char* name, const std::vector<uint32_t>& v, bool wide) {
    j.key(name);
    if (wide) put(v);
    else put(std::vector<uint16_t>(v.begin(), v.end()));
  }

  template <class T> void put(const T& v) {
    if constexpr (numbers<T>) {
      using N = typename T::value_type;
      const size_t at = blocks.size(), size = v.size() * sizeof(N);
      blocks.resize(pad4(at + size));
      if (size) std::memcpy(blocks.data() + at, v.data(), size);
      j.open().field("$", kindOf<N>).field("at", double(at)).field("n", double(v.size())).close();
    } else if constexpr (std::is_same_v<T, double>) {
      if (std::isfinite(v)) j.value(v);
      else j.open().field("$", "n").field("v", std::isnan(v) ? "NaN" : v > 0 ? "Infinity" : "-Infinity").close();
    } else if constexpr (std::is_same_v<T, char>) j.value(Str(1, v));
    else if constexpr (std::is_same_v<T, Hand>) j.value(letter(v));
    else if constexpr (std::is_same_v<T, Bone>) j.value(boneName(v));
    else if constexpr (std::is_same_v<T, Lines>) v == Lines::Ink ? j.value("ink") : j.value(v == Lines::Own);
    else if constexpr (std::is_same_v<T, FlexoidConfig>) j.raw(jsonOf(v));
    else if constexpr (std::is_same_v<T, animals::AnimalConfig>) j.value(v);
    else if constexpr (std::is_arithmetic_v<T> || std::is_same_v<T, Str>) j.value(v);
    else if constexpr (isOpt<T>) { if (v) put(*v); else j.null(); }
    else if constexpr (isNamed<T>) {
      j.open();
      for (const auto& [name, x] : v) must(name.c_str(), x);
      j.close();
    } else if constexpr (isList<T> || isRow<T>) {
      j.openList();
      for (const auto& x : v) put(x);
      j.closeList();
    } else {
      j.open();
      // (nothing is changed: `fields` is written for both ways, and one of them fills the thing in)
      fields(*this, const_cast<T&>(v));
      j.close();
    }
  }
};

/** And out of one again. */
class Raised {
 public:
  static constexpr bool reads = true;
  /** What is read from, and the arrays of the block. */
  const JsonValue* from;
  const uint8_t* blocks;
  size_t size;

  template <class T> void must(const char* name, T& v) { if (const JsonValue* x = from->find(name); x && !x->isNull()) get(*x, v); }
  template <class T> void may(const char* name, T& v) { must(name, v); }
  template <class T> void null(const char* name, Opt<T>& v) { must(name, v); }
  void index(const char* name, std::vector<uint32_t>& v, bool) { must(name, v); }

  template <class T> void get(const JsonValue& x, T& v) {
    if constexpr (numbers<T>) {
      // (an index comes in 16 bits as well)
      const Str kind = orElse(textAt(x, "$"), Str());
      if (kind == "f32") array<float>(x, v);
      else if (kind == "u8") array<uint8_t>(x, v);
      else if (kind == "u16") array<uint16_t>(x, v);
      else if (kind == "u32") array<uint32_t>(x, v);
      else damaged();
    } else if constexpr (std::is_same_v<T, bool>) v = orElse(x.asBool(), v);
    else if constexpr (std::is_same_v<T, double>) {
      if (textAt(x, "$") == Str("n")) {
        const Str s = orElse(textAt(x, "v"), Str());
        v = s == "Infinity" ? INF : s == "-Infinity" ? -INF : std::nan("");
      } else v = orElse(x.asNumber(), v);
    } else if constexpr (std::is_same_v<T, Str>) v = orElse(x.asString(), v);
    else if constexpr (std::is_same_v<T, char>) { if (const Opt<Str> s = x.asString(); s && !s->empty()) v = (*s)[0]; }
    else if constexpr (std::is_same_v<T, Hand>) v = x.asString() == Str("L") ? Hand::L : Hand::R;
    else if constexpr (std::is_same_v<T, Bone>) v = boneOf(orElse(x.asString(), Str()));
    else if constexpr (std::is_same_v<T, Lines>) v = x.asString() == Str("ink") ? Lines::Ink : orElse(x.asBool(), false) ? Lines::Own : Lines::None;
    else if constexpr (std::is_same_v<T, FlexoidConfig>) v = configOf(x);
    else if constexpr (std::is_same_v<T, animals::AnimalConfig>) v = animals::animalConfigOf(x);
    else if constexpr (std::is_arithmetic_v<T>) { if (const Opt<double> n = x.asNumber()) v = static_cast<T>(*n); }
    else if constexpr (isOpt<T>) { if (x.isNull()) v.reset(); else get(x, *(v = typename T::value_type{})); }
    else if constexpr (isNamed<T>) { for (const auto& [name, y] : x.fields) get(y, v[name]); }
    else if constexpr (isList<T>) {
      v.clear();
      v.reserve(x.list.size());
      for (const JsonValue& y : x.list) get(y, v.emplace_back());
    } else if constexpr (isRow<T>) {
      if (x.list.size() < v.size()) damaged();
      for (size_t i = 0; i < v.size(); i++) get(x.list[i], v[i]);
    } else {
      Raised in{&x, blocks, size};
      fields(in, v);
    }
  }

 private:
  [[noreturn]] static void damaged() { throw Refused("A packed game build that is damaged or cut short"); }
  static Opt<Str> textAt(const JsonValue& x, const char* name) { const JsonValue* y = x.find(name); return y ? y->asString() : std::nullopt; }
  template <class N, class T> void array(const JsonValue& x, T& v) {
    double at = -1, n = -1;
    if (const JsonValue* y = x.find("at")) at = orElse(y->asNumber(), at);
    if (const JsonValue* y = x.find("n")) n = orElse(y->asNumber(), n);
    if (!(at >= 0 && n >= 0 && at + n * sizeof(N) <= double(size))) damaged();
    const uint8_t* p = blocks + size_t(at);
    if constexpr (std::is_same_v<N, typename T::value_type>) {
      v.resize(size_t(n));
      if (n > 0) std::memcpy(v.data(), p, size_t(n) * sizeof(N));
    } else {
      v.resize(size_t(n));
      for (size_t i = 0; i < v.size(); i++) {
        N one;
        std::memcpy(&one, p + i * sizeof(N), sizeof(N));
        v[i] = static_cast<typename T::value_type>(one);
      }
    }
  }
};

// what a clip says of itself

template <class A, class T> void fields(A& a, anim::PerHand<T>& v) { a.must("L", v.L), a.must("R", v.R); }
template <class A> void fields(A& a, anim::HandUse& v) {
  a.must("thing", v.thing), a.must("grip", v.grip), a.may("from", v.from), a.may("to", v.to), a.may("mouth", v.mouth), a.may("prop", v.prop), a.may("also", v.also), a.may("hangs", v.hangs);
}
template <class A> void fields(A& a, anim::HandUses& v) { a.may("L", v.L), a.may("R", v.R); }
template <class A> void fields(A& a, anim::ClipMark& v) { a.must("t", v.t), a.must("kind", v.kind), a.must("bone", v.bone); }
template <class A> void fields(A& a, anim::ClipPlace::Made& v) { a.may("tall", v.tall), a.may("across", v.across); }
template <class A> void fields(A& a, anim::ClipPlace& v) {
  a.must("thing", v.thing), a.must("at", v.at), a.may("prop", v.prop), a.may("up", v.up), a.may("fwd", v.fwd), a.may("end", v.end), a.may("from", v.from), a.may("time", v.time);
  a.may("holds", v.holds), a.may("lets", v.lets), a.may("again", v.again), a.may("made", v.made), a.may("body", v.body), a.may("hand", v.hand), a.may("goes", v.goes);
}
template <class A> void fields(A& a, anim::ClipWhirl& v) {
  a.must("cord", v.cord), a.must("from", v.from), a.must("to", v.to), a.must("turns", v.turns), a.must("round", v.round), a.must("leaves", v.leaves);
}
template <class A> void fields(A& a, anim::Workplace& v) {
  a.may("height", v.height), a.may("deep", v.deep), a.may("across", v.across), a.may("handle", v.handle), a.may("ahead", v.ahead), a.may("fire", v.fire), a.may("gun", v.gun);
}
template <class A> void fields(A& a, anim::GunWork& v) {
  a.may("prop", v.prop), a.may("hand", v.hand), a.must("part", v.part), a.may("keys", v.keys), a.may("held", v.held), a.may("gone", v.gone);
}
template <class A> void fields(A& a, anim::ClipToss::Flight& v) { a.must("from", v.from), a.must("to", v.to), a.must("into", v.into), a.may("bounce", v.bounce), a.may("spin", v.spin); }
template <class A> void fields(A& a, anim::ClipToss& v) { a.must("prop", v.prop), a.may("also", v.also), a.must("hand", v.hand), a.must("ways", v.ways); }
template <class A> void fields(A& a, TossWay& v) {
  a.must("from", v.from), a.must("to", v.to), a.must("into", v.into), a.may("bounce", v.bounce), a.may("spin", v.spin), a.must("a", v.a), a.must("b", v.b);
}
template <class A> void fields(A& a, anim::SeatInfo& v) { a.must("on", v.on), a.must("thing", v.thing), a.may("wheel", v.wheel), a.may("desk", v.desk); }
template <class A> void fields(A& a, anim::ClipContacts::Sole& v) { a.must("heel", v.heel), a.must("ball", v.ball); }
template <class A> void fields(A& a, anim::ClipContacts::Wheel& v) { a.must("at", v.at), a.must("radius", v.radius); }
template <class A> void fields(A& a, anim::ClipContacts& v) {
  a.must("seat", v.seat), a.may("depth", v.depth), a.may("bounce", v.bounce), a.may("back", v.back), a.must("feet", v.feet), a.must("hands", v.hands), a.may("wheel", v.wheel), a.may("desk", v.desk), a.may("girth", v.girth);
}
template <class A> void fields(A& a, FaceKey& v) {
  a.must("t", v.t), a.must("face", v.face), a.may("look", v.look), a.may("amount", v.amount), a.may("dart", v.dart), a.may("talk", v.talk), a.may("blink", v.blink), a.may("ease", v.ease);
}
template <class A> void fields(A& a, FaceTrack& v) { a.must("keys", v.keys), a.may("rounds", v.rounds); }
template <class A> void fields(A& a, anim::ClipInfo::Borne& v) {
  a.must("prop", v.prop), a.must("bone", v.bone), a.must("spot", v.spot), a.must("at", v.at), a.must("up", v.up), a.must("fwd", v.fwd), a.may("hangs", v.hangs);
}
template <class A> void fields(A& a, anim::ClipTakes& v) { a.must("height", v.height), a.may("ahead", v.ahead); }
template <class A> void fields(A& a, anim::BlowInfo& v) { a.must("free", v.free), a.must("reach", v.reach), a.must("arc", v.arc), a.must("by", v.by); }
template <class A> void fields(A& a, anim::ClipOther& v) { a.must("clip", v.clip), a.must("left", v.left), a.must("ahead", v.ahead), a.must("yaw", v.yaw); }
template <class A> void fields(A& a, ClipCarry& v) { a.must("hand", v.hand), a.must("points", v.points), a.must("holds", v.holds), a.may("both", v.both); }
template <class A> void fields(A& a, ClipTaken& v) { a.must("hand", v.hand), a.must("point", v.point), a.must("holds", v.holds), a.must("given", v.given); }
template <class A> void fields(A& a, ClipCarried& v) { fields(a, static_cast<ClipTaken&>(v)), a.may("other", v.other); }
template <class A> void fields(A& a, anim::ClipData& v) {
  a.must("label", v.label), a.must("group", v.group), a.must("duration", v.duration), a.must("loop", v.loop), a.may("holds", v.holds), a.may("speed", v.speed), a.may("heading", v.heading), a.may("travels", v.travels), a.may("turn", v.turn), a.may("ends", v.ends), a.may("loops", v.loops), a.may("takes", v.takes), a.may("blow", v.blow), a.may("with", v.with);
  a.may("hands", v.hands), a.may("seat", v.seat), a.may("world", v.world), a.may("whirl", v.whirl), a.may("tossed", v.tossed), a.may("work", v.work), a.may("borne", v.borne), a.may("sized", v.sized), a.may("toEye", v.toEye);
  a.may("gesture", v.gesture), a.may("squares", v.squares), a.may("paced", v.paced), a.may("marks", v.marks);
  // (one name for two things in the TypeScript: where the clip may take a thing from, and where this body does)
  if constexpr (A::reads) {
    const JsonValue* carry = a.from->find("carry");
    if (carry && carry->find("point")) a.may("carry", v.carried);
    else a.may("carry", v.carry);
  } else if (v.carried) a.may("carry", v.carried);
  else a.may("carry", v.carry);
  a.may("from", v.from), a.may("into", v.into), a.may("fine", v.fine), a.may("mirrored", v.mirrored), a.may("armed", v.armed), a.may("works", v.works), a.may("face", v.face), a.may("body", v.body);
  a.may("contacts", v.contacts), a.may("ways", v.ways), a.may("beforeEye", v.beforeEye), a.may("calm", v.calm), a.may("of", v.of), a.may("part", v.part);
}
template <class A> void fields(A& a, ClipData& v) {
  a.must("name", v.name), a.must("mirror", v.mirror), a.must("duration", v.duration), a.must("tracks", v.tracks), a.must("keys", v.keys), a.must("times", v.times), a.must("values", v.values);
  if constexpr (A::reads) {
    const JsonValue* info = a.from->find("info");
    if (!info || info->fields.empty()) return;
    v.info = std::make_shared<anim::ClipData>();
    a.get(*info, *v.info);
  } else if (v.info) a.must("info", *v.info);
  else a.must("info", Named<Str>());
}

// a game build

template <class A> void fields(A& a, GameChannel& v) { a.must("at", v.at), a.must("color", v.color), a.must("grey", v.grey), a.may("drawn", v.drawn); }
template <class A> void fields(A& a, GameArrays& v) {
  a.must("position", v.position), a.must("normal", v.normal), a.null("uv", v.uv), a.null("inkId", v.inkId), a.must("color", v.color), a.must("skinIndex", v.skinIndex), a.must("skinWeight", v.skinWeight);
  a.index("index", v.index, v.wide());
  a.null("shapes", v.shapes), a.null("turns", v.turns), a.null("tints", v.tints), a.may("channels", v.channels), a.may("bare", v.bare);
}
template <class A> void fields(A& a, GameStats& v) {
  a.must("triangles", v.triangles), a.must("from", v.from), a.must("hidden", v.hidden), a.must("worst", v.worst), a.must("tile", v.tile), a.may("things", v.things);
}
template <class A> void fields(A& a, KeptData& v) {
  a.must("id", v.id), a.must("bone", v.bone), a.must("at", v.at), a.must("q", v.q), a.must("holds", v.holds), a.must("pull", v.pull), a.must("thing", v.thing), a.may("inside", v.inside), a.must("slot", v.slot), a.must("filled", v.filled);
}
template <class A> void fields(A& a, GameThing& v) { a.must("id", v.id), a.must("arrays", v.arrays); }
template <class A> void fields(A& a, GameOptions& v) {
  a.may("lod", v.lod), a.may("face", v.face), a.may("triangles", v.triangles), a.may("tolerance", v.tolerance), a.may("atlas", v.atlas), a.may("bones", v.bones), a.may("detail", v.detail), a.may("lines", v.lines), a.may("sharp", v.sharp);
  a.may("thing", v.thing), a.may("smallest", v.smallest), a.may("hatch", v.hatch), a.may("oneSurface", v.oneSurface), a.may("channels", v.channels), a.may("only", v.only);
}
template <class A> void fields(A& a, GameSource& v) { a.must("config", v.config), a.must("game", v.game), a.must("face", v.face), a.must("out", v.out), a.must("skeleton", v.skeleton); }
template <class A> void fields(A& a, GameData& v) {
  a.must("K", v.K), a.may("faceted", v.faceted), a.must("opaque", v.opaque), a.null("glass", v.glass), a.null("face", v.face), a.may("things", v.things), a.must("atlas", v.atlas), a.must("side", v.side), a.must("sharp", v.sharp);
  a.null("made", v.made), a.null("glow", v.glow), a.must("small", v.small), a.may("relief", v.relief), a.may("stuff", v.stuff), a.may("white", v.white), a.may("skin", v.skin), a.must("stats", v.stats), a.may("carry", v.carry), a.may("beforeEye", v.beforeEye), a.may("eye", v.eye), a.may("aid", v.aid), a.may("tone", v.tone);
  a.may("source", v.source), a.may("further", v.further), a.may("clips", v.clips);
}
template <class A> void fields(A& a, PropPackData::Entry& v) { a.must("key", v.key), a.must("id", v.id), a.must("hand", v.hand), a.must("body", v.body), a.may("whole", v.whole), a.may("girth", v.girth); }
template <class A> void fields(A& a, PropPackData& v) { a.must("game", v.game), a.must("props", v.props); }

// an animal that moves

template <class A> void fields(A& a, animals::AnimalBlow& v) {
  a.must("by", v.by), a.must("bone", v.bone), a.must("weight", v.weight), a.must("at", v.at), a.must("free", v.free), a.must("reach", v.reach), a.must("arc", v.arc), a.may("to", v.to);
}
template <class A> void fields(A& a, animals::AnimalKeptClip& v) {
  a.must("name", v.name), a.must("label", v.label), a.must("kind", v.kind), a.must("loop", v.loop), a.must("duration", v.duration), a.must("speed", v.speed), a.may("into", v.into), a.must("marks", v.marks);
  a.may("heading", v.heading), a.may("travels", v.travels), a.may("from", v.from), a.may("blow", v.blow), a.must("data", v.data);
}
template <class A> void fields(A& a, animals::AnimalData::Place& v) { a.must("name", v.name), a.must("bone", v.bone), a.must("at", v.at), a.must("turn", v.turn); }
template <class A> void fields(A& a, animals::AnimalData::Look& v) { a.must("neck", v.neck), a.must("head", v.head), a.must("eyes", v.eyes), a.must("from", v.from); }
template <class A> void fields(A& a, animals::AnimalData::Gives& v) { a.must("front", v.front), a.must("back", v.back), a.must("tail", v.tail), a.must("ears", v.ears), a.must("legs", v.legs); }
template <class A> void fields(A& a, animals::AnimalShape& v) { a.must("name", v.name), a.must("bone", v.bone), a.must("from", v.from), a.must("to", v.to), a.must("r", v.r); }
template <class A> void fields(A& a, animals::AnimalBody::Going& v) { a.must("clip", v.clip), a.must("speed", v.speed), a.must("circle", v.circle); }
template <class A> void fields(A& a, animals::AnimalBody& v) { a.must("length", v.length), a.must("width", v.width), a.must("bar", v.bar), a.must("gaits", v.gaits), a.must("shapes", v.shapes); }
template <class A> void fields(A& a, animals::AnimalData::Breaks& v) { a.must("hurt", v.hurt), a.must("badly", v.badly); }
template <class A> void fields(A& a, animals::AnimalData& v) {
  a.must("config", v.config), a.must("height", v.height), a.must("reach", v.reach), a.must("names", v.names), a.must("parents", v.parents), a.must("at", v.at), a.must("places", v.places), a.must("look", v.look), a.must("gives", v.gives), a.must("breaks", v.breaks), a.must("body", v.body), a.must("clips", v.clips);
}

template <class T> std::vector<uint8_t> packed(const T& d) {
  Laid out;
  out.put(d);
  const Str& head = out.j.out;
  const size_t body = pad4(12 + head.size());
  std::vector<uint8_t> bytes(body + out.blocks.size());
  put32(bytes.data(), MAGIC);
  put32(bytes.data() + 4, VERSION);
  put32(bytes.data() + 8, uint32_t(head.size()));
  std::memcpy(bytes.data() + 12, head.data(), head.size());
  std::copy(out.blocks.begin(), out.blocks.end(), bytes.begin() + std::ptrdiff_t(body));
  return bytes;
}

/** What a block says, for as long as the block is there. */
struct Unpacked {
  JsonValue head;
  const uint8_t* blocks;
  size_t size;
  Unpacked(const uint8_t* b, size_t length) {
    if (length < 12 || get32(b) != MAGIC) throw Refused("Not a packed game build (see packGame)");
    if (get32(b + 4) != VERSION) throw Refused("A packed game build of version " + std::to_string(get32(b + 4)) + ": this reads version " + std::to_string(VERSION) + ". Pack it again");
    const size_t said = get32(b + 8), body = pad4(12 + said);
    if (12 + said > length) throw Refused("A packed game build that is damaged or cut short");
    head = readJson(std::string_view(reinterpret_cast<const char*>(b) + 12, said));
    blocks = b + std::min(body, length);
    size = length - std::min(body, length);
  }
  template <class T> T as() const {
    T out;
    Raised{&head, blocks, size}.get(head, out);
    return out;
  }
};

}  // namespace

std::vector<uint8_t> packGame(const GameData& d) { return packed(d); }
GameData unpackGame(const uint8_t* bytes, size_t length) { return Unpacked(bytes, length).as<GameData>(); }

std::vector<uint8_t> packProps(const PropPackData& d) { return packed(d); }
PropPackData unpackProps(const uint8_t* bytes, size_t length) {
  const Unpacked block(bytes, length);
  const JsonValue *game = block.head.find("game"), *list = block.head.find("props");
  if (!game || !game->isObject() || !list || list->kind != JsonValue::Kind::list) throw Refused("Not a pack of props (see packProps)");
  return block.as<PropPackData>();
}

}  // namespace fx::game

namespace fx::animals {

std::vector<uint8_t> packAnimal(const AnimalData& d) { return game::packed(d); }
AnimalData unpackAnimal(const std::vector<uint8_t>& bytes) {
  const game::Unpacked block(bytes.data(), bytes.size());
  if (!block.head.find("names") || !block.head.find("look")) throw Refused("This is no animal that was kept (see packAnimal)");
  AnimalData d = block.as<AnimalData>();
  // (a damaged one is refused here, and nobody goes by a bone that is not there)
  const int n = int(d.names.size());
  const auto there = [&](int bone) { return bone >= 0 && bone < n; };
  bool whole = n > 0 && there(d.look.head) && d.parents.size() == d.names.size() && d.at.size() == d.names.size() * 3;
  for (int i = 0; whole && i < n; i++) whole = d.parents[i] < i;
  for (const auto& p : d.places) whole = whole && there(p.bone);
  for (const auto& s : d.body.shapes) whole = whole && there(s.bone);
  for (const List<int>* some : {&d.gives.front, &d.gives.back, &d.gives.tail, &d.gives.ears, &d.gives.legs, &d.breaks.hurt, &d.breaks.badly}) for (const int b : *some) whole = whole && there(b);
  for (const int b : d.gives.legs) whole = whole && d.parents[b] >= 0;
  for (const auto* all : {&d.look.neck, &d.look.eyes}) for (const int b : *all) whole = whole && there(b);
  if (!whole) throw Refused("An animal that was kept, damaged or cut short");
  return d;
}

}  // namespace fx::animals
