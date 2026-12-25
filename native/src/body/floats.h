#pragma once
#include "../base.h"

namespace fx::body {

/** A list of floats as it is reckoned with: read as doubles, and rounded only where something is written. */
class F32 {
  float* a;
  struct Place {
    float& f;
    operator double() const { return f; }
    void operator=(double x) const { f = float(x); }
    void operator=(const Place& o) const { f = o.f; }
    void operator+=(double x) const { f = float(double(f) + x); }
    void operator-=(double x) const { f = float(double(f) - x); }
    void operator/=(double x) const { f = float(double(f) / x); }
  };

 public:
  explicit F32(Floats& v) : a(v.data()) {}
  Place operator[](int i) const { return {a[i]}; }
};
/** And one that is only read. */
class R32 {
  const float* a;

 public:
  explicit R32(const Floats& v) : a(v.data()) {}
  double operator[](int i) const { return a[i]; }
};

}  // namespace fx::body
