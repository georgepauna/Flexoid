// What `JSON.stringify` writes, for structs with typed members. Whoever has a struct that is written says how, beside it:
//
//   void writeJson(Json& j, const Thing& t) { j.open(); j.field("name", t.name); j.field("at", t.at); j.close(); }
//
// in the namespace of the struct, with the fields in the order the TypeScript object has them. `Json` finds it by itself,
// also in lists and under names. A field that was not said (an empty `Opt`) is left out, as `undefined` is.
#pragma once
#include "base.h"

namespace fx {

class Json {
 public:
  /** What is written so far. */
  Str out;

  Json& open() { comma(); out += '{'; first = true; return *this; }
  Json& close() { out += '}'; first = false; return *this; }
  Json& openList() { comma(); out += '['; first = true; return *this; }
  Json& closeList() { out += ']'; first = false; return *this; }
  /** A name, for whatever is written next. */
  Json& key(std::string_view name) { comma(); quote(name); out += ':'; first = true; return *this; }
  /** One that is there. */
  template <class T> Json& field(std::string_view name, const T& v) { key(name); return value(v); }
  /** One that may not be. */
  template <class T> Json& field(std::string_view name, const Opt<T>& v) { return v ? field(name, *v) : *this; }

  Json& null() { return raw("null"); }
  Json& value(std::nullptr_t) { return null(); }
  Json& value(std::string_view s) { comma(); quote(s); first = false; return *this; }
  Json& value(const Str& s) { return value(std::string_view(s)); }
  Json& value(const char* s) { return value(std::string_view(s)); }
  template <class T> requires std::is_arithmetic_v<T> Json& value(T x) {
    if constexpr (std::is_same_v<T, bool>) return raw(x ? "true" : "false");
    else return std::isfinite(static_cast<double>(x)) ? raw(text(static_cast<double>(x))) : null();
  }
  /** In a list, where one that is missing is a null. */
  template <class T> Json& value(const Opt<T>& v) { return v ? value(*v) : null(); }
  template <class T> Json& value(const std::vector<T>& all) { openList(); for (const auto& v : all) value(static_cast<const T&>(v)); return closeList(); }
  template <class T, size_t N> Json& value(const std::array<T, N>& all) { openList(); for (const T& v : all) value(v); return closeList(); }
  template <class T> Json& value(const Named<T>& all) { open(); for (const auto& [name, v] : all) field(name, v); return close(); }
  template <class... T> Json& value(const std::variant<T...>& v) { std::visit([&](const auto& x) { value(x); }, v); return *this; }
  template <class T> requires requires(Json& j, const T& t) { writeJson(j, t); } Json& value(const T& t) { writeJson(*this, t); return *this; }

  /** Text that is JSON already. */
  Json& raw(std::string_view s) { comma(); out += s; first = false; return *this; }

 private:
  bool first = true;
  void comma() { if (!first) out += ','; first = false; }
  void quote(std::string_view s);
};

template <class T> Str stringify(const T& v) { Json j; j.value(v); return j.out; }

}  // namespace fx
