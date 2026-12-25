#include "config.h"

#include <charconv>

#include "json.h"

namespace fx {

std::string_view conditionAbout(std::string_view condition) {
  switch (conditionLevel(condition)) {
    case 0: return "Fresh colours, clean cloth, whole hems.";
    case 1: return "Faded and scuffed, with the first stains.";
    case 2: return "Dirty, frayed at the hems, trims coming off, a hole or two.";
    case 3: return "Falling apart: a sleeve gone, knees and elbows through, rust and mud.";
    default: return {};
  }
}

const Palette& DEFAULT_PALETTE() {
  static const Palette palette{.skin = "#e8b592", .hair = "#4a3222", .eyes = "#3d6b8c", .mouth = "#8a3b3b"};
  return palette;
}

Palette withColors(Palette palette, const SomeColors& some) {
  for (const auto& [name, color] : some) {
    if (name == "skin") palette.skin = color;
    else if (name == "hair") palette.hair = color;
    else if (name == "eyes") palette.eyes = color;
    else if (name == "brows") palette.brows = color;
    else if (name == "mouth") palette.mouth = color;
    else if (name == "nails") palette.nails = color;
  }
  return palette;
}

// ---- written ----

void writeJson(Json& j, const PartSelection& s) {
  j.open().field("id", s.id);
  if (!s.variant.empty()) j.field("variant", s.variant);
  if (s.shape) j.field("shape", *s.shape);
  if (!s.colors.empty()) j.field("colors", s.colors);
  j.field("condition", s.condition);
  if (!s.filled) j.field("filled", false);
  j.field("mirror", s.mirror);
  j.close();
}
void writeJson(Json& j, const PartChoice& p) {
  if (!p) j.null();
  else if (p.plain) j.value(p->id);
  else writeJson(j, *p);
}
void writeJson(Json& j, const SomeStyle& s) { j.open().field("shape", s.shape).field("surface", s.surface).field("lines", s.lines).field("motion", s.motion).close(); }
void writeJson(Json& j, const Missing& m) {
  j.open();
  if (m.leg) j.field("leg", letter(*m.leg));
  if (!m.legAt.empty()) j.field("legAt", m.legAt);
  if (m.hand) j.field("hand", letter(*m.hand));
  if (!m.handAt.empty()) j.field("handAt", m.handAt);
  j.close();
}

namespace {

/** The words of a face by their names, in the usual order. */
constexpr std::pair<std::string_view, decltype(&body::SomeFace::mouth)> FACE[] = {
  {"mouth", &body::SomeFace::mouth}, {"brows", &body::SomeFace::brows}, {"eyes", &body::SomeFace::eyes},
  {"stubble", &body::SomeFace::stubble}, {"lines", &body::SomeFace::lines}, {"lashes", &body::SomeFace::lashes},
};
/** What is said of a config in one word each. */
constexpr std::pair<std::string_view, Opt<Str> FlexoidConfig::*> WORDS[] = {
  {"age", &FlexoidConfig::age}, {"build", &FlexoidConfig::build}, {"frame", &FlexoidConfig::frame},
  {"features", &FlexoidConfig::features}, {"condition", &FlexoidConfig::condition},
};
constexpr std::string_view FIELDS[] = {"age", "build", "frame", "features", "body", "colors", "face", "parts", "condition", "detail", "caricature", "style", "leftHanded", "missing"};

/** `names`, those that `order` has first and as they stand there. */
template <class All> List<std::string_view> ordered(const List<Str>& order, std::string_view under, const All& names) {
  List<std::string_view> out;
  for (const Str& o : order) {
    if (!startsWith(o, under)) continue;
    const std::string_view name = std::string_view(o).substr(under.size());
    if (includes(names, name) && !includes(out, name)) out.push_back(name);
  }
  for (const std::string_view name : names) if (!includes(out, name)) out.push_back(name);
  return out;
}

void writeFace(Json& j, const body::SomeFace& face, const List<Str>& order) {
  std::array<std::string_view, std::size(FACE)> names;
  for (size_t i = 0; i < names.size(); i++) names[i] = FACE[i].first;
  j.key("face").open();
  for (const std::string_view name : ordered(order, "face.", names)) for (const auto& [n, at] : FACE) if (n == name) j.field(n, face.*at);
  j.close();
}

}  // namespace

void writeJson(Json& j, const FlexoidConfig& c) {
  j.open();
  for (const std::string_view name : ordered(c.order, "", FIELDS)) {
    for (const auto& [n, at] : WORDS) if (n == name) j.field(n, c.*at);
    if (name == "body" && !c.body.empty()) j.field(name, c.body);
    else if (name == "colors" && !c.colors.empty()) j.field(name, c.colors);
    else if (name == "face" && c.face != body::SomeFace{}) writeFace(j, c.face, c.order);
    else if (name == "parts" && !c.parts.empty()) j.field(name, c.parts);
    else if (name == "detail") j.field(name, c.detail);
    else if (name == "caricature" && c.caricature) j.field(name, true);
    else if (name == "style" && c.style) j.field(name, c.style->v);
    else if (name == "leftHanded" && c.leftHanded) j.field(name, true);
    else if (name == "missing" && c.missing) j.field(name, *c.missing);
  }
  j.close();
}
Str jsonOf(const FlexoidConfig& config) { return stringify(config); }
Str jsonOf(const PartSelection& selection) { return stringify(selection); }

// ---- read ----

namespace {

class Reader {
  std::string_view s;
  size_t i = 0;
  /** (a text of a million brackets is no config, and would run the stack out) */
  int deep = 0;

  [[noreturn]] void fail() const { throw Refused(i < s.size() ? "This is no JSON: '" + Str(s.substr(i, 1)) + "' at " + std::to_string(i) : Str("This is no JSON: it ends too early")); }
  void blank() { while (i < s.size() && (s[i] == ' ' || s[i] == '\t' || s[i] == '\n' || s[i] == '\r')) i++; }
  bool next(char c) { blank(); if (i < s.size() && s[i] == c) { i++; return true; } return false; }
  void expect(char c) { if (!next(c)) fail(); }
  bool word(std::string_view w) { if (s.substr(i, w.size()) != w) return false; i += w.size(); return true; }
  bool digit() const { return i < s.size() && s[i] >= '0' && s[i] <= '9'; }
  void digits() { if (!digit()) fail(); while (digit()) i++; }

  double number() {
    const size_t from = i;
    if (s[i] == '-') i++;
    if (i < s.size() && s[i] == '0') i++; else digits();
    if (i < s.size() && s[i] == '.') i++, digits();
    if (i < s.size() && (s[i] == 'e' || s[i] == 'E')) {
      i++;
      if (i < s.size() && (s[i] == '+' || s[i] == '-')) i++;
      digits();
    }
    double x = 0;
    const auto r = std::from_chars(s.data() + from, s.data() + i, x);
    // (too large is an infinity, too small is nothing, as it is in JavaScript)
    if (r.ec == std::errc::result_out_of_range) x = std::strtod(Str(s.substr(from, i - from)).c_str(), nullptr);
    return x;
  }
  unsigned hex() {
    if (i + 4 > s.size()) i = s.size(), fail();
    unsigned code = 0;
    const auto r = std::from_chars(s.data() + i, s.data() + i + 4, code, 16);
    if (r.ptr != s.data() + i + 4) fail();
    i += 4;
    return code;
  }
  Str string() {
    Str out;
    while (true) {
      if (i >= s.size() || static_cast<unsigned char>(s[i]) < 0x20) fail();
      const char c = s[i++];
      if (c == '"') return out;
      if (c != '\\') { out += c; continue; }
      if (i >= s.size()) fail();
      switch (s[i++]) {
        case '"': out += '"'; break;
        case '\\': out += '\\'; break;
        case '/': out += '/'; break;
        case 'b': out += '\b'; break;
        case 'f': out += '\f'; break;
        case 'n': out += '\n'; break;
        case 'r': out += '\r'; break;
        case 't': out += '\t'; break;
        case 'u': {
          unsigned code = hex();
          // two halves of one letter, one after the other; a half by itself is no letter
          if (code >= 0xd800 && code < 0xdc00 && s.substr(i, 2) == "\\u") {
            const size_t back = i;
            i += 2;
            const unsigned low = hex();
            if (low >= 0xdc00 && low < 0xe000) code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
            else i = back;
          }
          if (code >= 0xd800 && code < 0xe000) code = 0xfffd;
          if (code < 0x80) out += static_cast<char>(code);
          else if (code < 0x800) out += static_cast<char>(0xc0 | code >> 6), out += static_cast<char>(0x80 | (code & 63));
          else if (code < 0x10000) out += static_cast<char>(0xe0 | code >> 12), out += static_cast<char>(0x80 | (code >> 6 & 63)), out += static_cast<char>(0x80 | (code & 63));
          else out += static_cast<char>(0xf0 | code >> 18), out += static_cast<char>(0x80 | (code >> 12 & 63)), out += static_cast<char>(0x80 | (code >> 6 & 63)), out += static_cast<char>(0x80 | (code & 63));
          break;
        }
        default: i--; fail();
      }
    }
  }
  JsonValue value() {
    using Kind = JsonValue::Kind;
    blank();
    if (i >= s.size()) fail();
    JsonValue v;
    if (s[i] == '{') {
      if (++deep > 200) fail();
      i++, v.kind = Kind::object;
      if (!next('}')) {
        do {
          expect('"');
          const Str name = string();
          expect(':');
          v.fields[name] = value();
        } while (next(','));
        expect('}');
      }
      deep--;
    } else if (s[i] == '[') {
      if (++deep > 200) fail();
      i++, v.kind = Kind::list;
      if (!next(']')) {
        do v.list.push_back(value()); while (next(','));
        expect(']');
      }
      deep--;
    } else if (s[i] == '"') i++, v.kind = Kind::string, v.string = string();
    else if (s[i] == '-' || digit()) v.kind = Kind::number, v.number = number();
    else if (word("true")) v.kind = Kind::boolean, v.boolean = true;
    else if (word("false")) v.kind = Kind::boolean;
    else if (!word("null")) fail();
    return v;
  }

 public:
  explicit Reader(std::string_view text) : s(text) {}
  JsonValue all() {
    JsonValue v = value();
    blank();
    if (i < s.size()) fail();
    return v;
  }
};

/** The fields that are numbers. */
Named<double> numbers(const JsonValue& v) { Named<double> out; for (const auto& [k, x] : v.fields) if (const auto n = x.asNumber()) out[k] = *n; return out; }
/** The fields that are words. */
Named<Str> words(const JsonValue& v) { Named<Str> out; for (const auto& [k, x] : v.fields) if (const auto w = x.asString()) out[k] = *w; return out; }
Opt<Hand> handOf(const JsonValue* v) { return !v ? std::nullopt : v->string == "L" ? Opt<Hand>(Hand::L) : v->string == "R" ? Opt<Hand>(Hand::R) : std::nullopt; }

Opt<PartChoice> choiceOf(const JsonValue& v) {
  if (v.isNull()) return PartChoice(nullptr);
  if (const auto id = v.asString()) return PartChoice(*id);
  const JsonValue* id = v.find("id");
  if (!id || !id->asString()) return std::nullopt;
  PartSelection s{.id = id->string};
  if (const auto* x = v.find("variant")) s.variant = orElse(x->asString(), "");
  if (const auto* x = v.find("shape"); x && x->isObject()) s.shape = numbers(*x);
  if (const auto* x = v.find("colors")) s.colors = words(*x);
  if (const auto* x = v.find("condition")) s.condition = x->asString();
  if (const auto* x = v.find("filled")) s.filled = orElse(x->asBool(), true);
  if (const auto* x = v.find("mirror")) s.mirror = x->asBool();
  return PartChoice(std::move(s));
}

}  // namespace

JsonValue readJson(std::string_view text) { return Reader(text).all(); }

FlexoidConfig configOf(const JsonValue& json) {
  if (!json.isObject()) throw Refused("A config is an object: { \"parts\": … }");
  FlexoidConfig c;
  for (const auto& [name, v] : json.fields) {
    if (!includes(FIELDS, std::string_view(name))) continue;
    c.order.push_back(name);
    for (const auto& [n, at] : WORDS) if (n == name) c.*at = v.asString();
    if (name == "body") c.body = numbers(v);
    else if (name == "colors") c.colors = words(v);
    else if (name == "face") {
      for (const auto& [word, said] : v.fields)
        for (const auto& [n, at] : FACE) if (n == word) c.face.*at = said.asString(), c.order.push_back("face." + word);
    } else if (name == "parts") {
      for (const auto& [slot, said] : v.fields) if (auto choice = choiceOf(said)) c.parts[slot] = std::move(*choice);
    } else if (name == "detail") c.detail = v.asNumber();
    else if (name == "caricature") c.caricature = orElse(v.asBool(), false);
    else if (name == "leftHanded") c.leftHanded = orElse(v.asBool(), false);
    else if (name == "style") {
      const auto part = [&, &v = v](std::string_view n) { const auto* x = v.find(n); return x ? x->asNumber() : std::nullopt; };
      if (const auto place = v.asNumber()) c.style = *place;
      else if (const auto stop = v.asString()) c.style = *stop;
      else if (v.isObject()) c.style = SomeStyle{.shape = part("shape"), .surface = part("surface"), .lines = part("lines"), .motion = part("motion")};
    } else if (name == "missing" && v.isObject()) {
      const auto at = [&, &v = v](std::string_view n) { const auto* x = v.find(n); return x ? orElse(x->asString(), "") : Str(); };
      c.missing = Missing{.leg = handOf(v.find("leg")), .legAt = at("legAt"), .hand = handOf(v.find("hand")), .handAt = at("handAt")};
    }
  }
  return c;
}
FlexoidConfig configOf(std::string_view json) { return configOf(readJson(json)); }

}  // namespace fx
