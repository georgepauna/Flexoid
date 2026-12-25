// What every file of the library stands on: numbers as JavaScript reckons them, so that both versions make the same bits,
// and the few shapes of data its options are written in. It is compiled once, ahead of everything (a precompiled header).
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <functional>
#include <initializer_list>
#include <limits>
#include <map>
#include <memory>
#include <numeric>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <tuple>
#include <type_traits>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <variant>
#include <vector>

#include "../js/jsmath.h"
#include "kept.h"

namespace fx {

/** What each thread keeps for itself: `static thread_local PerThread<T> mine; mine().…`, never a plain `thread_local` with a destructor (kept.h says why). */
template <class T> using PerThread = flexitect::in::Kept<T>;

// The C++ library's own functions differ from V8's in the last bit; inside `fx` these are found first. Never `std::sin`.
using js::sin, js::cos, js::tan, js::asin, js::acos, js::atan, js::atan2, js::exp, js::log, js::log2, js::cbrt, js::tanh, js::pow, js::hypot;
inline double sqrt(double x) { return std::sqrt(x); }
inline double floor(double x) { return std::floor(x); }
inline double ceil(double x) { return std::ceil(x); }
inline double trunc(double x) { return std::trunc(x); }
inline double abs(double x) { return std::fabs(x); }
inline int abs(int x) { return x < 0 ? -x : x; }
/** `Math.round`: a half goes up, also under zero. */
inline double round(double x) { const double r = std::floor(x); return std::copysign(x - r >= 0.5 ? r + 1 : r, x); }
/** `Math.sign`. */
inline double sign(double x) { return x > 0 ? 1 : x < 0 ? -1 : x; }
/** `a % b` of numbers that are not whole. */
inline double mod(double a, double b) { return std::fmod(a, b); }
/** `Math.fround`: through a float, as whatever is put in a `Float32Array`. */
inline double fround(double x) { return static_cast<float>(x); }
inline constexpr double PI = 3.141592653589793, INF = std::numeric_limits<double>::infinity(), NaN = std::numeric_limits<double>::quiet_NaN();

/** `Math.max` and `Math.min`: what is no number wins, and -0 is less than 0. */
inline double max(double a, double b) { return a > b ? a : b > a ? b : a == b ? (std::signbit(a) ? b : a) : NaN; }
inline double min(double a, double b) { return a < b ? a : b < a ? b : a == b ? (std::signbit(a) ? a : b) : NaN; }
inline int max(int a, int b) { return a > b ? a : b; }
inline int min(int a, int b) { return a < b ? a : b; }
/** (a count and a fraction: `max(x, 0)`) */
template <class A, class B> requires(std::is_arithmetic_v<A> && std::is_arithmetic_v<B> && !std::is_same_v<A, B>) double max(A a, B b) { return max(static_cast<double>(a), static_cast<double>(b)); }
template <class A, class B> requires(std::is_arithmetic_v<A> && std::is_arithmetic_v<B> && !std::is_same_v<A, B>) double min(A a, B b) { return min(static_cast<double>(a), static_cast<double>(b)); }
template <class... R> double max(double a, double b, double c, R... r) { return max(max(a, b), c, static_cast<double>(r)...); }
template <class... R> double min(double a, double b, double c, R... r) { return min(min(a, b), c, static_cast<double>(r)...); }

/** `x || other`: nought and what is no number give the other. */
inline double either(double x, double other) { return x != 0 && x == x ? x : other; }
/** `x | 0`, and of numbers beyond 32 bits what JavaScript keeps of them. */
inline int32_t toInt(double x) {
  if (x >= -2147483648.0 && x <= 2147483647.0) return static_cast<int32_t>(x);
  if (!std::isfinite(x)) return 0;
  const double m = std::fmod(std::trunc(x), 4294967296.0);
  return static_cast<int32_t>(static_cast<uint32_t>(static_cast<int64_t>(m)));
}
/** `x >>> 0`. */
inline uint32_t toUint(double x) { return static_cast<uint32_t>(toInt(x)); }
/** `Math.imul`. */
inline int32_t imul(int32_t a, int32_t b) { return static_cast<int32_t>(static_cast<uint32_t>(a) * static_cast<uint32_t>(b)); }

using V2 = std::array<double, 2>;
using V3 = std::array<double, 3>;
using V4 = std::array<double, 4>;
using Str = std::string;
template <class T> using List = std::vector<T>;
template <class T> using Opt = std::optional<T>;
using Floats = std::vector<float>;
using Doubles = std::vector<double>;

/** `value ?? other`. */
template <class T, class U> T orElse(const Opt<T>& v, U&& other) { return v ? *v : static_cast<T>(std::forward<U>(other)); }

namespace few {
/** How many of the arguments `A...` a callable takes, counted from the first; -1 where it takes none of these ways. */
template <class R, class F, class T, std::size_t... I> constexpr bool takes(std::index_sequence<I...>) { return std::is_invocable_r_v<R, F&, std::tuple_element_t<I, T>...>; }
template <class R, class F, class T, std::size_t N> constexpr int count() {
  if constexpr (takes<R, F, T>(std::make_index_sequence<N>{})) return static_cast<int>(N);
  else if constexpr (N > 0) return count<R, F, T, N - 1>();
  else return -1;
}
template <class R, class F, class T, std::size_t... I> R call(F& f, T&& t, std::index_sequence<I...>) { return static_cast<R>(f(std::forward<std::tuple_element_t<I, T>>(std::get<I>(t))...)); }
template <class F> inline constexpr bool maybe = false;
template <class S> inline constexpr bool maybe<std::function<S>> = true;
}  // namespace few

/** A function that is kept. As in JavaScript it may be given one that leaves the last arguments out: `[=](double k) { … }` for `(k, theta, t)`. */
template <class S> struct Fn;
template <class R, class... A> struct Fn<R(A...)> : std::function<R(A...)> {
  using Base = std::function<R(A...)>;
  using Args = std::tuple<A...>;
  Fn() = default;
  Fn(std::nullptr_t) {}
  Fn(std::nullopt_t) {}
  template <class F> requires(!std::is_base_of_v<Base, std::decay_t<F>> && !std::is_same_v<std::decay_t<F>, Base> && few::count<R, std::decay_t<F>, Args, sizeof...(A)>() >= 0)
  Fn(F&& f) : Base(wrap(std::forward<F>(f))) {}
  Fn(Base f) : Base(std::move(f)) {}
 private:
  template <class F> static Base wrap(F&& f) {
    using D = std::decay_t<F>;
    // (one that was given nothing and is handed on as another kind of function is still nothing)
    if constexpr (few::maybe<D>) if (!f) return Base();
    constexpr int n = few::count<R, D, Args, sizeof...(A)>();
    if constexpr (n == static_cast<int>(sizeof...(A))) return Base(std::forward<F>(f));
    else return Base([f = D(std::forward<F>(f))](A... a) mutable -> R { return few::call<R>(f, std::tuple<A&&...>(std::forward<A>(a)...), std::make_index_sequence<static_cast<std::size_t>(n)>{}); });
  }
};

namespace few { template <class S> inline constexpr bool maybe<Fn<S>> = true; }

/**
 * An option that is a value or a function that gives one, or was not said: `number | ((theta: number) => number)`.
 * `Of<double(double)>` takes both `0.3` and a lambda.
 */
template <class S> class Of;
template <class R, class... A> class Of<R(A...)> {
  std::variant<std::monostate, R, Fn<R(A...)>> v;
  template <class T> static constexpr bool calls = few::count<R, std::decay_t<T>, std::tuple<A...>, sizeof...(A)>() >= 0;
 public:
  Of() = default;
  Of(std::nullopt_t) {}
  template <class T> requires(!std::is_same_v<std::decay_t<T>, Of> && !calls<T> && std::is_convertible_v<T, R>)
  Of(T&& x) : v(std::in_place_index<1>, static_cast<R>(std::forward<T>(x))) {}
  template <class T> requires(!std::is_same_v<std::decay_t<T>, Of> && calls<T>)
  Of(T&& f) : v(std::in_place_index<2>, std::forward<T>(f)) {}
  /** Whether anything was said. */
  explicit operator bool() const { return v.index() != 0; }
  bool isFn() const { return v.index() == 2; }
  bool isValue() const { return v.index() == 1; }
  const R& value() const { return std::get<1>(v); }
  const Fn<R(A...)>& fn() const { return std::get<2>(v); }
  R operator()(A... a) const { return v.index() == 2 ? std::get<2>(v)(a...) : std::get<1>(v); }
  /** The value where there is one, the other where nothing was said (never for a function). */
  R orElse(R other) const { return v.index() == 1 ? std::get<1>(v) : other; }
};

/** Names and what stands under them, in the order they were given: a `Record<string, T>`. */
template <class T> struct Named : std::vector<std::pair<Str, T>> {
  using Base = std::vector<std::pair<Str, T>>;
  using Base::Base;
  T* find(std::string_view name) { for (auto& e : *this) if (e.first == name) return &e.second; return nullptr; }
  const T* find(std::string_view name) const { for (const auto& e : *this) if (e.first == name) return &e.second; return nullptr; }
  bool has(std::string_view name) const { return find(name) != nullptr; }
  /** What stands under a name, made if nothing does. */
  T& operator[](std::string_view name) { if (T* t = find(name)) return *t; this->emplace_back(Str(name), T{}); return this->back().second; }
  const T& at(std::string_view name) const { if (const T* t = find(name)) return *t; throw std::out_of_range("nothing by the name " + Str(name)); }
  /** Takes everything of the other over its own: `{ ...this, ...other }`. */
  Named& take(const Named& other) { for (const auto& [k, v] : other) (*this)[k] = v; return *this; }
};

/** What the library refuses says why: `throw new Error(...)`. */
struct Refused : std::runtime_error { using std::runtime_error::runtime_error; };

inline bool startsWith(std::string_view s, std::string_view with) { return s.substr(0, with.size()) == with; }
inline bool endsWith(std::string_view s, std::string_view with) { return s.size() >= with.size() && s.substr(s.size() - with.size()) == with; }
template <class C, class T> bool includes(const C& all, const T& one) { return std::find(std::begin(all), std::end(all), one) != std::end(all); }
template <class C> Str join(const C& all, std::string_view by = ",") { Str s; bool first = true; for (const auto& a : all) { if (!first) s += by; s += a; first = false; } return s; }

/** A number as JavaScript writes it (`String(x)`). */
Str text(double x);

}  // namespace fx
