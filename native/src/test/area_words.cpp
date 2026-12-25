// What is said and drawn by lot, where the other areas have a few people only: chance in every theme, world, time and walk
// of life, new colours, the catalogue with its text and schemas, configs that are wrong and what is made of them, letters,
// the studio's light and the host. Node's half, line for line the same and with the reasons, is native/test/words.ts.
//   python native/port.py check words --match '^repair ' --as NAME --jobs 2
#include "../catalogue.h"
#include "../host.h"
#include "../json.h"
#include "../letters.h"
#include "../presets.h"
#include "../studio.h"
#include "notes.h"

namespace fx::test {

namespace {
using namespace parts;
using J = JsonValue;
using Kind = J::Kind;

J is(const Str& word) { J v; v.kind = Kind::string, v.string = word; return v; }
J is(double x) { J v; v.kind = Kind::number, v.number = x; return v; }
J is(const Named<J>& fields) { J v; v.kind = Kind::object, v.fields = fields; return v; }
J is(const List<J>& all) { J v; v.kind = Kind::list, v.list = all; return v; }
/** JSON with the names of each object in order but for the parts, which lie over each other as they stand, and without what is empty. */
Str inOrder(const J& v, bool stay = false) {
  switch (v.kind) {
    case Kind::null: return "null";
    case Kind::boolean: return v.boolean ? "true" : "false";
    case Kind::number: return stringify(v.number);
    case Kind::string: return stringify(v.string);
    case Kind::list: { List<Str> all; for (const J& x : v.list) all.push_back(inOrder(x)); return "[" + join(all) + "]"; }
    case Kind::object: break;
  }
  List<std::pair<Str, Str>> all;
  for (const auto& [k, x] : v.fields) if (const Str said = inOrder(x, k == "parts"); said != "{}") all.push_back({k, said});
  if (!stay) std::sort(all.begin(), all.end());
  List<Str> words;
  for (const auto& [k, x] : all) words.push_back(k + ":" + x);
  return "{" + join(words) + "}";
}
Str ordered(const Str& json) { return inOrder(readJson(json)); }
/** `n` people from a seed on, five a key. */
template <class F> void people(Notes& to, int from, int n, F who) {
  for (int i = from; i < from + n; i += 5) {
    Log log;
    for (int k = 0; k < 5; k++) log << jsonOf(who(i + k));
    to.say("from" + std::to_string(i), log);
  }
}

// ---- by chance -------------------------------------------------------------------------------------------------------------
void dice(Notes& to) {
  Log first, wardrobes, limbs;
  for (const double seed : {0.0, 1.0, 7.0, -3.0, 4294967295.0, 123456789012.0}) { Rng r = rng(seed); for (int k = 0; k < 4; k++) first << r(); }
  to.say("rng", first);
  for (int i = 1; i <= 60; i += 10) {
    Log faces;
    for (int k = i; k < i + 10; k++) faces << stringify(randomFace(k)) << stringify(randomFace(k, DEFAULT_BODY, 0.4)) << randomFeatures(k) << randomFeatures(k, "feminine");
    to.say("faces" + std::to_string(i), faces);
  }
  for (int i = 0; i < 40; i++) {
    RandomOptions o;
    if (i % 4) {
      o.era = {"medieval", "sail"};
      if (i % 3 == 0) o.culture = Str("norse");
      if (i % 2) o.genres = Str("all");
    } else if (i % 8) o.theme = "scifi";
    const Opt<Asked> a = randomWardrobe(i, o);
    if (a) wardrobes << join(a->eras) << join(a->cultures) << (a->allGenres ? "all" : join(a->genres)) << (!a->own ? "any" : a->own->value_or("none"));
    else wardrobes << "nothing";
  }
  to.say("wardrobes", wardrobes);
  for (int i = 0; i < 60; i++) {
    const auto m = randomMissing(i, {.theme = Str(THEMES[i % 6]), .missing = true});
    if (!m) { limbs << "nobody"; continue; }
    FlexoidConfig some;
    some.missing = m->missing, limbs << inOrder(*readJson(jsonOf(some)).find("missing"));
    some = {}, some.parts = m->parts;
    const J all = readJson(jsonOf(some));
    limbs << (all.find("parts") ? jsonOf(some).substr(9, jsonOf(some).size() - 10) : "{}");
  }
  to.say("missing", limbs);
}
template <class T> List<List<T>> blocks(const List<T>& all, size_t n) {
  List<List<T>> out;
  for (size_t i = 0; i < all.size(); i += n) out.push_back(List<T>(all.begin() + std::ptrdiff_t(i), all.begin() + std::ptrdiff_t(std::min(all.size(), i + n))));
  return out;
}
/** Every so manieth of the presets. */
List<Str> someNames(size_t of) {
  List<Str> out;
  size_t i = 0;
  for (const auto& preset : PRESETS()) if (i++ % of == 0) out.push_back(preset.first);
  return out;
}
void chances(List<Job>& out) {
  out.push_back(job("dice", dice));
  for (const int from : {201, 241, 281, 321, 361, 401, 441, 481}) out.push_back(job("anyone " + std::to_string(from), [=](Notes& to) { people(to, from, 40, [](int i) { return randomConfig(i); }); }));
  for (const std::string_view of : THEMES) out.push_back(job("theme " + Str(of), [theme = Str(of)](Notes& to) {
    people(to, 11, 10, [&](int i) { return randomConfig(i, {.theme = theme}); });
    for (const char* age : {"child", "adult", "elder"}) for (const char* frame : {"masculine", "feminine"}) {
      Log log;
      for (int i = 1; i <= 4; i++) log << jsonOf(randomPerson(i, {.age = age, .frame = frame, .theme = theme}));
      to.say(Str(age) + "-" + frame, log);
    }
  }));
  for (const WorldId& of : WORLD_IDS()) out.push_back(job("world " + of, [world = of](Notes& to) {
    people(to, 11, 10, [&](int i) { return randomConfig(i, {.world = world}); });
    for (const std::string_view w : WALKS) { const Str walk(w); to.say(walk, jsonOf(randomConfig(101, {.world = world, .walk = walk})), jsonOf(randomConfig(102, {.world = world, .walk = walk}))); }
  }));
  for (const std::string_view of : ERAS) out.push_back(job("era " + Str(of), [era = Str(of)](Notes& to) {
    for (const std::string_view c : CULTURES) { const Str culture(c); to.say(culture, jsonOf(randomConfig(1, {.era = era, .culture = culture})), jsonOf(randomConfig(2, {.era = era, .culture = culture}))); }
  }));
  for (const std::string_view of : WALKS) out.push_back(job("walk " + Str(of), [walk = Str(of)](Notes& to) { people(to, 1, 30, [&](int i) { return randomPerson(i, {.walk = walk}); }); }));
  out.push_back(job("genres", [](Notes& to) { people(to, 1, 30, [](int i) { return randomConfig(i, {.era = {"medieval", "renaissance"}, .genres = i % 3 ? Str(GENRES[i % 2]) : Str("all")}); }); }));
  out.push_back(job("builds", [](Notes& to) {
    const char* const BUILDS[] = {"slight", "heavy", "heroic", "nonsense"}, *const KINDS[] = {"hawk", "round", "none such"};
    people(to, 1, 30, [&](int i) { return randomConfig(i, {.build = BUILDS[i % 4], .features = KINDS[i % 3]}); });
  }));
  out.push_back(job("limbs", [](Notes& to) {
    people(to, 1, 60, [](int i) {
      RandomOptions o{.missing = true};
      if (i % 2) o.theme = Str(THEMES[i % 6]);
      else o.walk = Str(WALKS[i % 8]);
      return randomConfig(i, o);
    });
    people(to, 101, 20, [](int i) { return randomConfig(i, {.missing = Missing{.leg = i % 2 ? Hand::L : Hand::R, .legAt = i % 3 ? "shin" : "thigh"}}); });
  }));
  // every third person of the presets in other colours
  int b = 0;
  for (const List<Str>& of : blocks(someNames(3), 25)) {
    out.push_back(job("recolour " + std::to_string(b), [=](Notes& to) {
      int i = 0;
      for (const List<Str>& some : blocks(of, 5)) {
        const Str key = "from" + std::to_string(i);
        Log log;
        for (const Str& n : some) log << ordered(jsonOf(recolor(PRESETS().at(n), b * 25 + i++)));
        to.say(key, log);
      }
    }));
    b++;
  }
}

// ---- the catalogue ---------------------------------------------------------------------------------------------------------
const List<std::pair<Str, Among>>& AMONG() {
  static const auto all = [] {
    List<std::pair<Str, Among>> out{{"all", {}}};
    for (const std::string_view t : THEMES) out.push_back({Str(t), Among(t)});
    for (const WorldId& w : WORLD_IDS()) out.push_back({"in-" + w, Among(Setting{.world = w})});
    out.push_back({"sail-europe", Among(Setting{.era = Str("sail"), .culture = Str("europe")})});
    out.push_back({"frontier", Among(Setting{.culture = Str("frontier")})});
    out.push_back({"fantasy", Among(Setting{.era = Str("medieval"), .genres = Str("fantasy")})});
    return out;
  }();
  return all;
}
void catalogue(Notes& to, const Among& among, int i) {
  using S = SchemaOptions;
  to.say("described", jsonOf(describeCatalogue(among))), to.say("text", catalogueText(among));
  // (every way of a schema for some of them, for each of the others two)
  int k = 0;
  for (const auto& [cn, colors] : {std::pair("none", S::Colors::none), std::pair("main", S::Colors::main), std::pair("all", S::Colors::all)})
    for (const auto& [pn, parts] : {std::pair("slots", S::Parts::slots), std::pair("list", S::Parts::list), std::pair("union", S::Parts::unions)}) for (const bool more : {false, true}) {
      S how{.colors = colors, .parts = parts};
      if (more) how.limbs = true, how.sliders = {"height", "waist", "nails"};
      if (i % 12 == 1 || k++ % 9 == i % 9) to.say(Str(cn) + "-" + pn + (more ? "-more" : ""), configSchema(among, how));
    }
}

// ---- configs that are wrong ------------------------------------------------------------------------------------------------
List<J> all(const char* json) { return readJson(json).list; }
const List<J>& JUNK() {
  static const List<J> junk = all(R"([null, "", " ", "none", "None", 7, -1, 0, 1.5, 99, true, false, [], {}, [1, "a"], {"id": "x"}, "nonsense", "#abc", "#ABCDEF", "abcdef", "#12", "L", "left", "Right", "shin", "HERO-IC", "Adult", "realistic", "inked", "worn", "Worn", "open", "smile", {"shape": 0.5, "surface": 2, "odd": 1, "lines": "x"}, {"shape": "x"}])");
  return junk;
}
const List<Str>& SLOTTED() {
  static const List<Str> slots = [] { List<Str> out(SLOTS.begin(), SLOTS.end()); out.push_back("Hat"), out.push_back("shoe"); return out; }();
  return slots;
}
/** The words of an object, and what may stand there. */
using Words = List<std::pair<Str, List<J>>>;
Words wordsOf(const char* json) {
  Words out;
  for (const auto& [k, v] : readJson(json).fields) out.push_back({k, v.list});
  return out;
}
Words alike(std::initializer_list<const char*> names, const List<J>& what) { Words out; for (const char* n : names) out.push_back({n, what}); return out; }

Str upper(Str s) { for (char& c : s) if (c >= 'a' && c <= 'z') c = char(c - 32); return s; }
J piece(Rng& r, const Str& slot, bool list) {
  static const List<J> TINTS = all(R"(["#aabbcc", "#AbC", "fff", "", null, "red", 5, "#123456"])"), STATES = all(R"(["pristine", "worn", "torn", "", "Torn", 3, null])"), YES = all(R"([true, false, false, "no", null])");
  List<const PartDef*> home = listParts(slotIndex(slot) >= 0 ? slot : "hat");
  if (!comes(r, 0.9)) home = listParts(pick(r, SLOTS));
  const PartDef& p = *pick(r, home);
  Str id = p.label;
  if (!comes(r, 0.15)) id = pick(r, List<Str>{p.id, p.id, p.id, upper(p.id), upper(p.id.substr(0, 1)) + "-" + p.id.substr(1), " " + p.id});
  if (!list && comes(r, 0.4)) return comes(r, 0.1) ? pick(r, JUNK()) : is(id);
  Named<J> e;
  if (list) {
    if (comes(r, 0.85)) e["slot"] = is(slot);
    else {
      List<J> any;
      for (const Str& s : SLOTTED()) any.push_back(is(s));
      any.insert(any.end(), JUNK().begin(), JUNK().end());
      e["slot"] = pick(r, any);
    }
  }
  e["id"] = is(id);
  const auto orJunk = [&](const Named<J>& c) { return comes(r, 0.1) ? pick(r, JUNK()) : is(c); };
  if (comes(r, 0.6)) {
    Named<J> c;
    for (const auto& channel : p.channels) if (comes(r, 0.7)) c[channel.first] = pick(r, TINTS);
    if (comes(r, 0.2)) c["odd"] = is("#123456");
    e["colors"] = orJunk(c);
  }
  if (comes(r, 0.3)) e["condition"] = pick(r, STATES);
  if (comes(r, 0.4)) {
    List<J> any;
    for (const auto& v : p.variants) any.push_back(is(v.first));
    any.push_back(is("odd")), any.push_back(is("")), any.push_back(is(4));
    e["variant"] = pick(r, any);
  }
  if (comes(r, 0.4)) {
    Named<J> c;
    for (const auto& [k, s] : p.shape) if (comes(r, 0.8)) c[k] = pick(r, List<J>{is(s.min), is(s.max), is(s.base), is(s.min - 1), is(s.max + 0.333), is((s.min + s.max) / 2.03), is("x"), J()});
    if (comes(r, 0.2)) c["odd"] = is(1);
    e["shape"] = orJunk(c);
  }
  if (comes(r, 0.3)) e["filled"] = pick(r, YES);
  if (comes(r, 0.3)) e["mirror"] = pick(r, YES);
  if (comes(r, 0.1)) e["odd"] = pick(r, JUNK());
  return is(e);
}
/** A config with something wrong in most of what it says. */
J broken(Rng& r) {
  static const Words WORDS = wordsOf(R"({"age": ["child", "Adult", "elder "], "build": ["slight", "he-roic", "fat"], "frame": ["masculine", "FEMININE"], "features": ["hawk", "nose"], "condition": ["worn", "torn", "Torn"],
    "style": ["inked", "cartoon", 0.35, 2, -1, {"shape": 0.2, "lines": 3}], "caricature": [true, true, false], "leftHanded": [true, false], "detail": [1, 0.1, 3, 0.77]})");
  static const Words LIMBS = wordsOf(R"({"leg": ["L", "left", "R", "none", "x"], "legAt": ["shin", "THIGH", "left", ""], "hand": ["R", "right", "l", 3], "handAt": ["wrist", "fore arm", "x"], "odd": [1]})");
  static const Words BODY = [] {
    Words out;
    for (const ParamSpec& p : BODY_PARAMS) out.push_back({Str(p.key), {is(p.min), is(p.max), is(p.def), is(p.min - 0.5), is(p.max + 0.123), is(-1), is("x"), J(), is((p.min + p.max) / 1.97)}});
    out.push_back({"odd", {is(1)}});
    return out;
  }();
  static const Words COLORS = [] {
    List<J> tones;
    for (int i = 0; i < 3; i++) tones.push_back(is(Str(SKIN_TONES[i])));
    for (const J& v : all(R"(["#ABC", "aBcDeF", " #123456 ", "blue", 4, "", "#1234567"])")) tones.push_back(v);
    return alike({"skin", "hair", "eyes", "brows", "mouth", "nails", "teeth"}, tones);
  }();
  static const Words FACE = alike({"lines", "mouth", "brows", "eyes", "stubble", "lashes", "nose"}, all(R"(["none", "light", "smile", "soft", "round", "plain", "full", "", 5])"));
  Named<J> c;
  /** Some of the words, each now and then with what it cannot be. */
  const auto some = [&](const char* name, double much, double odds, const Words& words) {
    if (!comes(r, much)) return;
    Named<J> what;
    for (const auto& [k, w] : words) if (comes(r, odds)) what[k] = pick(r, w);
    c[name] = comes(r, 0.1) ? pick(r, JUNK()) : is(what);
  };
  for (const auto& [k, words] : WORDS) if (comes(r, 0.4)) { const List<J>& of = comes(r, 0.15) ? JUNK() : words; c[k] = pick(r, of); }
  some("body", 0.5, 0.2, BODY);
  some("colors", 0.5, 0.4, COLORS);
  some("face", 0.5, 0.4, FACE);
  some("missing", 0.4, 0.5, LIMBS);
  if (comes(r, 0.95)) {
    List<Str> slots;
    for (const Str& s : SLOTTED()) if (comes(r, 0.5)) slots.push_back(s);
    if (comes(r, 0.4)) {
      for (size_t i = 0, n = std::min<size_t>(2, slots.size()); i < n; i++) slots.push_back(Str(slots[i]));
      List<J> parts;
      for (const Str& s : slots) parts.push_back(comes(r, 0.05) ? pick(r, JUNK()) : piece(r, s, true));
      c["parts"] = is(parts);
    } else if (comes(r, 0.05)) c["parts"] = pick(r, JUNK());
    else {
      Named<J> parts;
      for (const Str& s : slots) { const J one = piece(r, s, false); parts[s] = one; }
      c["parts"] = is(parts);
    }
  }
  if (comes(r, 0.1)) c["odd"] = pick(r, JUNK());
  return is(c);
}
/** What is made of them, among all and among some by turns: put right once, and nothing to put right the second time. */
void repair(Notes& to, int from, const List<J>& inputs) {
  Log given, config, changes, worn, again;
  int i = from;
  for (const J& c : inputs) {
    const Among among = i % 2 ? AMONG()[size_t(i) % AMONG().size()].second : Among();
    const ValidConfig v = validateConfig(c, among);
    given << inOrder(c), config << ordered(jsonOf(v.config)), changes << stringify(v.changes), worn << ordered(stringify(wornParts(v.config))), again << stringify(validateConfig(v.config, among).changes);
    i++;
  }
  to.say("given", given), to.say("config", config), to.say("changes", changes), to.say("worn", worn), to.say("again", again);
}
void repairs(List<Job>& out) {
  out.push_back(job("repair junk", [](Notes& to) { repair(to, 0, JUNK()); }));
  int b = 0;
  for (const List<Str>& some : blocks(someNames(5), 20)) {
    out.push_back(job("repair presets " + std::to_string(b), [=](Notes& to) { List<J> in; for (const Str& n : some) in.push_back(readJson(jsonOf(PRESETS().at(n)))); repair(to, b * 20, in); }));
    b++;
  }
  for (int k = 0; k < 5; k++) out.push_back(job("repair people " + std::to_string(k), [=](Notes& to) {
    List<J> in;
    for (int i = 0; i < 20; i++) in.push_back(readJson(jsonOf(randomConfig(k * 20 + i, i % 3 ? RandomOptions{} : RandomOptions{.missing = true}))));
    repair(to, k * 20, in);
  }));
  for (int k = 0; k < 100; k++) out.push_back(job("repair " + std::to_string(k), [=](Notes& to) {
    Rng r = rng(1000 + k);
    List<J> in;
    for (int i = 0; i < 20; i++) in.push_back(broken(r));
    repair(to, k * 20, in);
  }));
}

// ---- letters, light and the host -------------------------------------------------------------------------------------------
void letters(Notes& to) {
  Str all;
  for (int c = 1; c < 0x3000; c++) {
    if (c < 0x80) all += char(c);
    else if (c < 0x800) all += char(0xc0 | c >> 6), all += char(0x80 | (c & 63));
    else all += char(0xe0 | c >> 12), all += char(0x80 | (c >> 6 & 63)), all += char(0x80 | (c & 63));
  }
  Log plain, bytes;
  for (const Str& s : {all, Str("Zażółć gęślą jaźń"), Str("ß é 😀 Ångström"), Str(), Str("かが한글"), Str("e\u0301")}) plain << unmarked(s), bytes << bytesOf(s) << textOf(bytesOf(s)) << bytesOf(s).size() << s;
  to.say("unmarked", plain), to.say("bytes", bytes);
}
/** Where it is light in the studio. */
void light(Notes& to) {
  const int N = 6000;
  Log log;
  for (int i = 0; i < N; i++) {
    const double y = 1 - (2.0 * i + 1) / N, s = sqrt(1 - y * y), a = i * 2.399963229728653;
    log << studioLight({s * cos(a), y, s * sin(a)});
    if (i % 1000 == 999) to.say(std::to_string(i + 1), log), log = {};
  }
}
/** What the library asks of its host: seeds, a clock, what is put off, what comes later. */
void host(Notes& to) {
  Log seeds;
  for (const double n : {5.0, -7.5, 0.0, 123456789012.0, NaN}) { shake(n); const int one = anySeed(), two = anySeed(); seeds << one << two; }
  to.say("seeds", seeds);
  Str done;
  nextTurn([&] { done += "b", soon([&] { done += "c"; }), nextTurn([&] { done += "e"; }); }), nextTurn([&] { done += "d"; }), soon([&] { done += "a"; });
  turn(), done += "|", turn(), turn();
  to.say("turns", done);
  setClock(12.5), complaints(), complain("x"), complain("y");
  const List<Str> said = complaints();
  to.say("clock", now(), said, complaints().size());
  std::function<void(int)> say;
  std::function<void(Str)> fail;
  const Later<int> one = later<int>([&](auto d, auto) { say = d; }), two = later<int>([&](auto, auto f) { fail = f; }), three = atOnce(3);
  const std::array<bool, 3> before{one.done(), two.done(), three.done()};
  say(1), fail("lost");
  to.say("later", before, one.done(), one.value(), two.done(), two.error(), three.value());
}
}  // namespace

List<Job> area_words() {
  List<Job> out{job("letters", letters), job("light", light), job("host", host)};
  out.push_back(job("holds", [](Notes& to) { for (const WorldId& w : WORLD_IDS()) { const WorldHolds h = worldHolds(w); to.say(w, h.parts, h.own, h.standing); } }));
  int i = 0;
  for (const auto& [name, among] : AMONG()) out.push_back(job("catalogue " + name, [among = among, k = i++](Notes& to) { catalogue(to, among, k); }));
  chances(out);
  repairs(out);
  return out;
}

}  // namespace fx::test
