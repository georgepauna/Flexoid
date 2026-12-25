// The maths of three.js r187 that Flexoid uses: vectors, matrices, turns, colours and what bounds things, as plain values of
// doubles. The bodies are three.js's own, operation for operation, so the numbers are the same to the last bit.
//
// A method that changes the value gives a reference to it, so calls can be put one after the other as in TypeScript
// (`Vec3 d = a.clone().sub(b);`, never `auto& d`). Beside them there are `+ - *`, which do what `add`, `sub` and
// `multiplyScalar` do.
//
// three.js is under the MIT licence, © 2010-2026 three.js authors: native/src/three/LICENSE.
#pragma once
#include "../base.h"

namespace fx {

enum class ColorSpace : uint8_t { None, SRGB, LinearSRGB };
inline constexpr ColorSpace SRGBColorSpace = ColorSpace::SRGB, LinearSRGBColorSpace = ColorSpace::LinearSRGB, NoColorSpace = ColorSpace::None;
/** The order a figure's angles are turned in. Also as `Euler::YXZ`. */
enum class EulerOrder : uint8_t { XYZ, YXZ, ZXY, ZYX, YZX, XZY };

struct Mat3;
struct Mat4;
struct Quat;
struct Euler;

namespace three {
/** three.js's own `clamp`: `fx::clamp` (core/math.h) answers otherwise where a value is no number or -0. */
inline double clamp(double value, double lo, double hi) { return max(lo, min(hi, value)); }
/** Puts numbers into a list from a place on, as `toArray(array, offset)` does: a vector that is too short grows. */
template <class A> A& put(A& array, int offset, std::initializer_list<double> values) {
  if constexpr (requires { array.resize(size_t(1)); }) if (array.size() < offset + values.size()) array.resize(offset + values.size());
  using T = std::decay_t<decltype(array[0])>;
  for (double v : values) array[offset++] = static_cast<T>(v);
  return array;
}
}  // namespace three

struct Vec2 {
  double x = 0, y = 0;
  constexpr Vec2() = default;
  constexpr explicit Vec2(double x) : x(x) {}
  constexpr Vec2(double x, double y) : x(x), y(y) {}
  template <class A> requires std::is_same_v<A, V2> constexpr explicit Vec2(const A& a) : x(a[0]), y(a[1]) {}
  Vec2& set(double x_, double y_) { x = x_, y = y_; return *this; }
  Vec2 clone() const { return *this; }
  Vec2& copy(const Vec2& v) { return *this = v; }
  Vec2& add(const Vec2& v) { x += v.x, y += v.y; return *this; }
  Vec2& sub(const Vec2& v) { x -= v.x, y -= v.y; return *this; }
  Vec2& addVectors(const Vec2& a, const Vec2& b) { return set(a.x + b.x, a.y + b.y); }
  Vec2& subVectors(const Vec2& a, const Vec2& b) { return set(a.x - b.x, a.y - b.y); }
  Vec2& multiplyScalar(double s) { x *= s, y *= s; return *this; }
  Vec2& divideScalar(double s) { return multiplyScalar(1 / s); }
  Vec2& min(const Vec2& v) { return set(fx::min(x, v.x), fx::min(y, v.y)); }
  Vec2& max(const Vec2& v) { return set(fx::max(x, v.x), fx::max(y, v.y)); }
  Vec2& floor() { return set(fx::floor(x), fx::floor(y)); }
  Vec2& round() { return set(fx::round(x), fx::round(y)); }
  double dot(const Vec2& v) const { return x * v.x + y * v.y; }
  double lengthSq() const { return x * x + y * y; }
  double length() const { return fx::sqrt(x * x + y * y); }
  Vec2& normalize() { return divideScalar(either(length(), 1)); }
  template <class A> Vec2& fromArray(const A& a, int offset = 0) { return set(a[offset], a[offset + 1]); }
  template <class A> A& toArray(A& a, int offset = 0) const { return three::put(a, offset, {x, y}); }
  V2 toArray() const { return {x, y}; }
  /** The i-th of a list with two numbers each. */
  template <class A> Vec2& fromBufferAttribute(const A& a, int i) { return fromArray(a, i * 2); }
  bool equals(const Vec2& v) const { return v.x == x && v.y == y; }
  bool operator==(const Vec2& v) const { return equals(v); }
};

struct Vec3 {
  double x = 0, y = 0, z = 0;
  constexpr Vec3() = default;
  constexpr explicit Vec3(double x) : x(x) {}
  constexpr Vec3(double x, double y, double z = 0) : x(x), y(y), z(z) {}
  template <class A> requires std::is_same_v<A, V3> constexpr explicit Vec3(const A& a) : x(a[0]), y(a[1]), z(a[2]) {}
  Vec3& set(double x_, double y_, double z_) { x = x_, y = y_, z = z_; return *this; }
  /** (as three.js: without the third, that stays as it is) */
  Vec3& set(double x_, double y_) { x = x_, y = y_; return *this; }
  Vec3& setX(double v) { x = v; return *this; }
  Vec3& setY(double v) { y = v; return *this; }
  Vec3& setZ(double v) { z = v; return *this; }
  Vec3& setComponent(int index, double value) { at(index) = value; return *this; }
  double getComponent(int index) const { return const_cast<Vec3*>(this)->at(index); }
  double& operator[](int index) { return at(index); }
  double operator[](int index) const { return getComponent(index); }
  Vec3 clone() const { return *this; }
  Vec3& copy(const Vec3& v) { return *this = v; }
  Vec3& add(const Vec3& v) { x += v.x, y += v.y, z += v.z; return *this; }
  Vec3& addScalar(double s) { x += s, y += s, z += s; return *this; }
  Vec3& addVectors(const Vec3& a, const Vec3& b) { return set(a.x + b.x, a.y + b.y, a.z + b.z); }
  Vec3& addScaledVector(const Vec3& v, double s) { x += v.x * s, y += v.y * s, z += v.z * s; return *this; }
  Vec3& sub(const Vec3& v) { x -= v.x, y -= v.y, z -= v.z; return *this; }
  Vec3& subScalar(double s) { x -= s, y -= s, z -= s; return *this; }
  Vec3& subVectors(const Vec3& a, const Vec3& b) { return set(a.x - b.x, a.y - b.y, a.z - b.z); }
  Vec3& multiply(const Vec3& v) { x *= v.x, y *= v.y, z *= v.z; return *this; }
  Vec3& multiplyScalar(double s) { x *= s, y *= s, z *= s; return *this; }
  Vec3& divide(const Vec3& v) { x /= v.x, y /= v.y, z /= v.z; return *this; }
  Vec3& divideScalar(double s) { return multiplyScalar(1 / s); }
  inline Vec3& applyMatrix3(const Mat3& m);
  inline Vec3& applyMatrix4(const Mat4& m);
  inline Vec3& applyQuaternion(const Quat& q);
  Vec3& applyAxisAngle(const Vec3& axis, double angle);
  /** By the turn of a matrix alone, and as long as 1. */
  inline Vec3& transformDirection(const Mat4& m);
  Vec3& min(const Vec3& v) { return set(fx::min(x, v.x), fx::min(y, v.y), fx::min(z, v.z)); }
  Vec3& max(const Vec3& v) { return set(fx::max(x, v.x), fx::max(y, v.y), fx::max(z, v.z)); }
  Vec3& clampScalar(double lo, double hi) { return set(three::clamp(x, lo, hi), three::clamp(y, lo, hi), three::clamp(z, lo, hi)); }
  Vec3& clampLength(double lo, double hi) { const double l = length(); return divideScalar(either(l, 1)).multiplyScalar(three::clamp(l, lo, hi)); }
  Vec3& floor() { return set(fx::floor(x), fx::floor(y), fx::floor(z)); }
  Vec3& round() { return set(fx::round(x), fx::round(y), fx::round(z)); }
  Vec3& negate() { return set(-x, -y, -z); }
  double dot(const Vec3& v) const { return x * v.x + y * v.y + z * v.z; }
  double lengthSq() const { return x * x + y * y + z * z; }
  double length() const { return fx::sqrt(x * x + y * y + z * z); }
  Vec3& normalize() { return divideScalar(either(length(), 1)); }
  Vec3& setLength(double l) { return normalize().multiplyScalar(l); }
  Vec3& lerp(const Vec3& v, double alpha) { x += (v.x - x) * alpha, y += (v.y - y) * alpha, z += (v.z - z) * alpha; return *this; }
  Vec3& lerpVectors(const Vec3& a, const Vec3& b, double alpha) { return set(a.x + (b.x - a.x) * alpha, a.y + (b.y - a.y) * alpha, a.z + (b.z - a.z) * alpha); }
  Vec3& cross(const Vec3& v) { return crossVectors(*this, v); }
  Vec3& crossVectors(const Vec3& a, const Vec3& b) { return set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
  double angleTo(const Vec3& v) const;
  double distanceTo(const Vec3& v) const { return fx::sqrt(distanceToSquared(v)); }
  double distanceToSquared(const Vec3& v) const { const double dx = x - v.x, dy = y - v.y, dz = z - v.z; return dx * dx + dy * dy + dz * dz; }
  inline Vec3& setFromMatrixPosition(const Mat4& m);
  inline Vec3& setFromMatrixColumn(const Mat4& m, int index);
  bool equals(const Vec3& v) const { return v.x == x && v.y == y && v.z == z; }
  bool operator==(const Vec3& v) const { return equals(v); }
  template <class A> Vec3& fromArray(const A& a, int offset = 0) { return set(a[offset], a[offset + 1], a[offset + 2]); }
  template <class A> A& toArray(A& a, int offset = 0) const { return three::put(a, offset, {x, y, z}); }
  V3 toArray() const { return {x, y, z}; }
  /** The i-th of a list with three numbers each. */
  template <class A> Vec3& fromBufferAttribute(const A& a, int i) { return fromArray(a, i * 3); }

 private:
  double& at(int index) {
    if (index == 0) return x;
    if (index == 1) return y;
    if (index == 2) return z;
    throw Refused("THREE.Vector3: index is out of range: " + std::to_string(index));
  }
};

struct Vec4 {
  double x = 0, y = 0, z = 0, w = 1;
  constexpr Vec4() = default;
  constexpr Vec4(double x, double y, double z = 0, double w = 1) : x(x), y(y), z(z), w(w) {}
  Vec4& set(double x_, double y_, double z_, double w_) { x = x_, y = y_, z = z_, w = w_; return *this; }
  Vec4 clone() const { return *this; }
  Vec4& copy(const Vec4& v) { return *this = v; }
  Vec4& copy(const Vec3& v) { return set(v.x, v.y, v.z, 1); }
  Vec4& addVectors(const Vec4& a, const Vec4& b) { return set(a.x + b.x, a.y + b.y, a.z + b.z, a.w + b.w); }
  Vec4& subVectors(const Vec4& a, const Vec4& b) { return set(a.x - b.x, a.y - b.y, a.z - b.z, a.w - b.w); }
  Vec4& multiplyScalar(double s) { x *= s, y *= s, z *= s, w *= s; return *this; }
  Vec4& divideScalar(double s) { return multiplyScalar(1 / s); }
  inline Vec4& applyMatrix4(const Mat4& m);
  Vec4& min(const Vec4& v) { return set(fx::min(x, v.x), fx::min(y, v.y), fx::min(z, v.z), fx::min(w, v.w)); }
  Vec4& max(const Vec4& v) { return set(fx::max(x, v.x), fx::max(y, v.y), fx::max(z, v.z), fx::max(w, v.w)); }
  Vec4& floor() { return set(fx::floor(x), fx::floor(y), fx::floor(z), fx::floor(w)); }
  Vec4& round() { return set(fx::round(x), fx::round(y), fx::round(z), fx::round(w)); }
  double dot(const Vec4& v) const { return x * v.x + y * v.y + z * v.z + w * v.w; }
  double lengthSq() const { return x * x + y * y + z * z + w * w; }
  double length() const { return fx::sqrt(x * x + y * y + z * z + w * w); }
  Vec4& normalize() { return divideScalar(either(length(), 1)); }
  template <class A> Vec4& fromArray(const A& a, int offset = 0) { return set(a[offset], a[offset + 1], a[offset + 2], a[offset + 3]); }
  template <class A> A& toArray(A& a, int offset = 0) const { return three::put(a, offset, {x, y, z, w}); }
  /** The i-th of a list with four numbers each. */
  template <class A> Vec4& fromBufferAttribute(const A& a, int i) { return fromArray(a, i * 4); }
};

/** Column by column, as three.js keeps it; `set` takes it row by row. */
struct Mat3 {
  std::array<double, 9> elements{1, 0, 0, 0, 1, 0, 0, 0, 1};
  constexpr Mat3() = default;
  Mat3(double n11, double n12, double n13, double n21, double n22, double n23, double n31, double n32, double n33) { set(n11, n12, n13, n21, n22, n23, n31, n32, n33); }
  Mat3& set(double n11, double n12, double n13, double n21, double n22, double n23, double n31, double n32, double n33) { elements = {n11, n21, n31, n12, n22, n32, n13, n23, n33}; return *this; }
  Mat3& identity() { return *this = Mat3(); }
  Mat3 clone() const { return *this; }
  Mat3& copy(const Mat3& m) { return *this = m; }
  inline Mat3& setFromMatrix4(const Mat4& m);
  Mat3& multiplyScalar(double s) { for (double& e : elements) e *= s; return *this; }
  double determinant() const;
  Mat3& invert();
  Mat3& transpose();
  /** What normals are turned by where places are turned by the matrix. */
  Mat3& getNormalMatrix(const Mat4& m) { return setFromMatrix4(m).invert().transpose(); }
  template <class A> Mat3& fromArray(const A& a, int offset = 0) { for (int i = 0; i < 9; i++) elements[i] = a[i + offset]; return *this; }
};

/** Column by column, as three.js keeps it; `set` takes it row by row. */
struct Mat4 {
  std::array<double, 16> elements{1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1};
  constexpr Mat4() = default;
  Mat4(double n11, double n12, double n13, double n14, double n21, double n22, double n23, double n24, double n31, double n32, double n33, double n34, double n41, double n42, double n43, double n44) { set(n11, n12, n13, n14, n21, n22, n23, n24, n31, n32, n33, n34, n41, n42, n43, n44); }
  Mat4& set(double n11, double n12, double n13, double n14, double n21, double n22, double n23, double n24, double n31, double n32, double n33, double n34, double n41, double n42, double n43, double n44) {
    elements = {n11, n21, n31, n41, n12, n22, n32, n42, n13, n23, n33, n43, n14, n24, n34, n44};
    return *this;
  }
  Mat4& identity() { return *this = Mat4(); }
  Mat4 clone() const { return *this; }
  Mat4& copy(const Mat4& m) { return *this = m; }
  Mat4& makeBasis(const Vec3& x, const Vec3& y, const Vec3& z) { return set(x.x, y.x, z.x, 0, x.y, y.y, z.y, 0, x.z, y.z, z.z, 0, 0, 0, 0, 1); }
  Mat4& extractRotation(const Mat4& m);
  Mat4& makeRotationFromEuler(const Euler& euler);
  inline Mat4& makeRotationFromQuaternion(const Quat& q);
  /** Its turn alone: the rest stays. */
  Mat4& lookAt(const Vec3& eye, const Vec3& target, const Vec3& up);
  Mat4& multiply(const Mat4& m) { return multiplyMatrices(*this, m); }
  Mat4& premultiply(const Mat4& m) { return multiplyMatrices(m, *this); }
  Mat4& multiplyMatrices(const Mat4& a, const Mat4& b);
  Mat4& multiplyScalar(double s) { for (double& e : elements) e *= s; return *this; }
  double determinant() const;
  double determinantAffine() const;
  Mat4& transpose();
  Mat4& setPosition(const Vec3& v) { return setPosition(v.x, v.y, v.z); }
  Mat4& setPosition(double x, double y, double z) { elements[12] = x, elements[13] = y, elements[14] = z; return *this; }
  Mat4& invert();
  Mat4& scale(const Vec3& v);
  double getMaxScaleOnAxis() const;
  Mat4& makeTranslation(const Vec3& v) { return makeTranslation(v.x, v.y, v.z); }
  Mat4& makeTranslation(double x, double y, double z) { return set(1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1); }
  Mat4& makeRotationX(double theta) { const double c = cos(theta), s = sin(theta); return set(1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1); }
  Mat4& makeRotationY(double theta) { const double c = cos(theta), s = sin(theta); return set(c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1); }
  Mat4& makeRotationZ(double theta) { const double c = cos(theta), s = sin(theta); return set(c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); }
  Mat4& makeScale(double x, double y, double z) { return set(x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1); }
  Mat4& compose(const Vec3& position, const Quat& quaternion, const Vec3& scale);
  /** Into a place, a turn and a scale; those are what is changed. */
  const Mat4& decompose(Vec3& position, Quat& quaternion, Vec3& scale) const;
  bool equals(const Mat4& m) const { for (int i = 0; i < 16; i++) if (elements[i] != m.elements[i]) return false; return true; }
  bool operator==(const Mat4& m) const { return equals(m); }
  template <class A> Mat4& fromArray(const A& a, int offset = 0) { for (int i = 0; i < 16; i++) elements[i] = a[i + offset]; return *this; }
  template <class A> A& toArray(A& a, int offset = 0) const {
    if constexpr (requires { a.resize(size_t(1)); }) if (a.size() < size_t(offset) + 16) a.resize(offset + 16);
    using T = std::decay_t<decltype(a[0])>;
    for (int i = 0; i < 16; i++) a[offset + i] = static_cast<T>(elements[i]);
    return a;
  }
  std::array<double, 16> toArray() const { return elements; }
};

struct Quat {
  double x = 0, y = 0, z = 0, w = 1;
  constexpr Quat() = default;
  constexpr Quat(double x, double y, double z = 0, double w = 1) : x(x), y(y), z(z), w(w) {}
  template <class A> requires std::is_same_v<A, V4> constexpr explicit Quat(const A& a) : x(a[0]), y(a[1]), z(a[2]), w(a[3]) {}
  Quat& set(double x_, double y_, double z_, double w_) { x = x_, y = y_, z = z_, w = w_; return *this; }
  Quat clone() const { return *this; }
  Quat& copy(const Quat& q) { return *this = q; }
  Quat& setFromEuler(const Euler& euler);
  Quat& setFromAxisAngle(const Vec3& axis, double angle) { const double half = angle / 2, s = sin(half); return set(axis.x * s, axis.y * s, axis.z * s, cos(half)); }
  Quat& setFromRotationMatrix(const Mat4& m);
  Quat& setFromUnitVectors(const Vec3& from, const Vec3& to);
  double angleTo(const Quat& q) const { return 2 * acos(fx::abs(three::clamp(dot(q), -1, 1))); }
  Quat& rotateTowards(const Quat& q, double step);
  Quat& identity() { return set(0, 0, 0, 1); }
  Quat& invert() { return conjugate(); }
  Quat& conjugate() { return set(-x, -y, -z, w); }
  double dot(const Quat& q) const { return x * q.x + y * q.y + z * q.z + w * q.w; }
  double lengthSq() const { return x * x + y * y + z * z + w * w; }
  double length() const { return fx::sqrt(x * x + y * y + z * z + w * w); }
  Quat& normalize() { double l = length(); if (l == 0) return identity(); l = 1 / l; return set(x * l, y * l, z * l, w * l); }
  Quat& multiply(const Quat& q) { return multiplyQuaternions(*this, q); }
  Quat& premultiply(const Quat& q) { return multiplyQuaternions(q, *this); }
  Quat& multiplyQuaternions(const Quat& a, const Quat& b) {
    return set(a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y, a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
      a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z);
  }
  Quat& slerp(const Quat& to, double t);
  Quat& slerpQuaternions(const Quat& a, const Quat& b, double t) { return copy(a).slerp(b, t); }
  bool equals(const Quat& q) const { return q.x == x && q.y == y && q.z == z && q.w == w; }
  bool operator==(const Quat& q) const { return equals(q); }
  template <class A> Quat& fromArray(const A& a, int offset = 0) { return set(a[offset], a[offset + 1], a[offset + 2], a[offset + 3]); }
  template <class A> A& toArray(A& a, int offset = 0) const { return three::put(a, offset, {x, y, z, w}); }
  V4 toArray() const { return {x, y, z, w}; }
  /** The i-th of a list with four numbers each. */
  template <class A> Quat& fromBufferAttribute(const A& a, int i) { return fromArray(a, i * 4); }
  /** From one turn in a list towards another, into a third. */
  template <class D, class A, class B> static void slerpFlat(D& dst, int dstOffset, const A& src0, int srcOffset0, const B& src1, int srcOffset1, double t) {
    Quat q; slerpBetween(q, Quat().fromArray(src0, srcOffset0), Quat().fromArray(src1, srcOffset1), t);
    q.toArray(dst, dstOffset);
  }

 private:
  static void slerpBetween(Quat& dst, Quat a, Quat b, double t);
};

struct Euler {
  using enum EulerOrder;
  double x = 0, y = 0, z = 0;
  EulerOrder order = EulerOrder::XYZ;
  constexpr Euler() = default;
  constexpr explicit Euler(double x) : x(x) {}
  constexpr Euler(double x, double y, double z = 0, EulerOrder order = EulerOrder::XYZ) : x(x), y(y), z(z), order(order) {}
  Euler& set(double x_, double y_, double z_) { x = x_, y = y_, z = z_; return *this; }
  Euler& set(double x_, double y_, double z_, EulerOrder o) { order = o; return set(x_, y_, z_); }
  Euler clone() const { return *this; }
  Euler& copy(const Euler& e) { return *this = e; }
  Euler& setFromRotationMatrix(const Mat4& m) { return setFromRotationMatrix(m, order); }
  Euler& setFromRotationMatrix(const Mat4& m, EulerOrder o);
  Euler& setFromQuaternion(const Quat& q) { return setFromQuaternion(q, order); }
  Euler& setFromQuaternion(const Quat& q, EulerOrder o) { return setFromRotationMatrix(Mat4().makeRotationFromQuaternion(q), o); }
};

struct HSL { double h = 0, s = 0, l = 0; };

/** Red, green and blue as light adds up (linear), 0 to 1. A name or a number is read as sRGB, as three.js does. */
struct Color {
  double r = 1, g = 1, b = 1;
  constexpr Color() = default;
  constexpr Color(double r, double g, double b) : r(r), g(g), b(b) {}
  Color(const Str& style) { setStyle(style); }
  Color(std::string_view style) { setStyle(style); }
  Color(const char* style) { setStyle(style); }
  template <class N> requires std::is_arithmetic_v<N> explicit Color(N hex) { setHex(static_cast<double>(hex)); }
  Color& set(const Color& c) { return *this = c; }
  Color& set(std::string_view style) { return setStyle(style); }
  Color& set(const Str& style) { return setStyle(style); }
  Color& set(const char* style) { return setStyle(style); }
  template <class N> requires std::is_arithmetic_v<N> Color& set(N hex) { return setHex(static_cast<double>(hex)); }
  Color& set(double r_, double g_, double b_) { return setRGB(r_, g_, b_); }
  Color& setHex(double hex, ColorSpace space = SRGBColorSpace);
  Color& setRGB(double r_, double g_, double b_, ColorSpace space = LinearSRGBColorSpace) { r = r_, g = g_, b = b_; return space == SRGBColorSpace ? toWorking() : *this; }
  Color& setHSL(double h, double s, double l, ColorSpace space = LinearSRGBColorSpace);
  Color& setStyle(std::string_view style, ColorSpace space = SRGBColorSpace);
  Color& setColorName(std::string_view style, ColorSpace space = SRGBColorSpace);
  Color& toWorking();
  Color clone() const { return *this; }
  Color& copy(const Color& c) { return *this = c; }
  Color& copyLinearToSRGB(const Color& c);
  Color& convertLinearToSRGB() { return copyLinearToSRGB(*this); }
  int getHex(ColorSpace space = SRGBColorSpace) const;
  Str getHexString(ColorSpace space = SRGBColorSpace) const;
  HSL& getHSL(HSL& target, ColorSpace space = LinearSRGBColorSpace) const;
  HSL getHSL(ColorSpace space = LinearSRGBColorSpace) const { HSL h; return getHSL(h, space); }
  Color& multiplyScalar(double s) { r *= s, g *= s, b *= s; return *this; }
  Color& lerp(const Color& c, double alpha) { r += (c.r - r) * alpha, g += (c.g - g) * alpha, b += (c.b - b) * alpha; return *this; }
  bool equals(const Color& c) const { return c.r == r && c.g == g && c.b == b; }
  bool operator==(const Color& c) const { return equals(c); }
  template <class A> Color& fromArray(const A& a, int offset = 0) { r = a[offset], g = a[offset + 1], b = a[offset + 2]; return *this; }
  template <class A> A& toArray(A& a, int offset = 0) const { return three::put(a, offset, {r, g, b}); }
  V3 toArray() const { return {r, g, b}; }
  template <class A> Color& fromBufferAttribute(const A& a, int i) { return fromArray(a, i * 3); }
};

struct Sphere {
  Vec3 center;
  double radius = -1;
  Sphere& set(const Vec3& c, double r) { center = c, radius = r; return *this; }
  Sphere clone() const { return *this; }
  Sphere& copy(const Sphere& s) { return *this = s; }
  Sphere& applyMatrix4(const Mat4& m) { center.applyMatrix4(m), radius = radius * m.getMaxScaleOnAxis(); return *this; }
};

struct Box3 {
  Vec3 min{INF, INF, INF}, max{-INF, -INF, -INF};
  Box3& set(const Vec3& lo, const Vec3& hi) { min = lo, max = hi; return *this; }
  /** Around every place of a list with three numbers each. */
  template <class A> Box3& setFromBufferAttribute(const A& a) { makeEmpty(); for (int i = 0, n = int(a.size() / 3); i < n; i++) expandByPoint(Vec3().fromArray(a, i * 3)); return *this; }
  Box3& setFromPoints(const List<Vec3>& points) { makeEmpty(); for (const Vec3& p : points) expandByPoint(p); return *this; }
  Box3 clone() const { return *this; }
  Box3& copy(const Box3& b) { return *this = b; }
  Box3& makeEmpty() { return *this = Box3(); }
  bool isEmpty() const { return max.x < min.x || max.y < min.y || max.z < min.z; }
  Vec3 getCenter() const { return isEmpty() ? Vec3() : Vec3().addVectors(min, max).multiplyScalar(0.5); }
  Vec3& getCenter(Vec3& target) const { return target = getCenter(); }
  Vec3 getSize() const { return isEmpty() ? Vec3() : Vec3().subVectors(max, min); }
  Vec3& getSize(Vec3& target) const { return target = getSize(); }
  Box3& expandByPoint(const Vec3& p) { min.min(p), max.max(p); return *this; }
  Box3& union_(const Box3& b) { min.min(b.min), max.max(b.max); return *this; }
  Box3& applyMatrix4(const Mat4& m);
};

inline Vec2 operator+(const Vec2& a, const Vec2& b) { return {a.x + b.x, a.y + b.y}; }
inline Vec2 operator-(const Vec2& a, const Vec2& b) { return {a.x - b.x, a.y - b.y}; }
inline Vec2 operator*(const Vec2& a, double s) { return {a.x * s, a.y * s}; }
inline Vec3 operator+(const Vec3& a, const Vec3& b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline Vec3 operator-(const Vec3& a, const Vec3& b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline Vec3 operator-(const Vec3& a) { return {-a.x, -a.y, -a.z}; }
inline Vec3 operator*(const Vec3& a, double s) { return {a.x * s, a.y * s, a.z * s}; }
inline Vec3 operator*(double s, const Vec3& a) { return a * s; }
inline Vec3& operator+=(Vec3& a, const Vec3& b) { return a.add(b); }
inline Vec3& operator-=(Vec3& a, const Vec3& b) { return a.sub(b); }
inline Vec3& operator*=(Vec3& a, double s) { return a.multiplyScalar(s); }
/** The second, then the first: `a.clone().multiply(b)`. */
inline Quat operator*(const Quat& a, const Quat& b) { return Quat().multiplyQuaternions(a, b); }
inline Mat4 operator*(const Mat4& a, const Mat4& b) { return Mat4().multiplyMatrices(a, b); }

inline Vec3& Vec3::applyMatrix3(const Mat3& m) {
  const auto& e = m.elements;
  return set(e[0] * x + e[3] * y + e[6] * z, e[1] * x + e[4] * y + e[7] * z, e[2] * x + e[5] * y + e[8] * z);
}
inline Vec3& Vec3::applyMatrix4(const Mat4& m) {
  const auto& e = m.elements;
  const double w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
  return set((e[0] * x + e[4] * y + e[8] * z + e[12]) * w, (e[1] * x + e[5] * y + e[9] * z + e[13]) * w, (e[2] * x + e[6] * y + e[10] * z + e[14]) * w);
}
inline Vec3& Vec3::applyQuaternion(const Quat& q) {
  const double tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x);
  return set(x + q.w * tx + q.y * tz - q.z * ty, y + q.w * ty + q.z * tx - q.x * tz, z + q.w * tz + q.x * ty - q.y * tx);
}
inline Vec3& Vec3::transformDirection(const Mat4& m) {
  const auto& e = m.elements;
  return set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z).normalize();
}
inline Vec3& Vec3::setFromMatrixPosition(const Mat4& m) { return fromArray(m.elements, 12); }
inline Vec3& Vec3::setFromMatrixColumn(const Mat4& m, int index) { return fromArray(m.elements, index * 4); }
inline Vec4& Vec4::applyMatrix4(const Mat4& m) {
  const auto& e = m.elements;
  return set(e[0] * x + e[4] * y + e[8] * z + e[12] * w, e[1] * x + e[5] * y + e[9] * z + e[13] * w, e[2] * x + e[6] * y + e[10] * z + e[14] * w, e[3] * x + e[7] * y + e[11] * z + e[15] * w);
}
inline Mat3& Mat3::setFromMatrix4(const Mat4& m) { const auto& e = m.elements; return set(e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]); }
inline Mat4& Mat4::makeRotationFromQuaternion(const Quat& q) { return compose(Vec3(0, 0, 0), q, Vec3(1, 1, 1)); }

}  // namespace fx
