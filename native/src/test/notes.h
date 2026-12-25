// What the areas motion, hands, words, definitions and three are written with (native/test/notes.ts has the same for Node): a job
// notes numbers and words under a key, and each key becomes a hash in the job's line.
#pragma once
#include "../core/bones.h"
#include "../json.h"
#include "../random.h"
#include "../three/math.h"
#include "areas.h"

namespace fx::test {

/** Numbers and words as they come, each kind in its order. Nothing at all is 1e9, and -0 is 0. */
class Log {
  Doubles numbers;
  List<Str> words;
 public:
  template <class T> requires std::is_arithmetic_v<T> Log& operator<<(T x) { const double v = static_cast<double>(x); return numbers.push_back(v != v ? NaN : v == 0 ? 0 : v), *this; }
  Log& operator<<(const Str& word) { return words.push_back(word), *this; }
  Log& operator<<(const char* word) { return *this << Str(word); }
  Log& operator<<(std::string_view word) { return *this << Str(word); }
  Log& operator<<(Hand h) { return *this << letter(h); }
  Log& operator<<(Bone b) { return *this << boneName(b); }
  Log& operator<<(const Vec3& v) { return *this << v.x << v.y << v.z; }
  Log& operator<<(const Quat& q) { return *this << q.x << q.y << q.z << q.w; }
  Log& operator<<(const Mat4& m) { return *this << m.elements; }
  Log& operator<<(const Vec2& v) { return *this << v.x << v.y; }
  Log& operator<<(const Vec4& v) { return *this << v.x << v.y << v.z << v.w; }
  Log& operator<<(const Mat3& m) { return *this << m.elements; }
  Log& operator<<(const Color& c) { return *this << c.r << c.g << c.b; }
  Log& operator<<(const Sphere& s) { return *this << s.center << s.radius; }
  Log& operator<<(const Box3& b) { return *this << b.min << b.max; }
  template <class T, size_t N> Log& operator<<(const std::array<T, N>& all) { for (const T& x : all) *this << x; return *this; }
  template <class T> Log& operator<<(const std::vector<T>& all) { for (const T& x : all) *this << x; return *this; }
  template <class A, class B> Log& operator<<(const std::pair<A, B>& two) { return *this << two.first << two.second; }
  template <class T> Log& operator<<(const Opt<T>& x) { return x ? *this << *x : *this << 1e9; }
  Log& operator<<(const Log& more) {
    numbers.insert(numbers.end(), more.numbers.begin(), more.numbers.end());
    words.insert(words.end(), more.words.begin(), more.words.end());
    return *this;
  }
  Str hash() const { const Str all = join(words, "\n"); return test::hash({numbers, all}); }
};

/** What a job comes to. */
struct Notes {
  List<std::pair<Str, Str>> of;
  void say(const Str& key, const Log& log) { of.push_back({key, log.hash()}); }
  template <class... T> void say(const Str& key, const T&... what) { Log log; (log << ... << what), say(key, log); }
};
/** A job of one line. */
inline Job job(const Str& name, Fn<void(Notes&)> make) {
  return {{name}, [=] { Notes to; make(to); return List<Str>{line(name, to.of)}; }};
}

/** Why it is refused. */
template <class F> Str refusal(F&& f) {
  try { f(); } catch (const Refused& e) { if (startsWith(e.what(), "not written yet")) throw; return e.what(); }
  return "nothing";
}
/** One of them by chance. */
template <class L> const auto& pick(Rng& r, const L& all) { return all[size_t(floor(r() * double(all.size())))]; }
/** Whether a chance of so much came. */
inline bool comes(Rng& r, double much) { return r() < much; }

/** JSON with the names of each object in order but for the parts, which lie over each other as they stand, and without what is empty. */
inline Str inOrder(const JsonValue& v, bool stay = false) {
  using Kind = JsonValue::Kind;
  switch (v.kind) {
    case Kind::null: return "null";
    case Kind::boolean: return v.boolean ? "true" : "false";
    case Kind::number: return stringify(v.number);
    case Kind::string: return stringify(v.string);
    case Kind::list: { List<Str> all; for (const JsonValue& x : v.list) all.push_back(inOrder(x)); return "[" + join(all) + "]"; }
    case Kind::object: break;
  }
  List<std::pair<Str, Str>> all;
  for (const auto& [k, x] : v.fields) if (const Str said = inOrder(x, k == "parts"); said != "{}") all.push_back({k, said});
  if (!stay) std::sort(all.begin(), all.end());
  List<Str> words;
  for (const auto& [k, x] : all) words.push_back(k + ":" + x);
  return "{" + join(words) + "}";
}
inline Str ordered(const Str& json) { return inOrder(readJson(json)); }

}  // namespace fx::test
