// three.js's maths, what is too long for the header. (MIT, © 2010-2026 three.js authors: native/src/three/LICENSE)
#include "math.h"

#include <regex>

namespace fx {
using three::clamp;

namespace {
double euclideanModulo(double n, double m) { return mod(mod(n, m) + m, m); }
double SRGBToLinear(double c) { return c < 0.04045 ? c * 0.0773993808 : pow(c * 0.9478672986 + 0.0521327014, 2.4); }
double LinearToSRGB(double c) { return c < 0.0031308 ? c * 12.92 : 1.055 * pow(c, 0.41666) - 0.055; }
}  // namespace

Vec3& Vec3::applyAxisAngle(const Vec3& axis, double angle) { return applyQuaternion(Quat().setFromAxisAngle(axis, angle)); }
double Vec3::angleTo(const Vec3& v) const {
  const double denominator = fx::sqrt(lengthSq() * v.lengthSq());
  if (denominator == 0) return PI / 2;
  return acos(clamp(dot(v) / denominator, -1, 1));
}

double Mat3::determinant() const {
  const auto& te = elements;
  const double a = te[0], b = te[1], c = te[2], d = te[3], e = te[4], f = te[5], g = te[6], h = te[7], i = te[8];
  return a * e * i - a * f * h - b * d * i + b * f * g + c * d * h - c * e * g;
}
Mat3& Mat3::invert() {
  auto& te = elements;
  const double n11 = te[0], n21 = te[1], n31 = te[2], n12 = te[3], n22 = te[4], n32 = te[5], n13 = te[6], n23 = te[7], n33 = te[8];
  const double t11 = n33 * n22 - n32 * n23, t12 = n32 * n13 - n33 * n12, t13 = n23 * n12 - n22 * n13;
  const double det = n11 * t11 + n21 * t12 + n31 * t13;
  if (det == 0) return set(0, 0, 0, 0, 0, 0, 0, 0, 0);
  const double detInv = 1 / det;
  te[0] = t11 * detInv;
  te[1] = (n31 * n23 - n33 * n21) * detInv;
  te[2] = (n32 * n21 - n31 * n22) * detInv;
  te[3] = t12 * detInv;
  te[4] = (n33 * n11 - n31 * n13) * detInv;
  te[5] = (n31 * n12 - n32 * n11) * detInv;
  te[6] = t13 * detInv;
  te[7] = (n21 * n13 - n23 * n11) * detInv;
  te[8] = (n22 * n11 - n21 * n12) * detInv;
  return *this;
}
Mat3& Mat3::transpose() {
  auto& m = elements;
  std::swap(m[1], m[3]), std::swap(m[2], m[6]), std::swap(m[5], m[7]);
  return *this;
}

Mat4& Mat4::extractRotation(const Mat4& m) {
  if (m.determinantAffine() == 0) return identity();
  const std::array<double, 16> me = m.elements;
  const double scaleX = 1 / Vec3().setFromMatrixColumn(m, 0).length();
  const double scaleY = 1 / Vec3().setFromMatrixColumn(m, 1).length();
  const double scaleZ = 1 / Vec3().setFromMatrixColumn(m, 2).length();
  elements = {me[0] * scaleX, me[1] * scaleX, me[2] * scaleX, 0, me[4] * scaleY, me[5] * scaleY, me[6] * scaleY, 0, me[8] * scaleZ, me[9] * scaleZ, me[10] * scaleZ, 0, 0, 0, 0, 1};
  return *this;
}
Mat4& Mat4::makeRotationFromEuler(const Euler& euler) {
  auto& te = elements;
  const double x = euler.x, y = euler.y, z = euler.z;
  const double a = cos(x), b = sin(x);
  const double c = cos(y), d = sin(y);
  const double e = cos(z), f = sin(z);
  switch (euler.order) {
    case EulerOrder::XYZ: {
      const double ae = a * e, af = a * f, be = b * e, bf = b * f;
      te[0] = c * e;
      te[4] = -c * f;
      te[8] = d;
      te[1] = af + be * d;
      te[5] = ae - bf * d;
      te[9] = -b * c;
      te[2] = bf - ae * d;
      te[6] = be + af * d;
      te[10] = a * c;
      break;
    }
    case EulerOrder::YXZ: {
      const double ce = c * e, cf = c * f, de = d * e, df = d * f;
      te[0] = ce + df * b;
      te[4] = de * b - cf;
      te[8] = a * d;
      te[1] = a * f;
      te[5] = a * e;
      te[9] = -b;
      te[2] = cf * b - de;
      te[6] = df + ce * b;
      te[10] = a * c;
      break;
    }
    case EulerOrder::ZXY: {
      const double ce = c * e, cf = c * f, de = d * e, df = d * f;
      te[0] = ce - df * b;
      te[4] = -a * f;
      te[8] = de + cf * b;
      te[1] = cf + de * b;
      te[5] = a * e;
      te[9] = df - ce * b;
      te[2] = -a * d;
      te[6] = b;
      te[10] = a * c;
      break;
    }
    case EulerOrder::ZYX: {
      const double ae = a * e, af = a * f, be = b * e, bf = b * f;
      te[0] = c * e;
      te[4] = be * d - af;
      te[8] = ae * d + bf;
      te[1] = c * f;
      te[5] = bf * d + ae;
      te[9] = af * d - be;
      te[2] = -d;
      te[6] = b * c;
      te[10] = a * c;
      break;
    }
    case EulerOrder::YZX: {
      const double ac = a * c, ad = a * d, bc = b * c, bd = b * d;
      te[0] = c * e;
      te[4] = bd - ac * f;
      te[8] = bc * f + ad;
      te[1] = f;
      te[5] = a * e;
      te[9] = -b * e;
      te[2] = -d * e;
      te[6] = ad * f + bc;
      te[10] = ac - bd * f;
      break;
    }
    case EulerOrder::XZY: {
      const double ac = a * c, ad = a * d, bc = b * c, bd = b * d;
      te[0] = c * e;
      te[4] = -f;
      te[8] = d * e;
      te[1] = ac * f + bd;
      te[5] = a * e;
      te[9] = ad * f - bc;
      te[2] = bc * f - ad;
      te[6] = b * e;
      te[10] = bd * f + ac;
      break;
    }
  }
  te[3] = te[7] = te[11] = te[12] = te[13] = te[14] = 0;
  te[15] = 1;
  return *this;
}
Mat4& Mat4::lookAt(const Vec3& eye, const Vec3& target, const Vec3& up) {
  auto& te = elements;
  Vec3 z = eye - target;
  if (z.lengthSq() == 0) z.z = 1;
  z.normalize();
  Vec3 x = Vec3().crossVectors(up, z);
  if (x.lengthSq() == 0) {
    if (fx::abs(up.z) == 1) z.x += 0.0001;
    else z.z += 0.0001;
    z.normalize();
    x.crossVectors(up, z);
  }
  x.normalize();
  const Vec3 y = Vec3().crossVectors(z, x);
  te[0] = x.x, te[4] = y.x, te[8] = z.x;
  te[1] = x.y, te[5] = y.y, te[9] = z.y;
  te[2] = x.z, te[6] = y.z, te[10] = z.z;
  return *this;
}
Mat4& Mat4::multiplyMatrices(const Mat4& ma, const Mat4& mb) {
  const std::array<double, 16> a = ma.elements, b = mb.elements;
  for (int c = 0; c < 16; c += 4) for (int r = 0; r < 4; r++) elements[c + r] = a[r] * b[c] + a[r + 4] * b[c + 1] + a[r + 8] * b[c + 2] + a[r + 12] * b[c + 3];
  return *this;
}
double Mat4::determinant() const {
  const auto& te = elements;
  const double n11 = te[0], n12 = te[4], n13 = te[8], n14 = te[12];
  const double n21 = te[1], n22 = te[5], n23 = te[9], n24 = te[13];
  const double n31 = te[2], n32 = te[6], n33 = te[10], n34 = te[14];
  const double n41 = te[3], n42 = te[7], n43 = te[11], n44 = te[15];
  const double t11 = n23 * n34 - n24 * n33, t12 = n22 * n34 - n24 * n32, t13 = n22 * n33 - n23 * n32;
  const double t21 = n21 * n34 - n24 * n31, t22 = n21 * n33 - n23 * n31, t23 = n21 * n32 - n22 * n31;
  return n11 * (n42 * t11 - n43 * t12 + n44 * t13) - n12 * (n41 * t11 - n43 * t21 + n44 * t22) + n13 * (n41 * t12 - n42 * t21 + n44 * t23) - n14 * (n41 * t13 - n42 * t22 + n43 * t23);
}
double Mat4::determinantAffine() const {
  const auto& te = elements;
  const double n11 = te[0], n12 = te[4], n13 = te[8];
  const double n21 = te[1], n22 = te[5], n23 = te[9];
  const double n31 = te[2], n32 = te[6], n33 = te[10];
  return n11 * (n22 * n33 - n23 * n32) - n12 * (n21 * n33 - n23 * n31) + n13 * (n21 * n32 - n22 * n31);
}
Mat4& Mat4::transpose() {
  auto& te = elements;
  std::swap(te[1], te[4]), std::swap(te[2], te[8]), std::swap(te[6], te[9]);
  std::swap(te[3], te[12]), std::swap(te[7], te[13]), std::swap(te[11], te[14]);
  return *this;
}
Mat4& Mat4::invert() {
  auto& te = elements;
  const double n11 = te[0], n21 = te[1], n31 = te[2], n41 = te[3];
  const double n12 = te[4], n22 = te[5], n32 = te[6], n42 = te[7];
  const double n13 = te[8], n23 = te[9], n33 = te[10], n43 = te[11];
  const double n14 = te[12], n24 = te[13], n34 = te[14], n44 = te[15];
  const double t1 = n11 * n22 - n21 * n12;
  const double t2 = n11 * n32 - n31 * n12;
  const double t3 = n11 * n42 - n41 * n12;
  const double t4 = n21 * n32 - n31 * n22;
  const double t5 = n21 * n42 - n41 * n22;
  const double t6 = n31 * n42 - n41 * n32;
  const double t7 = n13 * n24 - n23 * n14;
  const double t8 = n13 * n34 - n33 * n14;
  const double t9 = n13 * n44 - n43 * n14;
  const double t10 = n23 * n34 - n33 * n24;
  const double t11 = n23 * n44 - n43 * n24;
  const double t12 = n33 * n44 - n43 * n34;
  const double det = t1 * t12 - t2 * t11 + t3 * t10 + t4 * t9 - t5 * t8 + t6 * t7;
  if (det == 0) return set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  const double detInv = 1 / det;
  te[0] = (n22 * t12 - n32 * t11 + n42 * t10) * detInv;
  te[1] = (n31 * t11 - n21 * t12 - n41 * t10) * detInv;
  te[2] = (n24 * t6 - n34 * t5 + n44 * t4) * detInv;
  te[3] = (n33 * t5 - n23 * t6 - n43 * t4) * detInv;
  te[4] = (n32 * t9 - n12 * t12 - n42 * t8) * detInv;
  te[5] = (n11 * t12 - n31 * t9 + n41 * t8) * detInv;
  te[6] = (n34 * t3 - n14 * t6 - n44 * t2) * detInv;
  te[7] = (n13 * t6 - n33 * t3 + n43 * t2) * detInv;
  te[8] = (n12 * t11 - n22 * t9 + n42 * t7) * detInv;
  te[9] = (n21 * t9 - n11 * t11 - n41 * t7) * detInv;
  te[10] = (n14 * t5 - n24 * t3 + n44 * t1) * detInv;
  te[11] = (n23 * t3 - n13 * t5 - n43 * t1) * detInv;
  te[12] = (n22 * t8 - n12 * t10 - n32 * t7) * detInv;
  te[13] = (n11 * t10 - n21 * t8 + n31 * t7) * detInv;
  te[14] = (n24 * t2 - n14 * t4 - n34 * t1) * detInv;
  te[15] = (n13 * t4 - n23 * t2 + n33 * t1) * detInv;
  return *this;
}
Mat4& Mat4::scale(const Vec3& v) {
  auto& te = elements;
  const double x = v.x, y = v.y, z = v.z;
  te[0] *= x, te[4] *= y, te[8] *= z;
  te[1] *= x, te[5] *= y, te[9] *= z;
  te[2] *= x, te[6] *= y, te[10] *= z;
  te[3] *= x, te[7] *= y, te[11] *= z;
  return *this;
}
double Mat4::getMaxScaleOnAxis() const {
  const auto& te = elements;
  const double scaleXSq = te[0] * te[0] + te[1] * te[1] + te[2] * te[2];
  const double scaleYSq = te[4] * te[4] + te[5] * te[5] + te[6] * te[6];
  const double scaleZSq = te[8] * te[8] + te[9] * te[9] + te[10] * te[10];
  return fx::sqrt(max(scaleXSq, scaleYSq, scaleZSq));
}
Mat4& Mat4::compose(const Vec3& position, const Quat& quaternion, const Vec3& scale) {
  const double x = quaternion.x, y = quaternion.y, z = quaternion.z, w = quaternion.w;
  const double x2 = x + x, y2 = y + y, z2 = z + z;
  const double xx = x * x2, xy = x * y2, xz = x * z2;
  const double yy = y * y2, yz = y * z2, zz = z * z2;
  const double wx = w * x2, wy = w * y2, wz = w * z2;
  const double sx = scale.x, sy = scale.y, sz = scale.z;
  elements = {
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    position.x, position.y, position.z, 1,
  };
  return *this;
}
const Mat4& Mat4::decompose(Vec3& position, Quat& quaternion, Vec3& scale) const {
  const auto& te = elements;
  position.set(te[12], te[13], te[14]);
  const double det = determinantAffine();
  if (det == 0) {
    scale.set(1, 1, 1);
    quaternion.identity();
    return *this;
  }
  double sx = Vec3(te[0], te[1], te[2]).length();
  const double sy = Vec3(te[4], te[5], te[6]).length();
  const double sz = Vec3(te[8], te[9], te[10]).length();
  if (det < 0) sx = -sx;
  Mat4 turn = *this;
  const double inv[3] = {1 / sx, 1 / sy, 1 / sz};
  for (int c = 0; c < 3; c++) for (int r = 0; r < 3; r++) turn.elements[c * 4 + r] *= inv[c];
  quaternion.setFromRotationMatrix(turn);
  scale.set(sx, sy, sz);
  return *this;
}

void Quat::slerpBetween(Quat& dst, Quat a, Quat b, double t) {
  if (a.w != b.w || a.x != b.x || a.y != b.y || a.z != b.z) {
    double dot = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
    if (dot < 0) b.set(-b.x, -b.y, -b.z, -b.w), dot = -dot;
    double s = 1 - t;
    const bool wide = dot < 0.9995;
    if (wide) {
      const double theta = acos(dot), sine = sin(theta);
      s = sin(s * theta) / sine;
      t = sin(t * theta) / sine;
    }
    a.set(a.x * s + b.x * t, a.y * s + b.y * t, a.z * s + b.z * t, a.w * s + b.w * t);
    if (!wide) {
      const double f = 1 / fx::sqrt(a.x * a.x + a.y * a.y + a.z * a.z + a.w * a.w);
      a.x *= f, a.y *= f, a.z *= f, a.w *= f;
    }
  }
  dst = a;
}
Quat& Quat::setFromEuler(const Euler& euler) {
  const double c1 = cos(euler.x / 2), c2 = cos(euler.y / 2), c3 = cos(euler.z / 2);
  const double s1 = sin(euler.x / 2), s2 = sin(euler.y / 2), s3 = sin(euler.z / 2);
  switch (euler.order) {
    case EulerOrder::XYZ: return set(s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3);
    case EulerOrder::YXZ: return set(s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 + s1 * s2 * s3);
    case EulerOrder::ZXY: return set(s1 * c2 * c3 - c1 * s2 * s3, c1 * s2 * c3 + s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3);
    case EulerOrder::ZYX: return set(s1 * c2 * c3 - c1 * s2 * s3, c1 * s2 * c3 + s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 + s1 * s2 * s3);
    case EulerOrder::YZX: return set(s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 + s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3);
    case EulerOrder::XZY: return set(s1 * c2 * c3 - c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 + s1 * s2 * s3);
  }
  return *this;
}
Quat& Quat::setFromRotationMatrix(const Mat4& m) {
  const auto& te = m.elements;
  const double m11 = te[0], m12 = te[4], m13 = te[8];
  const double m21 = te[1], m22 = te[5], m23 = te[9];
  const double m31 = te[2], m32 = te[6], m33 = te[10];
  const double trace = m11 + m22 + m33;
  if (trace > 0) {
    const double s = 0.5 / fx::sqrt(trace + 1.0);
    w = 0.25 / s;
    x = (m32 - m23) * s;
    y = (m13 - m31) * s;
    z = (m21 - m12) * s;
  } else if (m11 > m22 && m11 > m33) {
    const double s = 2.0 * fx::sqrt(1.0 + m11 - m22 - m33);
    w = (m32 - m23) / s;
    x = 0.25 * s;
    y = (m12 + m21) / s;
    z = (m13 + m31) / s;
  } else if (m22 > m33) {
    const double s = 2.0 * fx::sqrt(1.0 + m22 - m11 - m33);
    w = (m13 - m31) / s;
    x = (m12 + m21) / s;
    y = 0.25 * s;
    z = (m23 + m32) / s;
  } else {
    const double s = 2.0 * fx::sqrt(1.0 + m33 - m11 - m22);
    w = (m21 - m12) / s;
    x = (m13 + m31) / s;
    y = (m23 + m32) / s;
    z = 0.25 * s;
  }
  return *this;
}
Quat& Quat::setFromUnitVectors(const Vec3& from, const Vec3& to) {
  const double r = from.dot(to) + 1;
  if (r < 1e-8) {
    if (fx::abs(from.x) > fx::abs(from.z)) set(-from.y, from.x, 0, 0);
    else set(0, -from.z, from.y, 0);
  } else set(from.y * to.z - from.z * to.y, from.z * to.x - from.x * to.z, from.x * to.y - from.y * to.x, r);
  return normalize();
}
Quat& Quat::rotateTowards(const Quat& q, double step) {
  const double angle = angleTo(q);
  if (angle == 0) return *this;
  return slerp(q, fx::min(1, step / angle));
}
Quat& Quat::slerp(const Quat& to, double t) {
  double bx = to.x, by = to.y, bz = to.z, bw = to.w, d = dot(to);
  if (d < 0) bx = -bx, by = -by, bz = -bz, bw = -bw, d = -d;
  double s = 1 - t;
  const bool wide = d < 0.9995;
  if (wide) {
    const double theta = acos(d), sine = sin(theta);
    s = sin(s * theta) / sine;
    t = sin(t * theta) / sine;
  }
  set(x * s + bx * t, y * s + by * t, z * s + bz * t, w * s + bw * t);
  return wide ? *this : normalize();
}

Euler& Euler::setFromRotationMatrix(const Mat4& m, EulerOrder o) {
  const auto& te = m.elements;
  const double m11 = te[0], m12 = te[4], m13 = te[8];
  const double m21 = te[1], m22 = te[5], m23 = te[9];
  const double m31 = te[2], m32 = te[6], m33 = te[10];
  switch (o) {
    case EulerOrder::XYZ:
      y = asin(clamp(m13, -1, 1));
      if (fx::abs(m13) < 0.9999999) x = atan2(-m23, m33), z = atan2(-m12, m11);
      else x = atan2(m32, m22), z = 0;
      break;
    case EulerOrder::YXZ:
      x = asin(-clamp(m23, -1, 1));
      if (fx::abs(m23) < 0.9999999) y = atan2(m13, m33), z = atan2(m21, m22);
      else y = atan2(-m31, m11), z = 0;
      break;
    case EulerOrder::ZXY:
      x = asin(clamp(m32, -1, 1));
      if (fx::abs(m32) < 0.9999999) y = atan2(-m31, m33), z = atan2(-m12, m22);
      else y = 0, z = atan2(m21, m11);
      break;
    case EulerOrder::ZYX:
      y = asin(-clamp(m31, -1, 1));
      if (fx::abs(m31) < 0.9999999) x = atan2(m32, m33), z = atan2(m21, m11);
      else x = 0, z = atan2(-m12, m22);
      break;
    case EulerOrder::YZX:
      z = asin(clamp(m21, -1, 1));
      if (fx::abs(m21) < 0.9999999) x = atan2(-m23, m22), y = atan2(-m31, m11);
      else x = 0, y = atan2(m13, m33);
      break;
    case EulerOrder::XZY:
      z = asin(-clamp(m12, -1, 1));
      if (fx::abs(m12) < 0.9999999) x = atan2(m32, m22), y = atan2(m13, m11);
      else x = atan2(-m23, m33), y = 0;
      break;
  }
  order = o;
  return *this;
}

namespace {
const std::pair<std::string_view, int> colorKeywords[] = {
  {"aliceblue", 0xF0F8FF}, {"antiquewhite", 0xFAEBD7}, {"aqua", 0x00FFFF}, {"aquamarine", 0x7FFFD4}, {"azure", 0xF0FFFF},
  {"beige", 0xF5F5DC}, {"bisque", 0xFFE4C4}, {"black", 0x000000}, {"blanchedalmond", 0xFFEBCD}, {"blue", 0x0000FF}, {"blueviolet", 0x8A2BE2},
  {"brown", 0xA52A2A}, {"burlywood", 0xDEB887}, {"cadetblue", 0x5F9EA0}, {"chartreuse", 0x7FFF00}, {"chocolate", 0xD2691E}, {"coral", 0xFF7F50},
  {"cornflowerblue", 0x6495ED}, {"cornsilk", 0xFFF8DC}, {"crimson", 0xDC143C}, {"cyan", 0x00FFFF}, {"darkblue", 0x00008B}, {"darkcyan", 0x008B8B},
  {"darkgoldenrod", 0xB8860B}, {"darkgray", 0xA9A9A9}, {"darkgreen", 0x006400}, {"darkgrey", 0xA9A9A9}, {"darkkhaki", 0xBDB76B}, {"darkmagenta", 0x8B008B},
  {"darkolivegreen", 0x556B2F}, {"darkorange", 0xFF8C00}, {"darkorchid", 0x9932CC}, {"darkred", 0x8B0000}, {"darksalmon", 0xE9967A}, {"darkseagreen", 0x8FBC8F},
  {"darkslateblue", 0x483D8B}, {"darkslategray", 0x2F4F4F}, {"darkslategrey", 0x2F4F4F}, {"darkturquoise", 0x00CED1}, {"darkviolet", 0x9400D3},
  {"deeppink", 0xFF1493}, {"deepskyblue", 0x00BFFF}, {"dimgray", 0x696969}, {"dimgrey", 0x696969}, {"dodgerblue", 0x1E90FF}, {"firebrick", 0xB22222},
  {"floralwhite", 0xFFFAF0}, {"forestgreen", 0x228B22}, {"fuchsia", 0xFF00FF}, {"gainsboro", 0xDCDCDC}, {"ghostwhite", 0xF8F8FF}, {"gold", 0xFFD700},
  {"goldenrod", 0xDAA520}, {"gray", 0x808080}, {"green", 0x008000}, {"greenyellow", 0xADFF2F}, {"grey", 0x808080}, {"honeydew", 0xF0FFF0}, {"hotpink", 0xFF69B4},
  {"indianred", 0xCD5C5C}, {"indigo", 0x4B0082}, {"ivory", 0xFFFFF0}, {"khaki", 0xF0E68C}, {"lavender", 0xE6E6FA}, {"lavenderblush", 0xFFF0F5}, {"lawngreen", 0x7CFC00},
  {"lemonchiffon", 0xFFFACD}, {"lightblue", 0xADD8E6}, {"lightcoral", 0xF08080}, {"lightcyan", 0xE0FFFF}, {"lightgoldenrodyellow", 0xFAFAD2}, {"lightgray", 0xD3D3D3},
  {"lightgreen", 0x90EE90}, {"lightgrey", 0xD3D3D3}, {"lightpink", 0xFFB6C1}, {"lightsalmon", 0xFFA07A}, {"lightseagreen", 0x20B2AA}, {"lightskyblue", 0x87CEFA},
  {"lightslategray", 0x778899}, {"lightslategrey", 0x778899}, {"lightsteelblue", 0xB0C4DE}, {"lightyellow", 0xFFFFE0}, {"lime", 0x00FF00}, {"limegreen", 0x32CD32},
  {"linen", 0xFAF0E6}, {"magenta", 0xFF00FF}, {"maroon", 0x800000}, {"mediumaquamarine", 0x66CDAA}, {"mediumblue", 0x0000CD}, {"mediumorchid", 0xBA55D3},
  {"mediumpurple", 0x9370DB}, {"mediumseagreen", 0x3CB371}, {"mediumslateblue", 0x7B68EE}, {"mediumspringgreen", 0x00FA9A}, {"mediumturquoise", 0x48D1CC},
  {"mediumvioletred", 0xC71585}, {"midnightblue", 0x191970}, {"mintcream", 0xF5FFFA}, {"mistyrose", 0xFFE4E1}, {"moccasin", 0xFFE4B5}, {"navajowhite", 0xFFDEAD},
  {"navy", 0x000080}, {"oldlace", 0xFDF5E6}, {"olive", 0x808000}, {"olivedrab", 0x6B8E23}, {"orange", 0xFFA500}, {"orangered", 0xFF4500}, {"orchid", 0xDA70D6},
  {"palegoldenrod", 0xEEE8AA}, {"palegreen", 0x98FB98}, {"paleturquoise", 0xAFEEEE}, {"palevioletred", 0xDB7093}, {"papayawhip", 0xFFEFD5}, {"peachpuff", 0xFFDAB9},
  {"peru", 0xCD853F}, {"pink", 0xFFC0CB}, {"plum", 0xDDA0DD}, {"powderblue", 0xB0E0E6}, {"purple", 0x800080}, {"rebeccapurple", 0x663399}, {"red", 0xFF0000}, {"rosybrown", 0xBC8F8F},
  {"royalblue", 0x4169E1}, {"saddlebrown", 0x8B4513}, {"salmon", 0xFA8072}, {"sandybrown", 0xF4A460}, {"seagreen", 0x2E8B57}, {"seashell", 0xFFF5EE},
  {"sienna", 0xA0522D}, {"silver", 0xC0C0C0}, {"skyblue", 0x87CEEB}, {"slateblue", 0x6A5ACD}, {"slategray", 0x708090}, {"slategrey", 0x708090}, {"snow", 0xFFFAFA},
  {"springgreen", 0x00FF7F}, {"steelblue", 0x4682B4}, {"tan", 0xD2B48C}, {"teal", 0x008080}, {"thistle", 0xD8BFD8}, {"tomato", 0xFF6347}, {"turquoise", 0x40E0D0},
  {"violet", 0xEE82EE}, {"wheat", 0xF5DEB3}, {"white", 0xFFFFFF}, {"whitesmoke", 0xF5F5F5}, {"yellow", 0xFFFF00}, {"yellowgreen", 0x9ACD32},
};
double hue2rgb(double p, double q, double t) {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1.0 / 6) return p + (q - p) * 6 * t;
  if (t < 1.0 / 2) return q;
  if (t < 2.0 / 3) return p + (q - p) * 6 * (2.0 / 3 - t);
  return p;
}
}  // namespace

Color& Color::toWorking() { r = SRGBToLinear(r), g = SRGBToLinear(g), b = SRGBToLinear(b); return *this; }
Color& Color::setHex(double hex, ColorSpace space) {
  const int32_t h = toInt(fx::floor(hex));
  r = (h >> 16 & 255) / 255.0, g = (h >> 8 & 255) / 255.0, b = (h & 255) / 255.0;
  return space == SRGBColorSpace ? toWorking() : *this;
}
Color& Color::setHSL(double h, double s, double l, ColorSpace space) {
  h = euclideanModulo(h, 1);
  s = clamp(s, 0, 1);
  l = clamp(l, 0, 1);
  if (s == 0) r = g = b = l;
  else {
    const double p = l <= 0.5 ? l * (1 + s) : l + s - (l * s);
    const double q = (2 * l) - p;
    r = hue2rgb(q, p, h + 1.0 / 3);
    g = hue2rgb(q, p, h);
    b = hue2rgb(q, p, h - 1.0 / 3);
  }
  return space == SRGBColorSpace ? toWorking() : *this;
}
Color& Color::setStyle(std::string_view style, ColorSpace space) {
  if (style.empty()) return *this;
  if (style[0] == '#' && style.size() > 1 && std::all_of(style.begin() + 1, style.end(), [](unsigned char c) { return std::isxdigit(c); })) {
    const Str hex(style.substr(1));
    const auto digit = [&](int i) { return std::stoi(hex.substr(i, 1), nullptr, 16) / 15.0; };
    if (hex.size() == 3) return setRGB(digit(0), digit(1), digit(2), space);
    if (hex.size() == 6) return setHex(std::stoi(hex, nullptr, 16), space);
    throw Refused("Color: Invalid hex color " + Str(style));
  }
  const Str all(style);
  static const std::regex call(R"(^(\w+)\(([^\)]*)\))");
  std::smatch m, c;
  if (style.find('(') == style.npos || !std::regex_search(all, m, call)) return setColorName(style, space);
  const Str name = m[1], inside = m[2];
  const auto number = [&](int i) { return std::stod(c[i].str()); };
  if (name == "rgb" || name == "rgba") {
    static const std::regex whole(R"(^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$)");
    static const std::regex percent(R"(^\s*(\d+(?:\.\d+)?|\.\d+)%\s*,\s*(\d+(?:\.\d+)?|\.\d+)%\s*,\s*(\d+(?:\.\d+)?|\.\d+)%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$)");
    if (std::regex_search(inside, c, whole)) return setRGB(min(255, number(1)) / 255, min(255, number(2)) / 255, min(255, number(3)) / 255, space);
    if (std::regex_search(inside, c, percent)) return setRGB(min(100, number(1)) / 100, min(100, number(2)) / 100, min(100, number(3)) / 100, space);
  } else if (name == "hsl" || name == "hsla") {
    static const std::regex hsl(R"(^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)%\s*,\s*(\d+(?:\.\d+)?|\.\d+)%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$)");
    if (std::regex_search(inside, c, hsl)) return setHSL(number(1) / 360, number(2) / 100, number(3) / 100, space);
  } else throw Refused("Color: Unknown color model " + all);
  return *this;
}
Color& Color::setColorName(std::string_view style, ColorSpace space) {
  Str name(style);
  for (char& c : name) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
  for (const auto& [word, hex] : colorKeywords) if (word == name) return setHex(hex, space);
  throw Refused("Color: Unknown color " + Str(style));
}
Color& Color::copyLinearToSRGB(const Color& c) { r = LinearToSRGB(c.r), g = LinearToSRGB(c.g), b = LinearToSRGB(c.b); return *this; }
int Color::getHex(ColorSpace space) const {
  Color c = *this;
  if (space == SRGBColorSpace) c.convertLinearToSRGB();
  const auto byte = [](double v) { return int(fx::round(clamp(v * 255, 0, 255))); };
  return byte(c.r) * 65536 + byte(c.g) * 256 + byte(c.b);
}
Str Color::getHexString(ColorSpace space) const {
  char s[12];
  std::snprintf(s, sizeof s, "%06x", static_cast<unsigned>(getHex(space)));
  return s;
}
HSL& Color::getHSL(HSL& target, ColorSpace space) const {
  Color c = *this;
  if (space == SRGBColorSpace) c.convertLinearToSRGB();
  const double r = c.r, g = c.g, b = c.b;
  const double most = max(r, g, b), least = min(r, g, b);
  double hue = 0, saturation = 0;
  const double lightness = (least + most) / 2.0;
  if (least != most) {
    const double delta = most - least;
    saturation = lightness <= 0.5 ? delta / (most + least) : delta / (2 - most - least);
    if (most == r) hue = (g - b) / delta + (g < b ? 6 : 0);
    else if (most == g) hue = (b - r) / delta + 2;
    else if (most == b) hue = (r - g) / delta + 4;
    hue /= 6;
  }
  target = {hue, saturation, lightness};
  return target;
}

Box3& Box3::applyMatrix4(const Mat4& m) {
  if (isEmpty()) return *this;
  const Vec3 lo = min, hi = max;
  makeEmpty();
  for (int i = 0; i < 8; i++) expandByPoint(Vec3(i & 4 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 1 ? hi.z : lo.z).applyMatrix4(m));
  return *this;
}

}  // namespace fx
