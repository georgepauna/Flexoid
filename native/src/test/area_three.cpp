// What native/src/three took over from three.js against three.js itself: every method of its vectors, matrices, turns and
// colours, what a geometry works out, the solids and curves, the tree of objects and the mixer. Node's half, line for line the
// same but with three.js, is native/test/three.ts: there it says what is not held against each other. A method that is new in
// native/src/three belongs here too.
//   python native/port.py check three --match '^Vector' --as NAME --jobs 2      (`dump`: and the first number that differs)
#include "../random.h"
#include "../three/mixer.h"
#include "../three/scene.h"
#include "../three/shapes.h"
#include "notes.h"

namespace fx::test {

namespace {
constexpr int TIMES = 300;
constexpr EulerOrder ORDERS[] = {Euler::XYZ, Euler::YXZ, Euler::ZXY, Euler::ZYX, Euler::YZX, Euler::XZY};
const List<Str> STYLES = {"#8af", "rgb(12, 200, 34)", "rgb(12%, 20%, 34.5%)", "hsl(210, 40%, 55%)", "teal", "#FFffFF", "rgba(300, 20, 5, 0.5)", "hsla(-30, 120%, 5%, .2)", "RebeccaPurple", "", "rgb(1, 2)", "hsl(48.5, 0%, 30%)"};

// (each number is drawn in a line of its own or inside braces, where they come one after the other)
double around0(Rng& r) { return (r() - 0.5) * 4; }
Vec3 vec(Rng& r) { return Vec3{around0(r), around0(r), around0(r)}; }
Quat turned(Rng& r) { const Vec3 about = vec(r).normalize(); return Quat().setFromAxisAngle(about, (r() - 0.5) * 6); }
Vec3 sized(Rng& r) { return Vec3{0.5 + r(), 0.5 + r(), 0.5 + r()}; }
Mat4 placed(Rng& r) { const Vec3 at = vec(r); const Quat q = turned(r); const Vec3 s = sized(r); return Mat4().compose(at, q, s); }
Box3 boxed(Rng& r) { const Vec3 a = vec(r), b = vec(r); return Box3().set(a.clone().min(b), a.clone().max(b)); }
template <class L> L numbers(size_t n, const Fn<double()>& one) { L all; for (size_t i = 0; i < n; i++) all.push_back(typename L::value_type(one())); return all; }

/** What a method is tried on, the `i`-th time: one of each kind or more, drawn in this order. */
struct Draws {
  int i;
  Rng r;
  double n() { return around0(r); }
  Vec2 a2{n(), n()}, b2{n(), n()};
  Vec3 a = vec(r), b = vec(r), c = vec(r), u = vec(r).normalize(), w = vec(r).normalize();
  Vec4 a4{n(), n(), n(), n()}, b4{n(), n(), n(), n()};
  Mat3 m3 = Mat3().fromArray(numbers<Doubles>(9, [&] { return n(); }));
  Mat4 any = Mat4().fromArray(numbers<Doubles>(16, [&] { return n(); })), m = placed(r), o = placed(r);
  Quat q = turned(r), p = turned(r);
  Mat4 turn;
  Euler e{n(), n(), n(), ORDERS[i % 6]};
  Color k{r(), r(), r()}, l{r(), r(), r()};
  Sphere ball{vec(r), r()};
  Box3 box = boxed(r), other = boxed(r);
  double x = n(), y = n(), z = n(), part = r();
  int at = int(floor(r() * 3));
  double hex = floor(r() * 0x1000000);
  Doubles list = numbers<Doubles>(60, [&] { return n(); });
  Floats floats = numbers<Floats>(60, [&] { return n(); });
  List<Vec3> points{vec(r), vec(r), vec(r)};
  const Str& style() const { return STYLES[size_t(i) % STYLES.size()]; }

  explicit Draws(int i) : i(i), r(rng(i * 7919 + 13)) {
    // of sixteen each is odd in a way of its own: nothing at all, twice the same, just the other way round, flat, grey, straight up
    switch (i % 16) {
      case 0: a.set(0, 0, 0), a2.set(0, 0), a4.set(0, 0, 0, 0), q.set(0, 0, 0, 0); break;
      case 1: b = a, p = q, w = u, b2 = a2, l = k, o = m; break;
      case 2: w = -u, p.set(-q.x, -q.y, -q.z, -q.w); break;
      case 3: m.scale({1, 0, 1}), m3.multiplyScalar(0), any.multiplyScalar(0); break;
      case 4: box.makeEmpty(); break;
      case 5: k.setRGB(part, part, part); break;
      case 6: k.setRGB(x, y, z); break;
      case 7: p.set(q.x + 1e-5, q.y, q.z, q.w); break;
      case 8: m.scale({-1, 1, 1}); break;
      case 9: c = b; break;
      case 10: u.set(0, i % 32 == 10 ? 1 : 0, i % 32 == 10 ? 0 : 1), c = b.clone().addScaledVector(u, 2); break;
      case 14: q.set(i % 3 == 0 ? 1 : 0, i % 3 == 1 ? 1 : 0, i % 3 == 2 ? 1 : 0, 0); break;
    }
    // (a quarter turn about one axis, where two of three angles do the same)
    if (i % 16 == 11) turn.makeRotationX(PI / 2);
    else if (i % 16 == 12) turn.makeRotationY(PI / 2);
    else if (i % 16 == 13) turn.makeRotationZ(-PI / 2);
    else turn.makeRotationFromQuaternion(q);
  }
  Draws(const Draws&) = delete;
};
using D = Draws;

Log& operator<<(Log& log, const Euler& e) { return log << e.x << e.y << e.z << std::array{"XYZ", "YXZ", "ZXY", "ZYX", "YZX", "XZY"}[size_t(e.order)]; }
/** The methods of a class, one after the other: each is tried so many times, always on things drawn anew. */
struct Tries {
  Notes& to;
  template <class F> const Tries& operator()(const char* key, F&& f) const {
    Log log;
    for (int i = 0; i < TIMES; i++) { D d(i); const auto what = f(d); log << what; }
    return to.say(key, log), *this;
  }
};
Job methods(const Str& name, Fn<void(const Tries&)> all) { return job(name, [=](Notes& to) { all(Tries{to}); }); }

// ---- numbers ---------------------------------------------------------------------------------------------------------------
void vector2(const Tries& to) {
  to("make", [](D& d) { return Vec2(d.x, d.y); })("set", [](D& d) { return d.a2.set(d.x, d.y); })("clone", [](D& d) { return d.a2.clone(); })("copy", [](D& d) { return d.a2.copy(d.b2); })
    ("add", [](D& d) { return d.a2.add(d.b2); })("sub", [](D& d) { return d.a2.sub(d.b2); })("addVectors", [](D& d) { return d.a2.addVectors(d.b2, Vec2(d.x, d.y)); })("subVectors", [](D& d) { return d.a2.subVectors(d.b2, Vec2(d.x, d.y)); })
    ("multiplyScalar", [](D& d) { return d.a2.multiplyScalar(d.x); })("divideScalar", [](D& d) { return d.a2.divideScalar(d.x); })("min", [](D& d) { return d.a2.min(d.b2); })("max", [](D& d) { return d.a2.max(d.b2); })
    ("floor", [](D& d) { return d.a2.floor(); })("round", [](D& d) { return d.a2.round(); })("dot", [](D& d) { return d.a2.dot(d.b2); })("lengthSq", [](D& d) { return d.a2.lengthSq(); })("length", [](D& d) { return d.a2.length(); })
    ("normalize", [](D& d) { return d.a2.normalize(); })("fromArray", [](D& d) { return d.a2.fromArray(d.list, 5); })("toArray", [](D& d) { return d.a2.toArray(d.list, 5); })("toArray.new", [](D& d) { return d.a2.toArray(); })
    ("toArray.grows", [](D& d) { Doubles none; return d.a2.toArray(none, 0); })("fromBufferAttribute", [](D& d) { return d.a2.fromBufferAttribute(d.floats, d.at); })("equals", [](D& d) { return d.a2.equals(d.b2) && d.a2 == d.b2; })
    ("plus", [](D& d) { return d.a2 + d.b2; })("minus", [](D& d) { return d.a2 - d.b2; })("times", [](D& d) { return d.a2 * d.x; });
}
void vector3(const Tries& to) {
  to("make", [](D& d) { return Vec3(d.x, d.y); })("set", [](D& d) { return d.a.set(d.x, d.y, d.z); })("setX", [](D& d) { return d.a.setX(d.x); })("setY", [](D& d) { return d.a.setY(d.x); })("setZ", [](D& d) { return d.a.setZ(d.x); })
    ("setComponent", [](D& d) { return d.a.setComponent(d.at, d.x); })("getComponent", [](D& d) { return d.a.getComponent(d.at); })("refused", [](D& d) { return refusal([&] { d.a.getComponent(3 + d.at); }); })
    ("clone", [](D& d) { return d.a.clone(); })("copy", [](D& d) { return d.a.copy(d.b); })("add", [](D& d) { return d.a.add(d.b); })("addScalar", [](D& d) { return d.a.addScalar(d.x); })("addVectors", [](D& d) { return d.a.addVectors(d.b, d.c); })
    ("addScaledVector", [](D& d) { return d.a.addScaledVector(d.b, d.x); })("sub", [](D& d) { return d.a.sub(d.b); })("subScalar", [](D& d) { return d.a.subScalar(d.x); })("subVectors", [](D& d) { return d.a.subVectors(d.b, d.c); })
    ("multiply", [](D& d) { return d.a.multiply(d.b); })("multiplyScalar", [](D& d) { return d.a.multiplyScalar(d.x); })("divide", [](D& d) { return d.a.divide(d.b); })("divideScalar", [](D& d) { return d.a.divideScalar(d.x); })
    ("applyMatrix3", [](D& d) { return d.a.applyMatrix3(d.m3); })("applyMatrix4", [](D& d) { return d.a.applyMatrix4(d.m); })("applyMatrix4.any", [](D& d) { return d.a.applyMatrix4(d.any); })("applyQuaternion", [](D& d) { return d.a.applyQuaternion(d.q); })
    ("applyAxisAngle", [](D& d) { return d.a.applyAxisAngle(d.u, d.x); })("transformDirection", [](D& d) { return d.a.transformDirection(d.m); })("min", [](D& d) { return d.a.min(d.b); })("max", [](D& d) { return d.a.max(d.b); })
    ("clampScalar", [](D& d) { return d.a.clampScalar(-0.7, 0.91); })("clampLength", [](D& d) { return d.a.clampLength(0.1, 0.9); })("floor", [](D& d) { return d.a.floor(); })("round", [](D& d) { return d.a.round(); })("negate", [](D& d) { return d.a.negate(); })
    ("dot", [](D& d) { return d.a.dot(d.b); })("lengthSq", [](D& d) { return d.a.lengthSq(); })("length", [](D& d) { return d.a.length(); })("normalize", [](D& d) { return d.a.normalize(); })("setLength", [](D& d) { return d.a.setLength(d.x); })
    ("lerp", [](D& d) { return d.a.lerp(d.b, d.part); })("lerpVectors", [](D& d) { return d.a.lerpVectors(d.b, d.c, d.part); })("cross", [](D& d) { return d.a.cross(d.b); })("crossVectors", [](D& d) { return d.a.crossVectors(d.b, d.c); })
    ("angleTo", [](D& d) { return d.a.angleTo(d.b); })("distanceTo", [](D& d) { return d.a.distanceTo(d.b); })("distanceToSquared", [](D& d) { return d.a.distanceToSquared(d.b); })
    ("setFromMatrixPosition", [](D& d) { return d.a.setFromMatrixPosition(d.m); })("setFromMatrixColumn", [](D& d) { return d.a.setFromMatrixColumn(d.m, d.at); })("equals", [](D& d) { return d.a.equals(d.b) && d.a == d.b; })
    ("fromArray", [](D& d) { return d.a.fromArray(d.list, 7); })("fromArray.floats", [](D& d) { return d.a.fromArray(d.floats, 7); })("toArray", [](D& d) { return d.a.toArray(d.list, 7); })("toArray.new", [](D& d) { return d.a.toArray(); })
    ("toArray.floats", [](D& d) { return d.a.toArray(d.floats, 7); })("fromBufferAttribute", [](D& d) { return d.a.fromBufferAttribute(d.floats, d.at); })
    ("plus", [](D& d) { return d.a + d.b; })("minus", [](D& d) { return d.a - d.b; })("less", [](D& d) { return -d.a; })("times", [](D& d) { return d.a * d.x; });
}
void vector4(const Tries& to) {
  to("make", [](D& d) { return Vec4(d.x, d.y); })("set", [](D& d) { return d.a4.set(d.x, d.y, d.z, d.part); })("clone", [](D& d) { return d.a4.clone(); })("copy", [](D& d) { return d.a4.copy(d.b4); })("copy.three", [](D& d) { return d.a4.copy(d.a); })
    ("addVectors", [](D& d) { return d.a4.addVectors(d.b4, d.a4); })("subVectors", [](D& d) { return d.a4.subVectors(d.b4, d.a4); })("multiplyScalar", [](D& d) { return d.a4.multiplyScalar(d.x); })("divideScalar", [](D& d) { return d.a4.divideScalar(d.x); })
    ("applyMatrix4", [](D& d) { return d.a4.applyMatrix4(d.any); })("min", [](D& d) { return d.a4.min(d.b4); })("max", [](D& d) { return d.a4.max(d.b4); })("floor", [](D& d) { return d.a4.floor(); })("round", [](D& d) { return d.a4.round(); })
    ("dot", [](D& d) { return d.a4.dot(d.b4); })("lengthSq", [](D& d) { return d.a4.lengthSq(); })("length", [](D& d) { return d.a4.length(); })("normalize", [](D& d) { return d.a4.normalize(); })
    ("fromArray", [](D& d) { return d.a4.fromArray(d.list, 9); })("toArray", [](D& d) { return d.a4.toArray(d.list, 9); })("fromBufferAttribute", [](D& d) { return d.a4.fromBufferAttribute(d.floats, d.at); });
}
void matrix3(const Tries& to) {
  to("make", [](D&) { return Mat3(); })("set", [](D& d) { const Doubles& l = d.list; return d.m3.set(l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7], l[8]); })("identity", [](D& d) { return d.m3.identity(); })("clone", [](D& d) { return d.m3.clone(); })
    ("copy", [](D& d) { return d.m3.copy(Mat3().fromArray(d.list)); })("setFromMatrix4", [](D& d) { return d.m3.setFromMatrix4(d.any); })("multiplyScalar", [](D& d) { return d.m3.multiplyScalar(d.x); })
    ("determinant", [](D& d) { return d.m3.determinant(); })("invert", [](D& d) { return d.m3.invert(); })("transpose", [](D& d) { return d.m3.transpose(); })("getNormalMatrix", [](D& d) { return d.m3.getNormalMatrix(d.m); })
    ("fromArray", [](D& d) { return d.m3.fromArray(d.list, 11); });
}
struct Parted { Vec3 at; Quat turn; Vec3 size; };
Log& operator<<(Log& log, const Parted& p) { return log << p.at << p.turn << p.size; }
void matrix4(const Tries& to) {
  to("make", [](D&) { return Mat4(); })("set", [](D& d) { const Doubles& l = d.list; return d.m.set(l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7], l[8], l[9], l[10], l[11], l[12], l[13], l[14], l[15]); })
    ("identity", [](D& d) { return d.m.identity(); })("clone", [](D& d) { return d.m.clone(); })("copy", [](D& d) { return d.m.copy(d.any); })("makeBasis", [](D& d) { return d.m.makeBasis(d.a, d.b, d.c); })
    ("extractRotation", [](D& d) { return d.o.extractRotation(d.m); })("makeRotationFromEuler", [](D& d) { return d.m.makeRotationFromEuler(d.e); })("makeRotationFromQuaternion", [](D& d) { return d.m.makeRotationFromQuaternion(d.q); })
    ("lookAt", [](D& d) { return d.m.lookAt(d.b, d.c, d.u); })("multiply", [](D& d) { return d.m.multiply(d.any); })("premultiply", [](D& d) { return d.m.premultiply(d.any); })("multiplyMatrices", [](D& d) { return d.any.multiplyMatrices(d.m, d.o); })
    ("multiplyScalar", [](D& d) { return d.m.multiplyScalar(d.x); })("determinant", [](D& d) { return d.any.determinant(); })("determinantAffine", [](D& d) { return d.m.determinantAffine(); })("transpose", [](D& d) { return d.any.transpose(); })
    ("setPosition", [](D& d) { return d.m.setPosition(d.a); })("setPosition.numbers", [](D& d) { return d.m.setPosition(d.x, d.y, d.z); })("invert", [](D& d) { return d.m.invert(); })("invert.any", [](D& d) { return d.any.invert(); })
    ("scale", [](D& d) { return d.m.scale(d.a); })("getMaxScaleOnAxis", [](D& d) { return d.m.getMaxScaleOnAxis(); })("makeTranslation", [](D& d) { return d.m.makeTranslation(d.a); })
    ("makeTranslation.numbers", [](D& d) { return d.m.makeTranslation(d.x, d.y, d.z); })("makeRotationX", [](D& d) { return d.m.makeRotationX(d.x); })("makeRotationY", [](D& d) { return d.m.makeRotationY(d.x); })
    ("makeRotationZ", [](D& d) { return d.m.makeRotationZ(d.x); })("makeScale", [](D& d) { return d.m.makeScale(d.x, d.y, d.z); })("compose", [](D& d) { return d.m.compose(d.a, d.q, d.b); })
    ("decompose", [](D& d) { d.m.decompose(d.a, d.q, d.b); return Parted{d.a, d.q, d.b}; })("decompose.any", [](D& d) { d.any.decompose(d.a, d.q, d.b); return Parted{d.a, d.q, d.b}; })
    ("equals", [](D& d) { return d.m.equals(d.o) && d.m == d.o; })("fromArray", [](D& d) { return d.m.fromArray(d.list, 11); })("toArray", [](D& d) { return d.m.toArray(d.list, 11); })("toArray.new", [](D& d) { return d.m.toArray(); })
    ("times", [](D& d) { return d.m * d.o; });
}
void quaternion(const Tries& to) {
  to("make", [](D& d) { return Quat(d.x, d.y); })("set", [](D& d) { return d.q.set(d.x, d.y, d.z, d.part); })("clone", [](D& d) { return d.q.clone(); })("copy", [](D& d) { return d.q.copy(d.p); })("setFromEuler", [](D& d) { return d.q.setFromEuler(d.e); })
    ("setFromAxisAngle", [](D& d) { return d.q.setFromAxisAngle(d.u, d.x); })("setFromRotationMatrix", [](D& d) { return d.p.setFromRotationMatrix(d.turn); })("setFromUnitVectors", [](D& d) { return d.q.setFromUnitVectors(d.u, d.w); })
    ("angleTo", [](D& d) { return d.q.angleTo(d.p); })("rotateTowards", [](D& d) { return d.q.rotateTowards(d.p, d.part); })("identity", [](D& d) { return d.q.identity(); })("invert", [](D& d) { return d.q.invert(); })("conjugate", [](D& d) { return d.q.conjugate(); })
    ("dot", [](D& d) { return d.q.dot(d.p); })("lengthSq", [](D& d) { return d.q.lengthSq(); })("length", [](D& d) { return d.q.length(); })("normalize", [](D& d) { return d.q.set(d.x * d.q.x, d.x * d.q.y, d.x * d.q.z, d.x * d.q.w).normalize(); })
    ("multiply", [](D& d) { return d.q.multiply(d.p); })("premultiply", [](D& d) { return d.q.premultiply(d.p); })("multiplyQuaternions", [](D& d) { return d.q.multiplyQuaternions(d.p, d.q); })("slerp", [](D& d) { return d.q.slerp(d.p, d.part); })
    ("slerp.none", [](D& d) { return d.q.slerp(d.p, 0); })("slerp.all", [](D& d) { return d.q.slerp(d.p, 1); })("slerpQuaternions", [](D& d) { return d.q.slerpQuaternions(d.p, d.q, d.part); })("equals", [](D& d) { return d.q.equals(d.p) && d.q == d.p; })
    ("fromArray", [](D& d) { return d.q.fromArray(d.list, 13); })("toArray", [](D& d) { return d.q.toArray(d.list, 13); })("toArray.new", [](D& d) { return d.q.toArray(); })("fromBufferAttribute", [](D& d) { return d.q.fromBufferAttribute(d.floats, d.at); })
    ("times", [](D& d) { return d.q * d.p; })("slerpFlat", [](D& d) { d.q.toArray(d.list, 8), d.p.toArray(d.floats, 12); Quat::slerpFlat(d.list, 4, d.list, 8, d.floats, 12, d.part); return d.list; });
}
void euler(const Tries& to) {
  to("make", [](D& d) { return Euler(d.x, d.y); })("set", [](D& d) { return d.e.set(d.x, d.y, d.z); })("set.order", [](D& d) { return d.e.set(d.x, d.y, d.z, Euler::ZYX); })("clone", [](D& d) { return d.e.clone(); })
    ("copy", [](D& d) { return d.e.copy(Euler(d.x, d.y, d.z, Euler::YZX)); })("setFromRotationMatrix", [](D& d) { return d.e.setFromRotationMatrix(d.turn); })
    ("setFromRotationMatrix.order", [](D& d) { return d.e.setFromRotationMatrix(d.turn, ORDERS[(d.i + 1) % 6]); })("setFromQuaternion", [](D& d) { return d.e.setFromQuaternion(d.p); })("setFromQuaternion.order", [](D& d) { return d.e.setFromQuaternion(d.p, Euler::YXZ); });
}
V3 three(const HSL& h) { return {h.h, h.s, h.l}; }
void color(const Tries& to) {
  to("make", [](D&) { return Color(); })("make.style", [](D& d) { return Color(d.style()); })("make.hex", [](D& d) { return Color(d.hex); })("set", [](D& d) { return d.k.set(d.l); })("set.style", [](D& d) { return d.k.set(d.style()); })("set.hex", [](D& d) { return d.k.set(d.hex); })
    ("set.numbers", [](D& d) { return d.k.set(d.x, d.y, d.z); })("setHex", [](D& d) { return d.k.setHex(d.hex); })("setHex.linear", [](D& d) { return d.k.setHex(d.hex, LinearSRGBColorSpace); })("setRGB", [](D& d) { return d.k.setRGB(d.x, d.y, d.z); })
    ("setRGB.srgb", [](D& d) { return d.k.setRGB(d.x, d.y, d.z, SRGBColorSpace); })("setHSL", [](D& d) { return d.k.setHSL(d.x, d.part, d.y); })("setHSL.srgb", [](D& d) { return d.k.setHSL(d.x, d.part, d.y, SRGBColorSpace); })
    ("setStyle", [](D& d) { char hex[8]; std::snprintf(hex, sizeof hex, "#%06x", unsigned(d.hex)); return d.k.setStyle(hex); })("setStyle.linear", [](D& d) { return d.k.setStyle(d.style(), LinearSRGBColorSpace); })
    ("setColorName", [](D& d) { return d.k.setColorName(std::array{"red", "Teal", "rebeccapurple", "lightgoldenrodyellow"}[size_t(d.i) % 4]); })("toWorking", [](D& d) { return d.k.toWorking(); })("clone", [](D& d) { return d.k.clone(); })
    ("copy", [](D& d) { return d.k.copy(d.l); })("copyLinearToSRGB", [](D& d) { return d.k.copyLinearToSRGB(d.l); })("convertLinearToSRGB", [](D& d) { return d.k.convertLinearToSRGB(); })("getHex", [](D& d) { return d.k.getHex(); })
    ("getHex.linear", [](D& d) { return d.k.getHex(LinearSRGBColorSpace); })("getHexString", [](D& d) { return d.k.getHexString(); })("getHexString.linear", [](D& d) { return d.k.getHexString(LinearSRGBColorSpace); })
    ("getHSL", [](D& d) { return three(d.k.getHSL()); })("getHSL.srgb", [](D& d) { HSL h; return three(d.k.getHSL(h, SRGBColorSpace)); })("multiplyScalar", [](D& d) { return d.k.multiplyScalar(d.x); })("lerp", [](D& d) { return d.k.lerp(d.l, d.part); })
    ("equals", [](D& d) { return d.k.equals(d.l) && d.k == d.l; })("fromArray", [](D& d) { return d.k.fromArray(d.list, 7); })("toArray", [](D& d) { return d.k.toArray(d.list, 7); })("toArray.new", [](D& d) { return d.k.toArray(); })
    ("fromBufferAttribute", [](D& d) { return d.k.fromBufferAttribute(d.floats, d.at); })("none", [](D& d) { return d.k.setHex(d.hex, NoColorSpace); });
}
void sphere(const Tries& to) {
  to("set", [](D& d) { return d.ball.set(d.a, d.x); })("clone", [](D& d) { return d.ball.clone(); })("copy", [](D& d) { return Sphere().copy(d.ball); })("applyMatrix4", [](D& d) { return d.ball.applyMatrix4(d.m); });
}
void box3(const Tries& to) {
  to("make", [](D&) { return Box3(); })("set", [](D& d) { return d.box.set(d.a, d.b); })("setFromBufferAttribute", [](D& d) { return d.box.setFromBufferAttribute(d.floats); })("setFromPoints", [](D& d) { return d.box.setFromPoints(d.points); })
    ("clone", [](D& d) { return d.box.clone(); })("copy", [](D& d) { return d.box.copy(d.other); })("makeEmpty", [](D& d) { return d.box.makeEmpty(); })("isEmpty", [](D& d) { return d.box.isEmpty(); })("isEmpty.set", [](D& d) { return d.box.set(d.a, d.b).isEmpty(); })
    ("getCenter", [](D& d) { return d.box.getCenter(d.a); })("getSize", [](D& d) { return d.box.getSize(d.a); })("expandByPoint", [](D& d) { return d.box.expandByPoint(d.a); })("union", [](D& d) { return d.box.union_(d.other); })
    ("applyMatrix4", [](D& d) { return d.box.applyMatrix4(d.m); });
}

// ---- geometry --------------------------------------------------------------------------------------------------------------
Log& operator<<(Log& log, const Geometry& g) { return log << g.position << g.normal << g.uv << g.index; }
/** Triangles by chance, with corners that several share or without; every third with normals. */
Geometry heap(Rng& r, int i) {
  Geometry g;
  const auto floats = [&] { return numbers<Floats>(90, [&] { return r() * 2 - 1; }); };
  g.position = floats();
  if (i % 3 == 0) g.normal = floats();
  if (i % 2) g.setIndex(numbers<List<int>>(60, [&] { return floor(r() * 30); }));
  return g;
}
void heaps(Notes& to) {
  const auto on = [&](const char* key, auto&& f) {
    Log log;
    for (int i = 0; i < 100; i++) {
      Rng r = rng(i + 1);
      Geometry g = heap(r, i);
      // (what it gives, where it gives anything: nothing is 1e9)
      if constexpr (std::is_void_v<decltype(f(g, r))>) f(g, r), log << 1e9;
      else { const auto what = f(g, r); log << what; }
      log << g << g.boundingBox << g.boundingSphere;
    }
    to.say(key, log);
  };
  on("computeVertexNormals", [](Geometry& g, Rng&) { g.computeVertexNormals(); });
  on("computeBoundingBox", [](Geometry& g, Rng&) { g.computeBoundingBox(); });
  on("computeBoundingSphere", [](Geometry& g, Rng&) { g.computeBoundingSphere(); });
  on("applyMatrix4", [](Geometry& g, Rng& r) { g.computeBoundingBox(), g.computeBoundingSphere(), g.applyMatrix4(placed(r)); });
  on("scale", [](Geometry& g, Rng&) { g.computeVertexNormals(), g.scale(1.2, 0.8, 1.1); });
  on("clone", [](Geometry& g, Rng&) { Geometry c = g.clone(); return c.applyMatrix4(Mat4().makeScale(2, 2, 2)); });
  on("setIndex", [](Geometry& g, Rng& r) { const int far = r() < 0.5 ? 65534 : 65535; g.setIndex(List<int>{0, 1, far}); return g.wide; });
}
Job solids(const Str& name, Fn<void(Log&, Rng&, int)> f) {
  return job(name, [=](Notes& to) { Log log; for (int i = 0; i < TIMES; i++) { Rng r = rng(i * 31 + 5); f(log, r, i); } to.say(name, log); });
}
/** Corners in a ring, near enough to a circle. */
List<Vec2> ring(Rng& r, double cx, double cy, double s, int n, double way) {
  List<Vec2> all;
  for (int j = 0; j < n; j++) { const double a = (way * j * PI * 2) / n, q = s * (0.6 + 0.4 * r()); all.push_back({cx + q * cos(a), cy + q * sin(a)}); }
  return all;
}
/** An outline, some with their first corner once more at the end, some with a hole or two. */
Shape outline(Rng& r, int i) {
  const int n = 3 + int(floor(r() * 12));
  Shape s(ring(r, 0, 0, 1, n, i % 2 ? 1 : -1));
  if (i % 3 == 0) { const Vec2 first = s.corners[0]; s.corners.push_back(first), s.corners.push_back(first); }
  if (i % 4 == 1) { const double way = r() < 0.5 ? 1 : -1; s.holes.push_back(Path(ring(r, 0.05, 0, 0.2, 5, way))); }
  if (i % 8 == 5) s.holes.push_back(Path(ring(r, -0.25, 0.02, 0.05, 4, 1)));
  return s;
}
CatmullRomCurve3 curve(Rng& r, int i) {
  const int n = 2 + int(floor(r() * 7));
  List<Vec3> points;
  for (int j = 0; j < n; j++) points.push_back(vec(r));
  return {points, i % 4 == 0, std::array{CurveType::centripetal, CurveType::chordal, CurveType::catmullrom}[size_t(i) % 3], i % 5 ? 0.5 : 0.2};
}
List<Job> allSolids() {
  return {
    solids("boxGeometry", [](Log& log, Rng& r, int) { const double w = r(), h = r() * 2, d = r(); log << boxGeometry(w, h, d); }),
    solids("planeGeometry", [](Log& log, Rng& r, int) { const double w = r(), h = r(); log << planeGeometry(w, h); }),
    solids("cylinderGeometry", [](Log& log, Rng& r, int i) {
      const double top = i % 5 ? r() : 0, foot = i % 7 ? r() : 0, h = r();
      const int n = 3 + int(floor(r() * 20));
      log << cylinderGeometry(top, foot, h, n, 1 + i % 2);
    }),
    solids("getPoints", [](Log& log, Rng& r, int i) { const Shape s = outline(r, i); log << s.getPoints(); for (const Path& h : s.holes) log << h.getPoints(); }),
    solids("extrudeGeometry", [](Log& log, Rng& r, int i) {
      const Shape s = outline(r, i);
      const double depth = r();
      ExtrudeOptions o{.depth = depth, .bevelEnabled = false, .curveSegments = 1};
      if (i % 3) {
        o.bevelEnabled = true, o.bevelThickness = 0.02, o.bevelOffset = i % 2 ? -0.02 : 0, o.bevelSegments = 1 + i % 3;
        if (i % 5) o.bevelSize = 0.02;
      }
      log << extrudeGeometry(s, o);
    }),
    solids("earcut", [](Log& log, Rng& r, int i) {
      const Shape s = outline(r, i);
      Doubles data;
      List<int> holes;
      // (as `ShapeUtils.triangulateShape`: without a last corner that is the first)
      const auto add = [&](List<Vec2> pts) { if (pts.size() > 2 && pts.back() == pts[0]) pts.pop_back(); for (const Vec2& p : pts) data.push_back(p.x), data.push_back(p.y); };
      add(s.getPoints());
      for (const Path& h : s.holes) holes.push_back(int(data.size() / 2)), add(h.getPoints());
      log << earcut(data, holes);
    }),
    solids("curve", [](Log& log, Rng& r, int i) { const CatmullRomCurve3 c = curve(r, i); log << c.getPoints(23) << c.getPoint(0) << c.getPoint(0.37) << c.getPoint(1) << c.getLength() << c.getTangent(0) << c.getTangent(0.4) << c.getTangent(1); }),
  };
}

// ---- the tree of objects ---------------------------------------------------------------------------------------------------
using Node = std::shared_ptr<Object3D>;
/** Five of them, each somewhere: b and e under a, c under b, d by itself. */
struct Tree {
  Node a, b, c, d, e;
  explicit Tree(Rng& r) {
    for (const auto& [name, o] : {std::pair{"a", &a}, {"b", &b}, {"c", &c}, {"d", &d}, {"e", &e}}) {
      *o = std::make_shared<Object3D>();
      (*o)->name = name, (*o)->position = vec(r), (*o)->quaternion = turned(r), (*o)->scale = sized(r);
    }
    a->add(b), a->add(e), b->add(c);
  }
};
void objects(Notes& to) {
  const auto on = [&](const char* key, auto&& f) {
    Log log;
    for (int i = 0; i < 100; i++) {
      Rng r = rng(i * 53 + 7);
      Tree t(r);
      if constexpr (std::is_void_v<decltype(f(t, r))>) f(t, r), log << "done";
      else { const auto what = f(t, r); log << what; }
      for (const Node& o : {t.a, t.b, t.c, t.d, t.e}) {
        Str under;
        for (const Node& c : o->children) under += c->name;
        log << o->position << o->quaternion << o->scale << o->matrix << o->matrixWorld << under << (o->parent ? o->parent->name : Str("none"));
      }
    }
    to.say(key, log);
  };
  using T = Tree;
  on("add", [](T& t, Rng&) { t.c->add(t.d), t.a->add(t.c), t.b->add(t.a->children[1]); });
  on("remove", [](T& t, Rng&) { t.a->remove(t.b.get()), t.a->remove(t.b.get()), t.a->remove(t.e.get()); });
  on("removeFromParent", [](T& t, Rng&) { t.b->removeFromParent(), t.d->removeFromParent(); });
  on("clear", [](T& t, Rng&) { t.a->clear(); });
  on("attach", [](T& t, Rng&) { t.e->attach(t.d), t.a->attach(t.c.get()), t.d->attach(t.c); });
  on("getObjectByName", [](T& t, Rng&) { List<Str> all; for (const char* n : {"a", "c", "e", "d"}) { const Object3D* o = t.a->getObjectByName(n); all.push_back(o ? o->name : "none"); } return all; });
  on("traverse", [](T& t, Rng&) { Str said; t.c->add(t.d), t.a->traverse([&](Object3D* o) { said += o->name; }); return said; });
  on("applyMatrix4", [](T& t, Rng& r) { t.a->applyMatrix4(placed(r)), t.c->applyMatrix4(placed(r)); });
  on("translate", [](T& t, Rng& r) { t.a->translateX(r()), t.b->translateY(r()), t.c->translateZ(r()); });
  on("localToWorld", [](T& t, Rng& r) { return t.c->localToWorld(vec(r)); });
  on("worldToLocal", [](T& t, Rng& r) { return t.c->worldToLocal(vec(r)); });
  on("lookAt", [](T& t, Rng& r) { t.a->lookAt(vec(r)), t.b->lookAt(vec(r)); });
  on("getWorldPosition", [](T& t, Rng&) { return t.c->getWorldPosition(); });
  on("getWorldQuaternion", [](T& t, Rng&) { return t.c->getWorldQuaternion(); });
  on("updateMatrix", [](T& t, Rng&) { t.a->updateMatrix(); });
  on("updateMatrixWorld", [](T& t, Rng&) { t.a->updateMatrixWorld(true); });
  on("updateWorldMatrix", [](T& t, Rng&) { t.b->updateWorldMatrix(true, true); });
}
std::shared_ptr<Joint> joint(Rng& r) {
  const auto b = std::make_shared<Joint>();
  b->position = vec(r), b->quaternion = turned(r);
  return b;
}
void skinned(Notes& to) {
  Log bones, bound, by;
  for (int i = 0; i < 100; i++) {
    Rng r = rng(i * 59 + 3);
    const List<std::shared_ptr<Joint>> all{joint(r), joint(r), joint(r), joint(r)};
    all[0]->add(all[1]), all[1]->add(all[2]), all[0]->add(all[3]), all[0]->updateMatrixWorld(true);
    const List<Joint*> js{all[0].get(), all[1].get(), all[2].get(), all[3].get()};
    const auto s = std::make_shared<Skeleton>(js), own = std::make_shared<Skeleton>(js, List<Mat4>{placed(r), placed(r), placed(r), placed(r)});
    bones << s->boneInverses << own->boneInverses << s->bones.size();
    const auto mesh = std::make_shared<SkinnedMesh>();
    mesh->position = vec(r), mesh->updateMatrixWorld(true), mesh->bind(s), bound << mesh->bindMatrix << mesh->bindMatrixInverse << s->boneInverses;
    mesh->bind(own, placed(r)), by << mesh->bindMatrix << mesh->bindMatrixInverse << mesh->skeleton->boneInverses;
  }
  to.say("boneInverses", bones), to.say("bind", bound), to.say("bind.matrix", by);
  const auto g = std::make_shared<Geometry>();
  g->position = Floats(9);
  for (const char* name : {"smile", "", "blink"}) g->morphs.push_back({.name = name, .position = Floats(9)});
  const Mesh mesh(g, nullptr);
  to.say("morphs", mesh.morphTargetInfluences, mesh.morphTargetDictionary);
}

// ---- the mixer -------------------------------------------------------------------------------------------------------------
/** Clips over one another as chance has it: started, faded, warped, put in step, stopped, forgotten; and after each step what every bone is, and what each action says of itself. */
void mixer(Notes& to, int from) {
  Log bent, heard, says;
  for (int i = from; i < from + 25; i++) {
    Rng r = rng(i * 31 + 5);
    const auto root = std::make_shared<Group>();
    List<std::shared_ptr<Joint>> bones;
    for (int k = 0; k < 4; k++) bones.push_back(joint(r)), bones[k]->name = "b" + std::to_string(k);
    root->add(bones[0]), bones[0]->add(bones[1]), bones[0]->add(bones[2]), bones[2]->add(bones[3]);
    List<std::shared_ptr<AnimationClip>> clips;
    for (int k = 0; k < 4; k++) {
      const double lasts = 0.4 + r();
      List<KeyframeTrack> tracks;
      for (int j = 0; j < 4; j++) {
        const int n = 1 + int(floor(r() * 9));
        Floats times;
        for (int t = 0; t < n; t++) times.push_back(float(n == 1 ? 0 : (double(t) / (n - 1)) * lasts));
        const Str bone = "b" + std::to_string(j);
        const auto keys = [&](auto&& one) { Floats all; for (int t = 0; t < n; t++) for (const double x : one(r).toArray()) all.push_back(float(x)); return all; };
        if (r() < 0.8) tracks.push_back(QuaternionKeyframeTrack(bone + ".quaternion", times, keys(turned)));
        if (r() < 0.4) { const Str what = r() < 0.5 ? ".position" : ".scale"; tracks.push_back(VectorKeyframeTrack(bone + what, times, keys(vec))); }
      }
      clips.push_back(std::make_shared<AnimationClip>("c" + std::to_string(k), i % 3 ? lasts : -1, tracks));
    }
    AnimationMixer m(root.get());
    const auto any = [&] { return m.clipAction(clips[size_t(floor(r() * 4))]); };
    m.addEventListener(MixerEventType::finished, [&](const MixerEvent& e) { heard << "finished" << e.action->getClip()->name << e.direction << 0; });
    m.addEventListener(MixerEventType::loop, [&](const MixerEvent& e) { heard << "loop" << e.action->getClip()->name << 0 << e.loopDelta; });
    const int also = m.addEventListener(MixerEventType::loop, [&](const MixerEvent&) { heard << "also"; });
    heard << (m.getRoot() == root.get()) << (m.existingAction(clips[0]) == nullptr);
    for (const auto& c : clips) { heard << c->duration << c->tracks.size(); for (const KeyframeTrack& t : c->tracks) heard << t.name << t.getValueSize(); }
    for (int step = 0; step < 60; step++) {
      const auto a = any(), b = any();
      const double d = r() * 0.5;
      switch (int(floor(r() * 24))) {
        case 0: case 1: case 2: a->play(); break;
        case 3: a->reset().fadeIn(d).play(); break;
        case 4: a->fadeOut(d); break;
        case 5: { const bool warp = r() < 0.5; a->play(), b->play(), a->crossFadeTo(*b, d, warp); break; }
        case 6: { const bool once = r() < 0.5; a->setLoop(once ? LoopOnce : LoopRepeat, 1 + floor(r() * 3)); break; }
        case 7: a->clampWhenFinished = r() < 0.5; break;
        case 8: a->setEffectiveWeight(r()); break;
        case 9: a->setEffectiveTimeScale(r() * 3 - 1); break;
        case 10: a->stop(); break;
        case 11: a->halt(d); break;
        case 12: a->startAt(m.time + d); break;
        case 13: a->time = d, a->paused = false, a->enabled = true; break;
        case 14: if (r() < 0.3) m.stopAllAction(); else a->setDuration(0.2 + d); break;
        case 15: m.uncacheClip(a->getClip()); break;
        case 16: { const bool warp = r() < 0.5; a->play(), b->play(), a->crossFadeFrom(*b, d, warp); break; }
        case 17: a->syncWith(*b); break;
        case 18: { const double slow = r() * 2, fast = r() * 2; a->warp(slow, fast, d); break; }
        case 19: a->stopFading(), b->stopWarping(); break;
        case 20: if (r() < 0.2) m.setTime(r()); break;
        case 21: m.timeScale = 0.5 + r(); break;
        case 22: if (r() < 0.2) m.removeEventListener(also); break;
        default: a->play(), b->play();
      }
      const bool back = r() < 0.1, still = r() < 0.1;
      const double dt = r() * 0.2;
      m.update(still ? 0 : back ? -dt : dt);
      for (const auto& x : bones) bent << x->position << x->quaternion << x->scale;
      says << a->isRunning() << a->isScheduled() << a->time << a->timeScale << a->weight << a->paused << a->enabled << a->getEffectiveWeight() << a->getEffectiveTimeScale() << (m.existingAction(a->getClip()) == a) << (a->getMixer() == &m) << m.time;
    }
  }
  to.say("bones", bent), to.say("heard", heard), to.say("says", says);
}
}  // namespace

List<Job> area_three() {
  List<Job> out{
    methods("Vector2", vector2), methods("Vector3", vector3), methods("Vector4", vector4), methods("Matrix3", matrix3), methods("Matrix4", matrix4), methods("Quaternion", quaternion), methods("Euler", euler), methods("Color", color),
    methods("Sphere", sphere), methods("Box3", box3), job("geometry", heaps),
  };
  for (Job& j : allSolids()) out.push_back(std::move(j));
  out.push_back(job("Object3D", objects)), out.push_back(job("Skeleton", skinned));
  for (int k = 0; k < 12; k++) out.push_back(job("AnimationMixer " + std::to_string(k), [k](Notes& to) { mixer(to, k * 25); }));
  return out;
}

}  // namespace fx::test
